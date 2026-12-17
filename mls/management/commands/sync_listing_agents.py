"""Fetch agent names from DDF for the agent keys on active listings.

The Studio's Sponsored listings agent search looks names up here. This runs
nightly on its own (mls.tasks.sync_listing_agent_names); run it by hand to
fill names at once:

    python manage.py sync_listing_agents            # keys with no name yet
    python manage.py sync_listing_agents --limit 500
"""

from django.core.management.base import BaseCommand

from homepage.services.sponsored import sync_agent_names


class Command(BaseCommand):
    help = "Cache DDF agent names for agent keys on active listings."

    def add_arguments(self, parser):
        parser.add_argument("--limit", type=int, default=0, help="Stop after this many keys (0 = all).")
        parser.add_argument("--retry-missing", action="store_true", help="Ask DDF again for keys it didn't know.")

    def handle(self, *args, **options):
        def progress(done, total, named):
            self.stdout.write(f"  {done:,}/{total:,} done, {named:,} names")

        result = sync_agent_names(
            limit=options["limit"], retry_missing=options["retry_missing"], progress=progress
        )
        self.stdout.write(
            self.style.SUCCESS(f"Looked up {result['looked_up']:,} agents; saved {result['named']:,} names.")
        )
