"""Free RSS news feeds with pictures for the homepage news section.

News is no longer added by hand: these feeds are ingested hourly
(homepage.services.news.ingest_all) and Studio only shows or hides stories.
"""

from django.db import migrations

FEEDS = [
    ("Canadian Mortgage Trends", "https://www.canadianmortgagetrends.com/feed/", "Mortgage Rates"),
    ("Mortgage Professional Canada", "https://www.mpamag.com/ca/rss", "Mortgages"),
    ("Global News Real Estate", "https://globalnews.ca/tag/real-estate/feed/", "Real Estate"),
    ("Global News Money", "https://globalnews.ca/money/feed/", "Finance"),
    ("Ratehub", "https://www.ratehub.ca/blog/feed/", "Mortgage Rates"),
]


def forwards(apps, schema_editor):
    NewsSource = apps.get_model("homepage", "NewsSource")
    for name, url, tag in FEEDS:
        source, created = NewsSource.objects.get_or_create(feed_url=url, defaults={"name": name, "tag": tag})
        if not created and not source.is_active:
            source.is_active = True
            source.save(update_fields=["is_active"])


class Migration(migrations.Migration):
    dependencies = [("homepage", "0011_rename_communities_to_cities")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
