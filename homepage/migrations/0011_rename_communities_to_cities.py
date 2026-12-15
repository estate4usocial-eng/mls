"""The client renamed "Communities" to "Cities" across the site.

Rewrites the saved homepage and header/footer text (draft and published) so
the live menus and headings change without an admin re-editing them. Only
whole visible strings are touched: JSON keys, ids and the /communities URL
stay as they are.
"""

from django.db import migrations

EXACT = {
    "Communities": "Cities",
    "Trending Communities": "Trending Cities",
    "Trending communities": "Trending cities",
}
PHRASES = {
    "compare communities": "compare cities",
    "GTA communities": "GTA cities",
}


def rename(value):
    if isinstance(value, dict):
        return {key: rename(item) for key, item in value.items()}
    if isinstance(value, list):
        return [rename(item) for item in value]
    if isinstance(value, str):
        if value in EXACT:
            return EXACT[value]
        for old, new in PHRASES.items():
            value = value.replace(old, new)
    return value


def forwards(apps, schema_editor):
    SiteContent = apps.get_model("homepage", "SiteContent")
    for row in SiteContent.objects.filter(key__in=["homepage", "chrome"]):
        draft, published = rename(row.draft), rename(row.published)
        if draft != row.draft or published != row.published:
            row.draft, row.published = draft, published
            row.save(update_fields=["draft", "published"])


class Migration(migrations.Migration):
    dependencies = [("homepage", "0010_feedback")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
