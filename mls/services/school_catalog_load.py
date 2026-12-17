"""Loaders behind the school-data management commands.

* ``import_ministry_schools`` — Ontario school information workbook (or the
  bundled JSON file) → ``SchoolBoard`` + ``School``.
* ``load_catchment_payload`` — the catchment build output (bundled file or a
  fresh ArcGIS fetch) → one ``SchoolDataset`` + ``SchoolCatchment`` rows per source.
* ``load_catchment_features`` — one board's file (shapefile ZIP / GeoJSON / KML).
* ``import_board_territories`` — board boundary shapefile ZIP → ``SchoolBoard.territory``.
* ``recompute_coverage`` — per-board, per-level official-catchment status.

Each run records where the data came from, when the publisher last updated it,
when it was loaded and a verification status on ``SchoolDataset``.
"""

from __future__ import annotations

import gzip
import json
import re
from collections import Counter
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Callable

from django.db import transaction
from django.utils import timezone as dj_timezone

from mls.models_schools import School, SchoolBoard, SchoolCatchment, SchoolDataset
from mls.services import school_catalog
from mls.services.geometry import bbox, round_ring, simplify_ring

Log = Callable[[str], None]

MINISTRY_DATASET_KEY = "ministry-sif"
MINISTRY_PAGE = "https://data.ontario.ca/dataset/school-information-and-student-demographics"
MINISTRY_XLSX_URL = (
    "https://data.ontario.ca/dataset/d85f68c5-fcb0-4b4d-aec5-3047db47dcd5/resource/"
    "f75540ed-59eb-49ab-ac43-976d563b3a65/download/new_sif_data_2024_25_final_en_oct_2026.xlsx"
)
MINISTRY_LICENCE = "Open Government Licence – Ontario"

TERRITORY_TOLERANCE = 0.0002  # ≈ 20 m; a board territory only decides which board applies

# Workbook header → JSON key (same keys the bundled ``ontario_schools.json.gz`` uses).
EQAO_COLUMNS = {
    "Percentage of Grade 3 Students Achieving the Provincial Standard in Reading": "g3_read",
    "Percentage of Grade 3 Students Achieving the Provincial Standard in Writing": "g3_write",
    "Percentage of Grade 3 Students Achieving the Provincial Standard in Mathematics": "g3_math",
    "Percentage of Grade 6 Students Achieving the Provincial Standard in Reading": "g6_read",
    "Percentage of Grade 6 Students Achieving the Provincial Standard in Writing": "g6_write",
    "Percentage of Grade 6 Students Achieving the Provincial Standard in Mathematics": "g6_math",
    "Percentage of Grade 9 Students Achieving the Provincial Standard in Mathematics": "g9_math",
    "Percentage of Students That Passed the Grade 10 OSSLT on Their First Attempt": "osslt",
}


def _log(_: str) -> None:
    pass


def _text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip()


def _percent(value) -> int | None:
    text = _text(value).rstrip("%").strip()
    try:
        return round(float(text))
    except ValueError:
        return None


def _int(value) -> int | None:
    try:
        return int(float(_text(value).replace(",", "")))
    except ValueError:
        return None


def _float(value) -> float | None:
    try:
        number = float(_text(value))
    except ValueError:
        return None
    return number if number == number else None  # NaN


def _parse_datetime(value) -> datetime | None:
    if value in (None, ""):
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, date):
        return datetime(value.year, value.month, value.day, tzinfo=timezone.utc)
    text = str(value).strip()
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def _url(value: str) -> str:
    value = (value or "").strip()
    return value if value.startswith("http") else ""


# --------------------------------------------------------------------------- #
# Ministry schools
# --------------------------------------------------------------------------- #

def parse_sif_workbook(path: str | Path) -> tuple[list[dict], dict]:
    """Rows of the Ministry "School information" workbook → school dicts."""
    import openpyxl

    workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheet = workbook.worksheets[0]
    rows = sheet.iter_rows(values_only=True)
    header = [(_text(cell)) for cell in next(rows)]
    index = {name: position for position, name in enumerate(header)}
    required = {"Board Name", "School Number", "School Name", "Latitude", "Longitude"}
    missing = required - set(index)
    if missing:
        raise ValueError(f"Workbook is missing columns: {', '.join(sorted(missing))}")

    def cell(row, name):
        position = index.get(name)
        return row[position] if position is not None and position < len(row) else None

    schools: list[dict] = []
    extract_dates: list[datetime] = []
    for row in rows:
        number = _text(cell(row, "School Number"))
        name = _text(cell(row, "School Name"))
        if not number or not name or not re.fullmatch(r"\d{3,10}", number):
            continue  # notes / footer rows
        school = {
            "id": number,
            "name": name,
            "board": _text(cell(row, "Board Name")),
            "board_number": _text(cell(row, "Board Number")),
            "board_type": _text(cell(row, "Board Type")),
            "board_website": _url(_text(cell(row, "Board Website"))),
            "kind": _text(cell(row, "School Type")),
            "special_condition": _text(cell(row, "School Special Condition Code")),
            "level": _text(cell(row, "School Level")),
            "language": _text(cell(row, "School Language")),
            "grades": _text(cell(row, "Grade Range")),
            "suite": _text(cell(row, "Building Suite")),
            "po_box": _text(cell(row, "P.O. Box")),
            "street": _text(cell(row, "Street")),
            "municipality": _text(cell(row, "Municipality")),
            "city": _text(cell(row, "City")),
            "province": _text(cell(row, "Province")) or "Ontario",
            "postal_code": _text(cell(row, "Postal Code")).upper().replace(" ", ""),
            "phone": _text(cell(row, "Phone Number")),
            "website": _url(_text(cell(row, "School Website"))),
            "enrolment": _int(cell(row, "Enrolment")),
            "lat": _float(cell(row, "Latitude")),
            "lon": _float(cell(row, "Longitude")),
        }
        for column, key in EQAO_COLUMNS.items():
            school[key] = _percent(cell(row, column))
        stamp = _parse_datetime(cell(row, "Extract Date"))
        if stamp:
            extract_dates.append(stamp)
        schools.append(school)
    workbook.close()
    meta = {"source_updated_at": max(extract_dates) if extract_dates else None}
    return schools, meta


def read_bundled_schools() -> tuple[list[dict], dict]:
    from mls.services import ontario_schools

    with gzip.open(ontario_schools._DATA, "rt", encoding="utf-8") as handle:  # noqa: SLF001
        payload = json.load(handle)
    return list(payload.get("schools") or []), {"source_label": payload.get("source") or ""}


def _upsert_boards(schools: list[dict]) -> dict[str, SchoolBoard]:
    by_name: dict[str, list[dict]] = {}
    for school in schools:
        if school.get("board"):
            by_name.setdefault(school["board"], []).append(school)
    existing = {board.name: board for board in SchoolBoard.objects.all()}
    for name, rows in by_name.items():
        kinds = Counter(row.get("kind") or "" for row in rows)
        languages = Counter(row.get("language") or "" for row in rows if row.get("language"))
        first = rows[0]
        values = {
            "board_number": first.get("board_number") or "",
            "board_type": first.get("board_type") or "",
            "kind": kinds.most_common(1)[0][0] if kinds else "",
            "language": languages.most_common(1)[0][0] if languages else "",
            "website": first.get("board_website") or "",
        }
        board = existing.get(name)
        if board is None:
            existing[name] = SchoolBoard.objects.create(name=name, **values)
            continue
        changed = False
        for field, value in values.items():
            if value and getattr(board, field) != value:
                setattr(board, field, value)
                changed = True
        if changed:
            board.save()
    return existing


SCHOOL_FIELDS = [
    "name", "board", "board_name", "kind", "level", "language", "grade_range", "special_condition",
    "street", "suite", "po_box", "city", "municipality", "province", "postal_code", "phone",
    "website", "enrolment", "latitude", "longitude", "eqao", "dataset", "active",
]


@transaction.atomic
def import_ministry_schools(
    schools: list[dict],
    *,
    source_url: str,
    source_format: str,
    source_version: str,
    source_updated_at: datetime | None = None,
    deactivate_missing: bool = True,
    log: Log = _log,
) -> SchoolDataset:
    now = dj_timezone.now()
    dataset, _ = SchoolDataset.objects.get_or_create(
        key=MINISTRY_DATASET_KEY,
        defaults={"kind": SchoolDataset.KIND_SCHOOLS, "label": "Ontario school information"},
    )
    boards = _upsert_boards(schools)
    existing = {school.ministry_id: school for school in School.objects.all()}
    creates, updates, seen = [], [], set()
    for row in schools:
        ministry_id = str(row.get("id") or "").strip()
        if not ministry_id or ministry_id in seen:
            continue
        seen.add(ministry_id)
        values = {
            "name": row.get("name") or "",
            "board": boards.get(row.get("board") or ""),
            "board_name": row.get("board") or "",
            "kind": row.get("kind") or "",
            "level": row.get("level") or "",
            "language": row.get("language") or "",
            "grade_range": row.get("grades") or "",
            "special_condition": row.get("special_condition") or "",
            "street": row.get("street") or "",
            "suite": row.get("suite") or "",
            "po_box": row.get("po_box") or "",
            "city": row.get("city") or "",
            "municipality": row.get("municipality") or "",
            "province": row.get("province") or "Ontario",
            "postal_code": row.get("postal_code") or "",
            "phone": row.get("phone") or "",
            "website": _url(row.get("website") or ""),
            "enrolment": row.get("enrolment"),
            "latitude": row.get("lat"),
            "longitude": row.get("lon"),
            "eqao": {key: row.get(key) for key in EQAO_COLUMNS.values()},
            "dataset": dataset,
            "active": True,
        }
        school = existing.get(ministry_id)
        if school is None:
            creates.append(School(ministry_id=ministry_id, **values))
        else:
            for field, value in values.items():
                setattr(school, field, value)
            updates.append(school)
    School.objects.bulk_create(creates, batch_size=500)
    School.objects.bulk_update(updates, SCHOOL_FIELDS, batch_size=500)
    deactivated = 0
    if deactivate_missing:
        deactivated = School.objects.filter(active=True).exclude(ministry_id__in=seen).update(active=False)

    # Link catchments that arrived before their schools.
    for catchment in SchoolCatchment.objects.filter(school__isnull=True).exclude(school_ministry_id=""):
        school_id = School.objects.filter(ministry_id=catchment.school_ministry_id).values_list("pk", flat=True).first()
        if school_id:
            SchoolCatchment.objects.filter(pk=catchment.pk).update(school_id=school_id)

    with_coords = sum(1 for row in schools if isinstance(row.get("lat"), (int, float)) and isinstance(row.get("lon"), (int, float)))
    ok = len(seen) >= 1000 and with_coords >= 0.95 * len(seen)
    dataset.kind = SchoolDataset.KIND_SCHOOLS
    dataset.label = "Ontario school information and student demographics"
    dataset.publisher = "Ontario Ministry of Education"
    dataset.source_url = source_url
    dataset.source_format = source_format
    dataset.licence = MINISTRY_LICENCE
    dataset.source_version = source_version
    dataset.source_updated_at = source_updated_at
    dataset.fetched_at = now
    dataset.loaded_at = now
    dataset.record_count = len(seen)
    dataset.linked_count = with_coords
    dataset.last_error = ""
    if dataset.verification_status != SchoolDataset.STATUS_VERIFIED or not ok:
        dataset.verification_status = SchoolDataset.STATUS_AUTOMATED if ok else SchoolDataset.STATUS_UNVERIFIED
    dataset.verification_notes = (
        f"{len(seen)} schools, {with_coords} with coordinates, {len(creates)} new, "
        f"{len(updates)} updated, {deactivated} no longer listed (deactivated)."
    )
    dataset.save()
    log(dataset.verification_notes)
    recompute_coverage()
    school_catalog.invalidate()
    return dataset


# --------------------------------------------------------------------------- #
# Catchments
# --------------------------------------------------------------------------- #

def _source_version(url: str) -> str:
    match = re.search(r"/services/(.+?)/(?:Feature|Map)Server/(\d+)", url or "")
    return f"{match.group(1)} (layer {match.group(2)})" if match else ""


def _school_year(text: str) -> str:
    match = re.search(r"(20\d\d)[-_ ]?(20\d\d)", text or "")
    if match:
        return f"{match.group(1)}-{match.group(2)}"
    match = re.search(r"(20\d\d)[-_ ](\d\d)(?!\d)", text or "")
    if match:
        return f"{match.group(1)}-{match.group(2)}"
    match = re.search(r"(?:^|[^0-9])(20\d\d)(?:[^0-9]|$)", text or "")
    return match.group(1) if match else ""


def _catchment_rows(dataset: SchoolDataset, areas: list[dict], *, school_year: str) -> tuple[list[SchoolCatchment], int]:
    boards = {board.name: board for board in SchoolBoard.objects.all()}
    ministry_ids = {area.get("school_id") for area in areas if area.get("school_id")}
    schools = {school.ministry_id: school for school in School.objects.filter(ministry_id__in=ministry_ids)}
    rows, linked = [], 0
    for area in areas:
        polygons = [
            [[[float(lat), float(lng)] for lat, lng in ring] for ring in polygon]
            for polygon in area.get("polygons") or []
            if polygon and len(polygon[0]) >= 3
        ]
        if not polygons:
            continue
        box = area.get("bbox") or list(bbox([[[(p[0], p[1]) for p in ring] for ring in poly] for poly in polygons]))
        ministry_id = str(area.get("school_id") or "")
        if ministry_id:
            linked += 1
        rows.append(SchoolCatchment(
            dataset=dataset,
            board=boards.get(area.get("board") or ""),
            board_name=area.get("board") or "",
            school=schools.get(ministry_id),
            school_ministry_id=ministry_id,
            name=area.get("name") or "",
            source_name=area.get("board_name") or "",
            level=area.get("level") or "",
            program=area.get("program") or "",
            grades=area.get("grades") or "",
            school_year=school_year,
            polygons=polygons,
            min_lat=box[0], min_lng=box[1], max_lat=box[2], max_lng=box[3],
        ))
    return rows, linked


@transaction.atomic
def replace_catchments(
    *,
    key: str,
    label: str,
    board_name: str,
    areas: list[dict],
    source_url: str,
    source_format: str,
    terms: str = "",
    licence: str = "",
    source_version: str = "",
    source_updated_at: datetime | None = None,
    fetched_at: datetime | None = None,
    school_year: str = "",
    log: Log = _log,
) -> SchoolDataset:
    """Swap one dataset's catchments for ``areas`` (build_areas output)."""
    now = dj_timezone.now()
    board = SchoolBoard.objects.filter(name=board_name).first()
    dataset, _ = SchoolDataset.objects.get_or_create(
        key=key, defaults={"kind": SchoolDataset.KIND_CATCHMENTS, "label": label}
    )
    previous_count = dataset.record_count
    SchoolCatchment.objects.filter(dataset=dataset).delete()
    rows, linked = _catchment_rows(dataset, areas, school_year=school_year)
    SchoolCatchment.objects.bulk_create(rows, batch_size=200)

    dataset.kind = SchoolDataset.KIND_CATCHMENTS
    dataset.label = label
    dataset.publisher = label
    dataset.board = board
    dataset.source_url = source_url
    dataset.source_format = source_format
    dataset.terms = terms
    dataset.licence = licence
    dataset.source_version = source_version
    dataset.source_updated_at = source_updated_at
    dataset.fetched_at = fetched_at or now
    dataset.loaded_at = now
    dataset.record_count = len(rows)
    dataset.linked_count = linked
    dataset.last_error = ""
    dataset.active = True
    share = linked / len(rows) if rows else 0
    kept_verified = (
        dataset.verification_status == SchoolDataset.STATUS_VERIFIED and previous_count == len(rows) and share >= 0.9
    )
    if not kept_verified:
        dataset.verification_status = (
            SchoolDataset.STATUS_AUTOMATED if rows and share >= 0.9 else SchoolDataset.STATUS_UNVERIFIED
        )
    dataset.verification_notes = (
        f"{len(rows)} attendance areas, {linked} linked to a Ministry school ({share:.0%})."
        + ("" if board else f" Board '{board_name}' is not in the Ministry school list.")
    )
    dataset.save()
    log(f"  {key}: {dataset.verification_notes} [{dataset.verification_status}]")
    return dataset


def record_failure(*, key: str, label: str, board_name: str, source_url: str, error: str) -> SchoolDataset:
    """A source that could not be fetched: keep its old catchments, record the error."""
    dataset, _ = SchoolDataset.objects.get_or_create(
        key=key,
        defaults={
            "kind": SchoolDataset.KIND_CATCHMENTS,
            "label": label,
            "source_url": source_url,
            "source_format": "arcgis",
            "board": SchoolBoard.objects.filter(name=board_name).first(),
        },
    )
    dataset.last_error = error[:2000]
    dataset.fetched_at = dj_timezone.now()
    if not dataset.record_count:
        dataset.verification_status = SchoolDataset.STATUS_FAILED
    dataset.save()
    return dataset


def load_catchment_payload(payload: dict, *, only: set[str] | None = None, log: Log = _log) -> list[SchoolDataset]:
    """Build output / bundled file → one dataset per ArcGIS source."""
    from mls.services.school_boundary_sources import SOURCES

    configured = {source.id: source for source in SOURCES}
    by_source: dict[str, list[dict]] = {}
    for area in payload.get("areas") or []:
        by_source.setdefault(area.get("source") or "", []).append(area)
    fetched_at = _parse_datetime(payload.get("generated_at"))
    datasets = []
    for row in payload.get("sources") or []:
        source_id = row.get("id") or ""
        if only and source_id not in only:
            continue
        source = configured.get(source_id)
        url = row.get("url") or (source.url if source else "")
        datasets.append(replace_catchments(
            key=f"catchments:{source_id}",
            label=row.get("label") or (source.label if source else source_id),
            board_name=row.get("board") or (source.board if source else ""),
            areas=by_source.get(source_id, []),
            source_url=url,
            source_format="arcgis",
            terms=row.get("terms") or (source.terms if source else ""),
            source_version=_source_version(url),
            source_updated_at=_parse_datetime(row.get("source_updated")),
            fetched_at=fetched_at,
            school_year=_school_year(url),
            log=log,
        ))
    loaded = {row.get("id") for row in payload.get("sources") or []}
    failures = {row.get("id"): row.get("error") or "" for row in payload.get("failures") or []}
    for source_id, source in configured.items():
        if source_id in loaded or (only and source_id not in only):
            continue
        error = failures.get(source_id) or "Not in the last catchment build (source not fetched)."
        record_failure(
            key=f"catchments:{source_id}", label=source.label, board_name=source.board,
            source_url=source.url, error=error,
        )
        log(f"  ! {source_id}: {error}")
    recompute_coverage()
    school_catalog.invalidate()
    return datasets


# --------------------------------------------------------------------------- #
# Coverage
# --------------------------------------------------------------------------- #

def recompute_coverage() -> None:
    """Set each board's per-level status from the catchments actually loaded."""
    from mls.services.school_boundary_sources import HWDSB_SOURCES

    restricted = {source.board for source in HWDSB_SOURCES}
    with_catchments = set(
        SchoolCatchment.objects.filter(active=True, dataset__active=True)
        .values_list("board_name", "level")
        .distinct()
    )
    levels = set(School.objects.filter(active=True).values_list("board_name", "level").distinct())
    for board in SchoolBoard.objects.filter(coverage_locked=False):
        notes = []
        statuses = {}
        for level in school_catalog.LEVELS:
            if (board.name, level) in with_catchments:
                status = school_catalog.AVAILABLE
            elif (board.name, level) not in levels:
                status = school_catalog.NOT_APPLICABLE
            elif board.name in restricted:
                status = school_catalog.RESTRICTED
            else:
                status = school_catalog.UNAVAILABLE
            statuses[level] = status
            if status in {school_catalog.UNAVAILABLE, school_catalog.RESTRICTED}:
                note = school_catalog.board_note(board.name, level)
                if note and note not in notes:
                    notes.append(note)
        note = " ".join(notes)
        if (board.elementary_coverage, board.secondary_coverage, board.coverage_note) != (
            statuses[school_catalog.ELEMENTARY], statuses[school_catalog.SECONDARY], note
        ):
            board.elementary_coverage = statuses[school_catalog.ELEMENTARY]
            board.secondary_coverage = statuses[school_catalog.SECONDARY]
            board.coverage_note = note
            board.save(update_fields=["elementary_coverage", "secondary_coverage", "coverage_note", "updated_at"])
    school_catalog.invalidate()


# --------------------------------------------------------------------------- #
# Board territories
# --------------------------------------------------------------------------- #

_BOARD_ABBREVIATIONS = [
    (r"\bcdsb\b", "catholic district school board"),
    (r"\bdsb\b", "district school board"),
    (r"\bcsb\b", "catholic school board"),
    (r"\bcsdc\b", "conseil scolaire de district catholique"),
    (r"\bcsc\b", "conseil scolaire catholique"),
    (r"\bcs\b", "conseil scolaire"),
    (r"\bcepeo\b", "conseil des ecoles publiques de l est de l ontario"),
    (r"\bcecce\b", "conseil des ecoles catholiques du centre est"),
    (r"\bdsb of\b", "district school board of"),
]


def board_key(name: str) -> str:
    import unicodedata

    text = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    text = text.replace("&", " and ").replace("'", " ")
    text = re.sub(r"[^a-z0-9]+", " ", text)
    for pattern, replacement in _BOARD_ABBREVIATIONS:
        text = re.sub(pattern, replacement, text)
    text = re.sub(r"\b(the|de|du|des|of|l|la|le)\b", " ", text)
    return " ".join(text.split())


def match_board(name: str, number: str, boards: list[SchoolBoard]) -> SchoolBoard | None:
    digits = re.sub(r"\D", "", number or "")
    if digits:
        for board in boards:
            if re.sub(r"\D", "", board.board_number) == digits:
                return board
    key = board_key(name)
    if not key:
        return None
    for board in boards:
        if board_key(board.name) == key:
            return board
    tokens = set(key.split())
    best, best_score = None, 0.0
    for board in boards:
        other = set(board_key(board.name).split())
        if not other:
            continue
        score = len(tokens & other) / max(len(tokens), len(other))
        if score > best_score:
            best, best_score = board, score
    return best if best_score >= 0.8 else None


NAME_FIELD_GUESSES = ("BOARD_NAME", "BOARDNAME", "DSB_NAME", "DSB_NAME_E", "ENGLISH_NA", "NAME_EN", "ENGNAME", "NAME", "BOARD")
NUMBER_FIELD_GUESSES = ("BOARD_NUM", "BOARD_NO", "BOARD_ID", "BOARDNUMBE", "DSB_NUMBER", "DSB_NO", "DSB_ID", "BSID", "BOARD_NUMB")


def _guess_field(fields: list[str], wanted: str, guesses: tuple[str, ...]) -> str:
    if wanted:
        return wanted
    upper = {field.upper(): field for field in fields}
    for guess in guesses:
        if guess in upper:
            return upper[guess]
    return ""


def _simplify_territory(polygons: list) -> list:
    out = []
    for polygon in polygons:
        rings = [round_ring(simplify_ring(ring, TERRITORY_TOLERANCE), 5) for ring in polygon]
        rings = [ring for ring in rings if len(ring) >= 3]
        if rings:
            out.append([[list(point) for point in ring] for ring in rings])
    return out


@transaction.atomic
def import_board_territories(
    zip_path: str | Path,
    *,
    key: str = "",
    label: str = "School board boundaries",
    publisher: str = "",
    source_url: str = "",
    licence: str = "",
    source_updated_at: datetime | None = None,
    name_field: str = "",
    number_field: str = "",
    dry_run: bool = False,
    log: Log = _log,
) -> dict:
    """Board boundary shapefile ZIP → ``SchoolBoard.territory`` (one multipolygon per board)."""
    from mls.services.geo_import import read_shapefile_zip

    zip_path = Path(zip_path)
    layers = read_shapefile_zip(zip_path)
    boards = list(SchoolBoard.objects.all())
    if not boards:
        raise ValueError("No school boards in the database yet; run import_ontario_schools first.")
    merged: dict[int, list] = {}
    unmatched: list[str] = []
    feature_total = 0
    for layer in layers:
        name_col = _guess_field(layer["fields"], name_field, NAME_FIELD_GUESSES)
        number_col = _guess_field(layer["fields"], number_field, NUMBER_FIELD_GUESSES)
        log(
            f"  layer {layer['layer']}: {len(layer['features'])} polygons, projection {layer['projection']}, "
            f"name field '{name_col or '-'}', number field '{number_col or '-'}'"
        )
        if not name_col and not number_col:
            raise ValueError(
                f"Layer {layer['layer']}: cannot find the board name field among {layer['fields']}; "
                "pass --name-field."
            )
        for feature in layer["features"]:
            feature_total += 1
            attributes = feature["attributes"]
            name = _text(attributes.get(name_col)) if name_col else ""
            number = _text(attributes.get(number_col)) if number_col else ""
            board = match_board(name, number, boards)
            if board is None:
                unmatched.append(name or number or "(blank)")
                continue
            merged.setdefault(board.pk, []).extend(feature["polygons"])

    now = dj_timezone.now()
    summary = {
        "layers": [layer["layer"] for layer in layers],
        "features": feature_total,
        "boards_matched": len(merged),
        "unmatched": sorted(set(unmatched)),
    }
    if dry_run:
        transaction.set_rollback(True)
        return summary

    dataset, _ = SchoolDataset.objects.get_or_create(
        key=key or f"board-boundaries:{zip_path.stem}",
        defaults={"kind": SchoolDataset.KIND_BOARD_BOUNDARIES, "label": label},
    )
    dataset.kind = SchoolDataset.KIND_BOARD_BOUNDARIES
    dataset.label = label
    dataset.publisher = publisher
    dataset.source_url = source_url
    dataset.source_format = "shp"
    dataset.licence = licence
    dataset.source_version = zip_path.name
    dataset.source_updated_at = source_updated_at
    dataset.fetched_at = now
    dataset.loaded_at = now
    dataset.record_count = feature_total
    dataset.linked_count = len(merged)
    dataset.last_error = ""
    dataset.verification_status = (
        SchoolDataset.STATUS_AUTOMATED if merged and not unmatched else SchoolDataset.STATUS_UNVERIFIED
    )
    dataset.verification_notes = (
        f"{feature_total} polygons in {len(layers)} layer(s); {len(merged)} boards matched"
        + (f"; unmatched: {', '.join(summary['unmatched'][:20])}" if unmatched else "")
    )
    dataset.save()

    by_pk = {board.pk: board for board in boards}
    for board_pk, polygons in merged.items():
        board = by_pk[board_pk]
        territory = _simplify_territory(polygons)
        if not territory:
            continue
        min_lat, min_lng, max_lat, max_lng = bbox([[[tuple(p) for p in ring] for ring in poly] for poly in territory])
        board.territory = territory
        board.territory_dataset = dataset
        board.min_lat, board.min_lng, board.max_lat, board.max_lng = min_lat, min_lng, max_lat, max_lng
        board.save(update_fields=["territory", "territory_dataset", "min_lat", "min_lng", "max_lat", "max_lng", "updated_at"])
    log(dataset.verification_notes)
    school_catalog.invalidate()
    summary["dataset"] = dataset.key
    return summary
