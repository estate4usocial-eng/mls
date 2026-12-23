"""Market Trends communities: board codes cleaned, one name for all its codes."""

from django.core.cache import cache
from django.test import TestCase, override_settings

from mls import views_market
from mls.models import Property

LOCMEM = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "market-communities"}}


def listing(key, region, status="Active", city="Ottawa"):
    return Property.objects.create(
        listing_key=key,
        city=city,
        city_region=region,
        state_or_province="ON",
        list_price=600000,
        standard_status=status,
    )


@override_settings(CACHES=LOCMEM)
class MarketCommunityTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_clean_community_drops_board_codes(self):
        self.assertEqual(views_market.clean_community("4101 - Ottawa Centre"), "Ottawa Centre")
        self.assertEqual(views_market.clean_community("9010 - Kanata - Emerald Meadows/Trailwest"), "Kanata - Emerald Meadows/Trailwest")
        self.assertEqual(views_market.clean_community("Waterfront Communities C1"), "Waterfront Communities C1")
        self.assertEqual(views_market.clean_community("Annex"), "Annex")

    def test_picker_lists_a_community_once_for_all_its_codes(self):
        listing("a1", "4101 - Ottawa Centre")
        listing("a2", "4102 - Ottawa Centre")
        listing("a3", "4103 - Ottawa Centre")
        listing("a4", "4003 - Sandy Hill")
        rows = views_market._active_communities("Ottawa")
        self.assertEqual(rows, [{"name": "Ottawa Centre", "active_count": 3}, {"name": "Sandy Hill", "active_count": 1}])

    def test_filters_match_every_code_of_the_community(self):
        listing("b1", "4101 - Ottawa Centre")
        listing("b2", "4102 - Ottawa Centre", status="Closed")
        listing("b3", "4003 - Sandy Hill")
        clause = views_market._community_clause("Ottawa", "Ottawa Centre")
        self.assertIn("CityRegion eq 'Ottawa Centre'", clause)
        self.assertIn("CityRegion eq '4101 - Ottawa Centre'", clause)
        self.assertIn("CityRegion eq '4102 - Ottawa Centre'", clause)
        self.assertNotIn("Sandy Hill", clause)
        # An old link with the code still finds them all.
        self.assertEqual(
            sorted(views_market.community_variants("Ottawa", "4101 - Ottawa Centre")),
            sorted(["Ottawa Centre", "4101 - Ottawa Centre", "4102 - Ottawa Centre"]),
        )

    def test_sold_filter_uses_every_code(self):
        listing("c1", "4101 - Ottawa Centre")
        expr = views_market._sold_filter("Ottawa", "2026-01-01", "2026-02-01", None, "Ottawa Centre")
        self.assertIn("(CityRegion eq 'Ottawa Centre' or CityRegion eq '4101 - Ottawa Centre')", expr)
