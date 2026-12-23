from datetime import timedelta

from django.core.cache import cache
from django.http import QueryDict
from django.test import TestCase
from django.utils import timezone

from mls.models import Property
from mls.services.listing_search import search_queryset
from mls.views_market import _all_city_counts


def _home(key, city, **extra):
    values = {
        "listing_key": key,
        "listing_id": key,
        "city": city,
        "state_or_province": "Ontario",
        "standard_status": "Active",
        "list_price": 500000,
        "txn_type": "sale",
    }
    values.update(extra)
    return Property.objects.create(**values)


def _search_count(city, **params):
    query = QueryDict(mutable=True)
    query.update({"city": city, **{k: str(v) for k, v in params.items()}})
    qs, _ = search_queryset(query, allow_delisted=False)
    return qs.count()


class AllCityCountsTests(TestCase):
    def setUp(self):
        cache.clear()
        recent = timezone.now() - timedelta(days=10)
        old = timezone.now() - timedelta(days=200)
        _home("B1", "Belleville")
        _home("B2", "Belleville (Downtown)")
        _home("B3", "Belleville", txn_type="rent", list_price=2400, lease_amount=2400)
        _home("B4", "Belleville", standard_status="Closed", close_price=480000, close_date=recent)
        _home("B5", "Belleville", standard_status="Closed", close_price=470000, close_date=old)
        _home("S1", "Sarnia", txn_type="rent", list_price=1900, lease_amount=1900)

    def test_counts_every_city_per_tab(self):
        rows = {row["city"]: row for row in _all_city_counts()}
        self.assertEqual(rows["Belleville"]["sale_count"], 2)
        self.assertEqual(rows["Belleville"]["rent_count"], 1)
        self.assertEqual(rows["Belleville"]["sold_count_90d"], 1)
        self.assertEqual(rows["Sarnia"], {"city": "Sarnia", "sale_count": 0, "rent_count": 1, "sold_count_90d": 0})

    def test_counts_match_the_listings_search(self):
        row = {r["city"]: r for r in _all_city_counts()}["Belleville"]
        self.assertEqual(row["sale_count"], _search_count("Belleville", transaction_type="sale", status_group="active"))
        self.assertEqual(row["rent_count"], _search_count("Belleville", transaction_type="rent", status_group="active"))
        self.assertEqual(
            row["sold_count_90d"],
            _search_count("Belleville", transaction_type="sold", status_group="sold", sold_within_days=90),
        )

    def test_endpoint_hides_sold_from_anonymous_viewers(self):
        response = self.client.get("/api/mls/catalog-stats/bulk/", {"scope": "city-counts"})
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["sold_locked"])
        belleville = next(row for row in body["results"] if row["city"] == "Belleville")
        self.assertIsNone(belleville["sold_count_90d"])
        self.assertEqual(belleville["rent_count"], 1)
