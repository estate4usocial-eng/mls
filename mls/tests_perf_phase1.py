"""Regression tests for the phase-1 performance fixes (reports/performance-audit-2026-12-19.md)."""

from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from mls.models import Property


def make(key, **fields):
    defaults = {"standard_status": "Active", "list_price": 500000, "city": "Toronto"}
    defaults.update(fields)
    return Property.objects.create(listing_key=key, **defaults)


class LegacyFacetsCacheTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        make("A1", list_price=150000, property_sub_type="Detached")
        make("A2", list_price=650000, property_sub_type="Detached")
        make("A3", list_price=2500000, property_sub_type="Condo Apartment")

    def test_payload_and_price_buckets(self):
        data = self.client.get("/api/mls/properties/facets/", {"city": "Toronto"}).json()
        self.assertEqual(data["status_group"]["active"], 3)
        self.assertEqual(data["property_sub_type"]["Detached"], 2)
        bucket_total = sum(bucket["count"] for bucket in data["price_buckets"])
        self.assertEqual(bucket_total, 3)
        for bucket in data["price_buckets"]:
            expected = Property.objects.filter(list_price__gte=bucket["min"])
            if bucket["max"] is not None:
                expected = expected.filter(list_price__lt=bucket["max"])
            self.assertEqual(bucket["count"], expected.count(), bucket)

    def test_second_call_is_served_from_cache(self):
        first = self.client.get("/api/mls/properties/facets/", {"city": "Toronto"}).json()
        with self.assertNumQueries(0):
            second = self.client.get("/api/mls/properties/facets/", {"city": "Toronto"}).json()
        self.assertEqual(first, second)

    def test_bad_number_still_rejected(self):
        response = self.client.get("/api/mls/properties/facets/", {"beds_min": "lots"})
        self.assertEqual(response.status_code, 400)


class PropertyDetailSideWorkTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def test_detail_does_not_call_ampre_or_geocoder_inline(self):
        make("D1", latitude=None, longitude=None)
        with mock.patch(
            "mls.services.background.run_listing_refresh"
        ) as queued, mock.patch(
            "mls.services.listing_refresh.refresh_listing_from_ampre"
        ) as ampre, mock.patch(
            "mls.services.valuation.geocode.geocode_address"
        ) as geocode:
            response = self.client.get("/api/mls/properties/D1/")
        self.assertEqual(response.status_code, 200)
        ampre.assert_not_called()
        geocode.assert_not_called()
        self.assertEqual(queued.call_count, 1)

    def test_queued_once_per_listing_window(self):
        from mls.views import queue_detail_side_work

        prop = make("D2", latitude=None, longitude=None)
        with mock.patch("mls.services.background.run_listing_refresh") as queued:
            self.assertTrue(queue_detail_side_work(prop))
            self.assertFalse(queue_detail_side_work(prop))
        self.assertEqual(queued.call_count, 1)

    def test_geocode_miss_is_remembered(self):
        from mls.services.valuation.geocode import ensure_property_coordinates

        prop = make("D3", latitude=None, longitude=None, unparsed_address="Nowhere")
        with mock.patch(
            "mls.services.valuation.geocode.geocode_address", return_value=(None, None)
        ) as geocode:
            ensure_property_coordinates(prop)
            ensure_property_coordinates(prop)
        self.assertEqual(geocode.call_count, 1)

    def test_non_trreb_listing_skips_ampre(self):
        from mls.services.listing_refresh import maybe_refresh_stale_listing

        prop = make("28123456", listing_id="40712345")  # another board's numbers
        with mock.patch("mls.services.listing_refresh.refresh_listing_from_ampre") as ampre:
            maybe_refresh_stale_listing(prop)
        ampre.assert_not_called()


class ActiveCompsBoxTests(TestCase):
    def test_box_covers_radius(self):
        from mls.services.valuation.comps import bounding_box, haversine_km

        box = bounding_box(43.7, -79.4, 5.0)
        self.assertGreaterEqual(haversine_km(43.7, -79.4, box["latitude__lte"], -79.4), 4.99)
        self.assertGreaterEqual(haversine_km(43.7, -79.4, 43.7, box["longitude__lte"]), 4.99)

    def test_near_listing_kept_far_listing_not_read(self):
        from mls.services.valuation.comps import select_active_comps

        make("N1", latitude=43.701, longitude=-79.401)
        make("F1", latitude=45.0, longitude=-75.0)
        comps = select_active_comps({"latitude": 43.7, "longitude": -79.4})
        self.assertEqual([c["listing_key"] for c in comps], ["N1"])


class CatalogStatsCacheTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_warm_then_served_without_rebuild(self):
        from mls import views_market

        make("C1")
        report = views_market.warm_catalog_stats()
        self.assertTrue(all(not str(v).startswith("failed") for v in report.values()), report)
        with mock.patch.object(views_market, "_all_city_counts") as build:
            views_market.cached_city_counts()
        build.assert_not_called()


class BlogListQueryTests(TestCase):
    def test_list_queries_do_not_grow_with_posts(self):
        from vlog.models import VlogCategory, VlogPost

        category = VlogCategory.objects.create(name="Guides", slug="guides")
        client = APIClient()

        def post(n):
            VlogPost.objects.create(
                title=f"Post {n}", slug=f"post-{n}", content="x", category=category,
                status=VlogPost.PUBLISHED,
            )

        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        def blog_queries():
            client.get("/api/vlog/")  # settles per-process caches
            with CaptureQueriesContext(connection) as ctx:
                data = client.get("/api/vlog/").json()
            return len([q for q in ctx.captured_queries if "vlog_" in q["sql"]]), data

        post(1)
        one, _ = blog_queries()
        for n in range(2, 6):
            post(n)
        five, data = blog_queries()
        self.assertEqual(one, five)
        self.assertLessEqual(five, 2)
        self.assertEqual(data[0]["category"]["post_count"], 5)


class TimingHeaderTests(TestCase):
    def test_server_timing_header(self):
        response = APIClient().get("/health/")
        self.assertIn("app;dur=", response["Server-Timing"])
        self.assertIn("queries", response["Server-Timing"])

    @override_settings()
    def test_slow_request_logged_without_query_string(self):
        from backend import timing_middleware

        with mock.patch.object(timing_middleware, "SLOW_REQUEST_MS", 0), self.assertLogs(
            "backend.timing", level="WARNING"
        ) as logs:
            APIClient().get("/health/?token=secret")
        self.assertIn("path=/health/", logs.output[0])
        self.assertNotIn("secret", logs.output[0])


# --------------------------------------------------------------------------
# Caching round 2
# --------------------------------------------------------------------------


class SearchCountWarmingTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_searches_are_remembered_and_rebuilt(self):
        from mls.services import listing_search

        make("W1", public_remarks="Power of sale, sold as is")
        make("W2", public_remarks="Lovely home")
        params = {"keywords": "power of sale", "status": "Active", "limit": "24"}
        self.assertEqual(listing_search.cached_count(params, allow_delisted=False), 1)
        key = listing_search.count_cache_key(params, False)
        self.assertIn(key, cache.get(listing_search.WARM_REGISTRY_KEY))

        cache.delete(key)  # gone cold
        report = listing_search.warm_search_counts()
        self.assertEqual(report["rebuilt"], 1)
        self.assertEqual(cache.get(key)["v"], 1)


class PropertyDetailCacheTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def test_cached_until_the_listing_changes(self):
        prop = make("PD1", latitude=43.7, longitude=-79.4, list_price=900000)
        with mock.patch("mls.views.queue_detail_side_work"):
            first = self.client.get("/api/mls/properties/PD1/").json()
            with mock.patch("mls.views.PropertyDetailSerializer") as serializer:
                again = self.client.get("/api/mls/properties/PD1/").json()
            serializer.assert_not_called()
            self.assertEqual(first, again)

            Property.objects.filter(pk=prop.pk).update(list_price=850000)
            changed = self.client.get("/api/mls/properties/PD1/").json()
        self.assertEqual(float(changed["list_price"]), 850000)


class MapSnapTests(TestCase):
    def test_box_covers_view_and_nearby_views_share_it(self):
        from mls.views import snap_bbox

        view = {"latitude_min": 43.61, "latitude_max": 43.79, "longitude_min": -79.52, "longitude_max": -79.21}
        nudged = {k: v + 0.004 for k, v in view.items()}
        a, b = snap_bbox(view, 11), snap_bbox(nudged, 11)
        self.assertEqual(a, b)
        self.assertLessEqual(a["latitude_min"], view["latitude_min"])
        self.assertGreaterEqual(a["latitude_max"], view["latitude_max"])
        self.assertLessEqual(a["longitude_min"], view["longitude_min"])
        self.assertGreaterEqual(a["longitude_max"], view["longitude_max"])


class RecommendationsSharedCacheTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_signed_out_visitors_share_one_build(self):
        make("R0", latitude=43.7, longitude=-79.4)
        make("R1", latitude=43.701, longitude=-79.401)
        client = APIClient()
        with mock.patch(
            "mls.views.build_recommendation_payload",
            return_value={"sections": {}, "fallback": {"rows": []}, "metadata": {"session_key": "a"}},
        ) as build:
            one = client.get("/api/mls/properties/R0/recommendations/", {"session_key": "a"}).json()
            two = client.get("/api/mls/properties/R0/recommendations/", {"session_key": "b"}).json()
        self.assertEqual(build.call_count, 1)
        self.assertEqual(one["metadata"]["session_key"], "a")
        self.assertEqual(two["metadata"]["session_key"], "b")


class SchoolCacheTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_nearby_catchment_views_share_one_build(self):
        from mls.services import school_boundaries, school_catalog

        client = APIClient()
        with mock.patch.object(school_catalog, "catchments_loaded", return_value=False), mock.patch.object(
            school_boundaries, "file_catchments_in_bounds", return_value=[]
        ) as build:
            client.get("/api/mls/schools/catchments/", {"bbox": "43.701,-79.405,43.751,-79.355"})
            client.get("/api/mls/schools/catchments/", {"bbox": "43.703,-79.403,43.752,-79.352"})
        self.assertEqual(build.call_count, 1)
        south, west, north, east = build.call_args[0][:4]
        self.assertLessEqual(south, 43.701)
        self.assertGreaterEqual(north, 43.752)
