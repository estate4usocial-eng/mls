"""School catalogue in the database: import, catchments, coverage, board ZIP, map APIs."""

import io
import json
import tempfile
import zipfile
from datetime import datetime
from pathlib import Path

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase

from mls.models_schools import School, SchoolBoard, SchoolCatchment, SchoolDataset
from mls.services import school_boundaries, school_catalog
from mls.services import school_catalog_load as loader
from mls.services.geo_import import (
    lcc_forward,
    lcc_inverse,
    parse_prj,
    read_geojson,
    read_kml,
    read_shapefile_zip,
    tmerc_forward,
    tmerc_inverse,
)

UTM17 = (
    'PROJCS["NAD_1983_UTM_Zone_17N",GEOGCS["GCS_North_American_1983",DATUM["D_North_American_1983",'
    'SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],'
    'PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],'
    'PARAMETER["Central_Meridian",-81.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],'
    'UNIT["Meter",1.0]]'
)
MNR_LAMBERT = (
    'PROJCS["NAD83 / Ontario MNR Lambert",GEOGCS["NAD83",DATUM["North_American_Datum_1983",'
    'SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],'
    'PROJECTION["Lambert_Conformal_Conic_2SP"],PARAMETER["standard_parallel_1",44.5],'
    'PARAMETER["standard_parallel_2",53.5],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",-85],'
    'PARAMETER["false_easting",930000],PARAMETER["false_northing",6430000],UNIT["metre",1]]'
)

# Two side-by-side squares: "west" (Alpha board catchment) and "east".
WEST = [(43.0, -80.0), (43.0, -79.5), (43.5, -79.5), (43.5, -80.0)]
EAST = [(43.0, -79.5), (43.0, -79.0), (43.5, -79.0), (43.5, -79.5)]


def _school(**overrides):
    row = {
        "id": "100001", "name": "Alpha Public School", "board": "Alpha DSB", "board_number": "B11111",
        "board_type": "Pub Dist Sch Brd (E/F)", "kind": "Public", "level": "Elementary", "language": "English",
        "grades": "JK-8", "street": "1 Main St", "city": "Alphaville", "postal_code": "A1A1A1",
        "lat": 43.25, "lon": -79.75, "g3_read": 80, "g6_read": 70,
    }
    row.update(overrides)
    return row


SCHOOLS = [
    _school(),
    _school(id="100002", name="Alpha Secondary School", level="Secondary", grades="9-12", lat=43.3, lon=-79.7),
    # Bravo DSB publishes no catchments.
    _school(id="200001", name="Bravo Public School", board="Bravo DSB", board_number="B22222", lat=43.25, lon=-79.25),
    _school(id="200002", name="Bravo Secondary School", board="Bravo DSB", board_number="B22222",
            level="Secondary", grades="9-12", lat=43.3, lon=-79.3),
]


def _area(school_id, name, level, ring, board="Alpha DSB", source="alpha"):
    lats = [p[0] for p in ring]
    lngs = [p[1] for p in ring]
    return {
        "school_id": school_id, "name": name, "board_name": name.upper(), "board": board, "level": level,
        "program": "", "grades": "", "source": source, "source_label": "Alpha District School Board",
        "bbox": [min(lats), min(lngs), max(lats), max(lngs)],
        "polygons": [[[list(p) for p in ring]]],
    }


def _load_fixture():
    loader.import_ministry_schools(
        SCHOOLS, source_url="https://example.test/sif.xlsx", source_format="xlsx", source_version="2024-25",
    )
    payload = {
        "generated_at": "2026-12-01T00:00:00+00:00",
        "sources": [{"id": "alpha", "label": "Alpha District School Board", "board": "Alpha DSB",
                     "url": "https://example.test/arcgis/rest/services/Alpha_2026_2027/FeatureServer/0",
                     "areas": 2, "linked": 2, "terms": "", "source_updated": "2026-05-01T00:00:00+00:00"}],
        "areas": [
            _area("100001", "Alpha Public School", "Elementary", WEST),
            _area("100002", "Alpha Secondary School", "Secondary", WEST),
        ],
    }
    # Only the synthetic source is configured in this payload; real board ids are recorded as not fetched.
    loader.load_catchment_payload(payload)


class ProjectionTests(SimpleTestCase):
    def test_utm_matches_known_point(self):
        proj = parse_prj(UTM17)
        x, y = tmerc_forward(43.6426, -79.3871, proj)  # CN Tower
        self.assertAlmostEqual(x, 630087, delta=10)
        self.assertAlmostEqual(y, 4833442, delta=10)
        lat, lng = tmerc_inverse(x, y, proj)
        self.assertAlmostEqual(lat, 43.6426, places=6)
        self.assertAlmostEqual(lng, -79.3871, places=6)

    def test_ontario_lambert_round_trip(self):
        proj = parse_prj(MNR_LAMBERT)
        self.assertEqual(proj.kind, "lcc")
        for lat, lng in [(43.65, -79.38), (46.49, -80.99), (48.38, -89.25)]:
            got = lcc_inverse(*lcc_forward(lat, lng, proj), proj)
            self.assertAlmostEqual(got[0], lat, places=7)
            self.assertAlmostEqual(got[1], lng, places=7)

    def test_geographic_and_missing_prj(self):
        self.assertEqual(parse_prj("").kind, "geographic")
        self.assertEqual(parse_prj('GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984"]]').kind, "geographic")


class FileReaderTests(SimpleTestCase):
    def test_geojson_and_kml(self):
        features = read_geojson({
            "type": "FeatureCollection",
            "features": [{"type": "Feature", "properties": {"NAME": "A"},
                          "geometry": {"type": "Polygon", "coordinates": [[[-80, 43], [-79, 43], [-79, 44], [-80, 43]]]}}],
        })
        self.assertEqual(features[0]["attributes"]["NAME"], "A")
        self.assertEqual(features[0]["polygons"][0][0][0], (43.0, -80.0))
        kml = (
            '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Beta PS</name>'
            '<ExtendedData><SchemaData><SimpleData name="LEVEL">Elementary</SimpleData></SchemaData></ExtendedData>'
            '<Polygon><outerBoundaryIs><LinearRing><coordinates>-80,43,0 -79,43,0 -79,44,0 -80,43,0'
            '</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>'
        )
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "areas.kml"
            path.write_text(kml, encoding="utf-8")
            features = read_kml(path)
        self.assertEqual(features[0]["attributes"]["name"], "Beta PS")
        self.assertEqual(features[0]["attributes"]["LEVEL"], "Elementary")
        self.assertEqual(len(features[0]["polygons"][0][0]), 3)


def _shapefile_zip(folder: Path, rows: list[tuple[str, str, list]], *, prj: str = UTM17) -> Path:
    """Synthetic board-boundary ZIP: polygons given in lat/lng, written in UTM 17N."""
    import shapefile

    proj = parse_prj(prj)
    shp, shx, dbf = io.BytesIO(), io.BytesIO(), io.BytesIO()
    writer = shapefile.Writer(shp=shp, shx=shx, dbf=dbf, shapeType=shapefile.POLYGON)
    writer.field("BOARD_NAME", "C", 80)
    writer.field("BOARD_NUM", "C", 10)
    for name, number, ring in rows:
        # Shapefile outer rings are clockwise in x/y: walk the ring backwards.
        points = [list(tmerc_forward(lat, lng, proj)) for lat, lng in reversed(ring)]
        writer.poly([points + [points[0]]])
        writer.record(name, number)
    writer.close()
    path = folder / "boards.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("boards/boards.shp", shp.getvalue())
        archive.writestr("boards/boards.shx", shx.getvalue())
        archive.writestr("boards/boards.dbf", dbf.getvalue())
        archive.writestr("boards/boards.prj", prj)
    return path


class SchoolCatalogTests(TestCase):
    def setUp(self):
        school_catalog.invalidate()
        school_boundaries.reset_cache()
        _load_fixture()

    def tearDown(self):
        school_catalog.invalidate()

    def test_import_creates_boards_and_schools_with_address(self):
        school = School.objects.get(ministry_id="100001")
        self.assertEqual(school.grade_range, "JK-8")
        self.assertEqual(school.address, "1 Main St, Alphaville, Ontario, A1A1A1")
        self.assertEqual(school.board.board_number, "B11111")
        dataset = SchoolDataset.objects.get(key=loader.MINISTRY_DATASET_KEY)
        self.assertEqual(dataset.record_count, 4)
        self.assertEqual(dataset.source_version, "2024-25")
        # Too few schools for the automated sanity check.
        self.assertEqual(dataset.verification_status, SchoolDataset.STATUS_UNVERIFIED)

    def test_catchment_dataset_tracks_source_and_dates(self):
        dataset = SchoolDataset.objects.get(key="catchments:alpha")
        self.assertEqual(dataset.record_count, 2)
        self.assertEqual(dataset.linked_count, 2)
        self.assertEqual(dataset.source_updated_at, datetime.fromisoformat("2026-05-01T00:00:00+00:00"))
        self.assertEqual(dataset.verification_status, SchoolDataset.STATUS_AUTOMATED)
        self.assertEqual(SchoolCatchment.objects.get(level="Elementary").school_year, "2026-2027")
        # Configured board layers missing from the payload are recorded as failed, not invented.
        self.assertEqual(SchoolDataset.objects.get(key="catchments:yrdsb").verification_status, SchoolDataset.STATUS_FAILED)

    def test_coverage_marks_boards_without_catchments_unavailable(self):
        alpha = SchoolBoard.objects.get(name="Alpha DSB")
        bravo = SchoolBoard.objects.get(name="Bravo DSB")
        self.assertEqual((alpha.elementary_coverage, alpha.secondary_coverage), ("available", "available"))
        self.assertEqual((bravo.elementary_coverage, bravo.secondary_coverage), ("unavailable", "unavailable"))

    def test_locked_coverage_is_kept(self):
        SchoolBoard.objects.filter(name="Bravo DSB").update(coverage_locked=True, elementary_coverage="restricted")
        loader.recompute_coverage()
        self.assertEqual(SchoolBoard.objects.get(name="Bravo DSB").elementary_coverage, "restricted")

    def test_zoned_reads_database(self):
        hits = school_boundaries.zoned_schools(43.25, -79.75)
        self.assertEqual([hit["school_id"] for hit in hits], ["100001", "100002"])
        self.assertEqual(school_boundaries.zoned_schools(43.25, -79.25), [])
        self.assertEqual(school_boundaries.school_ids_with_boundary(), {"100001", "100002"})
        boundary = school_boundaries.boundary_for_school("100001")
        self.assertGreaterEqual(len(boundary["ring"]), 3)
        self.assertEqual(boundary["dataset"]["key"], "catchments:alpha")

    def test_no_nearest_school_stand_in_where_board_has_no_catchments(self):
        response = self.client.get("/api/mls/schools/zoned/", {"lat": 43.25, "lon": -79.26})
        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertFalse(body["covered"])
        self.assertEqual(body["schools"], [])
        bravo = next(row for row in body["coverage"]["boards"] if row["board"] == "Bravo DSB")
        self.assertEqual(bravo["elementary"], "unavailable")
        self.assertTrue(bravo["note"])
        self.assertEqual(body["coverage"]["levels"]["elementary"], "unavailable")

    def test_assigned_inside_catchment(self):
        body = self.client.get("/api/mls/schools/zoned/", {"lat": 43.25, "lon": -79.74}).json()
        self.assertTrue(body["covered"])
        alpha = next(row for row in body["coverage"]["boards"] if row["board"] == "Alpha DSB")
        self.assertEqual((alpha["elementary"], alpha["secondary"]), ("assigned", "assigned"))

    def test_board_boundary_zip_import_and_territory_coverage(self):
        with tempfile.TemporaryDirectory() as folder:
            path = _shapefile_zip(Path(folder), [
                ("Alpha District School Board", "", WEST),
                ("Bravo District School Board", "B22222", EAST),
                ("Charlie District School Board", "B99999", [(44.0, -80.0), (44.0, -79.0), (44.5, -79.5)]),
            ])
            layers = read_shapefile_zip(path)
            self.assertEqual(len(layers[0]["features"]), 3)
            first = layers[0]["features"][0]["polygons"][0][0]
            self.assertTrue(all(43.0 - 1e-6 <= lat <= 43.5 + 1e-6 for lat, _ in first))
            call_command("import_board_boundaries", str(path), "--source-updated", "2025-09-01", stdout=io.StringIO())

        alpha = SchoolBoard.objects.get(name="Alpha DSB")
        self.assertIsNotNone(alpha.territory)
        self.assertAlmostEqual(alpha.min_lat, 43.0, places=4)
        dataset = SchoolDataset.objects.get(kind=SchoolDataset.KIND_BOARD_BOUNDARIES)
        self.assertEqual(dataset.linked_count, 2)
        self.assertIn("Charlie", dataset.verification_notes)
        self.assertEqual(dataset.verification_status, SchoolDataset.STATUS_UNVERIFIED)

        # Inside Bravo's territory only Bravo applies, and it has no catchments.
        coverage = school_catalog.coverage_at(43.25, -79.25, [])
        self.assertEqual(coverage["territory_source"], "board_boundary")
        self.assertEqual([row["board"] for row in coverage["boards"]], ["Bravo DSB"])
        self.assertEqual(coverage["boards"][0]["secondary"], "unavailable")

    def test_board_zip_dry_run_saves_nothing(self):
        with tempfile.TemporaryDirectory() as folder:
            path = _shapefile_zip(Path(folder), [("Alpha DSB", "B11111", WEST)])
            call_command("import_board_boundaries", str(path), "--dry-run", stdout=io.StringIO())
        self.assertIsNone(SchoolBoard.objects.get(name="Alpha DSB").territory)
        self.assertFalse(SchoolDataset.objects.filter(kind=SchoolDataset.KIND_BOARD_BOUNDARIES).exists())

    def test_catchment_file_import_for_a_new_board(self):
        geojson = {
            "type": "FeatureCollection",
            "features": [{
                "type": "Feature",
                "properties": {"SCHOOL": "Bravo P.S.", "PANEL": "Elementary"},
                "geometry": {"type": "Polygon", "coordinates": [[[lng, lat] for lat, lng in EAST + [EAST[0]]]]},
            }],
        }
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "bravo.geojson"
            path.write_text(json.dumps(geojson), encoding="utf-8")
            call_command(
                "import_catchment_file", str(path), "--board", "Bravo DSB", "--key", "catchments:bravo-elem",
                "--level-field", "PANEL", "--name-field", "SCHOOL", "--source-updated", "2026-04-01",
                stdout=io.StringIO(),
            )
        catchment = SchoolCatchment.objects.get(dataset__key="catchments:bravo-elem")
        self.assertEqual(catchment.school_ministry_id, "200001")
        self.assertEqual(SchoolBoard.objects.get(name="Bravo DSB").elementary_coverage, "available")
        self.assertEqual(SchoolBoard.objects.get(name="Bravo DSB").secondary_coverage, "unavailable")

    def test_map_endpoints(self):
        body = self.client.get("/api/mls/schools/map/", {"bbox": "43.0,-80.0,43.5,-79.0"}).json()
        by_id = {row["id"]: row for row in body["schools"]}
        self.assertEqual(by_id["100001"]["catchment_coverage"], "available")
        self.assertEqual(by_id["200001"]["catchment_coverage"], "unavailable")
        self.assertEqual(by_id["100001"]["grades"], "JK-8")
        self.assertTrue(self.client.get("/api/mls/schools/map/", {"bbox": "40,-85,45,-75"}).json()["too_large"])
        self.assertEqual(self.client.get("/api/mls/schools/map/", {"bbox": "x"}).status_code, 400)

        body = self.client.get("/api/mls/schools/catchments/", {"bbox": "43.1,-79.9,43.4,-79.6", "level": "elementary"}).json()
        self.assertEqual(len(body["catchments"]), 1)
        self.assertGreaterEqual(len(body["catchments"][0]["rings"][0]), 3)
        self.assertEqual(body["catchments"][0]["dataset"]["verification"], "automated")

        detail = self.client.get("/api/mls/schools/200001/").json()
        self.assertEqual(detail["catchments"], [])
        self.assertEqual(detail["catchment_coverage"], "unavailable")
        self.assertTrue(detail["coverage_note"])
        self.assertEqual(self.client.get("/api/mls/schools/999999/").status_code, 404)

        coverage = self.client.get("/api/mls/schools/coverage/").json()
        self.assertEqual(coverage["loaded_from"], "database")
        self.assertIn("catchments:alpha", {row["key"] for row in coverage["datasets"]})

    def test_verify_command(self):
        call_command("verify_school_dataset", "catchments:alpha", "--by", "QA", stdout=io.StringIO())
        dataset = SchoolDataset.objects.get(key="catchments:alpha")
        self.assertEqual(dataset.verification_status, SchoolDataset.STATUS_VERIFIED)
        self.assertEqual(dataset.verified_by, "QA")
        call_command("verify_school_dataset", "catchments:alpha", "--status", "stale", "--deactivate", stdout=io.StringIO())
        school_catalog.invalidate()
        self.assertEqual(school_boundaries.zoned_schools(43.25, -79.75), [])
        self.assertEqual(SchoolBoard.objects.get(name="Alpha DSB").elementary_coverage, "unavailable")


class WorkbookTests(TestCase):
    def test_parse_workbook(self):
        import openpyxl

        headers = [
            "Board Number", "Board Name", "Board Type", "School Number", "School Name", "School Type",
            "School Special Condition Code", "School Level", "School Language", "Grade Range", "Building Suite",
            "P.O. Box", "Street", "Municipality", "City", "Province", "Postal Code", "Phone Number",
            "School Website", "Board Website", "Enrolment", "Latitude", "Longitude",
            "Percentage of Grade 3 Students Achieving the Provincial Standard in Reading", "Extract Date",
        ]
        workbook = openpyxl.Workbook()
        sheet = workbook.active
        sheet.append(headers)
        sheet.append([
            "B11111", "Alpha DSB", "Pub Dist Sch Brd (E/F)", "019186", "Anna School", "Public", "Not applicable",
            "Elementary", "English", "JK-8", None, None, "250 Mark St", "Town", "Sault Ste Marie", "Ontario",
            "P6A 3M7", "705-945-7106", "http://example.test", "http://board.test", "295", 46.5, -84.28, "94%",
            datetime(2026, 10, 16),
        ])
        sheet.append(["Note: NA = not available"])
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "sif.xlsx"
            workbook.save(path)
            schools, meta = loader.parse_sif_workbook(path)
        self.assertEqual(len(schools), 1)
        school = schools[0]
        self.assertEqual((school["id"], school["grades"], school["postal_code"]), ("019186", "JK-8", "P6A3M7"))
        self.assertEqual((school["g3_read"], school["g6_read"], school["enrolment"]), (94, None, 295))
        self.assertEqual(meta["source_updated_at"].date().isoformat(), "2026-10-16")


class BoardMatchTests(SimpleTestCase):
    def test_board_key_expands_ministry_abbreviations(self):
        self.assertEqual(loader.board_key("Toronto CDSB"), loader.board_key("Toronto Catholic District School Board"))
        self.assertEqual(loader.board_key("DSB Niagara"), loader.board_key("District School Board of Niagara"))
        self.assertNotEqual(loader.board_key("Toronto DSB"), loader.board_key("Toronto CDSB"))
