"""Shared helpers for the hero / listings freshness endpoint."""

from __future__ import annotations

from django.core.cache import cache

from mls.models import ListingSyncStatus, Property

CACHE_KEY = "listing-sync-status:v5"
CACHE_TTL_SECONDS = 60
KEEP_SECONDS = 24 * 60 * 60

SOURCE_KEYS = (
    "ddf_properties",   # last finished DDF property run
    "ddf_watermark",    # newest DDF ModificationTimestamp stored
    "ddf_open_houses",  # last open-house refresh
    "ddf_reconcile",    # last run retiring listings that left DDF
    "ampre_closed",     # last AMPRE all-status run
)


def payload() -> dict:
    rows = {
        row.key: row
        for row in ListingSyncStatus.objects.filter(key__in=SOURCE_KEYS)
    }
    sync_status = rows.get("ddf_properties")
    return {
        # Per-source health, so a stalled job is visible at a glance.
        "sources": {
            key: {
                "last_successful_at": rows[key].last_successful_at,
                "count": rows[key].listing_count,
            }
            for key in SOURCE_KEYS
            if key in rows
        },
        "last_successful_at": sync_status.last_successful_at if sync_status else None,
        # Rows downloaded by the last run, NOT the catalogue size.
        "listing_count": sync_status.listing_count if sync_status else 0,
        # What the site can show right now: the figure for "N live listings".
        "active_listing_count": Property.objects.filter(
            standard_status__iexact="Active"
        ).count(),
    }


def clear_cache() -> None:
    """Mark the cached copy stale: the next read refreshes it in the
    background instead of every visitor waiting on the count."""
    entry = cache.get(CACHE_KEY)
    if isinstance(entry, dict) and "v" in entry:
        cache.set(CACHE_KEY, {**entry, "at": 0}, KEEP_SECONDS)


def cached_payload() -> dict:
    # Stale-while-revalidate: the Active count reads the whole table, which
    # took over a minute on a busy database and blanked the hero's badge.
    from mls.services.swr_cache import swr_get

    return swr_get(CACHE_KEY, payload, fresh=CACHE_TTL_SECONDS, keep=KEEP_SECONDS)
