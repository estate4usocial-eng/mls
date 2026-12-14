"""Public school-board catchment layers used by ``build_school_boundaries``.

Every entry is a public ArcGIS REST layer that answers without a key. Board
names must match the Ministry school file exactly (``ontario_schools``).
Layer URLs move when boards publish a new school year; when a source fails,
find the new layer from the board's school-locator page and update it here.
"""

from __future__ import annotations

import re

from mls.services.school_boundary_build import BoundarySource, IdJoin

ELEMENTARY = "Elementary"
SECONDARY = "Secondary"


def _text(attrs: dict, key: str) -> str:
    value = attrs.get(key)
    return str(value).strip() if value is not None else ""


def _panel_level(key: str):
    def level(attrs: dict) -> str:
        panel = _text(attrs, key).lower()
        if panel.startswith("elem"):
            return ELEMENTARY
        if panel.startswith("sec"):
            return SECONDARY
        return ""

    return level


def _grade_level(key: str):
    """Grade codes like '0.1' (JK), '0.5' (SK), '01'…'12'."""

    def level(attrs: dict) -> str:
        try:
            grade = float(_text(attrs, key))
        except ValueError:
            return ""
        return SECONDARY if grade >= 9 else ELEMENTARY

    return level


PROGRAM_NAMES = {
    "rt": "",
    "regular": "",
    "regular track": "",
    "english": "",
    "fi": "French Immersion",
    "french immersion": "French Immersion",
    "ef": "Extended French",
    "exf": "Extended French",
    "extended french": "Extended French",
    "ap": "Advanced Placement",
    "advanced placement": "Advanced Placement",
}


def _program(key: str):
    def program(attrs: dict) -> str:
        raw = _text(attrs, key)
        return PROGRAM_NAMES.get(raw.lower(), raw)

    return program


# --------------------------------------------------------------------------- #
# Halton
# --------------------------------------------------------------------------- #

HDSB_LAYER = (
    "https://services5.arcgis.com/e0gAxpJEEEPzcOG4/arcgis/rest/services/"
    "StudyAreasFullLayers_20260421/FeatureServer/0"
)
HDSB_SCHOOLS = "https://services5.arcgis.com/e0gAxpJEEEPzcOG4/arcgis/rest/services/HDSB_Schools/FeatureServer/0"

HCDSB_LAYER = "https://services1.arcgis.com/Z2ZyXpStrYRDJ1cf/arcgis/rest/services/All_Boundaries/FeatureServer/0"
HCDSB_YEAR = "2026-2027"

# --------------------------------------------------------------------------- #
# Dufferin-Peel Catholic
# --------------------------------------------------------------------------- #

DPCDSB_ORG = "https://services5.arcgis.com/OTdNpvC9YulsqUyQ/arcgis/rest/services"
DPCDSB_POINTS = IdJoin(
    url=f"{DPCDSB_ORG}/SchoolXYPointsPortables/FeatureServer/0",
    area_field="Code",
    point_field="School_C_1",
    ministry_field="BSID_1",
)


# --------------------------------------------------------------------------- #
# Toronto Catholic (elementary only; secondary schools have no fixed areas)
# --------------------------------------------------------------------------- #

TCDSB_LAYER = "https://services3.arcgis.com/i9SIJZvRhal6cvaG/arcgis/rest/services/FAB2023/FeatureServer/0"

# --------------------------------------------------------------------------- #
# Conseil scolaire Viamonde (French public; whole territory)
# --------------------------------------------------------------------------- #

VIAMONDE_LAYER = (
    "https://services.arcgis.com/8F7s01AIA0Z6ZtLN/arcgis/rest/services/zdf_ecole_july2023/FeatureServer/1"
)


def _viamonde_level(attrs: dict) -> str:
    palier = _text(attrs, "Palier").upper()
    if palier.startswith("É") or palier.startswith("E"):
        return ELEMENTARY
    if palier.startswith("S"):
        return SECONDARY
    return ""


# --------------------------------------------------------------------------- #
# Waterloo Region public
# --------------------------------------------------------------------------- #

WRDSB_ORG = "https://services1.arcgis.com/xKY66Gy3crN5ZX2F/arcgis/rest/services"

# --------------------------------------------------------------------------- #
# Ottawa Catholic
# --------------------------------------------------------------------------- #

OCSB_LAYER = "https://services3.arcgis.com/lSzSjpgX3twwfvFB/arcgis/rest/services/OCSB_Boundaries/FeatureServer/0"

# --------------------------------------------------------------------------- #
# Niagara (public + Catholic). Watson & Associates hosts the board planning maps.
# --------------------------------------------------------------------------- #

WATSON_ORG = "https://services9.arcgis.com/f8lLPHShq1QkdT5J/arcgis/rest/services"
DSBN_ELEMENTARY = "https://services3.arcgis.com/AjoSajwQwuOZWdW2/arcgis/rest/services/NSTSDev/FeatureServer/103"

# --------------------------------------------------------------------------- #
# York Region public: one layer, PANEL/PROGRAM split; 215 placeholder rows have
# a null PANEL.
# --------------------------------------------------------------------------- #

YRDSB_LAYER = (
    "https://services.arcgis.com/RFHWU0rfXmpzrbn0/arcgis/rest/services/FullLayers_ForOnline/FeatureServer/33"
)


def _yrdsb_program(attrs: dict) -> str:
    if "holding" in _text(attrs, "PANEL").lower():
        return "Holding area"
    return _program("PROGRAM")(attrs)


# --------------------------------------------------------------------------- #
# York Catholic: own server, which refuses connections from outside Canada.
# Build from a Canadian network (e.g. the production server) to include it.
# --------------------------------------------------------------------------- #

YCDSB_BASE = "https://locator.ycdsb.ca/appserver/rest/services/SchoolLocator/School_Locator_Map_2027/MapServer"

# --------------------------------------------------------------------------- #
# Simcoe County public (board planning account) and Simcoe Muskoka Catholic.
# --------------------------------------------------------------------------- #

SCDSB_ORG = "https://services.arcgis.com/gV678DkT4msvdr0P/arcgis/rest/services"
SMCDSB_SERVICE = (
    "https://services9.arcgis.com/f8lLPHShq1QkdT5J/arcgis/rest/services/Simcoe_Muskoka_Secondary_Boundary_WFL1/FeatureServer"
)


# --------------------------------------------------------------------------- #
# Hamilton-Wentworth public — NOT ENABLED. HWDSB's portal states its data may
# not be reproduced, redistributed or used commercially without written
# permission and a Data Use Agreement (planning@hwdsb.on.ca). Once that is in
# place, add HWDSB_SOURCES to SOURCES below.
# --------------------------------------------------------------------------- #

HWDSB_ORG = "https://services3.arcgis.com/xa1UBgwOXoenQ2Ob/arcgis/rest/services"


def _strip_notes(name: str) -> str:
    """'Empire P.S. (Temporary Attendance Area for ELZ)' → 'Empire P.S.'"""
    return re.sub(r"\s*\(.*$", "", name).strip()


_HOLDING = re.compile(r"^holding area at\s+", re.IGNORECASE)


def _scdsb_name(name: str) -> str:
    """'Holding Area at EMMA KING ES - Stonemanor Phase 2' → 'EMMA KING ES'."""
    if _HOLDING.match(name):
        return re.sub(r"\s+-\s+.*$", "", _HOLDING.sub("", name)).strip()
    return name


def _scdsb_program(attrs: dict) -> str:
    return "Holding area" if _HOLDING.match(_text(attrs, "SCHOOL_NAM")) else ""


def _not_development_area(attrs: dict) -> bool:
    kind = (_text(attrs, "BoundaryTy") or _text(attrs, "BdyType")).lower()
    return "development" not in kind


def _ncdsb_program(attrs: dict) -> str:
    # "Dual Track" schools still draw the regular (English) catchment.
    raw = _text(attrs, "Program").lower()
    return "French Immersion" if "immersion" in raw else ""


HWDSB_SOURCES: list[BoundarySource] = [
    BoundarySource(
        id="hwdsb-elem",
        label="Hamilton-Wentworth District School Board",
        board="Hamilton-Wentworth DSB",
        url=f"{HWDSB_ORG}/2025_2026_School_Locations_and_Boundaries_WFL1/FeatureServer/0",
        level=ELEMENTARY,
        name_fields=("SchoolName",),
        grades_field="Grades",
        terms="Requires HWDSB written permission and a Data Use Agreement.",
    ),
    BoundarySource(
        id="hwdsb-middle",
        label="Hamilton-Wentworth District School Board",
        board="Hamilton-Wentworth DSB",
        url=f"{HWDSB_ORG}/2025_Middle_School_Boundaries/FeatureServer/0",
        level=ELEMENTARY,
        name_fields=("SchoolName",),
        grades_field="Grades",
        terms="Requires HWDSB written permission and a Data Use Agreement.",
    ),
    BoundarySource(
        id="hwdsb-sec",
        label="Hamilton-Wentworth District School Board",
        board="Hamilton-Wentworth DSB",
        url=f"{HWDSB_ORG}/2025_HWDSB_Secondary_Boundaries/FeatureServer/0",
        level=SECONDARY,
        name_fields=("SchoolName",),
        terms="Requires HWDSB written permission and a Data Use Agreement.",
    ),
    BoundarySource(
        id="hwdsb-fi-elem",
        label="Hamilton-Wentworth District School Board",
        board="Hamilton-Wentworth DSB",
        url=f"{HWDSB_ORG}/2025_HWDSB_FI_Elementary_Boundaries_Grades1to4/FeatureServer/0",
        level=ELEMENTARY,
        name_fields=("SchoolName",),
        program="French Immersion",
        grades_field="Grades",
        terms="Requires HWDSB written permission and a Data Use Agreement.",
    ),
    BoundarySource(
        id="hwdsb-fi-sec",
        label="Hamilton-Wentworth District School Board",
        board="Hamilton-Wentworth DSB",
        url=f"{HWDSB_ORG}/2025_HWDSB_French_Immersion_Secondary_Boundaries/FeatureServer/0",
        level=SECONDARY,
        name_fields=("SchoolName",),
        program="French Immersion",
        grades_field="Grades",
        terms="Requires HWDSB written permission and a Data Use Agreement.",
    ),
]


SOURCES: list[BoundarySource] = [
    BoundarySource(
        id="tcdsb",
        label="Toronto Catholic District School Board",
        board="Toronto CDSB",
        url=TCDSB_LAYER,
        where="Status='Active'",
        level=ELEMENTARY,
        name_fields=("School", "FDELK_Name"),
        clean_name=lambda name: name.replace("Fixed Attendance Boundary", "").strip(),
        terms="Public layer from a TCDSB planning account; no licence stated.",
    ),
    BoundarySource(
        id="viamonde",
        label="Conseil scolaire Viamonde",
        board="CS Viamonde",
        url=VIAMONDE_LAYER,
        level_fn=_viamonde_level,
        name_fields=("Nom", "École"),
    ),
    BoundarySource(
        id="hdsb",
        label="Halton District School Board",
        board="Halton DSB",
        url=HDSB_LAYER,
        level_fn=_grade_level("Grade"),
        name_fields=("Name",),
        id_join=IdJoin(HDSB_SCHOOLS, area_field="School", point_field="SchoolCode", ministry_field="BSIDNumber"),
        program_fn=_program("Program"),
        grades_field="Grades",
        terms="Public layer; item description says it is intended for HDSB staff.",
    ),
    BoundarySource(
        id="hcdsb",
        label="Halton Catholic District School Board",
        board="Halton CDSB",
        url=HCDSB_LAYER,
        where=f"YEAR='{HCDSB_YEAR}'",
        level_fn=_panel_level("Panel"),
        name_fields=("SCH_NAM", "NAME_SHORT"),
        program_fn=_program("Program"),
        grades_field="GRADES1",
    ),
    BoundarySource(
        id="dpcdsb",
        label="Dufferin-Peel Catholic District School Board",
        board="Dufferin-Peel CDSB",
        url=f"{DPCDSB_ORG}/School_Locator_Boundaries_2023_2024_NEW/FeatureServer/0",
        level_fn=_panel_level("Panel"),
        name_fields=("School_Nam", "SADesc"),
        id_join=DPCDSB_POINTS,
    ),
    BoundarySource(
        id="dpcdsb-ef",
        label="Dufferin-Peel Catholic District School Board",
        board="Dufferin-Peel CDSB",
        url=f"{DPCDSB_ORG}/French_Boundary_2023_2024_final/FeatureServer/0",
        level_fn=_panel_level("Panel"),
        name_fields=("SADesc", "School_Nam"),
        id_join=DPCDSB_POINTS,
        program="Extended French",
        grades_field="Grades",
    ),
    BoundarySource(
        id="wrdsb-elem",
        label="Waterloo Region District School Board",
        board="Waterloo Region DSB",
        url=f"{WRDSB_ORG}/Boundaries_Elementary_2026/FeatureServer/0",
        level=ELEMENTARY,
        name_fields=("NAME",),
        grades_field="BdyGr",
        keep=_not_development_area,
        clean_name=_strip_notes,
    ),
    BoundarySource(
        id="wrdsb-sec",
        label="Waterloo Region District School Board",
        board="Waterloo Region DSB",
        url=f"{WRDSB_ORG}/Boundaries_Secondary_2026/FeatureServer/0",
        level=SECONDARY,
        name_fields=("NAME",),
        grades_field="BdyGr",
        keep=_not_development_area,
        clean_name=_strip_notes,
    ),
    BoundarySource(
        id="ocsb",
        label="Ottawa Catholic School Board",
        board="Ottawa CSB",
        url=OCSB_LAYER,
        level_fn=_panel_level("CATEGORY"),
        name_fields=("NAME", "B_NAME"),
    ),
    BoundarySource(
        id="dsbn-elem",
        label="District School Board of Niagara",
        board="DSB Niagara",
        url=DSBN_ELEMENTARY,
        level=ELEMENTARY,
        name_fields=("BND_SCH",),
        grades_field="BND_GR",
    ),
    BoundarySource(
        id="dsbn-sec",
        label="District School Board of Niagara",
        board="DSB Niagara",
        url=f"{WATSON_ORG}/DSBN_Sec_Boundaries/FeatureServer/0",
        level=SECONDARY,
        name_fields=("BND_SCH",),
        grades_field="BND_GR",
    ),
    BoundarySource(
        id="ncdsb-elem",
        label="Niagara Catholic District School Board",
        board="Niagara CDSB",
        url=f"{WATSON_ORG}/NCDSB_Elem_Boundaries/FeatureServer/0",
        level=ELEMENTARY,
        name_fields=("FullName", "Descriptio"),
        program_fn=_ncdsb_program,
        grades_field="Grade",
    ),
    BoundarySource(
        id="ncdsb-sec",
        label="Niagara Catholic District School Board",
        board="Niagara CDSB",
        url=f"{WATSON_ORG}/NCDSB_SEC_Boundaries/FeatureServer/0",
        level=SECONDARY,
        name_fields=("Full_Name",),
        grades_field="Grades",
    ),
    BoundarySource(
        id="ncdsb-fi",
        label="Niagara Catholic District School Board",
        board="Niagara CDSB",
        url=f"{WATSON_ORG}/NCDSB_Elem_FI_2022_WFL1/FeatureServer/0",
        level=ELEMENTARY,
        name_fields=("Full_Name",),
        program="French Immersion",
    ),
    BoundarySource(
        id="yrdsb",
        label="York Region District School Board",
        board="York Region DSB",
        url=YRDSB_LAYER,
        where="PANEL IS NOT NULL",
        level_fn=_panel_level("PANEL"),
        name_fields=("SCHOOLNAME",),
        program_fn=_yrdsb_program,
        grades_field="GRADES_OFF",
    ),
    BoundarySource(
        id="ycdsb-elem",
        label="York Catholic District School Board",
        board="York CDSB",
        url=f"{YCDSB_BASE}/1",
        level=ELEMENTARY,
        name_fields=("ARCGISADMIN.Schools.SCHNAME", "SCHNAME"),
        id_fields=("ARCGISADMIN.Schools.MIDENT", "MIDENT"),
    ),
    BoundarySource(
        id="ycdsb-sec",
        label="York Catholic District School Board",
        board="York CDSB",
        url=f"{YCDSB_BASE}/5",
        level=SECONDARY,
        name_fields=("ARCGISADMIN.Schools.SCHNAME", "SCHNAME"),
        id_fields=("ARCGISADMIN.Schools.MIDENT", "MIDENT"),
    ),
    BoundarySource(
        id="scdsb-elem",
        label="Simcoe County District School Board",
        board="Simcoe County DSB",
        url=f"{SCDSB_ORG}/2025_2026_Elementary_Attendance_Areas/FeatureServer/0",
        level=ELEMENTARY,
        name_fields=("SCHOOL_NAM",),
        clean_name=_scdsb_name,
        program_fn=_scdsb_program,
    ),
    BoundarySource(
        id="scdsb-sec",
        label="Simcoe County District School Board",
        board="Simcoe County DSB",
        url=f"{SCDSB_ORG}/2025_2026_Secondary_Attendance_Areas/FeatureServer/0",
        level=SECONDARY,
        name_fields=("SCHOOL_NAM",),
        clean_name=_scdsb_name,
        program_fn=_scdsb_program,
    ),
    BoundarySource(
        id="smcdsb-elem",
        label="Simcoe Muskoka Catholic District School Board",
        board="Simcoe Muskoka CDSB",
        url=f"{SMCDSB_SERVICE}/3",
        level=ELEMENTARY,
        name_fields=("Full_Name",),
        grades_field="Grades",
    ),
    BoundarySource(
        id="smcdsb-sec",
        label="Simcoe Muskoka Catholic District School Board",
        board="Simcoe Muskoka CDSB",
        url=f"{SMCDSB_SERVICE}/2",
        level=SECONDARY,
        name_fields=("Full_Name",),
        grades_field="Grades",
    ),
]
