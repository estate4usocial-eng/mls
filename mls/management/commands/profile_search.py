"""Time each stage of a listings search and show Postgres's plan for it.

    python manage.py profile_search "transaction_type=sale&status_group=active&city=Toronto"

Read-only: runs the same queryset the listings page uses, then EXPLAIN
ANALYZE on its count and first page. Nothing is written or cached.
"""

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

    def handle(self, *args, **options):
        from mls.serializers import PropertySerializer
        from mls.services.listing_offices import fill_listing_brokerage
        from mls.services.listing_search import search_queryset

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

    def _lap(self, label, started):
        self.stdout.write(f"{label:<28} {1000 * (time.perf_counter() - started):8.0f} ms")
