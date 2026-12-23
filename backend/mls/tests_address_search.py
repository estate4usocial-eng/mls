"""Valuation address search: tolerant of how an address is typed or pasted."""

from django.test import SimpleTestCase, TestCase

from mls.models import Property
from mls.services.address_search import parse_address, search_addresses


class ParseAddressTests(SimpleTestCase):
    def test_full_pasted_address(self):
        q = parse_address("84 Dorset Drive, Brampton, ON L6T 2Y9")
        self.assertEqual(q.number, "84")
        self.assertEqual(q.street_words, ["DORSET", "DRIVE"])
        self.assertEqual(q.locality_words, ["BRAMPTON"])
        self.assertEqual(q.postal, "L6T2Y9")

    def test_unit_before_house_number(self):
        q = parse_address("5 - 84 Dorset Dr")
        self.assertEqual(q.number, "84")
        self.assertEqual(q.street_words, ["DORSET", "DR"])


class SearchAddressTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        rows = [
            ("W1", "84 Dorset Drive, Brampton, ON L6T 2Y9", "Brampton", "L6T 2Y9"),
            ("W1-OLD", "84 Dorset Drive, Brampton, ON L6T 2Y9", "Brampton", "L6T 2Y9"),
            ("D2", "84 DORSET DR", "Brampton", "L6T2Y9"),
            ("D3", "84 Dorset Road", "Toronto", "M1M 1M1"),
            ("D4", "12 Main Street", "Brampton", "L6T 1A1"),
        ]
        for key, address, city, postal in rows:
            Property.objects.create(listing_key=key, unparsed_address=address, city=city, postal_code=postal)

    def keys(self, text):
        return [p.listing_key for p in search_addresses(text)]

    def test_pasted_address_finds_both_spellings_once_each(self):
        keys = self.keys("84 Dorset Drive, Brampton, ON L6T 2Y9")
        self.assertIn(keys[0], {"W1", "W1-OLD"})
        self.assertIn("D2", keys)
        self.assertNotIn("D3", keys)  # Road, not Drive
        self.assertEqual(len([k for k in keys if k.startswith("W1")]), 1)

    def test_short_street_type_and_no_commas(self):
        self.assertIn("D2", self.keys("84 dorset dr"))
        keys = self.keys("84 Dorset Drive")
        self.assertTrue({"W1", "W1-OLD"} & set(keys))
        self.assertIn("D2", keys)
        self.assertNotIn("D3", keys)
        self.assertTrue(set(self.keys("Dorset Drive Brampton")) & {"W1", "W1-OLD", "D2"})

    def test_nothing_for_unknown_street(self):
        self.assertEqual(self.keys("99 Nowhere Lane, Brampton"), [])
