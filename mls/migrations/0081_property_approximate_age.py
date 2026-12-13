from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("mls", "0080_precon_form_search_columns"),
    ]

    operations = [
        migrations.AddField(
            model_name="property",
            name="approximate_age",
            field=models.CharField(blank=True, max_length=50, null=True),
        ),
    ]
