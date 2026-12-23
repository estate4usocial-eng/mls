"""Fill / refresh the OpenStreetMap "What's nearby" cells.

    python manage.py refresh_nearby_places              # up to 300 cells
    python manage.py refresh_nearby_places --limit 5000 # first full fill

Cells for active listings come first, then cells older than a month. The
hourly ``refresh_nearby_place_cells`` beat task does the same 300 at a time.
"""

from django.core.management.base import BaseCommand

from mls.services.nearby_amenities import refresh_cells


class Command(BaseCommand):
    help = "Fetch OpenStreetMap places for active-listing map cells."

    def add_arguments(self, parser):
        parser.add_argument("--limit", type=int, default=300)
        parser.add_argument("--pause", type=float, default=2.0, help="Seconds between Overpass queries.")

    def handle(self, *args, **options):
        result = refresh_cells(limit=options["limit"], pause=options["pause"], log=self.stdout.write)
        self.stdout.write(self.style.SUCCESS(str(result)))
