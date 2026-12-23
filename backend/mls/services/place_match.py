"""City filters for pre-construction projects and assignments.

The MLS search matches cities in the database (``query_helpers.city_match_q``).
Pre-con and assignment rows are typed in by hand, so their city reads
"Woodbridge" for Vaughan, "Bradford" for Bradford West Gwillimbury, or even
"McLaughlin Rd & Mayfield Rd Caledon". Those inventories are small (dozens to
a few hundred rows), so the match runs in Python and can be forgiving:

- the same name ("brampton" = "Brampton");
- a town inside the municipality picked (Woodbridge in Vaughan);
- a value ending in the name ("... Mayfield Rd Caledon");
- a shortened name ("Bradford" for "Bradford West Gwillimbury").

The search panel's city counts use ``canonical_place`` so a project appears
under the name a visitor picks.
"""
from __future__ import annotations

import re
from collections import Counter

# Town or neighbourhood -> the municipality it is in (lower-case keys).
PLACE_ALIASES: dict[str, str] = {
    # Vaughan
    "woodbridge": "Vaughan",
    "kleinburg": "Vaughan",
    "maple": "Vaughan",
    "concord": "Vaughan",
    "thornhill": "Vaughan",
    # King
    "nobleton": "King",
    "nobelton": "King",
    "king city": "King",
    "schomberg": "King",
    # Markham / Richmond Hill / Whitchurch-Stouffville
    "unionville": "Markham",
    "cornell": "Markham",
    "oak ridges": "Richmond Hill",
    "stouffville": "Whitchurch-Stouffville",
    # York Region, east
    "holland landing": "East Gwillimbury",
    "sharon": "East Gwillimbury",
    "queensville": "East Gwillimbury",
    "mount albert": "East Gwillimbury",
    "keswick": "Georgina",
    "sutton": "Georgina",
    # Peel / Durham
    "bolton": "Caledon",
    "brooklin": "Whitby",
    "courtice": "Clarington",
    "bowmanville": "Clarington",
    "newcastle": "Clarington",
    "port perry": "Scugog",
    # Simcoe / Dufferin / Wellington / Halton
    "bradford": "Bradford West Gwillimbury",
    "alliston": "New Tecumseth",
    "beeton": "New Tecumseth",
    "tottenham": "New Tecumseth",
    "angus": "Essa",
    "fergus": "Centre Wellington",
    "elora": "Centre Wellington",
    "georgetown": "Halton Hills",
    "acton": "Halton Hills",
    # Hamilton / Niagara / Brant / Haldimand
    "stoney creek": "Hamilton",
    "binbrook": "Hamilton",
    "mount hope": "Hamilton",
    "ancaster": "Hamilton",
    "dundas": "Hamilton",
    "waterdown": "Hamilton",
    "flamborough": "Hamilton",
    "beamsville": "Lincoln",
    "caledonia": "Haldimand",
    "paris": "Brant",
}


def norm_place(value: str | None) -> str:
    """Lower case, punctuation as spaces: "St. Thomas" -> "st thomas"."""
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def split_city_list(raw: str | None, limit: int = 500) -> list[str]:
    """The ``city`` param as typed: comma-separated names, trimmed, de-duplicated.

    Unlike ``visitor_place.parse_cities_param`` nothing is guessed or dropped,
    so "St. Thomas" and "Guelph/Eramosa" reach the filter as picked.
    """
    out: list[str] = []
    seen: set[str] = set()
    for part in (raw or "").split(","):
        name = part.strip()
        key = name.lower()
        if not name or key in {"null", "undefined"} or key in seen:
            continue
        seen.add(key)
        out.append(name)
        if len(out) >= limit:
            break
    return out


def place_matches(value: str | None, picked: list[str]) -> bool:
    """True when a row's city (or address) is one of the picked places."""
    v = norm_place(value)
    if not v:
        return False
    alias = norm_place(PLACE_ALIASES.get(v))
    for name in picked:
        w = norm_place(name)
        if not w:
            continue
        if v == w or alias == w or v.endswith(f" {w}") or w.startswith(f"{v} "):
            return True
    return False


def filter_by_places(qs, cities: list[str], *, field: str = "city", fallback: str | None = None):
    """Rows of ``qs`` whose ``field`` (or ``fallback`` when that is blank)
    matches any of ``cities``."""
    if not cities:
        return qs
    columns = ["pk", field] + ([fallback] if fallback else [])
    keep = []
    for row in qs.order_by().values_list(*columns):
        place = row[1] or (row[2] if fallback else "")
        if place_matches(place, cities):
            keep.append(row[0])
    return qs.filter(pk__in=keep)


def canonical_place(value: str | None, known: tuple[str, ...] = ()) -> str:
    """The municipality a typed city stands for, for counts: an alias's
    municipality, else a known name the value ends with, else the value."""
    text = (value or "").strip()
    v = norm_place(text)
    if not v:
        return ""
    if v in PLACE_ALIASES:
        return PLACE_ALIASES[v]
    for name in known:
        w = norm_place(name)
        if v == w:
            return name
        if v.endswith(f" {w}"):
            return name
    # "brampton" -> "Brampton"; leave mixed-case spellings alone.
    return text.title() if text.islower() else text


def place_counts(values) -> list[dict]:
    """``[{value, count}]`` per municipality, biggest first."""
    from mls.site_communities import SITE_COMMUNITIES

    counter: Counter[str] = Counter()
    for value in values:
        name = canonical_place(value, SITE_COMMUNITIES)
        if name:
            counter[name] += 1
    return [{"value": name, "count": count} for name, count in sorted(counter.items(), key=lambda kv: (-kv[1], kv[0]))]
