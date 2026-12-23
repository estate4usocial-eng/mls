"""Erase accounts whose deletion grace period has passed.

Runs daily from Celery beat (accounts.tasks.purge_deleted_accounts); a
deployment without beat runs this from cron instead.
"""

from django.core.management.base import BaseCommand

from accounts.deletion import ACCOUNT_DELETION_GRACE, purge_due_accounts


class Command(BaseCommand):
    help = f"Permanently delete accounts closed more than {ACCOUNT_DELETION_GRACE.days} days ago."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Count them without deleting.")

    def handle(self, *args, **options):
        result = purge_due_accounts(dry_run=options["dry_run"])
        verb = "Would delete" if result["dry_run"] else "Deleted"
        self.stdout.write(f"{verb} {result['deleted']} account(s); {result['failed']} failed.")
