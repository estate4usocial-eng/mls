from django.core.management.base import BaseCommand

from mls.services.board_status import sync_board_statuses


class Command(BaseCommand):
    help = "Copy TRREB's listing status (AMPRE MlsStatus) onto active listings."

    def add_arguments(self, parser):
        parser.add_argument("--full", action="store_true", help="Every listed MLS number, and clear stale values.")
        parser.add_argument("--hours", type=int, default=3, help="Without --full: changes in the last N hours.")

    def handle(self, *args, **options):
        result = sync_board_statuses(full=options["full"], since_hours=options["hours"])
        self.stdout.write(self.style.SUCCESS(str(result)))
