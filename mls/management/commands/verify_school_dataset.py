"""Record a person's check of a school dataset.

    python manage.py verify_school_dataset catchments:yrdsb --by "Jane Doe" --notes "Spot-checked 20 addresses"
    python manage.py verify_school_dataset catchments:tcdsb --status stale --notes "Board published 2027 areas"
"""

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from mls.models_schools import SchoolDataset
from mls.services import school_catalog


class Command(BaseCommand):
    help = "Set a school dataset's verification status."

    def add_arguments(self, parser):
        parser.add_argument("key")
        parser.add_argument(
            "--status",
            default=SchoolDataset.STATUS_VERIFIED,
            choices=[choice for choice, _ in SchoolDataset.VERIFICATION_CHOICES],
        )
        parser.add_argument("--by", default="")
        parser.add_argument("--notes", default="")
        parser.add_argument("--deactivate", action="store_true", help="Stop using this dataset's polygons.")
        parser.add_argument("--activate", action="store_true")

    def handle(self, *args, **options):
        dataset = SchoolDataset.objects.filter(key=options["key"]).first()
        if dataset is None:
            raise CommandError(f"No dataset '{options['key']}'. See school_data_status.")
        dataset.verification_status = options["status"]
        if options["status"] == SchoolDataset.STATUS_VERIFIED:
            dataset.verified_at = timezone.now()
            dataset.verified_by = options["by"]
        if options["notes"]:
            dataset.verification_notes = options["notes"]
        if options["deactivate"]:
            dataset.active = False
        if options["activate"]:
            dataset.active = True
        dataset.save()
        if options["deactivate"] or options["activate"]:
            from mls.services.school_catalog_load import recompute_coverage

            recompute_coverage()
        school_catalog.invalidate()
        self.stdout.write(self.style.SUCCESS(f"{dataset.key}: {dataset.verification_status}, active={dataset.active}"))
