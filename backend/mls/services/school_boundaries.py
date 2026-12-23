"""School attendance (catchment) boundaries.

The Ministry school file has school locations only. Attendance areas are set by
each board, and several boards publish them as free, public map layers. The
``build_school_boundaries`` command downloads those layers, links each area to
its Ministry school record and writes ``mls/data/school_boundaries.json.gz``.
This module reads that file:

* ``boundary_for_school(id)`` — the catchment drawn for one school.
* ``zoned_schools(lat, lon)`` — the schools whose catchment contains a point.

Once ``load_school_catchments`` has filled the ``SchoolCatchment`` table the
same functions read the database instead (``school_catalog``); the bundled
file stays as the fallback so a deploy works before the loaders run.

Boards that publish no polygons are absent. They are reported as coverage
``unavailable`` (``school_catalog.coverage_at``); the nearest school is never
presented as the assigned one.
"""

from __future__ import annotations

import gzip
import json
from pathlib import Path

from mls.services import school_catalog
from mls.services.geometry import largest_polygon, point_in_multipolygon, simplify_to_max

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "school_boundaries.json.gz"

# Ring sent to the map / listing search: enough points to follow the streets,
# short enough for a URL ``poly`` parameter.
SEARCH_RING_POINTS = 96

BOUNDARY_NOTE = (
    "Catchment areas are published by the school board and can change each year, "
    "and programs such as French Immersion have their own areas. Confirm with the "
    "board before you buy."
)

_CACHE: dict | None = None


def _load() -> dict:
    global _CACHE
    if _CACHE is None:
        if DATA_PATH.exists():
            with gzip.open(DATA_PATH, "rt", encoding="utf-8") as handle:
                payload = json.load(handle)
        else:
            payload = {"areas": [], "sources": []}
        areas = []
        for index, area in enumerate(payload.get("areas") or []):
            polygons = [
                [[(float(lat), float(lng)) for lat, lng in ring] for ring in polygon]
                for polygon in area.get("polygons") or []
            ]
            polygons = [polygon for polygon in polygons if polygon and len(polygon[0]) >= 3]
            if not polygons:
                continue
            areas.append({**area, "polygons": polygons, "catchment_id": f"{area.get('source') or 'file'}:{index}"})
        by_school: dict[str, list[dict]] = {}
        for area in areas:
            if area.get("school_id"):
                by_school.setdefault(str(area["school_id"]), []).append(area)
        _CACHE = {
            "areas": areas,
            "by_school": by_school,
            "sources": payload.get("sources") or [],
            "generated_at": payload.get("generated_at"),
        }
    return _CACHE


def reset_cache() -> None:
    global _CACHE
    _CACHE = None


def file_catchments_in_bounds(
    min_lat: float, min_lng: float, max_lat: float, max_lng: float, *, level: str = "", limit: int = 200
) -> list[dict]:
    """Bundled-file catchments overlapping a map viewport (before the DB is loaded)."""
    out = []
    for area in _load()["areas"]:
        a_min_lat, a_min_lng, a_max_lat, a_max_lng = area["bbox"]
        if a_min_lat > max_lat or a_max_lat < min_lat or a_min_lng > max_lng or a_max_lng < min_lng:
            continue
        if level and (area.get("level") or "").lower() != level.lower():
            continue
        row = _area_payload(area, include_geometry=False)
        row["school_year"] = ""
        row["dataset"] = {"key": f"catchments:{area.get('source') or ''}", "label": row["source"]}
        row["rings"] = [
            [{"lat": lat, "lng": lng} for lat, lng in simplify_to_max(polygon[0], 60)]
            for polygon in area["polygons"]
        ]
        out.append(row)
        if len(out) >= limit:
            break
    return out


def school_ids_with_boundary() -> set[str]:
    if school_catalog.catchments_loaded():
        return school_catalog.school_ids_with_boundary()
    return set(_load()["by_school"])


def sources() -> list[dict]:
    if school_catalog.catchments_loaded():
        return [row for row in school_catalog.datasets_summary() if row["kind"] == "catchments"]
    return list(_load()["sources"])


def _program_rank(area: dict) -> int:
    """Regular (English) catchment first, then programs like French Immersion."""
    program = (area.get("program") or "").lower()
    if not program or program in {"english", "regular", "english program"}:
        return 0
    return 1


def _area_payload(area: dict, *, include_geometry: bool) -> dict:
    row = {
        "catchment_id": area.get("catchment_id") or None,
        "school_id": area.get("school_id") or None,
        "name": area.get("name") or "",
        "board": area.get("board") or "",
        "level": area.get("level") or "",
        "program": area.get("program") or "",
        "grades": area.get("grades") or "",
        "source": area.get("source_label") or area.get("source") or "",
    }
    if include_geometry:
        polygons = area["polygons"]
        main = largest_polygon(polygons) or polygons[0]
        row["polygons"] = [
            [[[lat, lng] for lat, lng in ring] for ring in polygon] for polygon in polygons
        ]
        row["ring"] = [
            {"lat": lat, "lng": lng} for lat, lng in simplify_to_max(main[0], SEARCH_RING_POINTS)
        ]
    return row


def _boundary_from_db(school_id: str, program: str | None) -> dict | None:
    catchments = school_catalog.catchments_for_school(school_id)
    if not catchments:
        return None
    programs = sorted({catchment.program or "" for catchment in catchments})
    if program:
        wanted = program.strip().lower()
        matching = [catchment for catchment in catchments if (catchment.program or "").lower() == wanted]
        if matching:
            catchments = matching
    catchment = sorted(catchments, key=lambda row: _program_rank({"program": row.program}))[0]
    payload = school_catalog.catchment_payload(catchment, include_geometry=True, ring_points=SEARCH_RING_POINTS)
    payload["programs"] = programs
    return payload


def boundary_for_school(school_id: str, *, program: str | None = None) -> dict | None:
    """Catchment for a Ministry school id; the regular program when several."""
    if school_catalog.catchments_loaded():
        return _boundary_from_db(str(school_id).strip(), program)
    areas = _load()["by_school"].get(str(school_id).strip())
    if not areas:
        return None
    if program:
        wanted = program.strip().lower()
        matching = [area for area in areas if (area.get("program") or "").lower() == wanted]
        if matching:
            areas = matching
    area = sorted(areas, key=_program_rank)[0]
    payload = _area_payload(area, include_geometry=True)
    payload["programs"] = sorted({a.get("program") or "" for a in _load()["by_school"][str(school_id).strip()]})
    return payload


def zoned_schools(lat: float, lon: float, *, areas: list[dict] | None = None) -> list[dict]:
    """Every published catchment containing the point (no geometry)."""
    hits: list[dict] = []
    if areas is None and school_catalog.catchments_loaded():
        hits = school_catalog.zoned_catchments(lat, lon)
        areas = []
    for area in areas if areas is not None else _load()["areas"]:
        min_lat, min_lng, max_lat, max_lng = area["bbox"]
        if not (min_lat <= lat <= max_lat and min_lng <= lon <= max_lng):
            continue
        if point_in_multipolygon(lat, lon, area["polygons"]):
            hits.append(_area_payload(area, include_geometry=False))
    # Same school can appear in several layers (e.g. dual-track); keep one row
    # per school + program.
    seen: set[tuple] = set()
    unique: list[dict] = []
    for hit in hits:
        key = (hit["school_id"] or hit["name"].lower(), hit["program"].lower(), hit["level"].lower())
        if key in seen:
            continue
        seen.add(key)
        unique.append(hit)
    unique.sort(key=lambda hit: (
        0 if hit["level"].lower() != "secondary" else 1,
        _program_rank(hit),
        hit["board"],
        hit["name"],
    ))
    return unique
