"""Load one board's catchments from a file it publishes (shapefile ZIP, GeoJSON, KML/KMZ).

    python manage.py import_catchment_file boundaries.zip --board "Peel DSB" \
        --key catchments:pdsb-elem --label "Peel District School Board" \
        --level Elementary --name-field SCH_NAME --source-url https://… --source-updated 2026-05-01

Use this for boards that publish files instead of an ArcGIS layer. Names are
linked to Ministry schools the same way as ArcGIS layers (Ministry number field
if given, else name + location). Re-running with the same --key replaces that
dataset's catchments.
"""

from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from mls.services import school_catalog_load as loader
from mls.services.geo_import import GeoImportError, read_polygon_file
from mls.services.school_boundary_build import BoundarySource, build_areas, school_indexes
from mls.services.ontario_schools import load_schools


def _level_from_field(field: str):
    def level(attrs: dict) -> str:
        value = str(attrs.get(field) or "").strip().lower()
        if value.startswith(("elem", "e", "jk", "k")) and not value.startswith("sec"):
            return "Elementary"
        if value.startswith(("sec", "s", "high", "h")) or value in {"9-12", "09-12"}:
            return "Secondary"
        return ""

    return level


def _program_from_field(field: str):
    from mls.services.school_boundary_sources import PROGRAM_NAMES

    def program(attrs: dict) -> str:
        raw = str(attrs.get(field) or "").strip()
        return PROGRAM_NAMES.get(raw.lower(), raw)

    return program


class Command(BaseCommand):
    help = "Import one board's catchment polygons from a shapefile ZIP, GeoJSON or KML file."

    def add_arguments(self, parser):
        parser.add_argument("path")
        parser.add_argument("--board", required=True, help="Ministry board name, e.g. 'Toronto DSB'.")
        parser.add_argument("--key", required=True, help="Dataset key, e.g. catchments:tdsb-elem.")
        parser.add_argument("--label", default="", help="Publisher label shown with the data.")
        parser.add_argument("--level", choices=["Elementary", "Secondary"], default=None)
        parser.add_argument("--level-field", default="", help="Attribute holding the panel/level.")
        parser.add_argument("--name-field", action="append", default=[], help="Attribute(s) with the school name.")
        parser.add_argument("--id-field", action="append", default=[], help="Attribute(s) with the Ministry school number.")
        parser.add_argument("--program", default="", help="Fixed program, e.g. 'French Immersion'.")
        parser.add_argument("--program-field", default="")
        parser.add_argument("--grades-field", default="")
        parser.add_argument("--source-url", default="")
        parser.add_argument("--source-updated", default="", help="ISO date the board last updated the data.")
        parser.add_argument("--school-year", default="")
        parser.add_argument("--licence", default="")
        parser.add_argument("--terms", default="")
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **options):
        if not options["level"] and not options["level_field"]:
            raise CommandError("Pass --level or --level-field.")
        path = Path(options["path"])
        try:
            features = read_polygon_file(path)
        except (GeoImportError, OSError) as exc:
            raise CommandError(str(exc)) from exc
        if not features:
            raise CommandError("No polygons found in the file.")
        fields = sorted({key for feature in features for key in feature["attributes"]})
        self.stdout.write(f"{len(features)} polygons; attributes: {', '.join(fields)}")

        label = options["label"] or options["board"]
        source = BoundarySource(
            id=options["key"].split(":", 1)[-1],
            label=label,
            board=options["board"],
            url=options["source_url"] or path.name,
            level=options["level"] or "",
            level_fn=_level_from_field(options["level_field"]) if options["level_field"] else None,
            name_fields=tuple(options["name_field"]) or ("SCHNAME", "SCHOOL_NAME", "SCHOOL", "NAME", "name"),
            id_fields=tuple(options["id_field"]),
            program=options["program"],
            program_fn=_program_from_field(options["program_field"]) if options["program_field"] else None,
            grades_field=options["grades_field"],
            terms=options["terms"],
        )
        by_id, by_board = school_indexes(load_schools())
        areas, row = build_areas(source, features, {}, by_id, by_board, log=self.stdout.write)
        if not areas:
            raise CommandError("No catchments built; check --name-field / --level.")
        if options["dry_run"]:
            self.stdout.write(f"Dry run: {row['areas']} areas, {row['linked']} linked. Nothing saved.")
            return
        dataset = loader.replace_catchments(
            key=options["key"],
            label=label,
            board_name=options["board"],
            areas=areas,
            source_url=options["source_url"],
            source_format=path.suffix.lstrip(".").lower().replace("zip", "shp"),
            terms=options["terms"],
            licence=options["licence"],
            source_version=path.name,
            source_updated_at=loader._parse_datetime(options["source_updated"]),  # noqa: SLF001
            school_year=options["school_year"],
            log=self.stdout.write,
        )
        loader.recompute_coverage()
        self.stdout.write(self.style.SUCCESS(
            f"{dataset.key}: {dataset.record_count} catchments, {dataset.linked_count} linked."
        ))
