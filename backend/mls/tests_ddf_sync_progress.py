"""The DDF sync keeps its progress when the worker dies part-way.

Production stalled for five days: each run re-downloaded everything since the
last *complete* run, newest first, until the 400 MB worker was OOM-killed,
so the resume point never moved and the backlog only grew.
"""
from datetime import datetime, timedelta, timezone as dt_timezone
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase

from mls.models import ListingSyncStatus, Property


BASE = datetime(2026, 12, 9, 10, 0, tzinfo=dt_timezone.utc)


def _rows(start, count):
    """``count`` rows modified one minute apart from BASE + ``start`` minutes."""
    return [
        {
            "ListingKey": f"9{start + i:05d}",
            "ModificationTimestamp": (BASE + timedelta(minutes=start + i)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        for i in range(count)
    ]


class WorkerKilled(BaseException):
    """Stands in for the OOM killer: not an Exception, so nothing catches it."""


@patch("mls.management.commands.sync_ddf_properties.get_access_token", return_value="t")
@patch("mls.management.commands.sync_ddf_properties.Command.sync_open_houses")
@patch("mls.management.commands.sync_ddf_properties.rebuild_h3_aggregates", return_value=0)
class IncrementalProgressTests(TestCase):
    def setUp(self):
        # An existing catalogue, so the run is incremental rather than a seed.
        Property.objects.create(listing_key="100", category_type=Property.DDF)
        ListingSyncStatus.objects.create(
            key="ddf_watermark",
            last_successful_at=datetime(2026, 12, 8, 17, 40, tzinfo=dt_timezone.utc),
            listing_count=0,
        )

    def _pages(self):
        # Two 100-row pages, oldest first; batch size 100 (the minimum).
        return iter([_rows(0, 100), _rows(100, 100), 2])

    def test_killed_run_keeps_the_batches_it_committed(self, *_):
        calls = {"n": 0}

        def process_batch(cmd, chunk, **kwargs):
            calls["n"] += 1
            if calls["n"] == 2:
                raise WorkerKilled()
            return []

        with patch(
            "mls.management.commands.sync_ddf_properties.iter_property_pages",
            return_value=self._pages(),
        ) as pages, patch(
            "mls.management.commands.sync_ddf_properties.Command.process_batch",
            autospec=True,
            side_effect=process_batch,
        ):
            with self.assertRaises(WorkerKilled):
                call_command("sync_ddf_properties", batch_size=100, skip_ampre=True, skip_ampre_enrich=True)

        self.assertEqual(pages.call_args.kwargs["orderby"], "ModificationTimestamp asc")
        watermark = ListingSyncStatus.objects.get(key="ddf_watermark").last_successful_at
        # The first batch (rows 0-99) is kept; the next run starts after it.
        self.assertEqual(watermark, BASE + timedelta(minutes=99))

    def test_failed_batch_stops_the_resume_point(self, *_):
        calls = {"n": 0}

        def process_batch(cmd, chunk, **kwargs):
            calls["n"] += 1
            if calls["n"] == 1:
                raise RuntimeError("database hiccup")
            return []

        with patch(
            "mls.management.commands.sync_ddf_properties.iter_property_pages",
            return_value=self._pages(),
        ), patch(
            "mls.management.commands.sync_ddf_properties.Command.process_batch",
            autospec=True,
            side_effect=process_batch,
        ):
            call_command("sync_ddf_properties", batch_size=100, skip_ampre=True, skip_ampre_enrich=True)

        # The first batch failed, so later batches must not move it past it.
        watermark = ListingSyncStatus.objects.get(key="ddf_watermark").last_successful_at
        self.assertEqual(watermark, datetime(2026, 12, 8, 17, 40, tzinfo=dt_timezone.utc))
