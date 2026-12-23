"""The client's home-evaluation and sold-comparables formulas (client_cma)."""
from datetime import date, timedelta

from django.test import SimpleTestCase

from mls.services.valuation import client_cma as cma

TODAY = date(2026, 12, 16)


def _trend(start_price=100.0, end_price=102.0, months=12):
    """Monthly median series rising linearly from start to end."""
    series = []
    for i in range(months):
        year, month = divmod((2025 * 12 + 11) + i, 12)  # Dec 2025 .. Nov 2026
        price = start_price + (end_price - start_price) * i / (months - 1)
        series.append({"month": f"{year:04d}-{month + 1:02d}", "median_sold_price": price})
    return {"series": series, "source": "sold_close_price"}


def _comp(key, *, price=800_000, sqft=1600, beds=3, baths=2, km=0.5, days=30, kind="detached", lot=4000, **extra):
    row = {
        "listing_key": key,
        "close_price": price,
        "price": price,
        "living_area": sqft,
        "bedrooms_total": beds,
        "bathrooms_total_integer": baths,
        "parking_total": 2,
        "distance_km": km,
        "latitude": 43.6,
        "longitude": -79.6,
        "event_date": (TODAY - timedelta(days=days)).isoformat(),
        "type_class": kind,
        "lot_sqft": lot,
        "source": "sold",
        "unparsed_address": f"{key} Main St",
        "city_region": "Bram West",
    }
    row.update(extra)
    return row


SUBJECT = {
    "type_class": "detached",
    "living_area": 1600,
    "bedrooms_total": 3,
    "bathrooms_total": 2,
    "lot_sqft": 4000,
    "parking_total": 2,
    "city_region": "Bram West",
}


class TypeClassTests(SimpleTestCase):
    def test_ddf_single_family_uses_structure_type(self):
        self.assertEqual(cma.home_type_class("Single Family", "House", False), "detached")
        self.assertEqual(cma.home_type_class("Single Family", "House", True), "semi")
        self.assertEqual(cma.home_type_class("Single Family", "Apartment"), "condo_apt")
        self.assertEqual(cma.home_type_class("Single Family", "Row / Townhouse"), "townhouse")

    def test_trreb_subtypes(self):
        self.assertEqual(cma.home_type_class("Att/Row/Townhouse"), "townhouse")
        self.assertEqual(cma.home_type_class("Condo Townhouse"), "condo_town")
        self.assertEqual(cma.home_type_class("Condo Apartment"), "condo_apt")
        self.assertEqual(cma.home_type_class("Semi-Detached "), "semi")
        self.assertEqual(cma.home_type_class("Detached"), "detached")


class FormulaTests(SimpleTestCase):
    def test_market_adjustment_matches_spec_example(self):
        # $800,000 sold when the index was 100; index now 102 → $816,000.
        index = cma.PriceIndex({"2026-01": 100.0, "2026-02": 100.0, "2026-03": 101.0, "2026-04": 102.0}, 102.0, "2026-04", "t", 0.02)
        factor, at_sale = index.factor(date(2026, 1, 20))
        self.assertAlmostEqual(800_000 * factor, 816_000)
        self.assertEqual(at_sale, 100.0)

    def test_superior_comparable_is_adjusted_down(self):
        comp = dict(_comp("big", sqft=2000, beds=4), _current=900_000.0)
        rates = {"sqft": 250.0, "bedrooms": 15_000.0, "bathrooms": 12_000.0, "lot": 20.0, "parking": 8_000.0}
        adj = cma.adjustments(SUBJECT, comp, rates)
        self.assertEqual(adj["amounts"]["size"], (1600 - 2000) * 250.0)
        self.assertEqual(adj["amounts"]["bedrooms"], -15_000.0)
        self.assertLess(adj["net"], 0)

    def test_net_adjustment_is_capped(self):
        comp = dict(_comp("huge", sqft=5000), _current=400_000.0)
        rates = {"sqft": 300.0, "bedrooms": 0.0, "bathrooms": 0.0, "lot": 0.0, "parking": 0.0}
        adj = cma.adjustments(SUBJECT, comp, rates)
        self.assertTrue(adj["capped"])
        self.assertAlmostEqual(abs(adj["net"]), 0.25 * 400_000, places=2)

    def test_identical_recent_neighbour_scores_near_one(self):
        comp = dict(_comp("twin", km=0.0, days=0), _sold_on=TODAY)
        score, match = cma.similarity(SUBJECT, comp, TODAY)
        self.assertAlmostEqual(score, 1.0, places=3)
        self.assertEqual(match["type"], 1.0)

    def test_condo_drops_the_lot_factor(self):
        condo = {**SUBJECT, "type_class": "condo_apt", "lot_sqft": None}
        comp = dict(_comp("unit", kind="condo_apt", lot=None, km=0.0, days=0), _sold_on=TODAY)
        _, match = cma.similarity(condo, comp, TODAY)
        self.assertIsNone(match["lot"])


class PipelineTests(SimpleTestCase):
    def test_search_starts_tight_and_keeps_exact_type(self):
        near = [_comp(f"n{i}", km=0.3 + i * 0.1) for i in range(5)]
        far = [_comp(f"f{i}", km=3.0) for i in range(5)]
        other_type = [_comp(f"c{i}", km=0.2, kind="condo_apt") for i in range(5)]
        pool = cma.clean_candidates(near + far + other_type, TODAY)
        comps, search = cma.search_comparables(SUBJECT, pool, TODAY)
        self.assertEqual({c["listing_key"] for c in comps}, {f"n{i}" for i in range(5)})
        self.assertEqual(search["radius_km"], 1.0)
        self.assertEqual(search["months"], 6)

    def test_search_widens_when_too_few(self):
        pool = cma.clean_candidates([_comp("a", km=0.5), _comp("b", km=1.5), _comp("c", km=1.8), _comp("d", km=4.0), _comp("e", km=4.5)], TODAY)
        comps, search = cma.search_comparables(SUBJECT, pool, TODAY)
        self.assertEqual(len(comps), 5)
        self.assertEqual(search["radius_km"], 5.0)
        self.assertTrue(search["relaxed"])

    def test_asking_prices_and_duplicates_are_excluded(self):
        rows = [_comp("a"), _comp("a"), _comp("p", source="sold_proxy"), _comp("z", price=10_000)]
        pool = cma.clean_candidates(rows, TODAY)
        self.assertEqual([row["listing_key"] for row in pool], ["a"])

    def test_full_valuation_blends_comparables_and_history(self):
        comps = [_comp(f"s{i}", price=800_000 + i * 10_000, km=0.2 + 0.1 * i, days=20 + i * 5) for i in range(6)]
        subject = {**SUBJECT, "last_sold_price": 700_000, "last_sold_date": "2026-01-15"}
        result = cma.value_home(subject, comps, _trend(), today=TODAY)
        self.assertEqual(result["summary"]["count"], 6)
        self.assertEqual(result["final_weights"], {"comparables": 0.8, "historical": 0.2})
        expected = 0.8 * result["comparable_value"] + 0.2 * result["historical"]["value"]
        self.assertAlmostEqual(result["final_value"], round(expected, 2), places=1)
        margin = result["uncertainty_margin"]
        self.assertAlmostEqual(result["low"], round(result["final_value"] * (1 - margin), 2), places=1)
        self.assertAlmostEqual(result["high"], round(result["final_value"] * (1 + margin), 2), places=1)
        self.assertIn(result["confidence"], {"high", "medium"})
        first = result["comparables"][0]
        for key in ("sold_price", "market_adjusted_price", "similarity", "adjustments", "adjusted_value", "price_per_sqft", "source"):
            self.assertIn(key, first)
        summary = result["summary"]
        self.assertEqual(summary["lowest_sold_price"], 800_000)
        self.assertEqual(summary["highest_sold_price"], 850_000)

    def test_unreliable_previous_sale_is_left_out(self):
        comps = [_comp(f"s{i}", km=0.3, days=30) for i in range(5)]
        subject = {**SUBJECT, "last_sold_price": 200_000, "last_sold_date": "2026-03-01"}
        result = cma.value_home(subject, comps, _trend(), today=TODAY)
        self.assertFalse(result["historical"]["used"])
        self.assertTrue(result["historical"]["excluded_reason"])
        self.assertEqual(result["final_value"], result["comparable_value"])

    def test_too_few_sales_is_not_a_confident_valuation(self):
        result = cma.value_home(SUBJECT, [_comp("only", km=0.4)], _trend(), today=TODAY)
        self.assertEqual(result["confidence"], "insufficient")
        self.assertGreaterEqual(result["uncertainty_margin"], 0.15)
