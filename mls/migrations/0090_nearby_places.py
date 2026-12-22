from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("mls", "0089_property_search_text_trgm_index"),
    ]

    operations = [
        migrations.CreateModel(
            name="NearbyPlaceCell",
            fields=[
                ("cell", models.CharField(max_length=24, primary_key=True, serialize=False)),
                ("fetched_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("place_count", models.PositiveIntegerField(default=0)),
                ("attempts", models.PositiveSmallIntegerField(default=0)),
                ("last_error", models.CharField(blank=True, max_length=255)),
            ],
        ),
        migrations.CreateModel(
            name="NearbyPlace",
            fields=[
                ("osm_id", models.CharField(max_length=24, primary_key=True, serialize=False)),
                ("cell", models.CharField(db_index=True, max_length=24)),
                ("category", models.CharField(max_length=16)),
                ("name", models.CharField(max_length=120)),
                ("latitude", models.FloatField()),
                ("longitude", models.FloatField()),
                ("address", models.CharField(blank=True, max_length=160)),
                ("is_station", models.BooleanField(default=False)),
            ],
        ),
    ]
