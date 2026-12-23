"""School data from the database, with the bundled JSON files as fallback.

Until the loaders have run (``import_ontario_schools``, ``load_school_catchments``)
the tables are empty and every caller keeps using the bundled files, so a
deploy never breaks. Once loaded, the database is the source of truth:

* ``zoned_catchments(lat, lon)`` — official catchments containing a point
  (indexed bounding-box prefilter, then pure-Python point-in-polygon).
* ``coverage_at(lat, lon, hits)`` — for each school board serving the point,
  whether official catchments exist (``assigned`` / ``not_found``) or not
  (``unavailable`` / ``restricted``). Nothing here falls back to distance:
  the nearest school is never reported as an assigned school.
"""

from __future__ import annotations

import time
from typing import Iterable

from mls.services.geometry import largest_polygon, point_in_multipolygon, simplify_to_max

CHECK_SECONDS = 60
SEARCH_RING_POINTS = 96
MAP_RING_POINTS = 60

ELEMENTARY = "Elementary"
SECONDARY = "Secondary"
LEVELS = (ELEMENTARY, SECONDARY)

AVAILABLE = "available"
UNAVAILABLE = "unavailable"
RESTRICTED = "restricted"
NOT_APPLICABLE = "not_applicable"

# Board-level notes used when coverage is recomputed. Facts only from the
# source registry (``school_boundary_sources``); everything else gets the
# generic note.
GENERIC_UNAVAILABLE_NOTE = (
    "This board has no official attendance-area data loaded. Assigned schools "
    "are not shown; confirm with the board's school locator."
)
BOARD_NOTES: dict[str, dict[str, str]] = {
    "Toronto CDSB": {
        SECONDARY: "Toronto Catholic secondary schools have no fixed attendance areas.",
    },
    "Hamilton-Wentworth DSB": {
        "*": (
            "HWDSB publishes its boundaries but requires written permission and a "
            "Data Use Agreement before they can be used."
        ),
    },
    "York CDSB": {
        "*": (
            "YCDSB's boundary server only answers Canadian networks; load it from the "
            "production server (load_school_catchments --fetch --only ycdsb-elem,ycdsb-sec)."
        ),
    },
}

_STATE: dict = {"checked": 0.0, "catchments": False, "schools": False, "version": None}
_DATA: dict = {}


def _now() -> float:
    return time.monotonic()


def invalidate() -> None:
    _STATE.update({"checked": 0.0, "catchments": False, "schools": False, "version": None})
    _DATA.clear()


def _refresh_state() -> None:
    if _now() - _STATE["checked"] < CHECK_SECONDS and _STATE["checked"]:
        return
    try:
        from django.db.models import Max

        from mls.models_schools import School, SchoolCatchment, SchoolDataset

        catchments = SchoolCatchment.objects.filter(active=True).exists()
        schools = School.objects.filter(active=True).exists()
        version = SchoolDataset.objects.aggregate(latest=Max("updated_at"))["latest"]
    except Exception:  # noqa: BLE001 - no table yet / no DB in this context → files
        catchments = schools = False
        version = None
    if version != _STATE["version"]:
        _DATA.clear()
    _STATE.update({"checked": _now(), "catchments": catchments, "schools": schools, "version": version})


def data_version() -> str:
    """Changes whenever school or catchment data is reloaded; part of cache keys."""
    import hashlib

    _refresh_state()
    return hashlib.md5(str(_STATE["version"]).encode()).hexdigest()[:12]


def catchments_loaded() -> bool:
    _refresh_state()
    return bool(_STATE["catchments"])


def schools_loaded() -> bool:
    _refresh_state()
    return bool(_STATE["schools"])


# --------------------------------------------------------------------------- #
# Schools
# --------------------------------------------------------------------------- #

def school_row(school) -> dict:
    """A ``School`` in the dict shape ``ontario_schools`` uses for the JSON file."""
    row = {
        "id": school.ministry_id,
        "name": school.name,
        "board": school.board_name,
        "kind": school.kind,
        "level": school.level,
        "city": school.city,
        "website": school.website,
        "lat": school.latitude,
        "lon": school.longitude,
        "language": school.language,
        "grades": school.grade_range,
        "address": school.address,
        "street": school.street,
        "postal_code": school.postal_code,
        "phone": school.phone,
        "enrolment": school.enrolment,
        "special_condition": school.special_condition,
    }
    for key, value in (school.eqao or {}).items():
        row[key] = value
    return row


def school_dicts() -> list[dict]:
    """Active Ministry schools from the database (cached per data version)."""
    _refresh_state()
    if "schools" not in _DATA:
        from mls.models_schools import School

        _DATA["schools"] = [school_row(school) for school in School.objects.filter(active=True).order_by("ministry_id")]
    return _DATA["schools"]


def school_ids_with_boundary() -> set[str]:
    _refresh_state()
    if "with_boundary" not in _DATA:
        from mls.models_schools import SchoolCatchment

        _DATA["with_boundary"] = set(
            SchoolCatchment.objects.filter(active=True)
            .exclude(school_ministry_id="")
            .values_list("school_ministry_id", flat=True)
            .distinct()
        )
    return _DATA["with_boundary"]


# --------------------------------------------------------------------------- #
# Catchments
# --------------------------------------------------------------------------- #

def _polygons(raw) -> list:
    return [
        [[(float(lat), float(lng)) for lat, lng in ring] for ring in polygon]
        for polygon in raw or []
        if polygon and len(polygon[0]) >= 3
    ]


def _dataset_meta(dataset) -> dict:
    if dataset is None:
        return {}
    return {
        "key": dataset.key,
        "label": dataset.label,
        "source_url": dataset.source_url,
        "source_updated": dataset.source_updated_at.isoformat() if dataset.source_updated_at else None,
        "loaded": dataset.loaded_at.isoformat() if dataset.loaded_at else None,
        "verification": dataset.verification_status,
    }


def catchment_payload(catchment, *, include_geometry: bool, ring_points: int = SEARCH_RING_POINTS) -> dict:
    dataset = catchment.dataset
    row = {
        "catchment_id": catchment.pk,
        "school_id": catchment.school_ministry_id or None,
        "name": catchment.name,
        "board": catchment.board_name,
        "level": catchment.level,
        "program": catchment.program,
        "grades": catchment.grades,
        "school_year": catchment.school_year,
        "source": dataset.label if dataset else "",
        "dataset": _dataset_meta(dataset),
    }
    if include_geometry:
        polygons = _polygons(catchment.polygons)
        main = largest_polygon(polygons) or (polygons[0] if polygons else None)
        row["polygons"] = [[[[lat, lng] for lat, lng in ring] for ring in polygon] for polygon in polygons]
        row["ring"] = (
            [{"lat": lat, "lng": lng} for lat, lng in simplify_to_max(main[0], ring_points)] if main else []
        )
    return row


def _active_catchments():
    from mls.models_schools import SchoolCatchment

    return SchoolCatchment.objects.filter(active=True, dataset__active=True).select_related("dataset")


def zoned_catchments(lat: float, lon: float) -> list[dict]:
    rows = _active_catchments().filter(min_lat__lte=lat, max_lat__gte=lat, min_lng__lte=lon, max_lng__gte=lon)
    return [
        catchment_payload(catchment, include_geometry=False)
        for catchment in rows
        if point_in_multipolygon(lat, lon, _polygons(catchment.polygons))
    ]


def catchments_for_school(school_id: str) -> list:
    return list(_active_catchments().filter(school_ministry_id=str(school_id).strip()))


def catchments_in_bounds(
    min_lat: float, min_lng: float, max_lat: float, max_lng: float, *, level: str = "", limit: int = 200
) -> list[dict]:
    rows = _active_catchments().filter(
        min_lat__lte=max_lat, max_lat__gte=min_lat, min_lng__lte=max_lng, max_lng__gte=min_lng
    )
    if level:
        rows = rows.filter(level__iexact=level)
    out = []
    for catchment in rows.order_by("level", "program", "name")[:limit]:
        row = catchment_payload(catchment, include_geometry=False)
        polygons = _polygons(catchment.polygons)
        row["rings"] = [
            [{"lat": lat, "lng": lng} for lat, lng in simplify_to_max(polygon[0], MAP_RING_POINTS)]
            for polygon in polygons
        ]
        out.append(row)
    return out


# --------------------------------------------------------------------------- #
# Coverage
# --------------------------------------------------------------------------- #

def _board_system(name: str, kind: str, language: str) -> str:
    lang = (language or "").lower()
    french = lang.startswith("fr") or name.startswith(("CS ", "CSC ", "CEPEO", "CECCE", "Conseil"))
    catholic = "catholic" in (kind or "").lower() or "catholi" in name.lower() or "CDSB" in name or "CSB" in name
    return f"{'French' if french else 'English'} {'Catholic' if catholic else 'Public'}"


def board_note(board: str, level: str) -> str:
    notes = BOARD_NOTES.get(board) or {}
    return notes.get(level) or notes.get("*") or ""


def _file_coverage() -> dict[str, dict]:
    """Coverage per board from the bundled catchment file (no DB yet)."""
    from mls.services import school_boundaries
    from mls.services.school_boundary_sources import HWDSB_SOURCES

    levels: dict[str, set] = {}
    for area in school_boundaries._load()["areas"]:  # noqa: SLF001 - same package
        levels.setdefault(area.get("board") or "", set()).add(area.get("level") or "")
    out: dict[str, dict] = {}
    for board, present in levels.items():
        out[board] = {level: AVAILABLE if level in present else UNAVAILABLE for level in LEVELS}
    for source in HWDSB_SOURCES:
        out.setdefault(source.board, {level: RESTRICTED for level in LEVELS})
    return out


def board_coverage_map() -> dict[str, dict]:
    """``{board name: {"Elementary": status, "Secondary": status, "kind", "language", "note"}}``."""
    _refresh_state()
    if "coverage" in _DATA:
        return _DATA["coverage"]
    coverage: dict[str, dict] = {}
    try:
        from mls.models_schools import SchoolBoard

        boards = list(SchoolBoard.objects.all())
    except Exception:  # noqa: BLE001
        boards = []
    if boards:
        for board in boards:
            coverage[board.name] = {
                ELEMENTARY: board.elementary_coverage,
                SECONDARY: board.secondary_coverage,
                "kind": board.kind,
                "language": board.language,
                "note": board.coverage_note,
                "board_number": board.board_number,
            }
    else:
        for name, levels in _file_coverage().items():
            coverage[name] = {**levels, "kind": "", "language": "", "note": "", "board_number": ""}
    _DATA["coverage"] = coverage
    return coverage


def _territory_boards(lat: float, lon: float) -> list[str] | None:
    """Boards whose official territory holds the point; None when none are loaded."""
    try:
        from mls.models_schools import SchoolBoard

        with_territory = SchoolBoard.objects.exclude(territory__isnull=True)
        if not with_territory.exists():
            return None
        candidates = with_territory.filter(min_lat__lte=lat, max_lat__gte=lat, min_lng__lte=lon, max_lng__gte=lon)
        return [board.name for board in candidates if point_in_multipolygon(lat, lon, _polygons(board.territory))]
    except Exception:  # noqa: BLE001
        return None


def _inferred_boards(lat: float, lon: float, schools: Iterable[dict], radius_km: float = 25.0) -> list[str]:
    """Which board runs each school system here, from the closest school of that system.

    Only used to say which boards' coverage applies (e.g. "Toronto DSB: no
    official catchments"). It never picks a school.
    """
    from mls.services.ontario_schools import _distance_km

    best: dict[str, tuple[float, str]] = {}
    lat_pad = radius_km / 111.0
    for school in schools:
        s_lat, s_lon = school.get("lat"), school.get("lon")
        if not isinstance(s_lat, (int, float)) or not isinstance(s_lon, (int, float)):
            continue
        if abs(s_lat - lat) > lat_pad or abs(s_lon - lon) > lat_pad * 1.5:
            continue
        kind = (school.get("kind") or "").lower()
        if kind not in {"public", "catholic"}:
            continue
        board = school.get("board") or ""
        if not board:
            continue
        distance = _distance_km(lat, lon, float(s_lat), float(s_lon))
        if distance > radius_km:
            continue
        system = _board_system(board, school.get("kind") or "", school.get("language") or "")
        if system not in best or distance < best[system][0]:
            best[system] = (distance, board)
    return [board for _, board in sorted(best.values())]


def coverage_at(lat: float, lon: float, hits: list[dict], *, schools: Iterable[dict] | None = None) -> dict:
    """Per-board, per-level catchment status at a point.

    ``assigned``     — an official catchment of that board contains the point.
    ``not_found``    — the board publishes catchments, but none contains this point.
    ``unavailable``  — the board has no official catchment data.
    ``restricted``   — the board publishes data whose licence we do not have.
    ``not_applicable`` — the board runs no schools at that level.
    """
    coverage = board_coverage_map()
    boards = _territory_boards(lat, lon)
    territory_source = "board_boundary"
    if boards is None:
        territory_source = "nearest_board_school"
        if schools is None:
            from mls.services.ontario_schools import load_schools

            schools = load_schools()
        boards = _inferred_boards(lat, lon, schools)
    hit_boards = []
    for hit in hits:
        if hit.get("board") and hit["board"] not in boards and hit["board"] not in hit_boards:
            hit_boards.append(hit["board"])
    rows = []
    level_status: dict[str, str] = {}
    for board in boards + hit_boards:
        info = coverage.get(board) or {}
        row = {
            "board": board,
            "board_number": info.get("board_number") or "",
            "system": _board_system(board, info.get("kind") or "", info.get("language") or ""),
            "note": info.get("note") or "",
        }
        for level in LEVELS:
            published = info.get(level) or UNAVAILABLE
            level_hits = [hit for hit in hits if hit.get("board") == board and hit.get("level") == level]
            if level_hits:
                status = "assigned"
            elif published == AVAILABLE:
                status = "not_found"
            else:
                status = published
            row[level.lower()] = status
            if not row["note"] and status in {UNAVAILABLE, RESTRICTED}:
                row["note"] = board_note(board, level) or GENERIC_UNAVAILABLE_NOTE
        rows.append(row)
    for level in LEVELS:
        statuses = {row[level.lower()] for row in rows}
        if "assigned" in statuses:
            level_status[level.lower()] = "assigned"
        elif "not_found" in statuses:
            level_status[level.lower()] = "not_found"
        elif statuses - {NOT_APPLICABLE}:
            level_status[level.lower()] = RESTRICTED if statuses == {RESTRICTED} else UNAVAILABLE
        else:
            level_status[level.lower()] = UNAVAILABLE
    return {"territory_source": territory_source, "levels": level_status, "boards": rows}


# --------------------------------------------------------------------------- #
# Map + catalogue views
# --------------------------------------------------------------------------- #

def boards_summary() -> list[dict]:
    from django.db.models import Count, Q

    from mls.models_schools import SchoolBoard

    rows = []
    boards = SchoolBoard.objects.annotate(
        school_count=Count("schools", filter=Q(schools__active=True), distinct=True),
        catchment_count=Count("catchments", filter=Q(catchments__active=True), distinct=True),
    ).order_by("name")
    for board in boards:
        rows.append({
            "name": board.name,
            "board_number": board.board_number,
            "kind": board.kind,
            "language": board.language,
            "elementary": board.elementary_coverage,
            "secondary": board.secondary_coverage,
            "note": board.coverage_note,
            "schools": board.school_count,
            "catchments": board.catchment_count,
            "has_territory": board.territory is not None,
        })
    return rows


def datasets_summary() -> list[dict]:
    from mls.models_schools import SchoolDataset

    rows = []
    for dataset in SchoolDataset.objects.select_related("board").order_by("kind", "key"):
        rows.append({
            "key": dataset.key,
            "kind": dataset.kind,
            "label": dataset.label,
            "publisher": dataset.publisher,
            "board": dataset.board.name if dataset.board else "",
            "source_url": dataset.source_url,
            "source_format": dataset.source_format,
            "licence": dataset.licence,
            "terms": dataset.terms,
            "source_version": dataset.source_version,
            "source_updated": dataset.source_updated_at.isoformat() if dataset.source_updated_at else None,
            "fetched": dataset.fetched_at.isoformat() if dataset.fetched_at else None,
            "loaded": dataset.loaded_at.isoformat() if dataset.loaded_at else None,
            "records": dataset.record_count,
            "linked": dataset.linked_count,
            "verification": dataset.verification_status,
            "verification_notes": dataset.verification_notes,
            "verified_at": dataset.verified_at.isoformat() if dataset.verified_at else None,
            "active": dataset.active,
            "last_error": dataset.last_error,
        })
    return rows
