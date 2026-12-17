"""Load school board boundaries (territories) from a shapefile ZIP.

    python manage.py import_board_boundaries /path/board_boundaries.zip \
        --publisher "Ontario Ministry of Education" --source-url https://… --source-updated 2025-09-01
    python manage.py import_board_boundaries boards.zip --dry-run          # check matching only
    python manage.py import_board_boundaries boards.zip --name-field DSB_NAME

Every polygon shapefile in the ZIP is read (one per board system is common:
English public, English Catholic, French public, French Catholic). Each
feature is matched to a Ministry board by board number, then by name. The
territory decides which boards serve an address, so a home in a board with
no official catchments is reported as "unavailable" for that board instead
of guessing. Run ``import_ontario_schools`` first.
"""

from django.core.management.base import BaseCommand, CommandError

from mls.services import school_catalog_load as loader
from mls.services.geo_import import GeoImportError


class Command(BaseCommand):
    help = "Import school board boundary polygons from a shapefile ZIP."

    def add_arguments(self, parser):
        parser.add_argument("zip_path")
        parser.add_argument("--name-field", default="", help="Attribute with the board name (auto-detected).")
        parser.add_argument("--number-field", default="", help="Attribute with the Ministry board number (auto-detected).")
        parser.add_argument("--key", default="", help="Dataset key (default board-boundaries:<file name>).")
        parser.add_argument("--label", default="School board boundaries")
        parser.add_argument("--publisher", default="")
        parser.add_argument("--source-url", default="")
        parser.add_argument("--source-updated", default="", help="ISO date the publisher last updated the file.")
        parser.add_argument("--licence", default="")
        parser.add_argument("--dry-run", action="store_true", help="Report matching without saving.")

    def handle(self, *args, **options):
        try:
            summary = loader.import_board_territories(
                options["zip_path"],
                key=options["key"],
                label=options["label"],
                publisher=options["publisher"],
                source_url=options["source_url"],
                licence=options["licence"],
                source_updated_at=loader._parse_datetime(options["source_updated"]),  # noqa: SLF001
                name_field=options["name_field"],
                number_field=options["number_field"],
                dry_run=options["dry_run"],
                log=self.stdout.write,
            )
        except (GeoImportError, ValueError, OSError) as exc:
            raise CommandError(str(exc)) from exc
        self.stdout.write(
            f"{summary['features']} polygons in {len(summary['layers'])} layer(s); "
            f"{summary['boards_matched']} boards matched."
        )
        if summary["unmatched"]:
            self.stdout.write(self.style.WARNING(f"Unmatched: {', '.join(summary['unmatched'])}"))
        if options["dry_run"]:
            self.stdout.write("Dry run: nothing saved.")
        else:
            self.stdout.write(self.style.SUCCESS(f"Saved to dataset {summary['dataset']}."))
