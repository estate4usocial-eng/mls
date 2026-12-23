"""Fixes for the database stalls of 2026-12-19 (reports/performance-audit-2026-12-19.md).

- the search box matches one indexed text of short fields, not the remarks;
- Trending Communities is grouped SQL on PostgreSQL (compiled here, run there);
- homepage feeds serve their last copy and do no database work on a hit,
  while pin / settings saves still show at once.
"""

from datetime import datetime, timezone as dt_tz
from unittest import mock

from django.core.cache import cache
from django.db.models import Avg, Count, FloatField, IntegerField, Q, Value
from django.db.models.functions import Cast
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from homepage.models import HomepageRailPin, SponsoredListingsConfig
from mls.models import Property
from mls.services import listing_sync_status
from mls.services.query_helpers import _build_search_q, city_match_q, search_blob_sql


def make(key, **fields):
    defaults = {
        "standard_status": "Active",
        "city": "Toronto",
        "list_price": 900000,
        "txn_type": "sale",
        "home_type": "detached",
        "original_entry_timestamp": datetime(2026, 11, 1, tzinfo=dt_tz.utc),
    }
    defaults.update(fields)
    return Property.objects.create(listing_key=key, **defaults)


def found(term):
    return sorted(Property.objects.filter(_build_search_q(term)).values_list("listing_key", flat=True))


class SearchTextTests(TestCase):
    def setUp(self):
        make("K1", unparsed_address="12 Solway Ave", postal_code="M5V 2T6")
        make("K2", unparsed_address="9 Oak St", city="Solsberry", unit_number="1405")
        make("K3", unparsed_address="1 Elm St", public_remarks="Sold as is, solarium, 100% done")
        make("K4", unparsed_address="5 Pine St", property_sub_type="Condo Apartment")

    def test_matches_short_fields_any_case(self):
        self.assertEqual(found("sol"), ["K1", "K2"])
        self.assertEqual(found("CONDO"), ["K4"])
        self.assertEqual(found("1405"), ["K2"])

    def test_remarks_are_left_to_the_keywords_filter(self):
        self.assertEqual(found("solarium"), [])

    def test_postal_code_with_or_without_its_space(self):
        self.assertEqual(found("M5V2T6"), ["K1"])
        self.assertEqual(found("m5v 2t6"), ["K1"])

    def test_like_wildcards_are_literal(self):
        self.assertEqual(found("%"), [])
        self.assertEqual(found("_"), [])

    def test_mls_number_keeps_its_exact_match(self):
        make("X9876543", listing_id="X9876543")
        self.assertEqual(found("X9876543"), ["X9876543"])


def _postgres():
    from django.db.backends.postgresql.base import DatabaseWrapper

    return DatabaseWrapper(
        {
            "NAME": "x", "USER": "x", "PASSWORD": "", "HOST": "localhost", "PORT": "5432",
            "OPTIONS": {}, "TIME_ZONE": None, "CONN_MAX_AGE": 0, "CONN_HEALTH_CHECKS": False,
            "AUTOCOMMIT": True, "ATOMIC_REQUESTS": False, "TEST": {},
        },
        alias="pg-compile-only",
    )


class PostgresSqlTests(TestCase):
    """Compiled for PostgreSQL without connecting: the SQL the server runs."""

    def test_search_uses_the_indexed_expression(self):
        sql, params = Property.objects.filter(_build_search_q("sol")).query.get_compiler(
            connection=_postgres()
        ).as_sql()
        sql = sql.split(" WHERE ", 1)[1]
        # Same expression as migration 0089's index, table-qualified.
        self.assertIn(search_blob_sql("mls_property") + " LIKE %s ESCAPE", sql)
        self.assertNotIn("public_remarks", sql)
        self.assertIn("%SOL%", params)

    def test_community_figures_compile_to_filtered_aggregates(self):
        from mls.views_market import _Median

        price = Cast("list_price", FloatField())
        aggs = {}
        for i, name in enumerate(["Toronto", "Oakville"]):
            q = Q(city__iexact=name)
            aggs[f"n{i}"] = Count("pk", filter=q)
            aggs[f"m{i}"] = _Median(price, filter=q & Q(list_price__gt=0))
            aggs[f"a{i}"] = Avg(price, filter=q & Q(list_price__gt=0))
        qs = Property.objects.order_by().annotate(g=Value(1, output_field=IntegerField())).values("g").annotate(**aggs)
        sql, _ = qs.query.get_compiler(connection=_postgres()).as_sql()
        self.assertIn("PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY", sql)
        self.assertIn("FILTER (WHERE", sql)

    def test_community_match_is_the_listings_page_city_filter(self):
        # The grouped query filters each community with city_match_q, the
        # same rule ?city=<name> applies; Toronto districts count as Toronto.
        make("T1", city="Toronto C01")
        make("T2", city="Toronto (Annex)")
        make("T3", city="Torontoville")
        keys = sorted(Property.objects.filter(city_match_q("Toronto")).values_list("listing_key", flat=True))
        self.assertEqual(keys, ["T1", "T2"])


class HomepageFeedCacheTests(TestCase):
    def setUp(self):
        cache.clear()
        make("S1", list_office_name="HomeAtlas Realty", unparsed_address="1 Main St")
        make("S2", list_office_name="Other Realty", unparsed_address="2 Main St")
        config = SponsoredListingsConfig.load()
        config.brokerages = ["HomeAtlas Realty"]
        config.save()

    def keys(self):
        return [row["listing_key"] for row in APIClient().get("/api/home/sponsored-listings/").json()["results"]]

    def test_sponsored_hit_needs_no_database(self):
        self.assertEqual(self.keys(), ["S1"])
        with self.assertNumQueries(0):
            self.keys()

    def test_pin_and_settings_saves_show_at_once(self):
        self.assertEqual(self.keys(), ["S1"])
        HomepageRailPin.objects.create(rail="sponsored", listing_key="S2")
        self.assertEqual(self.keys(), ["S2", "S1"])
        config = SponsoredListingsConfig.load()
        config.brokerages = ["Nobody Realty"]
        config.save()
        self.assertEqual(self.keys(), ["S2"])
        HomepageRailPin.objects.filter(rail="sponsored", listing_key="S2").delete()
        self.assertEqual(self.keys(), [])

    @override_settings(CELERY_TASK_ALWAYS_EAGER=False)
    def test_sync_status_serves_the_last_copy_after_a_sync(self):
        first = listing_sync_status.cached_payload()
        make("S3")
        listing_sync_status.clear_cache()
        # Marked stale, not deleted: the old figure is served while it refreshes.
        with mock.patch("mls.services.swr_cache._pool.submit") as submit:
            self.assertEqual(listing_sync_status.cached_payload()["active_listing_count"], first["active_listing_count"])
        submit.assert_called_once()
