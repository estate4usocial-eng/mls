"""Download board attendance layers and link them to Ministry school records.

Used by ``manage.py build_school_boundaries``. Every source is a public ArcGIS
REST layer (no key). Geometry is fetched in WGS84, holes are kept, and rings
are lightly simplified (~5 m) so the bundled file stays small without moving
the boundary off its streets.
"""

from __future__ import annotations

import json
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable, Iterable

import requests

from mls.services.geometry import (
    bbox,
    open_ring,
    point_in_multipolygon,
    point_in_ring,
    ring_area,
    round_ring,
    simplify_ring,
)
from mls.services.ontario_schools import load_schools

USER_AGENT = "Mozilla/5.0 (compatible; school-boundary-builder/1.0)"
SIMPLIFY_TOLERANCE = 0.00004  # ≈ 4.5 m
FETCH_CHUNK = 50


@dataclass(frozen=True)
class IdJoin:
    """Board school code → Ministry number, via the board's school-points layer."""

    url: str  # points layer URL
    area_field: str  # code field on the boundary layer
    point_field: str  # same code on the points layer
    ministry_field: str  # Ministry number (BSID) on the points layer


Attrs = dict


@dataclass(frozen=True)
class BoundarySource:
    id: str
    label: str
    board: str  # Ministry board name, e.g. "Toronto DSB"
    url: str  # ArcGIS layer URL (…/MapServer/3 or …/FeatureServer/0)
    # "Elementary" | "Secondary", or "" with level_fn deriving it per feature.
    level: str = ""
    level_fn: Callable[[Attrs], str] | None = field(default=None, compare=False, hash=False)
    name_fields: tuple[str, ...] = ("SCHNAME", "SCHOOL_NAME", "NAME")
    id_fields: tuple[str, ...] = ()  # fields that hold the Ministry school number
    id_join: IdJoin | None = None
    program: str = ""  # fixed program label, e.g. "French Immersion"
    program_fn: Callable[[Attrs], str] | None = field(default=None, compare=False, hash=False)
    grades_field: str = ""
    where: str = "1=1"
    # Optional filter on the raw attributes, e.g. to drop "holding" zones.
    keep: Callable[[Attrs], bool] | None = field(default=None, compare=False, hash=False)
    # Turn the raw name into the school name (e.g. strip " Boundary").
    clean_name: Callable[[str], str] | None = field(default=None, compare=False, hash=False)
    # Board publishes the layer but states no open licence; kept for the record.
    terms: str = ""


# --------------------------------------------------------------------------- #
# Name matching
# --------------------------------------------------------------------------- #

_FILLER = {
    "school", "schools", "public", "ps", "catholic", "cs", "ces", "chs", "css", "cdss", "ss",
    "secondary", "elementary", "es", "high", "hs", "collegiate", "institute", "ci",
    "junior", "jr", "senior", "sr", "middle", "intermediate", "and", "the", "of", "de", "la",
    "le", "des", "du", "ecole", "elementaire", "secondaire", "catholique", "publique",
    "academy", "community", "centre", "center", "boundary", "area", "attendance", "zone",
    "elem", "sec", "french", "immersion", "fi", "english", "program", "eng", "k", "jk",
    "p", "s", "c", "e", "i", "h",
}


def normalize(value: str) -> str:
    text = (value or "").lower()
    text = text.replace("&", " and ")
    text = re.sub(r"\bsaint\b|\bste?\b\.?", " st ", text)
    text = re.sub(r"\bmount\b", " mt ", text)
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return " ".join(text.split())


def core_tokens(value: str) -> list[str]:
    return [token for token in normalize(value).split() if token not in _FILLER]


def name_score(a: str, b: str) -> float:
    ta, tb = core_tokens(a), core_tokens(b)
    if not ta or not tb:
        return 0.0
    if ta == tb:
        return 1.0
    sa, sb = set(ta), set(tb)
    inter = len(sa & sb)
    if inter == 0:
        joined_a, joined_b = "".join(ta), "".join(tb)
        return 0.7 if joined_a == joined_b else 0.0
    return inter / max(len(sa), len(sb))


# --------------------------------------------------------------------------- #
# ArcGIS fetch
# --------------------------------------------------------------------------- #

def _get_json(session: requests.Session, url: str, params: dict, *, retries: int = 3) -> dict:
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            # POST avoids URL-length limits on objectIds lists; ArcGIS accepts both.
            response = session.post(url, data=params, timeout=(10, 120))
            response.raise_for_status()
            payload = response.json()
            if isinstance(payload, dict) and payload.get("error"):
                raise RuntimeError(f"{url}: {payload['error']}")
            return payload
        except Exception as exc:  # noqa: BLE001 - retried, then re-raised
            last_error = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"{url}: {last_error}")


def _rings_to_polygons(rings: list) -> list[list[list[tuple[float, float]]]]:
    """Esri rings (outer clockwise, holes counter-clockwise) → polygons."""
    outers: list[list[tuple[float, float]]] = []
    holes: list[list[tuple[float, float]]] = []
    for raw in rings or []:
        ring = open_ring([(pt[1], pt[0]) for pt in raw if len(pt) >= 2])
        if len(ring) < 3:
            continue
        # ring_area is positive for counter-clockwise in (x=lng, y=lat).
        (outers if ring_area(ring) < 0 else holes).append(ring)
    if not outers and holes:  # some servers do not follow the winding rule
        outers, holes = holes, []
    polygons = [[outer] for outer in outers]
    for hole in holes:
        lat, lng = hole[0]
        for polygon in polygons:
            if point_in_ring(lat, lng, polygon[0]):
                polygon.append(hole)
                break
    return polygons


def fetch_layer(source: BoundarySource, session: requests.Session) -> list[dict]:
    """Every feature of a layer as {"attributes": {...}, "polygons": [...]}."""
    query_url = source.url.rstrip("/") + "/query"
    ids_payload = _get_json(session, query_url, {
        "where": source.where,
        "returnIdsOnly": "true",
        "f": "json",
    })
    object_ids = sorted(ids_payload.get("objectIds") or [])
    features: list[dict] = []
    for start in range(0, len(object_ids), FETCH_CHUNK):
        chunk = object_ids[start:start + FETCH_CHUNK]
        payload = _get_json(session, query_url, {
            "objectIds": ",".join(str(value) for value in chunk),
            "outFields": "*",
            "returnGeometry": "true",
            "outSR": "4326",
            "f": "json",
        })
        for feature in payload.get("features") or []:
            polygons = _rings_to_polygons((feature.get("geometry") or {}).get("rings") or [])
            if polygons:
                features.append({"attributes": feature.get("attributes") or {}, "polygons": polygons})
    return features


# --------------------------------------------------------------------------- #
# Build
# --------------------------------------------------------------------------- #

def _attr(attributes: dict, names: Iterable[str]) -> str:
    lowered = {key.lower(): value for key, value in attributes.items()}
    for name in names:
        value = lowered.get(name.lower())
        if value is None:
            continue
        text = str(value).strip()
        if text and text.lower() not in {"null", "none"}:
            return text
    return ""


def _simplify(polygons: list) -> list:
    out = []
    for polygon in polygons:
        rings = [round_ring(simplify_ring(ring, SIMPLIFY_TOLERANCE)) for ring in polygon]
        rings = [ring for ring in rings if len(ring) >= 3]
        if rings and len(rings[0]) >= 3:
            out.append(rings)
    return out


def match_school(
    name: str,
    ministry_number: str,
    source: BoundarySource,
    level: str,
    polygons: list,
    schools_by_id: dict[str, dict],
    schools_by_board: dict[tuple[str, str], list[dict]],
) -> dict | None:
    digits = re.sub(r"\D", "", ministry_number or "")
    if digits and digits in schools_by_id:
        return schools_by_id[digits]
    candidates = schools_by_board.get((source.board, level), [])
    best: dict | None = None
    best_score = 0.0
    inside_candidates = []
    for school in candidates:
        score = name_score(name, school.get("name") or "")
        lat, lon = school.get("lat"), school.get("lon")
        inside = (
            isinstance(lat, (int, float))
            and isinstance(lon, (int, float))
            and point_in_multipolygon(float(lat), float(lon), polygons)
        )
        if inside:
            inside_candidates.append(school)
            score += 0.25
        if score > best_score:
            best, best_score = school, score
    if best is not None and best_score >= 0.75:
        return best
    # Name was not usable, but exactly one school of this board/level sits inside.
    if len(inside_candidates) == 1 and best is inside_candidates[0] and best_score >= 0.45:
        return best
    return None


def _id_join_map(join: IdJoin, session: requests.Session) -> dict[str, str]:
    payload = _get_json(session, join.url.rstrip("/") + "/query", {
        "where": "1=1",
        "outFields": f"{join.point_field},{join.ministry_field}",
        "returnGeometry": "false",
        "resultRecordCount": "2000",
        "f": "json",
    })
    out: dict[str, str] = {}
    for feature in payload.get("features") or []:
        attributes = feature.get("attributes") or {}
        code = _attr(attributes, (join.point_field,)).upper()
        number = re.sub(r"\D", "", _attr(attributes, (join.ministry_field,)))
        if code and number:
            out[code] = number
    return out


_FUTURE_SCHOOL = re.compile(r"^(unnamed|future|to be determined|tbd)\b", re.IGNORECASE)


def _ring_key(ring: list) -> tuple:
    return tuple(tuple(point) for point in ring)


def _level_for(source: BoundarySource, attributes: dict) -> str:
    if source.level_fn is not None:
        return source.level_fn(attributes) or ""
    return source.level


def school_indexes(schools: list[dict] | None = None) -> tuple[dict, dict]:
    """Ministry schools by id and by (board, level), for ``match_school``."""
    schools = load_schools() if schools is None else schools
    schools_by_id = {str(school.get("id")): school for school in schools if school.get("id")}
    schools_by_board: dict[tuple[str, str], list[dict]] = {}
    for school in schools:
        key = (school.get("board") or "", school.get("level") or "")
        schools_by_board.setdefault(key, []).append(school)
    return schools_by_id, schools_by_board


def build_areas(
    source: BoundarySource,
    features: list[dict],
    codes: dict[str, str],
    schools_by_id: dict[str, dict],
    schools_by_board: dict[tuple[str, str], list[dict]],
    *,
    log: Callable[[str], None] = print,
) -> tuple[list[dict], dict]:
    """Group a layer's features into one area per school + level + program.

    Works for any feature list (ArcGIS layer, shapefile, GeoJSON, KML), so new
    boards can be added from whatever format they publish.
    """
    # Some boards publish one polygon per grade (or per year); merge them into
    # one area per school + level + program, dropping identical rings.
    groups: dict[tuple[str, str, str], dict] = {}
    for feature in features:
        attributes = feature["attributes"]
        if source.keep is not None and not source.keep(attributes):
            continue
        level = _level_for(source, attributes)
        if level not in {"Elementary", "Secondary"}:
            continue
        raw_name = _attr(attributes, source.name_fields)
        name = " ".join((source.clean_name(raw_name) if source.clean_name else raw_name).split())
        if not name or _FUTURE_SCHOOL.match(name):
            # Areas drawn for schools that are not built yet: no school to show.
            continue
        polygons = _simplify(feature["polygons"])
        if not polygons:
            continue
        program = source.program or (source.program_fn(attributes) if source.program_fn else "")
        number = _attr(attributes, source.id_fields) if source.id_fields else ""
        if not number and source.id_join:
            number = codes.get(_attr(attributes, (source.id_join.area_field,)).upper(), "")
        key = (name.lower(), level, program)
        group = groups.setdefault(key, {
            "name": name,
            "level": level,
            "program": program,
            "number": number,
            "grades": _attr(attributes, (source.grades_field,)) if source.grades_field else "",
            "polygons": [],
            "seen": set(),
        })
        group["number"] = group["number"] or number
        for polygon in polygons:
            ring_id = _ring_key(polygon[0])
            if ring_id in group["seen"]:
                continue
            group["seen"].add(ring_id)
            group["polygons"].append(polygon)

    areas: list[dict] = []
    matched = 0
    unlinked: list[str] = []
    for group in groups.values():
        polygons = group["polygons"]
        school = match_school(
            group["name"], group["number"], source, group["level"], polygons,
            schools_by_id, schools_by_board,
        )
        name = group["name"]
        min_lat, min_lng, max_lat, max_lng = bbox(polygons)
        areas.append({
            "school_id": str(school["id"]) if school else None,
            "name": school["name"] if school else (name.title() if name.isupper() else name),
            "board_name": name,
            "board": source.board,
            "level": group["level"],
            "program": group["program"],
            "grades": group["grades"],
            "source": source.id,
            "source_label": source.label,
            "bbox": [min_lat, min_lng, max_lat, max_lng],
            "polygons": [[[list(point) for point in ring] for ring in polygon] for polygon in polygons],
        })
        if school:
            matched += 1
        else:
            unlinked.append(f"{name} ({group['level'][:4]}{' ' + group['program'] if group['program'] else ''})")
    unlinked.sort()
    log(f"  {source.id}: {len(groups)} areas from {len(features)} features, {matched} linked")
    if unlinked:
        log(f"    unlinked: {', '.join(unlinked[:25])}{' …' if len(unlinked) > 25 else ''}")
    row = {
        "id": source.id,
        "label": source.label,
        "board": source.board,
        "url": source.url,
        "areas": len(groups),
        "linked": matched,
        "terms": source.terms,
    }
    return areas, row


def layer_updated(source: BoundarySource, session: requests.Session) -> str | None:
    """When the board last edited the layer (ArcGIS ``editingInfo``), ISO-8601."""
    try:
        response = session.get(source.url, params={"f": "json"}, timeout=(10, 30))
        response.raise_for_status()
        info = response.json() or {}
    except Exception:  # noqa: BLE001 - metadata is optional
        return None
    editing = info.get("editingInfo") or {}
    stamp = editing.get("dataLastEditDate") or editing.get("lastEditDate")
    if not isinstance(stamp, (int, float)) or stamp <= 0:
        return None
    return datetime.fromtimestamp(stamp / 1000, tz=timezone.utc).isoformat(timespec="seconds")


def build(sources: list[BoundarySource], *, log: Callable[[str], None] = print) -> dict:
    schools_by_id, schools_by_board = school_indexes()

    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT, "Accept": "application/json"})

    areas: list[dict] = []
    source_rows: list[dict] = []
    failures: list[dict] = []
    for source in sources:
        try:
            features = fetch_layer(source, session)
            codes = _id_join_map(source.id_join, session) if source.id_join else {}
        except Exception as exc:  # noqa: BLE001 - one board failing must not stop the rest
            log(f"  ! {source.id}: {exc}")
            failures.append({"id": source.id, "board": source.board, "error": str(exc)[:500]})
            continue
        source_areas, row = build_areas(source, features, codes, schools_by_id, schools_by_board, log=log)
        row["source_updated"] = layer_updated(source, session)
        areas.extend(source_areas)
        source_rows.append(row)

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sources": source_rows,
        "areas": areas,
        "failures": failures,
    }


def dumps(payload: dict) -> str:
    return json.dumps(payload, separators=(",", ":"), ensure_ascii=False)


__all__ = [
    "BoundarySource",
    "IdJoin",
    "build",
    "build_areas",
    "dumps",
    "fetch_layer",
    "layer_updated",
    "match_school",
    "name_score",
    "school_indexes",
]
