from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from homepage.models import Feedback

URL = "/api/home/feedback/"


@override_settings(REALTOR_INBOX_EMAIL="")
class FeedbackViewTests(TestCase):
    def setUp(self):
        # Connections saved by migrations (lead inbox, From address) would
        # override this test's own email settings on every request.
        from homepage import runtime_config
        from homepage.models import IntegrationSettings

        IntegrationSettings.objects.all().delete()
        runtime_config.invalidate()
        cache.clear()
        self.client = APIClient()

    def test_guest_feedback_is_stored_without_email(self):
        response = self.client.post(URL, {"message": "The map is slow on my phone."}, format="json")
        self.assertEqual(response.status_code, 201)
        row = Feedback.objects.get()
        self.assertEqual(row.message, "The map is slow on my phone.")
        self.assertEqual(row.email, "")
        self.assertEqual(row.status, Feedback.Status.NEW)

    def test_optional_email_and_page_are_kept(self):
        self.client.post(
            URL,
            {"message": "Love the sold data!", "email": "a@example.com", "page_url": "https://example.com/x"},
            format="json",
        )
        row = Feedback.objects.get()
        self.assertEqual(row.email, "a@example.com")
        self.assertEqual(row.page_url, "https://example.com/x")

    def test_signed_in_user_is_linked_and_email_defaults(self):
        user = get_user_model().objects.create_user(email="u1@example.com", password="x-Pass-123")
        self.client.force_authenticate(user)
        self.client.post(URL, {"message": "Please add more filters."}, format="json")
        row = Feedback.objects.get()
        self.assertEqual(row.user, user)
        self.assertEqual(row.email, "u1@example.com")

    def test_rejects_empty_or_tiny_message_and_bad_email(self):
        self.assertEqual(self.client.post(URL, {"message": "  "}, format="json").status_code, 400)
        self.assertEqual(self.client.post(URL, {"message": "ok"}, format="json").status_code, 400)
        bad = self.client.post(URL, {"message": "Long enough text", "email": "nope"}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(Feedback.objects.count(), 0)

    def test_odd_page_url_never_blocks_feedback(self):
        response = self.client.post(URL, {"message": "Works fine", "page_url": "about:blank"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Feedback.objects.get().page_url, "")

    def test_honeypot_is_silently_dropped(self):
        response = self.client.post(URL, {"message": "Buy cheap stuff", "website": "spam.example"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Feedback.objects.count(), 0)

    @override_settings(REALTOR_INBOX_EMAIL="team@example.com")
    def test_team_inbox_gets_a_copy(self):
        self.client.post(URL, {"message": "Found a broken link."}, format="json")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Found a broken link.", mail.outbox[0].body)
        self.assertEqual(mail.outbox[0].to, ["team@example.com"])
