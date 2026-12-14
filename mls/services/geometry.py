"""Small pure-Python polygon helpers (no GEOS / shapely dependency).

Points are ``(lat, lng)`` tuples. A *polygon* is a list of rings: the first is
the outer boundary, the rest are holes. A *multipolygon* is a list of polygons.
Rings are open (the closing point is not repeated).
"""

from __future__ import annotations

from math import cos, radians

Point = tuple[float, float]
Ring = list[Point]
Polygon = list[Ring]
MultiPolygon = list[Polygon]


def open_ring(points: list[Point]) -> Ring:
    ring = [(float(lat), float(lng)) for lat, lng in points]
    while len(ring) > 1 and ring[0] == ring[-1]:
        ring.pop()
    return ring


def point_in_ring(lat: float, lng: float, ring: Ring) -> bool:
    """Even-odd ray cast; points exactly on an edge may land either side."""
    inside = False
    count = len(ring)
    if count < 3:
        return False
    j = count - 1
    for i in range(count):
        lat_i, lng_i = ring[i]
        lat_j, lng_j = ring[j]
        if (lat_i > lat) != (lat_j > lat):
            cross = lng_i + (lat - lat_i) * (lng_j - lng_i) / (lat_j - lat_i)
            if lng < cross:
                inside = not inside
        j = i
    return inside


def point_in_polygon(lat: float, lng: float, polygon: Polygon) -> bool:
    if not polygon or not point_in_ring(lat, lng, polygon[0]):
        return False
    return not any(point_in_ring(lat, lng, hole) for hole in polygon[1:])


def point_in_multipolygon(lat: float, lng: float, polygons: MultiPolygon) -> bool:
    return any(point_in_polygon(lat, lng, polygon) for polygon in polygons)


def ring_area(ring: Ring) -> float:
    """Signed shoelace area in degrees² (positive = counter-clockwise in lng/lat)."""
    total = 0.0
    count = len(ring)
    for i in range(count):
        lat1, lng1 = ring[i]
        lat2, lng2 = ring[(i + 1) % count]
        total += lng1 * lat2 - lng2 * lat1
    return total / 2.0


def bbox(polygons: MultiPolygon) -> tuple[float, float, float, float]:
    """(min_lat, min_lng, max_lat, max_lng) over every outer ring."""
    lats = [lat for polygon in polygons for lat, _ in polygon[0]]
    lngs = [lng for polygon in polygons for _, lng in polygon[0]]
    return min(lats), min(lngs), max(lats), max(lngs)


def _perpendicular_sq(point: Point, start: Point, end: Point, lng_scale: float) -> float:
    """Squared distance from point to segment, in lat-degree units."""
    py, px = point[0], point[1] * lng_scale
    ay, ax = start[0], start[1] * lng_scale
    by, bx = end[0], end[1] * lng_scale
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return (px - ax) ** 2 + (py - ay) ** 2
    t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    cx, cy = ax + t * dx, ay + t * dy
    return (px - cx) ** 2 + (py - cy) ** 2


def simplify_ring(ring: Ring, tolerance: float) -> Ring:
    """Douglas–Peucker on a closed ring. ``tolerance`` is in degrees of latitude
    (0.0001 ≈ 11 m). Keeps the shape's corners, unlike index thinning."""
    ring = open_ring(ring)
    if len(ring) <= 4 or tolerance <= 0:
        return ring
    lng_scale = cos(radians(sum(lat for lat, _ in ring) / len(ring)))
    # Split the ring at the vertex farthest from the first one so both halves
    # are open polylines with fixed endpoints.
    first = ring[0]
    far_index = max(
        range(len(ring)),
        key=lambda i: (ring[i][0] - first[0]) ** 2 + ((ring[i][1] - first[1]) * lng_scale) ** 2,
    )
    closed = ring + [first]
    keep = [False] * len(closed)
    keep[0] = keep[far_index] = keep[-1] = True
    tol_sq = tolerance * tolerance
    stack = [(0, far_index), (far_index, len(closed) - 1)]
    while stack:
        start, end = stack.pop()
        if end - start < 2:
            continue
        best_sq = -1.0
        best_index = start
        for index in range(start + 1, end):
            dist = _perpendicular_sq(closed[index], closed[start], closed[end], lng_scale)
            if dist > best_sq:
                best_sq, best_index = dist, index
        if best_sq > tol_sq:
            keep[best_index] = True
            stack.append((start, best_index))
            stack.append((best_index, end))
    out = [point for point, kept in zip(closed[:-1], keep[:-1]) if kept]
    return out if len(out) >= 3 else ring


def simplify_to_max(ring: Ring, max_points: int, start_tolerance: float = 0.00005) -> Ring:
    """Smallest Douglas–Peucker tolerance that brings the ring to ``max_points``."""
    ring = open_ring(ring)
    if len(ring) <= max_points:
        return ring
    tolerance = start_tolerance
    simplified = simplify_ring(ring, tolerance)
    while len(simplified) > max_points and tolerance < 1:
        tolerance *= 1.5
        simplified = simplify_ring(ring, tolerance)
    return simplified


def round_ring(ring: Ring, places: int = 5) -> Ring:
    out: Ring = []
    for lat, lng in ring:
        point = (round(lat, places), round(lng, places))
        if not out or out[-1] != point:
            out.append(point)
    if len(out) > 1 and out[0] == out[-1]:
        out.pop()
    return out


def largest_polygon(polygons: MultiPolygon) -> Polygon | None:
    if not polygons:
        return None
    return max(polygons, key=lambda polygon: abs(ring_area(polygon[0])))
