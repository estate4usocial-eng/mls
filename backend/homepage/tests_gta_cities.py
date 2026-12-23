from django.test import TestCase

from homepage.services.ampre import city_clause
from homepage.services.feeds import _gta_q
from mls.models import Property
from mls.views_market import GTA_CITIES, ampre_city_filter


class GtaCityListTests(TestCase):
    def test_list_covers_the_whole_gta(self):
        for city in ("Caledon", "Halton Hills", "Aurora", "Newmarket", "King",
                     "Whitchurch-Stouffville", "East Gwillimbury", "Georgina",
                     "Clarington", "Uxbridge", "Scugog", "Brock"):
            self.assertIn(city, GTA_CITIES)
        self.assertEqual(len(GTA_CITIES), len(set(GTA_CITIES)))

    def test_ampre_filter_matches_whole_names(self):
        self.assertEqual(ampre_city_filter("King"), "(City eq 'King' or startswith(City,'King '))")
        self.assertIn("'O''Neil'", ampre_city_filter("O'Neil"))
        self.assertEqual(
            city_clause(["King", "Brock"]),
            "(City eq 'King' or startswith(City,'King ')) or (City eq 'Brock' or startswith(City,'Brock '))",
        )

    def test_gta_listings_leave_out_lookalike_towns(self):
        def make(key, city):
            Property.objects.create(listing_key=key, city=city, standard_status="Active", list_price=500000)

        make("K1", "King")
        make("K2", "Kingston")
        make("B1", "Brock")
        make("B2", "Brockville")
        make("T1", "Toronto C08")
        keys = set(Property.objects.filter(_gta_q()).values_list("listing_key", flat=True))
        self.assertEqual(keys, {"K1", "B1", "T1"})
