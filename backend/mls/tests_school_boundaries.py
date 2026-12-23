from unittest import mock

from django.test import SimpleTestCase

from mls.services import school_boundaries
from mls.services.geometry import (
    point_in_multipolygon,
    point_in_polygon,
    simplify_ring,
    simplify_to_max,
)
from mls.services.school_boundary_build import (
    BoundarySource,
    _rings_to_polygons,
    match_school,
    name_score,
)

SQUARE = [(43.0, -80.0), (43.0, -79.0), (44.0, -79.0), (44.0, -80.0)]
HOLE = [(43.4, -79.6), (43.6, -79.6), (43.6, -79.4), (43.4, -79.4)]


def _area(**overrides):
    polygons = overrides.pop("polygons", [[SQUARE]])
    row = {
        "school_id": "111",
        "name": "Square Public School",
        "board": "Test DSB",
        "level": "Elementary",
        "program": "",
        "source": "test",
        "source_label": "Test DSB",
        "bbox": [43.0, -80.0, 44.0, -79.0],
        "polygons": polygons,
    }
    row.update(overrides)
    return row


class GeometryTests(SimpleTestCase):
    def test_point_in_polygon_respects_holes(self):
        polygon = [SQUARE, HOLE]
        self.assertTrue(point_in_polygon(43.2, -79.8, polygon))
        self.assertFalse(point_in_polygon(43.5, -79.5, polygon))  # in the hole
        self.assertFalse(point_in_polygon(45.0, -79.5, polygon))

    def test_multipolygon_matches_any_part(self):
        island = [(45.0, -80.0), (45.0, -79.9), (45.1, -79.9)]
        self.assertTrue(point_in_multipolygon(45.02, -79.97, [[SQUARE], [island]]))

    def test_simplify_keeps_corners_and_drops_collinear_points(self):
        dense = []
        for i in range(10):
            dense.append((43.0, -80.0 + i * 0.1))
        for i in range(10):
            dense.append((43.0 + i * 0.1, -79.0))
        for i in range(10):
            dense.append((44.0, -79.0 - i * 0.1))
        for i in range(10):
            dense.append((44.0 - i * 0.1, -80.0))
        simplified = simplify_ring(dense, 0.0001)
        self.assertEqual(sorted(simplified), sorted(SQUARE))

    def test_simplify_to_max_caps_points(self):
        import math

        circle = [
            (43.5 + 0.1 * math.sin(i / 500 * 2 * math.pi), -79.5 + 0.1 * math.cos(i / 500 * 2 * math.pi))
            for i in range(500)
        ]
        self.assertLessEqual(len(simplify_to_max(circle, 96)), 96)
        self.assertGreaterEqual(len(simplify_to_max(circle, 96)), 20)

    def test_esri_rings_become_polygons_with_holes(self):
        # Esri: outer clockwise, hole counter-clockwise, as [x=lng, y=lat].
        outer = [[-80, 43], [-80, 44], [-79, 44], [-79, 43], [-80, 43]]
        hole = [[-79.6, 43.4], [-79.4, 43.4], [-79.4, 43.6], [-79.6, 43.6], [-79.6, 43.4]]
        polygons = _rings_to_polygons([outer, hole])
        self.assertEqual(len(polygons), 1)
        self.assertEqual(len(polygons[0]), 2)


class MatchingTests(SimpleTestCase):
    source = BoundarySource("t", "Test", "Hamilton-Wentworth DSB", "https://x", "Elementary")

    def test_name_score_ignores_school_type_words(self):
        self.assertEqual(name_score("BALACLAVA", "Balaclava Public School"), 1.0)
        self.assertEqual(name_score("St. Thomas", "Saint Thomas Catholic Elementary School"), 1.0)
        self.assertEqual(name_score("Ancaster Meadow", "Balaclava Public School"), 0.0)

    def test_match_prefers_ministry_number(self):
        school = {"id": "555", "name": "Other", "board": "x", "level": "Elementary"}
        found = match_school("Whatever", "555", self.source, "Elementary", [[SQUARE]], {"555": school}, {})
        self.assertIs(found, school)

    def test_match_by_name_within_board_and_level(self):
        right = {"id": "1", "name": "Balaclava Public School", "lat": 43.5, "lon": -79.5}
        wrong = {"id": "2", "name": "Bellmoore Public School", "lat": 43.5, "lon": -79.5}
        by_board = {("Hamilton-Wentworth DSB", "Elementary"): [wrong, right]}
        found = match_school("BALACLAVA", "", self.source, "Elementary", [[SQUARE]], {}, by_board)
        self.assertIs(found, right)

    def test_no_match_when_name_differs_and_pin_outside(self):
        far = {"id": "3", "name": "Unrelated School", "lat": 50.0, "lon": -70.0}
        by_board = {("Hamilton-Wentworth DSB", "Elementary"): [far]}
        self.assertIsNone(match_school("BALACLAVA", "", self.source, "Elementary", [[SQUARE]], {}, by_board))


class LookupTests(SimpleTestCase):
    def _payload(self, areas):
        by_school = {}
        for area in areas:
            by_school.setdefault(area["school_id"], []).append(area)
        return {"areas": areas, "by_school": by_school, "sources": [], "generated_at": None}

    def test_zoned_schools_lists_every_catchment_containing_the_point(self):
        areas = [
            _area(),
            _area(school_id="222", name="Square Secondary", level="Secondary"),
            _area(school_id="333", name="Hole School", polygons=[[SQUARE, HOLE]]),
        ]
        hits = school_boundaries.zoned_schools(43.5, -79.5, areas=areas)
        names = [hit["name"] for hit in hits]
        self.assertEqual(names, ["Square Public School", "Square Secondary"])
        self.assertNotIn("polygons", hits[0])

    def test_boundary_prefers_the_regular_program(self):
        areas = [
            _area(program="French Immersion"),
            _area(program=""),
        ]
        with mock.patch.object(school_boundaries, "_load", return_value=self._payload(areas)):
            boundary = school_boundaries.boundary_for_school("111")
            french = school_boundaries.boundary_for_school("111", program="French Immersion")
        self.assertEqual(boundary["program"], "")
        self.assertEqual(french["program"], "French Immersion")
        self.assertGreaterEqual(len(boundary["ring"]), 3)
        self.assertEqual(boundary["programs"], ["", "French Immersion"])

    def test_boundary_missing_school_is_none(self):
        with mock.patch.object(school_boundaries, "_load", return_value=self._payload([])):
            self.assertIsNone(school_boundaries.boundary_for_school("999"))


class EndpointTests(SimpleTestCase):
    def test_boundary_404_and_zoned_shape(self):
        payload = {"areas": [_area()], "by_school": {"111": [_area()]}, "sources": [], "generated_at": None}
        with mock.patch.object(school_boundaries, "_load", return_value=payload):
            missing = self.client.get("/api/mls/schools/999/boundary/")
            found = self.client.get("/api/mls/schools/111/boundary/")
            zoned = self.client.get("/api/mls/schools/zoned/?lat=43.5&lon=-79.5")
            outside = self.client.get("/api/mls/schools/zoned/?lat=10&lon=10")
            bad = self.client.get("/api/mls/schools/zoned/?lat=x&lon=1")
        self.assertEqual(missing.status_code, 404)
        self.assertEqual(found.status_code, 200)
        self.assertEqual(found.json()["boundary"]["school_id"], "111")
        self.assertTrue(zoned.json()["covered"])
        self.assertEqual(zoned.json()["schools"][0]["school_id"], "111")
        self.assertFalse(outside.json()["covered"])
        self.assertEqual(bad.status_code, 400)
