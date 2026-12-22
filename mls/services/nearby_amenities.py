"""Groceries, cafes, parks and transit near a point, from OpenStreetMap.

Public Overpass servers are too often busy to call while a page loads, so
places are kept in the database:

* The map is cut into cells of 0.015° latitude × 0.02° longitude (about
  1.6 km square in southern Ontario, wider than ``MAX_RADIUS_M``). Each
  ``NearbyPlace`` is stored once, under the cell it sits in; a
  ``NearbyPlaceCell`` row records when a cell was last fetched.
* A listing reads its own cell and the 8 around it, which covers everything
  within ``MAX_RADIUS_M``, and measures each place from the listing itself.
* Fetching a cell replaces its places, so a place that closed or was removed
  from OpenStreetMap disappears on the next refresh.
* Cells a page needs but lacks are fetched on the spot in one query; if
  Overpass is down they are queued for the worker (retried with backoff)
  and the answer says ``pending``. The hourly task fills cells around active
  listings and refreshes cells older than ``REFRESH_AFTER``.
"""

from __future__ import annotations

import logging
import math
import time
from datetime import timedelta
from math import atan2, cos, radians, sin, sqrt
from typing import Any, Iterable

from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from mls.services.overpass import OverpassUnavailable, run_query

logger = logging.getLogger(__name__)

CELL_LAT = 0.015
CELL_LON = 0.02
MAX_RADIUS_M = 1500
PER_CATEGORY = 8
REFRESH_AFTER = timedelta(days=30)
SOURCE = "OpenStreetMap contributors (ODbL)"

CATEGORIES = ("groceries", "cafes", "parks", "transit")


def _distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> int:
    lat1, lon1, lat2, lon2 = map(radians, (lat1, lon1, lat2, lon2))
    a = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return round(6_371_000 * 2 * atan2(sqrt(a), sqrt(1 - a)))


def _indices(lat: float, lon: float) -> tuple[int, int]:
    return math.floor(lat / CELL_LAT), math.floor(lon / CELL_LON)


def cell_key(lat: float, lon: float) -> str:
    i, j = _indices(lat, lon)
    return f"{i}:{j}"


def neighbourhood(lat: float, lon: float) -> list[str]:
    """The point's cell and the 8 around it."""
    i, j = _indices(lat, lon)
    return [f"{i + di}:{j + dj}" for di in (-1, 0, 1) for dj in (-1, 0, 1)]


def _bbox(keys: Iterable[str]) -> tuple[float, float, float, float]:
    """(south, west, north, east) around the given cells."""
    pairs = [tuple(int(p) for p in key.split(":")) for key in keys]
    south = min(i for i, _ in pairs) * CELL_LAT
    north = (max(i for i, _ in pairs) + 1) * CELL_LAT
    west = min(j for _, j in pairs) * CELL_LON
    east = (max(j for _, j in pairs) + 1) * CELL_LON
    return round(south, 6), round(west, 6), round(north, 6), round(east, 6)


def build_query(bbox: tuple[float, float, float, float]) -> str:
    box = ",".join(str(v) for v in bbox)
    # Parks are mostly mapped as areas (ways/relations), so ask for every
    # element type and take its centre; points alone missed nearly all of them.
    return (
        "[out:json][timeout:25];("
        f'nwr["shop"~"^(supermarket|greengrocer)$"]["name"]({box});'
        f'node["amenity"~"^(cafe|restaurant)$"]["name"]({box});'
        f'nwr["leisure"="park"]["name"]({box});'
        f'node["railway"~"^(station|tram_stop)$"]["name"]({box});'
        f'node["highway"="bus_stop"]["name"]({box});'
        ");out center tags;"
    )


def _category(tags: dict[str, Any]) -> str | None:
    if tags.get("shop") in {"supermarket", "greengrocer"}:
        return "groceries"
    if tags.get("amenity") in {"cafe", "restaurant"}:
        return "cafes"
    if tags.get("leisure") == "park":
        return "parks"
    if tags.get("highway") == "bus_stop" or tags.get("railway") in {"station", "tram_stop"}:
        return "transit"
    return None


def places_from_elements(elements: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """Overpass elements → NearbyPlace field dicts."""
    places: dict[str, dict[str, Any]] = {}
    for element in elements:
        tags = element.get("tags") or {}
        name = (tags.get("name") or "").strip()
        category = _category(tags)
        point = element if "lat" in element else element.get("center") or {}
        if not name or category is None or "lat" not in point or "lon" not in point:
            continue
        lat, lon = float(point["lat"]), float(point["lon"])
        osm_id = f"{str(element.get('type', 'n'))[:1]}{element.get('id')}"
        places[osm_id] = {
            "osm_id": osm_id,
            "cell": cell_key(lat, lon),
            "category": category,
            "name": name[:120],
            "latitude": round(lat, 6),
            "longitude": round(lon, 6),
            "address": ", ".join(v for v in (tags.get("addr:street"), tags.get("addr:city")) if v)[:160],
            "is_station": tags.get("railway") == "station",
        }
    return list(places.values())


def fetch_cells(keys: list[str], *, timeout: float = 25, budget: float = 60) -> int:
    """Fetch the cells from Overpass (one bbox query) and replace their places.

    Raises OverpassUnavailable. Keep ``keys`` contiguous (one cell or a
    neighbourhood); the bbox spans them all.
    """
    from mls.models import NearbyPlace, NearbyPlaceCell

    wanted = set(keys)
    try:
        elements = run_query(build_query(_bbox(wanted)), timeout=timeout, budget=budget)
    except OverpassUnavailable as exc:
        for key in wanted:
            row, _ = NearbyPlaceCell.objects.get_or_create(cell=key)
            row.attempts = min(row.attempts + 1, 32767)
            row.last_error = str(exc)[:255]
            row.save(update_fields=["attempts", "last_error"])
        raise

    # The bbox edge is inclusive, so a place exactly on it may fall in a
    # neighbouring cell; only keep places in the cells asked for.
    places = [p for p in places_from_elements(elements) if p["cell"] in wanted]
    now = timezone.now()
    counts = {key: 0 for key in wanted}
    for place in places:
        counts[place["cell"]] += 1
    with transaction.atomic():
        NearbyPlace.objects.filter(cell__in=wanted).delete()
        NearbyPlace.objects.bulk_create([NearbyPlace(**p) for p in places], batch_size=1000, ignore_conflicts=True)
        for key in wanted:
            NearbyPlaceCell.objects.update_or_create(
                cell=key,
                defaults={"fetched_at": now, "place_count": counts[key], "attempts": 0, "last_error": ""},
            )
    return len(places)


def places_near(
    places: Iterable[Any], lat: float, lon: float, radius: int
) -> dict[str, list[dict[str, Any]]]:
    """Named places within ``radius`` of the point, nearest first, one per name.
    Transit lists rail/subway stations before bus stops."""
    grouped: dict[str, list[dict[str, Any]]] = {key: [] for key in CATEGORIES}
    for place in places:
        if place.category not in grouped:
            continue
        distance = _distance_m(lat, lon, place.latitude, place.longitude)
        if distance > radius:
            continue
        grouped[place.category].append(
            {
                "name": place.name,
                "lat": place.latitude,
                "lon": place.longitude,
                "address": place.address,
                "distance_m": distance,
                "station": place.is_station,
            }
        )
    for key in CATEGORIES:
        rows = sorted(grouped[key], key=lambda row: (not row["station"], row["distance_m"]))
        # A bus stop is mapped once per direction, a chain often twice.
        seen: set[str] = set()
        unique = []
        for row in rows:
            if row["name"].lower() in seen:
                continue
            seen.add(row["name"].lower())
            unique.append(row)
            if len(unique) == PER_CATEGORY:
                break
        grouped[key] = unique
    return grouped


def queue_cell(key: str) -> None:
    """Hand a cell to the worker, at most once every 10 minutes."""
    if not cache.add(f"nearby-cell-queued:{key}", "1", 600):
        return
    try:
        from mls.tasks import fetch_nearby_place_cell

        fetch_nearby_place_cell.delay(key)
    except Exception:  # broker down: the hourly refresh picks the cell up
        logger.warning("Could not queue nearby place cell %s", key, exc_info=True)


def nearby_amenities_payload(lat: float, lon: float, radius: int) -> dict[str, Any]:
    from mls.models import NearbyPlace, NearbyPlaceCell

    radius = max(200, min(int(radius), MAX_RADIUS_M))
    keys = neighbourhood(lat, lon)
    base = {"origin": {"lat": lat, "lon": lon}, "radius_m": radius, "source": SOURCE}

    fetched = dict(
        NearbyPlaceCell.objects.filter(cell__in=keys, fetched_at__isnull=False).values_list("cell", "fetched_at")
    )
    missing = [key for key in keys if key not in fetched]
    if missing:
        try:
            # On the request path: one quick pass, well inside the gateway timeout.
            fetch_cells(missing, timeout=8, budget=12)
        except OverpassUnavailable:
            for key in missing:
                queue_cell(key)
            return {**base, "categories": {c: [] for c in CATEGORIES}, "pending": True}
    cutoff = timezone.now() - REFRESH_AFTER
    for key, at in fetched.items():
        if at < cutoff:
            queue_cell(key)

    places = NearbyPlace.objects.filter(cell__in=keys).only(
        "category", "name", "latitude", "longitude", "address", "is_station"
    )
    return {**base, "categories": places_near(places, lat, lon, radius)}


def active_listing_cells() -> set[str]:
    """Cells around every active listing (each listing's 3×3 neighbourhood)."""
    from mls.models import Property

    rows = (
        Property.objects.filter(standard_status="Active", latitude__isnull=False, longitude__isnull=False)
        .values_list("latitude", "longitude")
        .iterator(chunk_size=5000)
    )
    centres = {_indices(float(lat), float(lon)) for lat, lon in rows if lat and lon}
    return {f"{i + di}:{j + dj}" for i, j in centres for di in (-1, 0, 1) for dj in (-1, 0, 1)}


def refresh_cells(limit: int = 300, pause: float = 2.0, log=None) -> dict[str, int]:
    """Fill cells around active listings, then refresh the oldest; politely paced."""
    from mls.models import NearbyPlaceCell

    say = log or (lambda _msg: None)
    wanted = active_listing_cells()
    have = dict(NearbyPlaceCell.objects.filter(fetched_at__isnull=False).values_list("cell", "fetched_at"))
    missing = sorted(wanted - have.keys())
    cutoff = timezone.now() - REFRESH_AFTER
    stale = sorted((c for c, at in have.items() if at < cutoff), key=lambda c: have[c])
    todo = (missing + stale)[:limit]
    say(f"{len(wanted)} cells around listings, {len(missing)} missing, {len(stale)} stale; fetching {len(todo)}")

    done = failed = consecutive_failures = 0
    for index, key in enumerate(todo, 1):
        try:
            fetch_cells([key])
            done += 1
            consecutive_failures = 0
        except OverpassUnavailable:
            failed += 1
            consecutive_failures += 1
            # Every server down: stop and let the next run carry on.
            if consecutive_failures >= 5:
                say("Overpass unavailable; stopping this run early")
                break
        if index % 25 == 0:
            say(f"  {index}/{len(todo)} (ok {done}, failed {failed})")
        time.sleep(pause)
    return {"cells": len(wanted), "missing": len(missing), "stale": len(stale), "fetched": done, "failed": failed}
