"""TRREB files Ottawa by neighbourhood and Caledonia under Haldimand."""

from django.test import TestCase

from mls.models import Property
from mls.services.listing_refresh import map_ampre_row
from mls.services.query_helpers import city_match_q


class CountyAndPostalMatchingTests(TestCase):
    def test_ottawa_neighbourhood_rows_are_stored_under_ottawa(self):
        row = {"ListingKey": "X1", "City": "Kanata", "CityRegion": "9001 - Kanata", "CountyOrParish": "Ottawa"}
        self.assertEqual(map_ampre_row(row)["city"], "Ottawa (Kanata)")
        # Other counties are left alone.
        row = {"ListingKey": "X2", "City": "Kingston", "CountyOrParish": "Frontenac"}
        self.assertEqual(map_ampre_row(row)["city"], "Kingston")
        # Already named Ottawa: unchanged.
        row = {"ListingKey": "X3", "City": "Ottawa", "CountyOrParish": "Ottawa"}
        self.assertEqual(map_ampre_row(row)["city"], "Ottawa")

    def test_ottawa_search_finds_neighbourhood_rows(self):
        Property.objects.create(listing_key="O1", city="Ottawa (Kanata)")
        Property.objects.create(listing_key="O2", city="Ottawa Centre")  # pre-fix spelling isn't Ottawa
        keys = set(Property.objects.filter(city_match_q("Ottawa")).values_list("listing_key", flat=True))
        self.assertIn("O1", keys)

    def test_caledonia_matches_haldimand_rows_by_postal_area(self):
        Property.objects.create(listing_key="C1", city="Haldimand", city_region="Haldimand", postal_code="N3W 1A1")
        Property.objects.create(listing_key="D1", city="Haldimand", city_region="Dunnville", postal_code="N1A 2B2")
        Property.objects.create(listing_key="T1", city="Toronto W03", city_region="Caledonia-Fairbank", postal_code="M6E 1A1")
        keys = set(Property.objects.filter(city_match_q("Caledonia")).values_list("listing_key", flat=True))
        self.assertEqual(keys, {"C1"})
