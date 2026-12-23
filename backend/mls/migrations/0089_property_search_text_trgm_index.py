"""Trigram index for the listings search box (query_helpers.search_text_q).

The search box matched ``ILIKE '%term%'`` on 19 columns, the long public
remarks among them, OR'd together: no index can serve that, so every search
read the whole 10 GB listings table (60 s and more on a busy database, and a
few at once stalled the site). The search now matches one upper-cased text
made of the short location / identity fields; this GIN trigram index on that
exact expression answers the substring match directly.

The expression is built by ``search_blob_sql()`` so it cannot drift from the
query. Built CONCURRENTLY so the site and the feed sync keep running.
Postgres only; skipped (search still works, just slower) without pg_trgm.
"""

import logging

from django.db import migrations

logger = logging.getLogger(__name__)

INDEX = "mls_prop_search_trgm_idx"


def create_index(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    from mls.services.query_helpers import search_blob_sql

    with schema_editor.connection.cursor() as cursor:
        try:
            cursor.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
        except Exception as exc:  # no privilege: search works without the index
            logger.warning("pg_trgm unavailable, search index skipped: %s", exc)
            return
        # An index build may take minutes on the full table.
        cursor.execute("SET statement_timeout = 0")
        cursor.execute(
            f"CREATE INDEX CONCURRENTLY IF NOT EXISTS {INDEX} ON mls_property "
            f"USING gin (({search_blob_sql()}) gin_trgm_ops)"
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
        ("mls", "0088_property_address_trgm_index"),
    ]

    operations = [
        migrations.RunPython(create_index, drop_index),
    ]
