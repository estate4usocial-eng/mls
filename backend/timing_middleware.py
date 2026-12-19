"""Per-request timing, so a slow endpoint can be traced to its database share.

Every response gets a ``Server-Timing`` header (total time, database time and
query count), visible in the browser's network panel. Requests slower than
``SLOW_REQUEST_MS`` are logged as one line: method, path (no query string, so
no tokens or personal details), status, milliseconds, database milliseconds
and query count. Nothing from the request or response body is recorded.
"""

from __future__ import annotations

import logging
import os
import time

from django.db import connection

logger = logging.getLogger("backend.timing")

SLOW_REQUEST_MS = int(os.environ.get("SLOW_REQUEST_MS", "1000"))


class _QueryClock:
    """Counts queries and their time on this thread's connection."""

    def __init__(self) -> None:
        self.count = 0
        self.seconds = 0.0

    def __call__(self, execute, sql, params, many, context):
        started = time.perf_counter()
        try:
            return execute(sql, params, many, context)
        finally:
            self.seconds += time.perf_counter() - started
            self.count += 1


class RequestTimingMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        clock = _QueryClock()
        started = time.perf_counter()
        with connection.execute_wrapper(clock):
            response = self.get_response(request)
        total_ms = (time.perf_counter() - started) * 1000
        db_ms = clock.seconds * 1000
        try:
            response["Server-Timing"] = (
                f'app;dur={total_ms:.0f}, db;dur={db_ms:.0f};desc="{clock.count} queries"'
            )
        except Exception:  # noqa: BLE001 - streaming or odd responses
            pass
        if total_ms >= SLOW_REQUEST_MS:
            logger.warning(
                "slow request method=%s path=%s status=%s ms=%.0f db_ms=%.0f queries=%d",
                request.method,
                request.path,
                getattr(response, "status_code", "?"),
                total_ms,
                db_ms,
                clock.count,
            )
        return response
