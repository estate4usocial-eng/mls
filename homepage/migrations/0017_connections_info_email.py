"""Point the Connections email fields at info@homeatlas.ca.

A value saved in the console wins over the server environment, so saving the
new address here replaces the old one wherever the site reads it.
"""

import os

from django.db import migrations

NEW_EMAIL = "info@homeatlas.ca"
OLD_MARKERS = ("vsell4u", "estate-4u", "contact@homeatlas.ca")

# console key -> (environment name, value to save)
EMAIL_FIELDS = {
    "defaultFromEmail": ("DEFAULT_FROM_EMAIL", NEW_EMAIL),
    "realtorInboxEmail": ("REALTOR_INBOX_EMAIL", NEW_EMAIL),
    "webPushSubject": ("WEB_PUSH_VAPID_SUBJECT", f"mailto:{NEW_EMAIL}"),
}


def _is_old(value: str) -> bool:
    lowered = value.strip().lower()
    return not lowered or any(marker in lowered for marker in OLD_MARKERS)


def forwards(apps, schema_editor):
    IntegrationSettings = apps.get_model("homepage", "IntegrationSettings")
    row = IntegrationSettings.objects.order_by("id").first()
    if row is None:
        row = IntegrationSettings(values={})
    values = dict(row.values) if isinstance(row.values, dict) else {}
    changed = False
    for key, (env_name, new_value) in EMAIL_FIELDS.items():
        saved = str(values.get(key) or "").strip()
        current = saved or os.environ.get(env_name, "").strip()
        if key == "defaultFromEmail":
            # Mail must leave from the verified homeatlas.ca domain.
            replace = current.lower() != NEW_EMAIL
        else:
            replace = _is_old(current)
        if replace:
            values[key] = new_value
            changed = True
    if changed:
        row.values = values
        row.save()


class Migration(migrations.Migration):
    dependencies = [
        ("homepage", "0016_incentive_icon_library"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
