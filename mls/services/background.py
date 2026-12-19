"""Run best-effort side work (CRM pushes) off the request thread.

A small shared pool, so a slow third party can't hold one of gunicorn's
request threads and a burst can't spawn unbounded threads. Work submitted
here must never be needed by the response, and must swallow its own errors.
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.db import close_old_connections

logger = logging.getLogger(__name__)

_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="side-work")
# Listing refreshes call AMPRE / Nominatim (up to 30 s): their own pool, so
# they never delay CRM pushes queued on the one above.
_refresh_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="listing-refresh")


def _run(fn, args, kwargs):
    close_old_connections()
    try:
        fn(*args, **kwargs)
    except Exception:  # noqa: BLE001 - best effort by contract
        logger.exception("background task %s failed", getattr(fn, "__name__", fn))
    finally:
        close_old_connections()


def _inline() -> bool:
    return bool(
        getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False)
        or getattr(settings, "RUN_SIDE_WORK_INLINE", False)
    )


def run_in_background(fn, *args, **kwargs) -> None:
    """Queue ``fn(*args, **kwargs)``; runs inline when tasks are eager (tests)."""
    if _inline():
        _run(fn, args, kwargs)
        return
    _pool.submit(_run, fn, args, kwargs)


def run_listing_refresh(fn, *args, **kwargs) -> None:
    """Like ``run_in_background``, on the listing-refresh pool."""
    if _inline():
        _run(fn, args, kwargs)
        return
    _refresh_pool.submit(_run, fn, args, kwargs)
