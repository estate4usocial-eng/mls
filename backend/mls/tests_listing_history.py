from django.test import SimpleTestCase

from mls.services.listing_history import coalesce_snapshots, event_label


class ListingHistoryCoalesceTests(SimpleTestCase):
    def test_event_labels(self):
        self.assertEqual(event_label("Active"), "For Sale")
        self.assertEqual(event_label("Closed"), "Sold")
        self.assertEqual(event_label("Expired"), "Expired")

    def test_collapses_identical_mt_noise(self):
        snaps = [
            {
                "list_price": 999999,
                "standard_status": "Active",
                "source_modification_timestamp": "2026-11-19T10:00:00Z",
            },
            {
                "list_price": 999999,
                "standard_status": "Active",
                "source_modification_timestamp": "2026-11-19T12:00:00Z",
            },
            {
                "list_price": 999999,
                "standard_status": "Active",
                "source_modification_timestamp": "2026-11-19T18:00:00Z",
            },
        ]
        rows = coalesce_snapshots(snaps, listing_id="X14145328", listing_key="abc")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["event"], "For Sale")
        self.assertEqual(rows[0]["price"], 999999.0)
        self.assertEqual(rows[0]["listing_id"], "X14145328")
        self.assertIsNone(rows[0]["date_end"])
        self.assertEqual(rows[0]["date_start"], "2026-11-19T10:00:00Z")

    def test_price_change_starts_new_period(self):
        snaps = [
            {
                "list_price": 999999,
                "standard_status": "Active",
                "source_modification_timestamp": "2026-11-01T00:00:00Z",
            },
            {
                "list_price": 949999,
                "standard_status": "Active",
                "source_modification_timestamp": "2026-11-15T00:00:00Z",
            },
        ]
        rows = coalesce_snapshots(snaps, listing_id="X1")
        self.assertEqual(len(rows), 2)
        # Newest first
        self.assertEqual(rows[0]["price"], 949999.0)
        self.assertEqual(rows[0]["date_start"], "2026-11-15T00:00:00Z")
        self.assertIsNone(rows[0]["date_end"])
        self.assertEqual(rows[1]["price"], 999999.0)
        self.assertEqual(rows[1]["date_end"], "2026-11-15T00:00:00Z")


class BoardStatusAndPriceChangeTests(SimpleTestCase):
    def open_row(self, **over):
        row = {
            "date_start": "2026-03-19T10:00:00+00:00",
            "date_end": None,
            "price": 749000.0,
            "event": "For Sale",
            "standard_status": "Active",
            "listing_id": "W12901740",
            "listing_key": "W12901740",
        }
        row.update(over)
        return row

    def test_conditional_board_status_names_the_open_period(self):
        from mls.services.listing_history import apply_board_status

        rows = [self.open_row()]
        apply_board_status(rows, {"mls_status": "Sold Conditional"})
        self.assertEqual(rows[0]["event"], "Sold Conditional")
        rows = [self.open_row()]
        apply_board_status(rows, {"mls_status": "Price Change"})
        self.assertEqual(rows[0]["event"], "Price Change")
        rows = [self.open_row()]
        apply_board_status(rows, {"mls_status": "not"})
        self.assertEqual(rows[0]["event"], "For Sale")

    def test_board_price_change_splits_the_open_period(self):
        from mls.services.listing_history import add_board_price_change

        rows = [self.open_row()]
        add_board_price_change(
            rows,
            {"list_price": 749000, "previous_list_price": 799000, "price_change_timestamp": "2026-11-02T15:00:00+00:00"},
        )
        self.assertEqual([r["price"] for r in rows], [749000.0, 799000.0])
        self.assertEqual(str(rows[0]["date_start"])[:10], "2026-11-02")
        self.assertEqual(str(rows[1]["date_end"])[:10], "2026-11-02")
        self.assertEqual(rows[1]["date_start"], "2026-03-19T10:00:00+00:00")

    def test_no_split_when_already_recorded_or_unchanged(self):
        from mls.services.listing_history import add_board_price_change

        board = {"list_price": 749000, "previous_list_price": 799000, "price_change_timestamp": "2026-11-02T15:00:00+00:00"}
        rows = [self.open_row(date_start="2026-11-02T15:00:00+00:00"), self.open_row(price=799000.0, date_end="2026-11-02")]
        add_board_price_change(rows, board)
        self.assertEqual(len(rows), 2)
        rows = [self.open_row()]
        add_board_price_change(rows, {**board, "previous_list_price": 749000})
        self.assertEqual(len(rows), 1)
