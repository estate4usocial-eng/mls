"""Import the Statistics Canada 2021 Census Profile for forward sortation areas.

Source: Statistics Canada, 2021 Census of Population, Census Profile by FSA
(dataflow ``STC_CP,DF_FSA`` on the StatCan SDMX API), Statistics Canada Open
Licence. The census runs every five years, so this is a one-time load per
release; ``python manage.py import_census_fsa`` writes one ``CensusFSA`` row
per FSA in the shape the property page's Community tab reads.

Characteristic ids below are the 2021 Census Profile's own codes (each one
named next to it). Percentages are computed from the profile's counts and
the matching "Total - ..." row, never estimated.
"""

from __future__ import annotations

import csv
import io
import logging
import time
import xml.etree.ElementTree as ET
from typing import Any, Callable, Iterable

import requests

logger = logging.getLogger(__name__)

API = "https://api.statcan.gc.ca/census-recensement/profile/sdmx/rest"
DATAFLOW = "STC_CP,DF_FSA"
GEO_PREFIX = "2021A0011"
SOURCE = "Source: Statistics Canada, 2021 Census of Population (Census Profile by FSA)."
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; HomeAtlas/1.0; +https://homeatlas.ca)"}
ONTARIO_LETTERS = "KLMNP"
BATCH = 20

NS = {
    "structure": "http://www.sdmx.org/resources/sdmxml/schemas/v2_1/structure",
    "common": "http://www.sdmx.org/resources/sdmxml/schemas/v2_1/common",
}

# --- characteristic ids (2021 Census Profile, FSA) ---------------------------
POPULATION = 1  # Population, 2021
MEDIAN_AGE = 40  # Median age of the population
AVG_HOUSEHOLD_SIZE = 56  # Average household size
AVG_HOUSEHOLD_INCOME = 238  # Average total income of household in 2020 ($)
AVG_DWELLING_VALUE = 1475  # Average value of dwellings ($)

# (numerator ids, denominator id): share in percent
SHARES = {
    "rentersPct": ((1402,), 1400),  # Renter / Total - Private households by tenure
    "immigrantsPct": ((1515,), 1513),  # Immigrants / Total - Immigrant status
    "condosPct": ((1405,), 1404),  # Condominium / Total - by condominium status
    # Married + common-law couples with children, and one-parent families /
    # Total number of census families in private households.
    "householdsWithChildrenPct": ((81, 84, 86), 78),
    "notInLabourForcePct": ((2227,), 2223),  # Not in the labour force / Pop. 15+
}

# (label, ids summed) per band; the share is of the block's total row.
DISTRIBUTIONS: dict[str, tuple[int, list[tuple[str, tuple[int, ...]]]]] = {
    "incomeDistribution": (
        246,  # Total - Household total income groups in 2020
        [
            ("Under $25K", (247, 248, 249, 250, 251)),
            ("$25-50K", (252, 253, 254, 255, 256)),
            ("$50-80K", (257, 258, 259)),
            ("$80-100K", (260, 261)),
            ("$100-150K", (263, 264)),
            ("$150-200K", (265,)),
            ("$200K+", (266,)),
        ],
    ),
    "ageDistribution": (
        8,  # Total - Age groups of the population
        [
            ("0-14", (9,)),
            ("15-24", (14, 15)),
            ("25-44", (16, 17, 18, 19)),
            ("45-64", (20, 21, 22, 23)),
            ("65+", (24,)),
        ],
    ),
    "educationDistribution": (
        1998,  # Total - Highest certificate, diploma or degree, aged 15+
        [
            ("No certificate", (1999,)),
            ("High school", (2000,)),
            ("College / trades", (2002,)),  # Postsecondary below bachelor level
            ("Bachelor's or higher", (2008,)),
        ],
    ),
    "constructionDistribution": (
        1426,  # Total - Occupied private dwellings by period of construction
        [
            ("1960 or before", (1427,)),
            ("1961-1980", (1428,)),
            ("1981-2000", (1429, 1430)),
            ("2001-2010", (1431, 1432)),
            ("2011-2021", (1433, 1434)),
        ],
    ),
    "occupationDistribution": (
        2248,  # All occupations (NOC 2021 broad categories)
        [
            ("Management", (2249,)),
            ("Business & finance", (2250,)),
            ("Sciences", (2251,)),
            ("Health", (2252,)),
            ("Education, law & government", (2253,)),
            ("Arts & recreation", (2254,)),
            ("Sales & service", (2255,)),
            ("Trades & transport", (2256,)),
            ("Manufacturing & resources", (2257, 2258)),
        ],
    ),
}

# Visible minority for the population in private households (1669 = total).
VISIBLE_MINORITY_TOTAL = 1669
VISIBLE_MINORITY_GROUPS = {
    1671: "South Asian",
    1672: "Chinese",
    1673: "Black",
    1674: "Filipino",
    1675: "Arab",
    1676: "Latin American",
    1677: "Southeast Asian",
    1678: "West Asian",
    1679: "Korean",
    1680: "Japanese",
    1681: "Other visible minority",
    1682: "Multiple visible minorities",
    1683: "Not a visible minority",
}

# Language spoken most often at home (721 = total). English and French, then
# the largest non-official languages (leaves under 726, read from the
# characteristic code list so no language is missed).
LANGUAGE_TOTAL = 721
ENGLISH, FRENCH = 724, 725
NON_OFFICIAL_ROOT = 726
LANGUAGE_LABELS = {
    "Yue (Cantonese)": "Cantonese",
    "Punjabi (Panjabi)": "Punjabi",
    "Tagalog (Pilipino, Filipino)": "Tagalog",
    "Iranian Persian": "Persian",
}
TOP_GROUPS = 6


class CensusImportError(RuntimeError):
    pass


def _get(url: str, *, accept: str | None = None, timeout: float = 90, attempts: int = 4) -> requests.Response:
    headers = dict(HEADERS)
    if accept:
        headers["Accept"] = accept
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            response = requests.get(url, headers=headers, timeout=timeout)
            if response.status_code == 404:
                return response
            response.raise_for_status()
            return response
        except requests.RequestException as exc:
            last = exc
            time.sleep(2 * (attempt + 1))
    raise CensusImportError(f"StatCan request failed: {last}")


def _codelist(name: str) -> ET.Element:
    response = _get(f"{API}/codelist/STC_CP/{name}")
    if response.status_code != 200:
        raise CensusImportError(f"Code list {name} not found.")
    return ET.fromstring(response.content)


def fsa_codes(letters: str = ONTARIO_LETTERS) -> list[str]:
    root = _codelist("CL_GEO_FSA")
    codes = []
    for code in root.iter(f"{{{NS['structure']}}}Code"):
        code_id = code.get("id", "")
        if code_id.startswith(GEO_PREFIX) and len(code_id) == len(GEO_PREFIX) + 3:
            fsa = code_id[-3:]
            if fsa[0] in letters:
                codes.append(fsa)
    return sorted(set(codes))


def language_leaves() -> dict[int, str]:
    """Leaf languages under 'Non-official languages' (single responses)."""
    root = _codelist("CL_CHARACTERISTIC")
    names: dict[str, str] = {}
    parents: dict[str, str | None] = {}
    for code in root.iter(f"{{{NS['structure']}}}Code"):
        code_id = code.get("id", "")
        name = next(
            (n.text or "" for n in code.findall("common:Name", NS) if n.get("{http://www.w3.org/XML/1998/namespace}lang") == "en"),
            "",
        )
        ref = code.find("structure:Parent/Ref", NS)
        names[code_id] = name.strip()
        parents[code_id] = ref.get("id") if ref is not None else None
    children: dict[str, list[str]] = {}
    for code_id, parent in parents.items():
        if parent:
            children.setdefault(parent, []).append(code_id)
    leaves: dict[int, str] = {}
    stack = [str(NON_OFFICIAL_ROOT)]
    while stack:
        node = stack.pop()
        for child in children.get(node, []):
            if child in children:
                stack.append(child)
            else:
                leaves[int(child)] = LANGUAGE_LABELS.get(names[child], names[child])
    if not leaves:
        raise CensusImportError("No language codes found under non-official languages.")
    return leaves


def needed_ids(languages: Iterable[int]) -> list[int]:
    ids = {POPULATION, MEDIAN_AGE, AVG_HOUSEHOLD_SIZE, AVG_HOUSEHOLD_INCOME, AVG_DWELLING_VALUE}
    for numerators, denominator in SHARES.values():
        ids.update(numerators)
        ids.add(denominator)
    for total, bands in DISTRIBUTIONS.values():
        ids.add(total)
        for _label, band_ids in bands:
            ids.update(band_ids)
    ids.add(VISIBLE_MINORITY_TOTAL)
    ids.update(VISIBLE_MINORITY_GROUPS)
    ids.update({LANGUAGE_TOTAL, ENGLISH, FRENCH})
    ids.update(languages)
    return sorted(ids)


def fetch_values(fsas: list[str], ids: list[int]) -> dict[str, dict[int, float]]:
    """{fsa: {characteristic id: count}} for total gender, counts statistic."""
    areas = "+".join(f"{GEO_PREFIX}{fsa}" for fsa in fsas)
    chars = "+".join(str(i) for i in ids)
    url = f"{API}/data/{DATAFLOW}/A5.{areas}.1.{chars}.1"
    response = _get(url, accept="application/vnd.sdmx.data+csv;version=1.0.0")
    values: dict[str, dict[int, float]] = {fsa: {} for fsa in fsas}
    if response.status_code == 404:  # NoRecordsFound
        return values
    for row in csv.DictReader(io.StringIO(response.content.decode("utf-8-sig", errors="replace"))):
        raw = (row.get("OBS_VALUE") or "").strip()
        if not raw:
            continue  # suppressed for confidentiality
        try:
            value = float(raw)
        except ValueError:
            continue
        values.setdefault(row["REF_AREA"][-3:], {})[int(row["CHARACTERISTIC"])] = value
    return values


def _pct(part: float, whole: float | None) -> float | None:
    if not whole:
        return None
    return round(part / whole * 100, 1)


def _money(value: float | None) -> str | None:
    return f"${round(value):,}" if value else None


def _pct_text(value: float | None) -> str | None:
    return f"{value:.1f}%" if value is not None else None


def _bands(values: dict[int, float], total_id: int, bands: list[tuple[str, tuple[int, ...]]]) -> list[dict[str, Any]]:
    total = values.get(total_id)
    if not total:
        return []
    rows = []
    for label, ids in bands:
        if not any(i in values for i in ids):
            return []  # a suppressed band would make the others misleading
        rows.append({"range": label, "value": _pct(sum(values.get(i, 0) for i in ids), total)})
    return rows


def _top(values: dict[int, float], total_id: int, groups: dict[int, str], fixed: dict[int, str] | None = None) -> list[dict[str, Any]]:
    """Fixed rows first, then the largest groups, then everything else as Other."""
    total = values.get(total_id)
    if not total:
        return []
    fixed = fixed or {}
    rows = [{"range": label, "value": _pct(values.get(i, 0), total)} for i, label in fixed.items() if values.get(i)]
    ranked = sorted(((values[i], label) for i, label in groups.items() if values.get(i)), reverse=True)
    rows += [{"range": label, "value": _pct(count, total)} for count, label in ranked[:TOP_GROUPS]]
    shown = sum(row["value"] or 0 for row in rows)
    other = round(100 - shown, 1)
    if other >= 0.5:
        rows.append({"range": "Other", "value": other})
    return rows


def build_profile(values: dict[int, float], languages: dict[int, str]) -> dict[str, Any] | None:
    population = values.get(POPULATION)
    if not population:
        return None  # business-only or retired FSA: no residents to describe
    profile: dict[str, Any] = {
        "population": int(population),
        "medianAge": values.get(MEDIAN_AGE) or 0,
        "averageHouseholdSize": values.get(AVG_HOUSEHOLD_SIZE) or 0,
        "averageHouseholdIncome": _money(values.get(AVG_HOUSEHOLD_INCOME)),
        "avgHomeValue": _money(values.get(AVG_DWELLING_VALUE)),
    }
    for key, (numerators, denominator) in SHARES.items():
        if all(i in values for i in numerators):
            profile[key] = _pct_text(_pct(sum(values[i] for i in numerators), values.get(denominator)))
        else:
            profile[key] = None
    for key, (total_id, bands) in DISTRIBUTIONS.items():
        profile[key] = _bands(values, total_id, bands)
    profile["ethnicityDistribution"] = _top(values, VISIBLE_MINORITY_TOTAL, VISIBLE_MINORITY_GROUPS)
    profile["languageDistribution"] = _top(
        values, LANGUAGE_TOTAL, languages, fixed={ENGLISH: "English", FRENCH: "French"}
    )
    profile["disclaimer"] = SOURCE
    profile["source"] = {"dataset": "2021 Census Profile (FSA)", "publisher": "Statistics Canada"}
    return profile


def import_census(
    letters: str = ONTARIO_LETTERS,
    only: list[str] | None = None,
    log: Callable[[str], None] = lambda _m: None,
    remove_missing: bool = True,
) -> dict[str, int]:
    from mls.models import CensusFSA

    languages = language_leaves()
    ids = needed_ids(languages)
    fsas = sorted({f.upper() for f in only}) if only else fsa_codes(letters)
    log(f"{len(fsas)} FSAs, {len(ids)} characteristics per FSA")

    saved = empty = 0
    loaded: set[str] = set()
    for start in range(0, len(fsas), BATCH):
        chunk = fsas[start : start + BATCH]
        values = fetch_values(chunk, ids)
        for fsa in chunk:
            profile = build_profile(values.get(fsa, {}), languages)
            if profile is None:
                empty += 1
                continue
            CensusFSA.objects.update_or_create(fsa=fsa, defaults={"data": profile})
            loaded.add(fsa)
            saved += 1
        log(f"  {min(start + BATCH, len(fsas))}/{len(fsas)} (saved {saved}, no residents {empty})")

    removed = 0
    if remove_missing and not only:
        # Old rows (the placeholder seed among them) that this release does
        # not describe must not keep showing as census figures.
        stale = CensusFSA.objects.exclude(fsa__in=loaded)
        stale = stale.filter(fsa__regex=rf"^[{letters}]")
        removed, _ = stale.delete()
    return {"fsas": len(fsas), "saved": saved, "no_residents": empty, "removed": removed}
