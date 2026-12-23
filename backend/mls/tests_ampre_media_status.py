from django.test import SimpleTestCase

from mls.services.ampre_media import dedupe_ampre_photos


def _photo(base, order, status="Active", suffix=""):
    return {
        "MediaKey": f"{base}{suffix}",
        "MediaURL": f"https://trreb-image.ampre.ca/{base}{suffix}.jpg",
        "Order": order,
        "PreferredPhotoYN": order == 0,
        "MediaCategory": "Photo",
        "MediaStatus": status,
    }


class DeletedPhotoTests(SimpleTestCase):
    def test_deleted_photos_are_dropped(self):
        """W14247034: the agent replaced photos; AMPRE still lists the old ones as Deleted."""
        rows = []
        for i in range(3):
            rows += [_photo(f"live{i}", i), _photo(f"live{i}", i, suffix="-l"), _photo(f"live{i}", i, suffix="-t")]
        for i in range(2):
            rows += [_photo(f"old{i}", i, status="Deleted"), _photo(f"old{i}", i, status="Deleted", suffix="-l")]
        photos = dedupe_ampre_photos(rows)
        self.assertEqual(len(photos), 3)
        self.assertTrue(all(p["MediaKey"].startswith("live") for p in photos))

    def test_rows_without_status_are_kept(self):
        row = _photo("a", 0)
        del row["MediaStatus"]
        self.assertEqual(len(dedupe_ampre_photos([row])), 1)
