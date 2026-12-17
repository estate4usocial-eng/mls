"""TRREB-style bedrooms: Bedrooms (above grade) and Bedrooms+ (the "+1")."""

from django.http import QueryDict
from django.test import TestCase

from mls.models import Property
from mls.services.listing_search import FILTER_GROUPS, search_queryset
from mls.services.query_helpers import with_bed_split

ROWS = {
    # key: (total, above, below)
    "B-3P1": (4, 3, 1),
    "B-4": (4, 4, 0),
    "B-2P2": (4, 2, 2),
    "B-3-NOABOVE": (4, None, 1),  # DDF row with only total and below grade
    "B-3-ONLYTOTAL": (3, None, None),
}


class BedsPlusTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        for key, (total, above, below) in ROWS.items():
            Property.objects.create(
                listing_key=key,
                bedrooms_total=total,
                bedrooms_above_grade=above,
                bedrooms_below_grade=below,
            )

    def keys(self, **lookups):
        qs = with_bed_split(Property.objects.all()).filter(**lookups)
        return set(qs.values_list("listing_key", flat=True))

    def test_main_bedrooms_are_above_grade(self):
        self.assertEqual(self.keys(beds_main__gte=4), {"B-4"})
        self.assertEqual(
            self.keys(beds_main__gte=3),
            {"B-3P1", "B-4", "B-3-NOABOVE", "B-3-ONLYTOTAL"},
        )

    def test_plus_bedrooms_are_below_grade(self):
        self.assertEqual(self.keys(beds_extra__gte=1), {"B-3P1", "B-2P2", "B-3-NOABOVE"})
        self.assertEqual(self.keys(beds_extra__gte=2), {"B-2P2"})

    def test_three_plus_one(self):
        self.assertEqual(self.keys(beds_main__gte=3, beds_extra__gte=1), {"B-3P1", "B-3-NOABOVE"})

    def test_search_params(self):
        self.assertIn("beds_plus", FILTER_GROUPS)
        qs, _ = search_queryset(QueryDict("bedrooms=3&beds_plus=1"), allow_delisted=False)
        where = str(qs.query).partition(" WHERE ")[2]
        self.assertIn("bedrooms_above_grade", where)
        self.assertIn("bedrooms_below_grade", where)
        skipped, _ = search_queryset(QueryDict("beds_plus=1"), allow_delisted=False, skip=["beds_plus"])
        self.assertNotIn("bedrooms_below_grade", str(skipped.query).partition(" WHERE ")[2])
