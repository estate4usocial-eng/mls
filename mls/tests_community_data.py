"""Community tab data: StatCan census profile, OpenStreetMap places, TRREB asking prices.

Pure logic only (no database), so these run without a test database.
"""

from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

from mls.services import census_import as ci
from mls.services import nearby_amenities as na
from mls.services.overpass import OverpassUnavailable, run_query


def _census_values(overrides=None):
    """A small, internally consistent FSA (counts are StatCan-style)."""
    values = {
        ci.POPULATION: 1000,
        ci.MEDIAN_AGE: 38.5,
        ci.AVG_HOUSEHOLD_SIZE: 2.5,
        ci.AVG_HOUSEHOLD_INCOME: 112345,
        ci.AVG_DWELLING_VALUE: 950000,
        1400: 400, 1402: 100,  # renters 25%
        1513: 1000, 1515: 300,  # immigrants 30%
        1404: 400, 1405: 40,  # condos 10%
        78: 200, 81: 80, 84: 10, 86: 30,  # families with children 60%
        2223: 800, 2227: 200,  # not in labour force 25%
        8: 1000, 9: 150, 14: 60, 15: 60, 16: 70, 17: 70, 18: 70, 19: 70,
        20: 70, 21: 70, 22: 70, 23: 70, 24: 180,
        1669: 1000, 1671: 300, 1672: 200, 1673: 100, 1683: 400,
        721: 1000, 724: 700, 725: 50, 900: 120, 901: 80,
    }
    values.update(overrides or {})
    return values


class CensusProfileTests(SimpleTestCase):
    languages = {900: "Punjabi", 901: "Mandarin"}

    def test_profile_uses_census_counts_and_totals(self):
        profile = ci.build_profile(_census_values(), self.languages)
        self.assertEqual(profile["population"], 1000)
        self.assertEqual(profile["medianAge"], 38.5)
        self.assertEqual(profile["averageHouseholdIncome"], "$112,345")
        self.assertEqual(profile["avgHomeValue"], "$950,000")
        self.assertEqual(profile["rentersPct"], "25.0%")
        self.assertEqual(profile["immigrantsPct"], "30.0%")
        self.assertEqual(profile["condosPct"], "10.0%")
        self.assertEqual(profile["householdsWithChildrenPct"], "60.0%")
        self.assertEqual(profile["notInLabourForcePct"], "25.0%")
        self.assertTrue(profile["disclaimer"].startswith("Source: Statistics Canada"))

    def test_age_bands_sum_to_the_whole_population(self):
        profile = ci.build_profile(_census_values(), self.languages)
        ages = {row["range"]: row["value"] for row in profile["ageDistribution"]}
        self.assertEqual(ages, {"0-14": 15.0, "15-24": 12.0, "25-44": 28.0, "45-64": 28.0, "65+": 18.0})

    def test_languages_lead_with_official_then_largest_then_other(self):
        profile = ci.build_profile(_census_values(), self.languages)
        rows = profile["languageDistribution"]
        self.assertEqual([r["range"] for r in rows], ["English", "French", "Punjabi", "Mandarin", "Other"])
        self.assertEqual(rows[-1]["value"], 5.0)

    def test_visible_minority_groups_ranked_with_remainder_as_other(self):
        profile = ci.build_profile(_census_values(), self.languages)
        names = [r["range"] for r in profile["ethnicityDistribution"]]
        self.assertEqual(names[0], "Not a visible minority")
        self.assertIn("South Asian", names)

    def test_no_residents_means_no_profile(self):
        self.assertIsNone(ci.build_profile(_census_values({ci.POPULATION: 0}), self.languages))
        self.assertIsNone(ci.build_profile({}, self.languages))

    def test_a_suppressed_band_drops_the_whole_distribution(self):
        values = _census_values()
        del values[24]  # 65+ suppressed
        profile = ci.build_profile(values, self.languages)
        self.assertEqual(profile["ageDistribution"], [])

    def test_suppressed_share_is_none_not_zero(self):
        values = _census_values()
        del values[1402]
        self.assertIsNone(ci.build_profile(values, self.languages)["rentersPct"])

    def test_needed_ids_cover_every_field(self):
        ids = set(ci.needed_ids([900]))
        for needed in (1, 40, 56, 238, 1475, 1402, 1400, 246, 266, 1669, 1683, 721, 724, 900):
            self.assertIn(needed, ids)


class NearbyPlacesTests(SimpleTestCase):
    def test_neighbourhood_is_the_cell_and_its_eight_neighbours(self):
        keys = na.neighbourhood(43.6426, -79.3871)
        self.assertEqual(len(set(keys)), 9)
        self.assertIn(na.cell_key(43.6426, -79.3871), keys)

    def test_cells_are_wider_than_the_search_radius(self):
        # One cell each way must cover MAX_RADIUS_M from any point in the cell.
        self.assertGreater(na.CELL_LAT * 111_000, na.MAX_RADIUS_M)
        self.assertGreater(na.CELL_LON * 111_000 * 0.70, na.MAX_RADIUS_M)  # cos(45.6°)

    def test_elements_become_categorised_places_with_their_cell(self):
        elements = [
            {"type": "node", "id": 1, "lat": 43.64, "lon": -79.38, "tags": {"name": "Rabba", "shop": "supermarket"}},
            {"type": "way", "id": 2, "center": {"lat": 43.641, "lon": -79.381}, "tags": {"name": "Roundhouse Park", "leisure": "park"}},
            {"type": "node", "id": 3, "lat": 43.645, "lon": -79.38, "tags": {"name": "Union", "railway": "station"}},
            {"type": "node", "id": 4, "lat": 43.64, "lon": -79.38, "tags": {"shop": "supermarket"}},  # unnamed
            {"type": "node", "id": 5, "lat": 43.64, "lon": -79.38, "tags": {"name": "Bank", "amenity": "bank"}},
        ]
        places = {p["osm_id"]: p for p in na.places_from_elements(elements)}
        self.assertEqual(set(places), {"n1", "w2", "n3"})
        self.assertEqual(places["w2"]["category"], "parks")
        self.assertTrue(places["n3"]["is_station"])
        self.assertEqual(places["n1"]["cell"], na.cell_key(43.64, -79.38))

    def test_places_near_filters_by_radius_sorts_and_dedupes(self):
        def place(name, category, lat, lon, station=False):
            return SimpleNamespace(name=name, category=category, latitude=lat, longitude=lon, address="", is_station=station)

        origin = (43.6400, -79.3800)
        places = [
            place("Far Cafe", "cafes", 43.6600, -79.3800),  # ~2.2 km
            place("Second Cup", "cafes", 43.6410, -79.3800),  # ~110 m
            place("Second Cup", "cafes", 43.6405, -79.3800),  # duplicate name, nearer
            place("King St / Bay St", "transit", 43.6401, -79.3800),
            place("Union", "transit", 43.6450, -79.3800, station=True),
        ]
        grouped = na.places_near(places, *origin, 1500)
        self.assertEqual([r["name"] for r in grouped["cafes"]], ["Second Cup"])
        self.assertLess(grouped["cafes"][0]["distance_m"], 100)
        # Stations lead the transit list even when a bus stop is nearer.
        self.assertEqual([r["name"] for r in grouped["transit"]], ["Union", "King St / Bay St"])

    def test_bbox_query_asks_for_every_category(self):
        query = na.build_query(na._bbox(["2909:-3970"]))
        for needle in ("supermarket", "cafe", '"leisure"="park"', "railway", "bus_stop", "out center"):
            self.assertIn(needle, query)


class OverpassFallbackTests(SimpleTestCase):
    def _response(self, status=200, payload=None, error=None):
        response = mock.Mock(status_code=status)
        if status >= 400:
            import requests

            response.raise_for_status.side_effect = requests.HTTPError(response=response)
        else:
            response.raise_for_status.return_value = None
        if error:
            response.json.side_effect = error
        else:
            response.json.return_value = payload
        return response

    @mock.patch("mls.services.overpass.servers", return_value=("https://a", "https://b", "https://c"))
    @mock.patch("mls.services.overpass.requests.post")
    def test_skips_busy_and_html_answers_and_takes_the_first_good_one(self, post, _servers):
        post.side_effect = [
            self._response(502),
            self._response(200, error=ValueError("HTML error page")),
            self._response(200, {"elements": [{"id": 1}]}),
        ]
        self.assertEqual(run_query("q"), [{"id": 1}])

    @mock.patch("mls.services.overpass.servers", return_value=("https://a",))
    @mock.patch("mls.services.overpass.requests.post")
    def test_raises_when_every_server_fails(self, post, _servers):
        post.return_value = self._response(504)
        with self.assertRaises(OverpassUnavailable):
            run_query("q")


class AskingPricesTests(SimpleTestCase):
    @mock.patch("mls.services.ampre_client.fetch_property_page")
    @mock.patch("mls.services.ampre_client.fetch_property_count")
    def test_median_is_the_middle_row_of_the_price_sorted_listings(self, count, page):
        from mls.views_market import _median_list_price

        count.return_value = 7
        page.return_value = [{"ListPrice": 800000}, {"ListPrice": 810000}]
        self.assertEqual(_median_list_price("scope"), (7, 800000.0))
        kwargs = page.call_args.kwargs
        self.assertEqual(kwargs["skip"], 3)
        self.assertEqual(kwargs["orderby"], "ListPrice asc,ListingKey asc")
        self.assertIn("ListPrice ge 10000", count.call_args.args[0])

    @mock.patch("mls.services.ampre_client.fetch_property_page")
    @mock.patch("mls.services.ampre_client.fetch_property_count")
    def test_even_count_averages_the_two_middle_rows(self, count, page):
        from mls.views_market import _median_list_price

        count.return_value = 6
        page.return_value = [{"ListPrice": 800000}, {"ListPrice": 820000}]
        self.assertEqual(_median_list_price("scope"), (6, 810000.0))
        self.assertEqual(page.call_args.kwargs["skip"], 2)

    @mock.patch("mls.services.ampre_client.fetch_property_page")
    @mock.patch("mls.services.ampre_client.fetch_property_count", return_value=0)
    def test_no_listings_means_no_median_and_no_row_fetch(self, _count, page):
        from mls.views_market import _median_list_price

        self.assertEqual(_median_list_price("scope"), (0, None))
        page.assert_not_called()

    @mock.patch("mls.views_market._median_list_price", return_value=(100, 750000.0))
    def test_payload_has_whole_months_and_todays_actives(self, _median):
        from mls.views_market import build_asking_prices

        payload = build_asking_prices("Toronto", 12)
        # The window's first month is partial and the current one still
        # running; only whole months are charted (11 or 12 of them).
        self.assertIn(len(payload["months"]), (11, 12))
        self.assertTrue(all(len(m["month"]) == 7 for m in payload["months"]))
        self.assertEqual(payload["active"], {"count": 100, "median_list_price": 750000.0})
        self.assertEqual(payload["months"][-1]["median_list_price"], 750000.0)
