"""Owner withdrawal is a request to staff, never an immediate takedown or delete."""

from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from mls.models import ListingSubmission

Status = ListingSubmission.Status


def make_submission(owner, status=Status.APPROVED, **extra):
    return ListingSubmission.objects.create(
        submitted_by=owner,
        submitter_type="owner",
        purpose="assignment",
        status=status,
        address_line_1="1 Main St",
        city="Vaughan",
        property_type="Detached home",
        project_name="Line 5",
        contact_name="Ana Lee",
        contact_email="ana@example.com",
        contact_phone="4165550100",
        publication_consent=True,
        submitted_at=timezone.now(),
        **extra,
    )


@override_settings(REALTOR_INBOX_EMAIL="team@example.com", FRONTEND_URL="https://example.com")
@mock.patch("mls.services.lead_ghl.push_lead_to_ghl")
class WithdrawalRequestTests(TestCase):
    def setUp(self):
        # Connections saved by migrations (lead inbox, From address) would
        # override this test's own email settings on every request.
        from homepage import runtime_config
        from homepage.models import IntegrationSettings

        IntegrationSettings.objects.all().delete()
        runtime_config.invalidate()
        User = get_user_model()
        self.owner = User.objects.create_user(email="owner@example.com", password="pw-123456789", is_active=True)
        self.staff = User.objects.create_user(
            email="staff@example.com", password="pw-123456789", is_active=True, is_staff=True
        )
        self.client = APIClient()

    def withdraw(self, submission, **body):
        self.client.force_authenticate(self.owner)
        return self.client.post(f"/api/mls/listing-submissions/{submission.pk}/withdraw/", body, format="json")

    def test_live_listing_stays_live_and_staff_are_told(self, ghl):
        submission = make_submission(self.owner)
        response = self.withdraw(submission, reason="Sold it privately")
        self.assertEqual(response.status_code, 200)
        submission.refresh_from_db()
        # Not deleted, not unpublished: only the request is recorded.
        self.assertEqual(submission.status, Status.APPROVED)
        self.assertIsNotNone(submission.withdrawal_requested_at)
        self.assertEqual(submission.withdrawal_reason, "Sold it privately")
        self.assertIsNotNone(response.json()["withdrawal_requested_at"])
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["team@example.com"])
        self.assertIn("Sold it privately", mail.outbox[0].body)
        self.assertIn("/studio/assignments/", mail.outbox[0].body)
        self.assertTrue(ghl.called)

    def test_asking_twice_sends_one_request(self, ghl):
        submission = make_submission(self.owner)
        self.withdraw(submission)
        self.withdraw(submission)
        self.assertEqual(len(mail.outbox), 1)

    def test_draft_is_withdrawn_at_once_without_a_request(self, ghl):
        submission = make_submission(self.owner, status=Status.DRAFT)
        self.withdraw(submission)
        submission.refresh_from_db()
        self.assertEqual(submission.status, Status.WITHDRAWN)
        self.assertIsNone(submission.withdrawal_requested_at)
        self.assertEqual(len(mail.outbox), 0)

    def test_staff_see_the_request_and_can_deactivate_or_dismiss(self, ghl):
        submission = make_submission(self.owner)
        other = make_submission(self.owner)
        self.withdraw(submission)
        self.client.force_authenticate(self.staff)

        queue = self.client.get("/api/mls/studio/submissions/", {"queue": "withdrawals"}).json()
        self.assertEqual(queue["counts"]["withdrawals"], 1)
        self.assertEqual([row["id"] for row in queue["results"]], [submission.pk])
        detail = self.client.get(f"/api/mls/studio/submissions/{submission.pk}/").json()
        self.assertIn(Status.WITHDRAWN, detail["allowed_decisions"])
        # No request, no Withdraw decision.
        other_detail = self.client.get(f"/api/mls/studio/submissions/{other.pk}/").json()
        self.assertNotIn(Status.WITHDRAWN, other_detail["allowed_decisions"])

        mail.outbox.clear()
        done = self.client.post(f"/api/mls/studio/submissions/{submission.pk}/decision/", {"status": "withdrawn"}, format="json")
        self.assertEqual(done.status_code, 200)
        submission.refresh_from_db()
        self.assertEqual(submission.status, Status.WITHDRAWN)
        # The owner hears it is done; the row is kept.
        self.assertEqual(mail.outbox[0].to, ["ana@example.com"])
        self.assertTrue(ListingSubmission.objects.filter(pk=submission.pk).exists())
        refused = self.client.post(f"/api/mls/studio/submissions/{other.pk}/decision/", {"status": "withdrawn"}, format="json")
        self.assertEqual(refused.status_code, 409)

        self.client.force_authenticate(self.owner)
        self.withdraw(other)
        self.client.force_authenticate(self.staff)
        self.client.post(f"/api/mls/studio/submissions/{other.pk}/withdrawal/dismiss/")
        other.refresh_from_db()
        self.assertIsNone(other.withdrawal_requested_at)
        self.assertEqual(other.status, Status.APPROVED)
