"""Read polygon files (shapefile ZIP, GeoJSON, KML) into lat/lng polygons.

Pure Python: ``pyshp`` reads the shapefile, and the few projections Ontario
boards and ministries publish in are inverted here (no GDAL / pyproj):

* geographic (GEOGCS only)            — NAD83 / WGS84 degrees
* Transverse Mercator                 — UTM zones 15–18, MTM
* Lambert Conformal Conic (2SP / 1SP) — Ontario MNR Lambert, Statistics Canada Lambert
* Web Mercator                        — Mercator_Auxiliary_Sphere / Popular Visualisation

NAD83 and WGS84 differ by about a metre in Ontario, which is below the
simplification tolerance used for boundaries, so no datum shift is applied.

Every reader returns ``[{"attributes": {...}, "polygons": [...]}]`` where
``polygons`` is a multipolygon of ``(lat, lng)`` rings (outer ring first,
then holes), the same shape ``school_boundary_build`` uses for ArcGIS layers.
"""

from __future__ import annotations

import io
import json
import math
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Callable
from xml.etree import ElementTree

from mls.services.geometry import open_ring, point_in_ring, ring_area

Transform = Callable[[float, float], tuple[float, float]]  # (x, y) -> (lat, lng)


class GeoImportError(ValueError):
    pass


# --------------------------------------------------------------------------- #
# Projection (.prj WKT) parsing
# --------------------------------------------------------------------------- #

@dataclass
class Projection:
    kind: str  # "geographic" | "tmerc" | "lcc" | "webmerc"
    a: float = 6378137.0
    inv_f: float = 298.257222101  # GRS80
    params: dict | None = None
    unit: float = 1.0  # metres per projected unit
    name: str = ""

    @property
    def e2(self) -> float:
        if not self.inv_f:
            return 0.0
        f = 1.0 / self.inv_f
        return f * (2 - f)


def _wkt_param(wkt: str, name: str, default: float | None = None) -> float | None:
    match = re.search(r'PARAMETER\[\s*"' + re.escape(name) + r'"\s*,\s*([-+0-9.eE]+)', wkt, re.IGNORECASE)
    return float(match.group(1)) if match else default


def parse_prj(wkt: str | None) -> Projection:
    """Projection from ESRI / OGC WKT. Missing .prj → geographic degrees."""
    text = (wkt or "").strip()
    if not text:
        return Projection(kind="geographic", name="(no .prj: assumed WGS84 degrees)")
    spheroid = re.search(r'SPHEROID\[\s*"[^"]*"\s*,\s*([0-9.eE+]+)\s*,\s*([0-9.eE+]+)', text, re.IGNORECASE)
    a = float(spheroid.group(1)) if spheroid else 6378137.0
    inv_f = float(spheroid.group(2)) if spheroid else 298.257222101
    name_match = re.match(r'\s*(PROJCS|GEOGCS|PROJCRS|GEOGCRS)\[\s*"([^"]*)"', text, re.IGNORECASE)
    name = name_match.group(2) if name_match else ""
    if not re.match(r"\s*PROJ", text, re.IGNORECASE):
        return Projection(kind="geographic", a=a, inv_f=inv_f, name=name)

    projection = re.search(r'PROJECTION\[\s*"([^"]+)"', text, re.IGNORECASE)
    method = (projection.group(1) if projection else "").lower()
    # Linear unit is the last UNIT[...] of the PROJCS (the GEOGCS one is degrees).
    units = re.findall(r'UNIT\[\s*"([^"]*)"\s*,\s*([0-9.eE+-]+)', text, re.IGNORECASE)
    unit = float(units[-1][1]) if units else 1.0
    if units and "degree" in units[-1][0].lower():
        unit = 1.0

    params = {
        "false_easting": _wkt_param(text, "False_Easting", 0.0),
        "false_northing": _wkt_param(text, "False_Northing", 0.0),
        "central_meridian": _wkt_param(text, "Central_Meridian", None),
        "latitude_of_origin": _wkt_param(text, "Latitude_Of_Origin", 0.0),
        "scale_factor": _wkt_param(text, "Scale_Factor", 1.0),
        "standard_parallel_1": _wkt_param(text, "Standard_Parallel_1", None),
        "standard_parallel_2": _wkt_param(text, "Standard_Parallel_2", None),
    }
    if params["central_meridian"] is None:
        params["central_meridian"] = _wkt_param(text, "Longitude_Of_Center", 0.0)
    if "mercator_auxiliary_sphere" in method or "popular_visualisation" in method or (
        method in {"mercator", "mercator_1sp"} and "web" in name.lower()
    ):
        return Projection(kind="webmerc", a=6378137.0, inv_f=0.0, params=params, unit=unit, name=name)
    if "transverse_mercator" in method or method == "gauss_kruger":
        return Projection(kind="tmerc", a=a, inv_f=inv_f, params=params, unit=unit, name=name)
    if "lambert_conformal_conic" in method:
        if params["standard_parallel_1"] is None:
            params["standard_parallel_1"] = params["latitude_of_origin"]
        if params["standard_parallel_2"] is None:
            params["standard_parallel_2"] = params["standard_parallel_1"]
        return Projection(kind="lcc", a=a, inv_f=inv_f, params=params, unit=unit, name=name)
    raise GeoImportError(
        f"Unsupported projection '{projection.group(1) if projection else text[:60]}'. "
        "Re-export the file in WGS84 (EPSG:4326), UTM or Ontario MNR Lambert."
    )


# --- Transverse Mercator (Snyder, USGS PP 1395, eqs. 8-9 … 8-25) ----------- #

def _meridian_arc(phi: float, a: float, e2: float) -> float:
    e4, e6 = e2 * e2, e2 * e2 * e2
    return a * (
        (1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi
        - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * math.sin(2 * phi)
        + (15 * e4 / 256 + 45 * e6 / 1024) * math.sin(4 * phi)
        - (35 * e6 / 3072) * math.sin(6 * phi)
    )


def tmerc_forward(lat: float, lng: float, proj: Projection) -> tuple[float, float]:
    p, a, e2 = proj.params, proj.a, proj.e2
    k0 = p["scale_factor"]
    phi, lam = math.radians(lat), math.radians(lng)
    lam0, phi0 = math.radians(p["central_meridian"]), math.radians(p["latitude_of_origin"])
    ep2 = e2 / (1 - e2)
    n = a / math.sqrt(1 - e2 * math.sin(phi) ** 2)
    t = math.tan(phi) ** 2
    c = ep2 * math.cos(phi) ** 2
    big_a = (lam - lam0) * math.cos(phi)
    m, m0 = _meridian_arc(phi, a, e2), _meridian_arc(phi0, a, e2)
    x = k0 * n * (big_a + (1 - t + c) * big_a ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep2) * big_a ** 5 / 120)
    y = k0 * (m - m0 + n * math.tan(phi) * (
        big_a ** 2 / 2 + (5 - t + 9 * c + 4 * c * c) * big_a ** 4 / 24
        + (61 - 58 * t + t * t + 600 * c - 330 * ep2) * big_a ** 6 / 720
    ))
    return (x + p["false_easting"]) / proj.unit, (y + p["false_northing"]) / proj.unit


def tmerc_inverse(x: float, y: float, proj: Projection) -> tuple[float, float]:
    p, a, e2 = proj.params, proj.a, proj.e2
    k0 = p["scale_factor"]
    x = x * proj.unit - p["false_easting"]
    y = y * proj.unit - p["false_northing"]
    ep2 = e2 / (1 - e2)
    m = _meridian_arc(math.radians(p["latitude_of_origin"]), a, e2) + y / k0
    mu = m / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    phi1 = (
        mu
        + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu)
        + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu)
        + (151 * e1 ** 3 / 96) * math.sin(6 * mu)
        + (1097 * e1 ** 4 / 512) * math.sin(8 * mu)
    )
    sin1, cos1, tan1 = math.sin(phi1), math.cos(phi1), math.tan(phi1)
    c1 = ep2 * cos1 ** 2
    t1 = tan1 ** 2
    n1 = a / math.sqrt(1 - e2 * sin1 ** 2)
    r1 = a * (1 - e2) / (1 - e2 * sin1 ** 2) ** 1.5
    d = x / (n1 * k0)
    lat = phi1 - (n1 * tan1 / r1) * (
        d ** 2 / 2
        - (5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * ep2) * d ** 4 / 24
        + (61 + 90 * t1 + 298 * c1 + 45 * t1 ** 2 - 252 * ep2 - 3 * c1 ** 2) * d ** 6 / 720
    )
    lng = math.radians(p["central_meridian"]) + (
        d - (1 + 2 * t1 + c1) * d ** 3 / 6
        + (5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * ep2 + 24 * t1 ** 2) * d ** 5 / 120
    ) / cos1
    return math.degrees(lat), math.degrees(lng)


# --- Lambert Conformal Conic (Snyder eqs. 15-1 … 15-11, 7-9) ---------------- #

def _lcc_constants(proj: Projection) -> tuple[float, float, float, float]:
    p, a, e2 = proj.params, proj.a, proj.e2
    e = math.sqrt(e2)

    def m(phi: float) -> float:
        return math.cos(phi) / math.sqrt(1 - e2 * math.sin(phi) ** 2)

    def t(phi: float) -> float:
        return math.tan(math.pi / 4 - phi / 2) / ((1 - e * math.sin(phi)) / (1 + e * math.sin(phi))) ** (e / 2)

    phi1 = math.radians(p["standard_parallel_1"])
    phi2 = math.radians(p["standard_parallel_2"])
    phi0 = math.radians(p["latitude_of_origin"])
    if abs(phi1 - phi2) < 1e-10:
        n = math.sin(phi1)
    else:
        n = (math.log(m(phi1)) - math.log(m(phi2))) / (math.log(t(phi1)) - math.log(t(phi2)))
    big_f = m(phi1) / (n * t(phi1) ** n)
    k0 = p.get("scale_factor") or 1.0
    rho0 = a * big_f * k0 * t(phi0) ** n
    return n, big_f * k0, rho0, e


def lcc_forward(lat: float, lng: float, proj: Projection) -> tuple[float, float]:
    p, a = proj.params, proj.a
    n, big_f, rho0, e = _lcc_constants(proj)
    phi = math.radians(lat)
    t = math.tan(math.pi / 4 - phi / 2) / ((1 - e * math.sin(phi)) / (1 + e * math.sin(phi))) ** (e / 2)
    rho = a * big_f * t ** n
    theta = n * (math.radians(lng) - math.radians(p["central_meridian"]))
    x = rho * math.sin(theta) + p["false_easting"]
    y = rho0 - rho * math.cos(theta) + p["false_northing"]
    return x / proj.unit, y / proj.unit


def lcc_inverse(x: float, y: float, proj: Projection) -> tuple[float, float]:
    p, a = proj.params, proj.a
    n, big_f, rho0, e = _lcc_constants(proj)
    dx = x * proj.unit - p["false_easting"]
    dy = rho0 - (y * proj.unit - p["false_northing"])
    sign = 1.0 if n >= 0 else -1.0
    rho = sign * math.hypot(dx, dy)
    theta = math.atan2(sign * dx, sign * dy)
    t = (rho / (a * big_f)) ** (1 / n)
    phi = math.pi / 2 - 2 * math.atan(t)
    for _ in range(15):
        nxt = math.pi / 2 - 2 * math.atan(t * ((1 - e * math.sin(phi)) / (1 + e * math.sin(phi))) ** (e / 2))
        if abs(nxt - phi) < 1e-12:
            phi = nxt
            break
        phi = nxt
    lng = theta / n + math.radians(p["central_meridian"])
    return math.degrees(phi), math.degrees(lng)


def webmerc_inverse(x: float, y: float, proj: Projection) -> tuple[float, float]:
    r = 6378137.0
    x = x * proj.unit - (proj.params or {}).get("false_easting", 0.0)
    y = y * proj.unit - (proj.params or {}).get("false_northing", 0.0)
    lng = math.degrees(x / r) + ((proj.params or {}).get("central_meridian") or 0.0)
    lat = math.degrees(2 * math.atan(math.exp(y / r)) - math.pi / 2)
    return lat, lng


def transform_for(proj: Projection) -> Transform:
    if proj.kind == "geographic":
        return lambda x, y: (y, x)
    if proj.kind == "tmerc":
        return lambda x, y: tmerc_inverse(x, y, proj)
    if proj.kind == "lcc":
        return lambda x, y: lcc_inverse(x, y, proj)
    if proj.kind == "webmerc":
        return lambda x, y: webmerc_inverse(x, y, proj)
    raise GeoImportError(f"Unknown projection kind {proj.kind}")


# --------------------------------------------------------------------------- #
# Rings → polygons
# --------------------------------------------------------------------------- #

def rings_to_polygons(rings: list[list[tuple[float, float]]]) -> list:
    """(lat, lng) rings → multipolygon, assigning holes to the outer ring holding them.

    Shapefiles and Esri JSON draw outer rings clockwise and holes counter-
    clockwise. Files that ignore the rule (all rings one way) are treated as
    outer rings unless a ring sits inside another.
    """
    outers: list = []
    holes: list = []
    for raw in rings:
        ring = open_ring(raw)
        if len(ring) < 3:
            continue
        (outers if ring_area(ring) < 0 else holes).append(ring)
    if not outers and holes:
        outers, holes = holes, []
    polygons = [[outer] for outer in outers]
    for hole in holes:
        lat, lng = hole[0]
        for polygon in polygons:
            if point_in_ring(lat, lng, polygon[0]):
                polygon.append(hole)
                break
        else:
            polygons.append([hole])
    return polygons


# --------------------------------------------------------------------------- #
# Shapefile ZIP
# --------------------------------------------------------------------------- #

_POLYGON_TYPES = {5, 15, 25}  # Polygon, PolygonZ, PolygonM


def _decode(raw: bytes) -> str:
    for encoding in ("utf-8", "latin-1"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def read_shapefile_zip(path: str | Path) -> list[dict]:
    """Every polygon shapefile in a ZIP → ``[{"layer", "projection", "features"}]``."""
    import shapefile  # pyshp

    path = Path(path)
    if not path.exists():
        raise GeoImportError(f"{path} does not exist.")
    layers: list[dict] = []
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        lowered = {name.lower(): name for name in names}
        stems = sorted({name[:-4] for name in names if name.lower().endswith(".shp") and not name.startswith("__MACOSX")})
        if not stems:
            raise GeoImportError(f"{path.name} contains no .shp file.")
        for stem in stems:
            def member(ext: str) -> str | None:
                return lowered.get((stem + ext).lower())

            shp_name, dbf_name = member(".shp"), member(".dbf")
            if not dbf_name:
                raise GeoImportError(f"{stem}.shp has no .dbf beside it in the ZIP.")
            prj_name, cpg_name, shx_name = member(".prj"), member(".cpg"), member(".shx")
            prj = _decode(archive.read(prj_name)) if prj_name else ""
            encoding = "utf-8"
            if cpg_name:
                declared = _decode(archive.read(cpg_name)).strip().lower()
                encoding = {"ansi 1252": "cp1252", "1252": "cp1252", "8859_1": "latin-1"}.get(declared, declared or "utf-8")
            projection = parse_prj(prj)
            transform = transform_for(projection)
            reader = shapefile.Reader(
                shp=io.BytesIO(archive.read(shp_name)),
                shx=io.BytesIO(archive.read(shx_name)) if shx_name else None,
                dbf=io.BytesIO(archive.read(dbf_name)),
                encoding=encoding,
                encodingErrors="replace",
            )
            field_names = [field[0] for field in reader.fields[1:]]
            features: list[dict] = []
            for shape_record in reader.iterShapeRecords():
                shape = shape_record.shape
                if shape.shapeType not in _POLYGON_TYPES or not shape.points:
                    continue
                parts = list(shape.parts) + [len(shape.points)]
                rings = []
                for start, end in zip(parts[:-1], parts[1:]):
                    rings.append([transform(float(x), float(y)) for x, y in (pt[:2] for pt in shape.points[start:end])])
                polygons = rings_to_polygons(rings)
                if not polygons:
                    continue
                values = list(shape_record.record)
                attributes = {name: values[index] if index < len(values) else None for index, name in enumerate(field_names)}
                features.append({"attributes": attributes, "polygons": polygons})
            reader.close()
            layers.append({
                "layer": Path(stem).name,
                "projection": projection.name or projection.kind,
                "fields": field_names,
                "features": features,
            })
    return layers


# --------------------------------------------------------------------------- #
# GeoJSON and KML (always WGS84)
# --------------------------------------------------------------------------- #

def _geojson_polygons(geometry: dict) -> list:
    kind = (geometry or {}).get("type")
    coordinates = (geometry or {}).get("coordinates") or []
    if kind == "Polygon":
        groups = [coordinates]
    elif kind == "MultiPolygon":
        groups = coordinates
    elif kind == "GeometryCollection":
        out = []
        for child in geometry.get("geometries") or []:
            out.extend(_geojson_polygons(child))
        return out
    else:
        return []
    polygons = []
    for group in groups:
        rings = [open_ring([(float(pt[1]), float(pt[0])) for pt in ring if len(pt) >= 2]) for ring in group]
        rings = [ring for ring in rings if len(ring) >= 3]
        if rings:
            polygons.append(rings)
    return polygons


def read_geojson(source: str | Path | dict) -> list[dict]:
    payload = source if isinstance(source, dict) else json.loads(Path(source).read_text(encoding="utf-8"))
    crs = ((payload.get("crs") or {}).get("properties") or {}).get("name", "")
    if crs and not re.search(r"(4326|CRS84|4269)", crs):
        raise GeoImportError(f"GeoJSON CRS {crs} is not WGS84; re-export in EPSG:4326.")
    features = payload.get("features") if payload.get("type") == "FeatureCollection" else [payload]
    out = []
    for feature in features or []:
        polygons = _geojson_polygons(feature.get("geometry") or {})
        if polygons:
            out.append({"attributes": dict(feature.get("properties") or {}), "polygons": polygons})
    return out


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _kml_ring(element) -> list[tuple[float, float]]:
    for child in element.iter():
        if _local(child.tag) == "coordinates" and child.text:
            points = []
            for chunk in child.text.split():
                parts = chunk.split(",")
                if len(parts) >= 2:
                    points.append((float(parts[1]), float(parts[0])))
            return open_ring(points)
    return []


def read_kml(source: str | Path) -> list[dict]:
    path = Path(source)
    if path.suffix.lower() == ".kmz":
        with zipfile.ZipFile(path) as archive:
            kml_name = next((name for name in archive.namelist() if name.lower().endswith(".kml")), None)
            if not kml_name:
                raise GeoImportError(f"{path.name} contains no .kml file.")
            root = ElementTree.fromstring(archive.read(kml_name))
    else:
        root = ElementTree.parse(path).getroot()
    out = []
    for placemark in root.iter():
        if _local(placemark.tag) != "Placemark":
            continue
        attributes: dict = {}
        for child in placemark.iter():
            tag = _local(child.tag)
            if tag in {"name", "description"} and tag not in attributes:
                attributes[tag] = (child.text or "").strip()
            elif tag == "SimpleData" and child.get("name"):
                attributes[child.get("name")] = (child.text or "").strip()
            elif tag == "Data" and child.get("name"):
                value = next((v for v in child if _local(v.tag) == "value"), None)
                attributes[child.get("name")] = (value.text or "").strip() if value is not None else ""
        polygons = []
        for polygon in placemark.iter():
            if _local(polygon.tag) != "Polygon":
                continue
            rings = []
            for boundary in polygon:
                if _local(boundary.tag) in {"outerBoundaryIs", "innerBoundaryIs"}:
                    ring = _kml_ring(boundary)
                    if len(ring) >= 3:
                        rings.append((_local(boundary.tag), ring))
            outer = [ring for kind, ring in rings if kind == "outerBoundaryIs"]
            if outer:
                polygons.append([outer[0]] + [ring for kind, ring in rings if kind == "innerBoundaryIs"])
        if polygons:
            out.append({"attributes": attributes, "polygons": polygons})
    return out


def read_polygon_file(path: str | Path) -> list[dict]:
    """Any supported file → features (shapefile ZIPs flatten every layer)."""
    path = Path(path)
    suffix = path.suffix.lower()
    if suffix == ".zip":
        features = []
        for layer in read_shapefile_zip(path):
            for feature in layer["features"]:
                feature["attributes"].setdefault("_layer", layer["layer"])
                features.append(feature)
        return features
    if suffix in {".geojson", ".json"}:
        return read_geojson(path)
    if suffix in {".kml", ".kmz"}:
        return read_kml(path)
    raise GeoImportError(f"Unsupported file type {suffix}; use .zip (shapefile), .geojson or .kml.")
