"""News story excerpts: article text, publisher description, once-only attempt."""

from datetime import datetime, timezone as dt_timezone
from unittest import mock

from django.test import SimpleTestCase, TestCase

from homepage.models import NewsArticle, NewsSource
from homepage.services import news_summary

LONG = "Canadians are being told to keep enough cash at home for a few days of spending. " * 9

PAGE = f"""
<html><head><meta property="og:description" content="Experts say a little cash covers a few days of digital outages.">
<script>var x = "<p>not this</p>";</script></head>
<body>
<nav><p>Home | Money | Real estate | Politics and more links here</p></nav>
<article>
  <p>{LONG}</p>
  <p>Advertisement: subscribe to our newsletter for the latest stories</p>
  <p>Experts at the bank said <b>$500</b> to $1,000 covers most households for a week.</p>
  <p>short</p>
  <ul><li>Keep small bills, because stores may not be able to make change.</li></ul>
</article>
<footer><p>Copyright 2026 Example News. All rights reserved worldwide.</p></footer>
</body></html>
"""


class ArticleTextTests(SimpleTestCase):
    def test_keeps_article_paragraphs_only(self):
        text = news_summary.article_text(PAGE)
        self.assertIn("keep enough cash", text)
        self.assertIn("$500 to $1,000", text)
        self.assertIn("small bills", text)
        self.assertNotIn("not this", text)
        self.assertNotIn("Politics", text)
        self.assertNotIn("Copyright", text)
        self.assertNotIn("Advertisement", text)
        self.assertNotIn("short", text.split("\n\n")[-1][:5])

    def test_bad_markup_does_not_raise(self):
        self.assertEqual(news_summary.article_text("<p>unclosed <b>"), "")


class ExcerptTests(SimpleTestCase):
    def test_description_then_opening_paragraphs(self):
        paragraphs = news_summary.story_excerpt(PAGE)
        self.assertEqual(paragraphs[0], "Experts say a little cash covers a few days of digital outages.")
        self.assertIn("keep enough cash", paragraphs[1])

    def test_excerpt_is_capped(self):
        many = "".join(f"<p>Paragraph {i} " + "with enough words to count as body text. " * 5 + "</p>" for i in range(30))
        paragraphs = news_summary.story_excerpt(f"<article>{many}</article>")
        self.assertLessEqual(len(paragraphs), news_summary.EXCERPT_PARAGRAPHS)
        self.assertLess(sum(map(len, paragraphs)), news_summary.EXCERPT_CHARS + 400)

    def test_paywall_gives_nothing(self):
        self.assertEqual(news_summary.story_excerpt("<p>Subscribe to keep reading this story today.</p>"), [])


class SummarizePendingTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        source = NewsSource.objects.create(name="Example", feed_url="https://example.com/feed")
        cls.article = NewsArticle.objects.create(
            source=source,
            title="How much cash should you keep?",
            url="https://example.com/a",
            summary="Teaser.",
            published_at=datetime(2026, 12, 17, tzinfo=dt_timezone.utc),
        )

    @mock.patch.object(news_summary, "fetch_article", return_value=PAGE)
    def test_writes_excerpt_once(self, fetch):
        self.assertEqual(news_summary.summarize_pending(), {"summarized": 1, "skipped": 0})
        self.article.refresh_from_db()
        self.assertTrue(self.article.full_summary.startswith("Experts say"))
        self.assertIn("\n\n", self.article.full_summary)
        self.assertEqual(news_summary.summarize_pending(), {"summarized": 0, "skipped": 0})
        self.assertEqual(fetch.call_count, 1)

    @mock.patch.object(news_summary, "fetch_article", return_value="")
    def test_unreadable_page_is_not_retried(self, fetch):
        self.assertEqual(news_summary.summarize_pending(), {"summarized": 0, "skipped": 1})
        self.assertEqual(news_summary.summarize_pending(), {"summarized": 0, "skipped": 0})
        self.assertEqual(self.article.full_summary, "")
