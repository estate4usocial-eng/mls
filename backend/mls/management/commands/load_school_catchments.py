"""Load official school catchments (attendance areas) into the database.

    python manage.py load_school_catchments                       # from mls/data/school_boundaries.json.gz
    python manage.py load_school_catchments --fetch               # fresh download of every board layer
    python manage.py load_school_catchments --fetch --only ycdsb-elem,ycdsb-sec
    python manage.py load_school_catchments --file other.json.gz

One ``SchoolDataset`` per board layer (``catchments:<source id>``) records the
layer URL, the board's last-edit date (when the server reports it), when it
was loaded, how many areas were linked to Ministry schools and a verification
status. A layer that fails keeps its previous catchments and records the error.
Board coverage (available / unavailable / restricted per level) is recomputed.
"""

import gzip
import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from mls.services import school_boundaries
from mls.services import school_catalog_load as loader
from mls.services.school_boundary_build import build
from mls.services.school_boundary_sources import SOURCES


class Command(BaseCommand):
    help = "Load school board catchment polygons into the database."

    def add_arguments(self, parser):
        parser.add_argument("--fetch", action="store_true", help="Download from the board servers now.")
        parser.add_argument("--file", default="", help="A build file (.json or .json.gz); default is the bundled file.")
        parser.add_argument("--only", default="", help="Comma-separated source ids (see build_school_boundaries --list).")

    def handle(self, *args, **options):
        only = {part.strip() for part in options["only"].split(",") if part.strip()}
        unknown = only - {source.id for source in SOURCES}
        if unknown:
            raise CommandError(f"Unknown source ids: {', '.join(sorted(unknown))}")

        if options["fetch"]:
            sources = [source for source in SOURCES if not only or source.id in only]
            payload = build(sources, log=self.stdout.write)
        else:
            path = Path(options["file"]) if options["file"] else school_boundaries.DATA_PATH
            if not path.exists():
                raise CommandError(f"{path} does not exist.")
            opener = gzip.open if path.suffix == ".gz" else open
            with opener(path, "rt", encoding="utf-8") as handle:
                payload = json.load(handle)

        datasets = loader.load_catchment_payload(payload, only=only or None, log=self.stdout.write)
        total = sum(dataset.record_count for dataset in datasets)
        linked = sum(dataset.linked_count for dataset in datasets)
        self.stdout.write(self.style.SUCCESS(
            f"Loaded {total} catchments ({linked} linked to Ministry schools) from {len(datasets)} sources."
        ))
