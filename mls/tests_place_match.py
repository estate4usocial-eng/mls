from django.test import SimpleTestCase

from mls.services.place_match import canonical_place, place_counts, place_matches, split_city_list


class PlaceMatchTests(SimpleTestCase):
    def test_split_keeps_every_city_as_typed(self):
        many = ",".join(f"Town{i}" for i in range(40))
        self.assertEqual(len(split_city_list(many)), 40)
        self.assertEqual(
            split_city_list(" St. Thomas, Guelph/Eramosa,,st. thomas, undefined "),
            ["St. Thomas", "Guelph/Eramosa"],
        )

    def test_matches_hand_typed_project_cities(self):
        self.assertTrue(place_matches("brampton", ["Brampton"]))
        self.assertTrue(place_matches("Woodbridge", ["Vaughan"]))
        self.assertTrue(place_matches("Nobelton", ["Mississauga", "King"]))
        self.assertTrue(place_matches("Bradford", ["Bradford West Gwillimbury"]))
        self.assertTrue(place_matches("McLaughlin Rd & Mayfield Rd Caledon", ["Caledon"]))

    def test_does_not_overmatch(self):
        self.assertFalse(place_matches("Kingston", ["King"]))
        self.assertFalse(place_matches("Perth East", ["Perth"]))
        self.assertFalse(place_matches("Brantford", ["Brant"]))
        self.assertFalse(place_matches("Toronto", ["Vaughan"]))
        self.assertFalse(place_matches("", ["Toronto"]))

    def test_counts_group_by_municipality(self):
        self.assertEqual(canonical_place("McLaughlin Rd & Mayfield Rd Caledon", ("Caledon",)), "Caledon")
        self.assertEqual(canonical_place("brampton"), "Brampton")
        counts = place_counts(["Caledon", "Woodbridge", "McLaughlin Rd & Mayfield Rd Caledon", "Bradford", ""])
        self.assertEqual(
            counts,
            [
                {"value": "Caledon", "count": 2},
                {"value": "Bradford West Gwillimbury", "count": 1},
                {"value": "Vaughan", "count": 1},
            ],
        )
