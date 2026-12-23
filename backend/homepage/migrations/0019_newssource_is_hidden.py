from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("homepage", "0018_news_full_summary"),
    ]

    operations = [
        migrations.AddField(
            model_name="newssource",
            name="is_hidden",
            field=models.BooleanField(
                default=False, help_text="Hide every story from this source on the site (it is still fetched)."
            ),
        ),
    ]
