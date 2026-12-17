"""Load Ontario schools (Ministry school information file) into the database.

    python manage.py import_ontario_schools                    # download the 2024-25 workbook
    python manage.py import_ontario_schools --xlsx path.xlsx   # a workbook already on disk
    python manage.py import_ontario_schools --url https://…    # a newer workbook on data.ontario.ca
    python manage.py import_ontario_schools --bundled          # mls/data/ontario_schools.json.gz (no addresses)

Creates / updates ``SchoolBoard`` and ``School`` rows (name, address, board,
type, level, language, grade range, coordinates, published EQAO results) and
records the source on the ``ministry-sif`` ``SchoolDataset``. Schools no longer
in the file are deactivated, not deleted.
"""

import tempfile
from pathlib import Path

import requests
from django.core.management.base import BaseCommand, CommandError

from mls.services import school_catalog_load as loader


class Command(BaseCommand):
    help = "Import Ontario public schools from the Ministry school information file."

    def add_arguments(self, parser):
        parser.add_argument("--xlsx", default="", help="Path to the Ministry workbook (.xlsx).")
        parser.add_argument("--url", default=loader.MINISTRY_XLSX_URL, help="Workbook URL to download.")
        parser.add_argument("--school-year", default="", help="School year label, e.g. 2024-25 (guessed from the file name).")
        parser.add_argument("--bundled", action="store_true", help="Use the bundled JSON file instead (no addresses).")
        parser.add_argument("--keep-missing", action="store_true", help="Do not deactivate schools missing from the file.")

    def handle(self, *args, **options):
        log = self.stdout.write
        if options["bundled"]:
            schools, meta = loader.read_bundled_schools()
            dataset = loader.import_ministry_schools(
                schools,
                source_url=loader.MINISTRY_PAGE,
                source_format="json",
                source_version=options["school_year"] or "2024-25 (bundled file)",
                deactivate_missing=not options["keep_missing"],
                log=log,
            )
            self.stdout.write(self.style.SUCCESS(f"{dataset.record_count} schools loaded from the bundled file."))
            return

        path = Path(options["xlsx"]) if options["xlsx"] else None
        source_url = loader.MINISTRY_PAGE
        tmp = None
        if path is None:
            url = options["url"]
            log(f"Downloading {url}")
            try:
                response = requests.get(url, timeout=(15, 300), headers={"User-Agent": "Mozilla/5.0 (school-import)"})
                response.raise_for_status()
            except requests.RequestException as exc:
                raise CommandError(f"Download failed ({exc}). Pass --xlsx with a local copy, or --bundled.") from exc
            tmp = tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False)
            tmp.write(response.content)
            tmp.close()
            path = Path(tmp.name)
            source_url = url
        elif not path.exists():
            raise CommandError(f"{path} does not exist.")

        try:
            schools, meta = loader.parse_sif_workbook(path)
        except Exception as exc:  # noqa: BLE001
            raise CommandError(f"Could not read the workbook: {exc}") from exc
        finally:
            if tmp is not None:
                Path(tmp.name).unlink(missing_ok=True)
        if len(schools) < 1000:
            raise CommandError(f"Only {len(schools)} schools in the workbook; refusing to import a partial file.")
        name = Path(options["xlsx"] or options["url"]).name
        version = options["school_year"] or loader._school_year(name.replace("_", "-")) or name  # noqa: SLF001
        dataset = loader.import_ministry_schools(
            schools,
            source_url=source_url,
            source_format="xlsx",
            source_version=version,
            source_updated_at=meta.get("source_updated_at"),
            deactivate_missing=not options["keep_missing"],
            log=log,
        )
        self.stdout.write(self.style.SUCCESS(
            f"{dataset.record_count} schools loaded ({version}; Ministry extract "
            f"{dataset.source_updated_at.date() if dataset.source_updated_at else 'date unknown'})."
        ))
