"""Download board attendance boundaries into mls/data/school_boundaries.json.gz.

    python manage.py build_school_boundaries            # every board
    python manage.py build_school_boundaries --only tdsb-elem,tdsb-sec
    python manage.py build_school_boundaries --list

Run it again when boards publish next year's boundaries (usually spring), then
commit the regenerated file. The web app only reads the bundled file; it never
calls board servers at request time.
"""

import gzip
import json

from django.core.management.base import BaseCommand, CommandError

from mls.services import school_boundaries
from mls.services.school_boundary_build import build, dumps
from mls.services.school_boundary_sources import SOURCES


class Command(BaseCommand):
    help = "Download school board catchment polygons and link them to Ministry schools."

    def add_arguments(self, parser):
        parser.add_argument("--only", default="", help="Comma-separated source ids.")
        parser.add_argument("--list", action="store_true", help="List sources and exit.")

    def handle(self, *args, **options):
        if options["list"]:
            for source in SOURCES:
                self.stdout.write(f"{source.id:<24} {source.board:<26} {source.level:<11} {source.url}")
            return

        wanted = {part.strip() for part in options["only"].split(",") if part.strip()}
        unknown = wanted - {source.id for source in SOURCES}
        if unknown:
            raise CommandError(f"Unknown source ids: {', '.join(sorted(unknown))}")
        sources = [source for source in SOURCES if not wanted or source.id in wanted]

        payload = build(sources, log=self.stdout.write)
        fetched = {row["id"] for row in payload["sources"]}

        # A partial run (--only, or a board server that was down) must not throw
        # away the other boards already in the file.
        previous = {"areas": [], "sources": []}
        if school_boundaries.DATA_PATH.exists():
            with gzip.open(school_boundaries.DATA_PATH, "rt", encoding="utf-8") as handle:
                previous = json.load(handle)
        keep_old = {source.id for source in SOURCES} - fetched
        payload["areas"] += [area for area in previous.get("areas", []) if area.get("source") in keep_old]
        payload["sources"] += [row for row in previous.get("sources", []) if row.get("id") in keep_old]
        payload["sources"].sort(key=lambda row: row["id"])

        if not payload["areas"]:
            raise CommandError("No boundaries downloaded; the existing file was left unchanged.")

        school_boundaries.DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
        with gzip.open(school_boundaries.DATA_PATH, "wt", encoding="utf-8", compresslevel=9) as handle:
            handle.write(dumps(payload))
        school_boundaries.reset_cache()

        linked = sum(1 for area in payload["areas"] if area.get("school_id"))
        size_kb = school_boundaries.DATA_PATH.stat().st_size / 1024
        self.stdout.write(self.style.SUCCESS(
            f"Wrote {len(payload['areas'])} areas ({linked} linked) from "
            f"{len(payload['sources'])} sources, {size_kb:.0f} KB."
        ))
