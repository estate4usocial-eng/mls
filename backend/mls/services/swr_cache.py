"""Stale-while-revalidate caching for expensive, shared read payloads.

A cold listings-facets build runs a dozen counts over the whole catalogue
(tens of seconds on production). With a plain TTL, whoever arrives after the
entry expires waits for that and holds a gunicorn thread while doing so. Here
an entry stays servable for ``keep`` seconds; once older than ``fresh`` it is
served as-is and rebuilt once, off the request thread. Only a never-seen key
builds inline.
"""

from __future__ import annotations

import logging
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable

from django.conf import settings
from django.core.cache import cache
from django.db import close_old_connections

logger = logging.getLogger(__name__)

# Own small pool: refreshes must not queue behind CRM pushes (services/background.py).
_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="swr-refresh")


def _refresh(key: str, build: Callable[[], Any], keep: int) -> None:
    close_old_connections()
    try:
        cache.set(key, {"v": build(), "at": time.time()}, keep)
    except Exception:  # noqa: BLE001 - the stale copy keeps serving
        logger.exception("swr refresh failed for %s", key)
    finally:
        cache.delete(f"{key}:refreshing")
        close_old_connections()


def store(key: str, value: Any, keep: int) -> None:
    """Save a freshly built value, as a refresh would."""
    cache.set(key, {"v": value, "at": time.time()}, keep)


def swr_get(key: str, build: Callable[[], Any], *, fresh: int, keep: int) -> Any:
    """The cached value for ``key``; builds inline only when there is none."""
    entry = cache.get(key)
    if isinstance(entry, dict) and "at" in entry and "v" in entry:
        stale = time.time() - float(entry["at"]) > fresh
        # One refresh per key at a time, across all gunicorn workers.
        if stale and cache.add(f"{key}:refreshing", 1, 300):
            if getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False):
                _refresh(key, build, keep)
            else:
                _pool.submit(_refresh, key, build, keep)
        return entry["v"]
    value = build()
    cache.set(key, {"v": value, "at": time.time()}, keep)
    return value
