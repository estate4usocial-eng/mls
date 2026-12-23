"""Show every school dataset (source, publisher date, load date, verification) and board coverage.

    python manage.py school_data_status
    python manage.py school_data_status --boards        # include every board's coverage
    python manage.py school_data_status --json
"""

import json

from django.core.management.base import BaseCommand

from mls.services import school_catalog


class Command(BaseCommand):
    help = "Report school data sources, freshness, verification and board coverage."

    def add_arguments(self, parser):
        parser.add_argument("--boards", action="store_true")
        parser.add_argument("--json", action="store_true")

    def handle(self, *args, **options):
        datasets = school_catalog.datasets_summary()
        boards = school_catalog.boards_summary()
        if options["json"]:
            self.stdout.write(json.dumps({"datasets": datasets, "boards": boards}, indent=2))
            return
        if not datasets:
            self.stdout.write("No school datasets loaded; the site is using the bundled files.")
        for row in datasets:
            updated = (row["source_updated"] or "-")[:10]
            loaded = (row["loaded"] or "-")[:10]
            self.stdout.write(
                f"{row['key']:<34} {row['records']:>5} rec {row['linked']:>5} linked  "
                f"src {updated}  loaded {loaded}  {row['verification']}"
                + (f"  ERROR: {row['last_error'][:80]}" if row["last_error"] else "")
            )
        counts: dict[str, int] = {}
        for board in boards:
            for level in ("elementary", "secondary"):
                counts[f"{level}:{board[level]}"] = counts.get(f"{level}:{board[level]}", 0) + 1
        if boards:
            self.stdout.write("")
            self.stdout.write("Board coverage: " + ", ".join(f"{key}={value}" for key, value in sorted(counts.items())))
        if options["boards"]:
            for board in boards:
                self.stdout.write(
                    f"  {board['name']:<34} elem {board['elementary']:<14} sec {board['secondary']:<14} "
                    f"{board['catchments']:>4} areas  territory {'yes' if board['has_territory'] else 'no'}"
                )
