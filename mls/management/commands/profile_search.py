"""Time each stage of a listings search and show Postgres's plan for it.

    python manage.py profile_search "transaction_type=sale&status_group=active&city=Toronto"

Read-only: runs the same queryset the listings page uses, then EXPLAIN
ANALYZE on its count and first page. With ``--views`` it times the real
filter and facets requests (their results land in the cache under throwaway
keys that expire; no search events are logged).
"""

import re
import time

from django.core.management.base import BaseCommand
from django.db import connection
from django.http import QueryDict

DEFAULT_QUERIES = [
    "transaction_type=sale&status_group=active",
    "transaction_type=sale&status_group=active&city=Toronto",
    "transaction_type=sale&status_group=active&home_type=detached&bedrooms=3",
    "transaction_type=sale&status_group=active&search=C12594932",
]


class Command(BaseCommand):
    help = "Profile listings search queries (read-only)."

    def add_arguments(self, parser):
        parser.add_argument("queries", nargs="*", help="Query strings, as the site sends them.")
        parser.add_argument("--no-plan", action="store_true", help="Timings only, no EXPLAIN.")
        parser.add_argument(
            "--views",
            action="store_true",
            help="Time the real filter and facets requests end to end (cache bypassed) with a profile.",
        )

    def handle(self, *args, **options):
        from mls.serializers import PropertySerializer
        from mls.services.listing_offices import fill_listing_brokerage
        from mls.services.listing_search import search_queryset

        if options["views"]:
            for raw in options["queries"] or DEFAULT_QUERIES:
                self._profile_views(raw)
            return

        for raw in options["queries"] or DEFAULT_QUERIES:
            self.stdout.write(f"\n=== {raw}")
            params = QueryDict(raw)

            started = time.perf_counter()
            qs, _ = search_queryset(params, allow_delisted=False)
            qs = qs.order_by("-modification_timestamp", "listing_key")
            self._lap("build queryset", started)

            started = time.perf_counter()
            total = qs.count()
            self._lap(f"count ({total:,})", started)

            started = time.perf_counter()
            page = list(qs[:24])
            self._lap("first page (24 rows)", started)

            started = time.perf_counter()
            rows = PropertySerializer(page, many=True).data
            self._lap("serialize", started)

            started = time.perf_counter()
            fill_listing_brokerage(list(rows))
            self._lap("brokerage fill", started)

            if options["no_plan"]:
                continue
            for label, query in (("COUNT", qs.values("id").order_by()), ("PAGE", qs[:24])):
                sql, sql_params = query.query.sql_with_params()
                if label == "COUNT":
                    sql = f"SELECT COUNT(*) FROM ({sql}) sub"
                with connection.cursor() as cursor:
                    cursor.execute(f"EXPLAIN (ANALYZE, BUFFERS) {sql}", sql_params)
                    plan = [row[0] for row in cursor.fetchall()]
                self.stdout.write(f"--- {label} plan")
                for line in plan[:40]:
                    self.stdout.write(line)

    def _profile_views(self, raw):
        import cProfile
        import io
        import pstats
        import uuid

        from django.contrib.auth.models import AnonymousUser
        from django.db import reset_queries
        from django.test import RequestFactory
        from django.test.utils import CaptureQueriesContext

        from mls.views_market import PropertyFacetsAPIView
        from mls.views_properties import PropertyFilterView

        factory = RequestFactory()
        # A throwaway param makes every cache key new, so nothing is served from cache.
        bust = f"profile_bust={uuid.uuid4().hex}"
        for label, view, path, query in (
            ("FILTER", PropertyFilterView.as_view(), "/api/mls/properties/filter/", f"limit=24&offset=0&compact=1&{raw}&{bust}"),
            ("FACETS", PropertyFacetsAPIView.as_view(), "/api/mls/properties/facets/", f"v=2&{raw}&{bust}"),
        ):
            request = factory.get(f"{path}?{query}")
            request.user = AnonymousUser()
            request._skip_search_event = True  # not a real visitor's search
            profiler = cProfile.Profile()
            reset_queries()
            with CaptureQueriesContext(connection) as queries:
                started = time.perf_counter()
                profiler.enable()
                response = view(request)
                if hasattr(response, "render"):
                    response.render()
                profiler.disable()
                elapsed = 1000 * (time.perf_counter() - started)
            size = len(getattr(response, "content", b""))
            sql_ms = sum(float(q.get("time") or 0) for q in queries.captured_queries) * 1000
            self.stdout.write(
                f"\n=== {label} {raw}\n{elapsed:.0f} ms total, {len(queries.captured_queries)} queries "
                f"({sql_ms:.0f} ms in SQL), {size:,} bytes, HTTP {response.status_code}"
            )
            slow = sorted(queries.captured_queries, key=lambda q: -float(q.get("time") or 0))[:5]
            for q in slow:
                self.stdout.write(f"  {float(q['time']) * 1000:6.0f} ms  {q['sql'][:160]}")
            out = io.StringIO()
            pstats.Stats(profiler, stream=out).sort_stats("cumulative").print_stats(60)
            lines = [line for line in out.getvalue().splitlines() if re.search(r"[\\/](mls|homepage|django|rest_framework|requests|redis)[\\/]", line)]
            self.stdout.write("  slowest app functions (cumulative s):")
            for line in lines[:15]:
                self.stdout.write("   " + line.strip()[:170])

    def _lap(self, label, started):
        self.stdout.write(f"{label:<28} {1000 * (time.perf_counter() - started):8.0f} ms")
