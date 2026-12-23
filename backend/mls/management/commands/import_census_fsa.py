"""Load the Statistics Canada 2021 Census Profile for Ontario FSAs.

    python manage.py import_census_fsa                 # every Ontario FSA (K, L, M, N, P)
    python manage.py import_census_fsa --fsa M5V L4C   # just these
    python manage.py import_census_fsa --letters M     # Toronto only

Reads the StatCan SDMX API (Statistics Canada Open Licence) and writes one
``CensusFSA`` row per FSA with residents. A full run removes rows for FSAs
the census does not describe, such as the old placeholder seed. The census
is every five years: rerun when StatCan publishes the 2026 profile.
"""

from django.core.management.base import BaseCommand, CommandError

from mls.services.census_import import ONTARIO_LETTERS, CensusImportError, import_census


class Command(BaseCommand):
    help = "Import the StatCan 2021 Census Profile by FSA into CensusFSA."

    def add_arguments(self, parser):
        parser.add_argument("--fsa", nargs="*", default=None, help="Only these FSAs.")
        parser.add_argument("--letters", default=ONTARIO_LETTERS, help="FSA first letters to load (default: Ontario).")
        parser.add_argument("--keep-missing", action="store_true", help="Do not delete rows the census no longer covers.")

    def handle(self, *args, **options):
        try:
            result = import_census(
                letters=options["letters"].upper(),
                only=options["fsa"],
                log=self.stdout.write,
                remove_missing=not options["keep_missing"],
            )
        except CensusImportError as exc:
            raise CommandError(str(exc)) from exc
        self.stdout.write(self.style.SUCCESS(str(result)))
