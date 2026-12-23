"""Use info@homeatlas.ca everywhere the saved site documents name an email.

Studio-saved site content overrides the code defaults, so the new address has
to be written into the stored draft and published documents too.
"""

import json

from django.db import migrations

NEW = "info@homeatlas.ca"
OLD = ("contact@homeatlas.ca", "info@estate-4u.com")


def _swap(document):
    text = json.dumps(document)
    changed = text
    for old in OLD:
        changed = changed.replace(old, NEW)
    return (json.loads(changed), True) if changed != text else (document, False)


def forwards(apps, schema_editor):
    SiteContent = apps.get_model("homepage", "SiteContent")
    for row in SiteContent.objects.all():
        draft, draft_changed = _swap(row.draft)
        published, published_changed = _swap(row.published)
        if draft_changed or published_changed:
            row.draft = draft
            row.published = published
            row.save(update_fields=["draft", "published"])


class Migration(migrations.Migration):
    dependencies = [("homepage", "0014_research_cards")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
