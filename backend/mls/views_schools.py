"""School results from the Ontario open school file. No third-party licence."""

from django.core.cache import cache
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from mls.services import school_boundaries, school_catalog
from mls.services.ontario_schools import (
    SOURCE,
    _public_school,
    load_schools,
    schools_near,
    search_schools,
    top_secondary_schools,
)
from mls.services.visitor_place import parse_cities_param


class SchoolsNearAPIView(APIView):
    """GET /api/mls/schools/near/?lat=&lon=&radius=8"""

    permission_classes = [AllowAny]

    def get(self, request):
        try:
            lat = float(request.query_params.get("lat", ""))
            lon = float(request.query_params.get("lon", ""))
        except ValueError:
            return Response({"error": "lat and lon are required numbers."}, status=400)
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            return Response({"error": "lat and lon are out of range."}, status=400)
        try:
            radius = float(request.query_params.get("radius") or 8)
        except ValueError:
            return Response({"error": "radius must be a number."}, status=400)
        radius = min(20.0, max(1.0, radius))
        return Response({
            **SOURCE,
            "schools": schools_near(lat, lon, radius_km=radius),
        })


class TopSchoolsAPIView(APIView):
    """GET /api/mls/schools/top/?limit=4&cities=&names=

    Homepage default is the top 4 GTA secondary schools by EQAO.
    Explicit ``cities`` / ``city`` (search history) scopes the ranking to those
    municipalities. IP city alone is ignored so new visitors always see GTA-wide
    top schools. Admin/CMS ``names`` still lead when they match the Ministry file.
    """

    permission_classes = [AllowAny]

    def get(self, request):
        try:
            limit = int(request.query_params.get("limit") or 4)
        except ValueError:
            return Response({"error": "limit must be a number."}, status=400)
        # Homepage uses 4; View all may request up to 100 ranked rows.
        limit = min(100, max(1, limit))
        # Search history = frontend-sent cities only (not IP headers).
        cities = parse_cities_param(
            request.query_params.get("cities") or request.query_params.get("city")
        )
        has_search_history = bool(cities)
        names = [
            part.strip()
            for part in (request.query_params.get("names") or "").replace("|", ",").split(",")
            if part.strip()
        ][:8]
        return Response({
            **SOURCE,
            "cities": cities,
            "has_search_history": has_search_history,
            "schools": top_secondary_schools(
                limit=limit,
                cities=cities or None,
                names=names or None,
            ),
        })


class SchoolsSearchAPIView(APIView):
    """GET /api/mls/schools/search/?q=&limit=8"""

    permission_classes = [AllowAny]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        if len(q) < 2:
            return Response({**SOURCE, "schools": []})
        try:
            limit = int(request.query_params.get("limit") or 8)
        except ValueError:
            return Response({"error": "limit must be a number."}, status=400)
        limit = min(20, max(1, limit))
        return Response({
            **SOURCE,
            "schools": search_schools(q, limit=limit),
        })


def _lat_lon(request):
    try:
        lat = float(request.query_params.get("lat", ""))
        lon = float(request.query_params.get("lon", request.query_params.get("lng", "")))
    except ValueError:
        return None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    return lat, lon


class SchoolBoundaryAPIView(APIView):
    """GET /api/mls/schools/<id>/boundary/?program=

    The board's published attendance area for a Ministry school, with a
    simplified ``ring`` for the map / listing search. 404 when the board
    publishes no polygon for that school.
    """

    permission_classes = [AllowAny]

    def get(self, request, school_id: str):
        boundary = school_boundaries.boundary_for_school(
            school_id, program=request.query_params.get("program") or None
        )
        if boundary is None:
            return Response({"error": "No published attendance boundary for this school."}, status=404)
        response = Response({"note": school_boundaries.BOUNDARY_NOTE, "boundary": boundary})
        response["Cache-Control"] = "public, max-age=86400"
        return response


class ZonedSchoolsAPIView(APIView):
    """GET /api/mls/schools/zoned/?lat=&lon=

    Schools whose official attendance area contains the point. ``covered`` is
    false when no board layer covers the area at all (so the UI can say
    "boundaries not published" rather than "no school").

    ``coverage`` says, per board serving the point and per level, whether the
    school was found in an official catchment (``assigned``), the board
    publishes catchments but none holds the point (``not_found``), or the board
    has no usable official data (``unavailable`` / ``restricted``). No school
    is ever chosen by distance here.
    """

    permission_classes = [AllowAny]

    def get(self, request):
        point = _lat_lon(request)
        if point is None:
            return Response({"error": "lat and lon are required numbers."}, status=400)

        def build():
            schools = school_boundaries.zoned_schools(*point)
            return {
                "note": school_boundaries.BOUNDARY_NOTE,
                "covered": bool(schools),
                "schools": schools,
                "coverage": school_catalog.coverage_at(*point, schools),
            }

        # The same listing's point is asked about by every visitor; the
        # answer only changes when school data is reloaded (data_version).
        key = (
            f"schools-zoned:v1:{school_catalog.data_version()}:"
            f"{round(point[0], 5)}:{round(point[1], 5)}"
        )
        response = Response(cache.get_or_set(key, build, SCHOOL_CACHE_SECONDS))
        response["Cache-Control"] = "public, max-age=86400"
        return response


def _bounds(request, *, max_span: float):
    """``bbox=south,west,north,east`` → floats, or an error Response."""
    try:
        south, west, north, east = (float(part) for part in (request.query_params.get("bbox") or "").split(","))
    except ValueError:
        return None, Response({"error": "bbox=south,west,north,east is required."}, status=400)
    if not (-90 <= south < north <= 90 and -180 <= west < east <= 180):
        return None, Response({"error": "bbox is out of range."}, status=400)
    if north - south > max_span or east - west > max_span * 1.5:
        return None, None
    return (south, west, north, east), None


SCHOOL_CACHE_SECONDS = 24 * 60 * 60
CATCHMENT_GRID = 0.02


def _snap(value: float, *, down: bool) -> float:
    import math

    steps = value / CATCHMENT_GRID
    return round((math.floor(steps) if down else math.ceil(steps)) * CATCHMENT_GRID, 4)


def _level(request) -> str:
    level = (request.query_params.get("level") or "").strip().lower()
    return {"elementary": "Elementary", "secondary": "Secondary"}.get(level, "")


class SchoolsMapAPIView(APIView):
    """GET /api/mls/schools/map/?bbox=south,west,north,east&level=&limit=400

    Ministry school pins inside a map viewport, with whether the board has an
    official catchment for each one. ``too_large`` asks the map to zoom in.
    """

    permission_classes = [AllowAny]

    def get(self, request):
        bounds, error = _bounds(request, max_span=1.2)
        if error is not None:
            return error
        if bounds is None:
            return Response({"too_large": True, "schools": []})
        south, west, north, east = bounds
        level = _level(request)
        try:
            limit = min(800, max(1, int(request.query_params.get("limit") or 400)))
        except ValueError:
            return Response({"error": "limit must be a number."}, status=400)
        coverage = school_catalog.board_coverage_map()
        rows = []
        truncated = False
        for school in load_schools():
            lat, lon = school.get("lat"), school.get("lon")
            if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
                continue
            if not (south <= lat <= north and west <= lon <= east):
                continue
            if level and (school.get("level") or "") != level:
                continue
            if len(rows) >= limit:
                truncated = True
                break
            row = _public_school(school)
            board_levels = coverage.get(row["board"]) or {}
            row["catchment_coverage"] = board_levels.get(row["level"]) or school_catalog.UNAVAILABLE
            rows.append(row)
        response = Response({"too_large": False, "truncated": truncated, "schools": rows})
        response["Cache-Control"] = "public, max-age=3600"
        return response


class SchoolCatchmentsAPIView(APIView):
    """GET /api/mls/schools/catchments/?bbox=south,west,north,east&level=

    Official catchment polygons overlapping a viewport (simplified rings),
    for shading on the map. Each row names its board, source dataset, the
    date the publisher last updated it and its verification status.
    """

    permission_classes = [AllowAny]

    def get(self, request):
        bounds, error = _bounds(request, max_span=0.6)
        if error is not None:
            return error
        if bounds is None:
            return Response({"too_large": True, "catchments": [], "note": school_boundaries.BOUNDARY_NOTE})
        # Snapped outward to a small grid, so nearby viewports share one entry
        # instead of loading and simplifying the polygons again.
        south, west, north, east = (
            _snap(bounds[0], down=True), _snap(bounds[1], down=True),
            _snap(bounds[2], down=False), _snap(bounds[3], down=False),
        )
        level = _level(request)

        def build():
            if school_catalog.catchments_loaded():
                return school_catalog.catchments_in_bounds(south, west, north, east, level=level, limit=250)
            return school_boundaries.file_catchments_in_bounds(south, west, north, east, level=level, limit=250)

        key = f"schools-catchments:v1:{school_catalog.data_version()}:{level}:{south}:{west}:{north}:{east}"
        rows = cache.get_or_set(key, build, SCHOOL_CACHE_SECONDS)
        response = Response({"too_large": False, "note": school_boundaries.BOUNDARY_NOTE, "catchments": rows})
        response["Cache-Control"] = "public, max-age=3600"
        return response


class SchoolDetailAPIView(APIView):
    """GET /api/mls/schools/<id>/ — one Ministry school, its catchments and board coverage."""

    permission_classes = [AllowAny]

    def get(self, request, school_id: str):
        wanted = str(school_id).strip()
        school = next((row for row in load_schools() if str(row.get("id") or "") == wanted), None)
        if school is None:
            return Response({"error": "School not found."}, status=404)
        row = _public_school(school)
        for key in ("phone", "postal_code", "enrolment", "special_condition"):
            if school.get(key) not in (None, ""):
                row[key] = school[key]
        if school_catalog.catchments_loaded():
            catchments = [
                school_catalog.catchment_payload(catchment, include_geometry=False)
                for catchment in school_catalog.catchments_for_school(wanted)
            ]
        else:
            catchments = [
                school_boundaries._area_payload(area, include_geometry=False)  # noqa: SLF001
                for area in school_boundaries._load()["by_school"].get(wanted, [])  # noqa: SLF001
            ]
        board_levels = school_catalog.board_coverage_map().get(row["board"]) or {}
        coverage = board_levels.get(row["level"]) or school_catalog.UNAVAILABLE
        response = Response({
            **SOURCE,
            "school": row,
            "catchments": catchments,
            "catchment_coverage": coverage,
            "coverage_note": (
                ""
                if catchments
                else board_levels.get("note")
                or school_catalog.board_note(row["board"], row["level"])
                or school_catalog.GENERIC_UNAVAILABLE_NOTE
            ),
            "note": school_boundaries.BOUNDARY_NOTE,
        })
        response["Cache-Control"] = "public, max-age=3600"
        return response


class SchoolCoverageAPIView(APIView):
    """GET /api/mls/schools/coverage/ — every board's catchment coverage and the datasets behind it."""

    permission_classes = [AllowAny]

    def get(self, request):
        if school_catalog.schools_loaded():
            boards = school_catalog.boards_summary()
            datasets = school_catalog.datasets_summary()
        else:
            boards = [
                {"name": name, "elementary": levels["Elementary"], "secondary": levels["Secondary"]}
                for name, levels in sorted(school_catalog.board_coverage_map().items())
            ]
            datasets = school_boundaries.sources()
        response = Response({
            "loaded_from": "database" if school_catalog.schools_loaded() else "bundled_files",
            "boards": boards,
            "datasets": datasets,
        })
        response["Cache-Control"] = "public, max-age=3600"
        return response
