"""OpenStreetMap Overpass queries with a fallback chain of public servers.

The main overpass-api.de instance is often at capacity (it answers 502/504
"all query workers are busy"), and that left the property page's "What's
nearby" and schools sections empty. Each query now tries the servers in
order and takes the first good answer. Some mirrors reply 200 with an HTML
error page, so an answer only counts when it is JSON with ``elements``.
"""

from __future__ import annotations

import logging
import time
from typing import Any

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

# openstreetmap.fr serves the whole planet and is the least loaded of the
# public instances (2-4 s for a 5 km box when overpass-api.de was refusing).
DEFAULT_SERVERS = (
    "https://overpass.openstreetmap.fr/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)

HEADERS = {
    # overpass-api.de refuses stock client user agents (406).
    "User-Agent": "homeatlas-backend/1.0 (+https://homeatlas.ca)",
    "Accept": "application/json",
}


class OverpassUnavailable(RuntimeError):
    """Every Overpass server failed for this query."""


def servers() -> tuple[str, ...]:
    configured = getattr(settings, "OVERPASS_SERVERS", None)
    if isinstance(configured, str):
        configured = [url.strip() for url in configured.split(",") if url.strip()]
    return tuple(configured) if configured else DEFAULT_SERVERS


def run_query(query: str, timeout: float = 8, budget: float = 20) -> list[dict[str, Any]]:
    """Return the ``elements`` of the first server that answers properly.

    ``timeout`` bounds each server; ``budget`` bounds the whole chain so a
    run of slow servers cannot hold the request past the gateway timeout.
    """
    failures: list[str] = []
    deadline = time.monotonic() + budget
    # Two passes: the mirrors fail intermittently (busy workers, rate limits)
    # and often answer a moment later.
    for url in [*servers(), *servers()]:
        remaining = deadline - time.monotonic()
        if remaining < 2:
            failures.append("time budget spent")
            break
        try:
            response = requests.post(
                url, data={"data": query}, headers=HEADERS, timeout=min(timeout, remaining)
            )
            response.raise_for_status()
            data = response.json()
        except requests.HTTPError as exc:
            failures.append(f"{url}: HTTP {exc.response.status_code if exc.response is not None else '?'}")
            continue
        except (requests.RequestException, ValueError) as exc:
            failures.append(f"{url}: {exc.__class__.__name__}")
            continue
        elements = data.get("elements") if isinstance(data, dict) else None
        if not isinstance(elements, list):
            failures.append(f"{url}: no elements")
            continue
        # A runtime error (e.g. a broken mirror database) comes back as 200
        # with an empty list and a ``remark``; treat it as a failure.
        remark = str(data.get("remark") or "")
        if not elements and "error" in remark.lower():
            failures.append(f"{url}: {remark[:80]}")
            continue
        return elements
    logger.warning("Overpass unavailable on every server: %s", "; ".join(failures))
    raise OverpassUnavailable("; ".join(failures))
