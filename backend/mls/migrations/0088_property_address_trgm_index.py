"""Trigram index for address search (mls/services/address_search.py).

The valuation form's address box matched ``unparsed_address ILIKE '%...%'``
by scanning the whole table: up to tens of seconds, so the site's proxy gave
up and the form said "No matching address found". A GIN trigram index on
UPPER(unparsed_address) answers those substring matches directly.

Needs the pg_trgm extension (available on Cloud SQL). If it can't be
created, the index is skipped and search still works, just slower. Built
CONCURRENTLY so the site and the feed sync keep running. Postgres only.
"""

import logging

from django.db import migrations

logger = logging.getLogger(__name__)

INDEX = "mls_prop_addr_trgm_idx"


def create_index(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        try:
            cursor.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
        except Exception as exc:  # no privilege: search works without the index
            logger.warning("pg_trgm unavailable, address index skipped: %s", exc)
            return
        cursor.execute(
            f"CREATE INDEX CONCURRENTLY IF NOT EXISTS {INDEX} ON mls_property "
            "USING gin (UPPER(unparsed_address) gin_trgm_ops)"
        )
        cursor.execute("ANALYZE mls_property")


def drop_index(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(f"DROP INDEX CONCURRENTLY IF EXISTS {INDEX}")


class Migration(migrations.Migration):
    atomic = False

    dependencies = [
        ("mls", "0087_property_mls_status"),
    ]

    operations = [
        migrations.RunPython(create_index, drop_index),
    ]
