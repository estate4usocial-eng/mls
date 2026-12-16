from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from homepage.models import NewsArticle, NewsSource
from homepage.services import news


class PublicNewsTests(TestCase):
    def setUp(self):
        now = timezone.now()
        feed = NewsSource.objects.create(name="Feed", feed_url="https://example.com/feed")
        manual = NewsSource.objects.create(name="HomeAtlas", feed_url="manual://homeatlas", is_active=False)
        NewsArticle.objects.create(source=feed, title="With picture", url="https://example.com/a",
                                   image_url="https://example.com/a.jpg", published_at=now)
        NewsArticle.objects.create(source=feed, title="No picture", url="https://example.com/b",
                                   published_at=now + timedelta(minutes=1))
        NewsArticle.objects.create(source=feed, title="Hidden", url="https://example.com/c",
                                   image_url="https://example.com/c.jpg", published_at=now, is_hidden=True)
        NewsArticle.objects.create(source=manual, title="Hand entered", url="https://example.com/d",
                                   image_url="https://example.com/d.jpg", published_at=now + timedelta(minutes=2))

    def test_only_feed_stories_with_pictures_show(self):
        rows = APIClient().get("/api/home/news/?limit=10").json()["results"]
        self.assertEqual([row["title"] for row in rows], ["With picture"])

    def test_studio_cannot_add_news_by_hand(self):
        admin = get_user_model().objects.create_user(email="admin@example.com", password="x", is_staff=True)
        client = APIClient()
        client.force_authenticate(admin)
        response = client.post("/api/home/studio/news/", {"title": "x", "url": "https://x.com"}, format="json")
        self.assertEqual(response.status_code, 405)
        story = NewsArticle.objects.get(title="With picture")
        response = client.patch(f"/api/home/studio/news/{story.pk}/", {"is_hidden": True}, format="json")
        self.assertEqual(response.status_code, 200)
        story.refresh_from_db()
        self.assertTrue(story.is_hidden)


class PageImageTests(TestCase):
    def test_reads_share_image_in_either_attribute_order(self):
        first = '<meta property="og:image" content="https://a.example/1.jpg">'
        second = '<meta content="https://a.example/2.jpg" name="twitter:image">'
        m1, m2 = news._META_IMAGE.search(first), news._META_IMAGE.search(second)
        self.assertEqual(m1.group(1) or m1.group(2), "https://a.example/1.jpg")
        self.assertEqual(m2.group(1) or m2.group(2), "https://a.example/2.jpg")
