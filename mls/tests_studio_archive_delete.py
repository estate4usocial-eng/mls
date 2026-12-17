"""Studio: archiving an assignment, and deleting a member's account."""

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from mls.models import ListingSubmission, UserFavorite
from mls.tests_withdrawal_request import make_submission

Status = ListingSubmission.Status


@override_settings(FRONTEND_URL="https://example.com")
class ArchiveAssignmentTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.owner = User.objects.create_user(email="owner@example.com", password="pw-123456789", is_active=True)
        self.staff = User.objects.create_user(
            email="staff@example.com", password="pw-123456789", is_active=True, is_staff=True
        )
        self.client = APIClient()
        self.client.force_authenticate(self.staff)

    def decide(self, submission, status, **body):
        return self.client.post(
            f"/api/mls/studio/submissions/{submission.pk}/decision/",
            {"status": status, **body},
            format="json",
        )

    def test_archive_takes_a_live_listing_off_the_site_and_keeps_it(self):
        submission = make_submission(self.owner)
        self.assertIn("archived", self.client.get(f"/api/mls/studio/submissions/{submission.pk}/").json()["allowed_decisions"])
        response = self.decide(submission, "archived", notify=True)
        self.assertEqual(response.status_code, 200, response.content)
        submission.refresh_from_db()
        self.assertEqual(submission.status, Status.ARCHIVED)
        self.assertFalse(submission.is_public)
        # No owner email for an archive, even when notify is on.
        self.assertEqual(len(mail.outbox), 0)
        listing = self.client.get("/api/mls/studio/submissions/", {"queue": "archived"}).json()
        self.assertEqual([row["id"] for row in listing["results"]], [submission.pk])
        self.assertEqual(listing["counts"]["archived"], 1)
        self.assertEqual(listing["counts"]["approved"], 0)

    def test_archived_listing_can_be_restored(self):
        submission = make_submission(self.owner, status=Status.ARCHIVED)
        allowed = self.client.get(f"/api/mls/studio/submissions/{submission.pk}/").json()["allowed_decisions"]
        self.assertEqual(sorted(allowed), ["approved", "under_review"])
        self.assertEqual(self.decide(submission, "approved", notify=False).status_code, 200)
        submission.refresh_from_db()
        self.assertEqual(submission.status, Status.APPROVED)


class StudioDeleteUserTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.member = User.objects.create_user(email="member@example.com", password="pw-123456789", is_active=True)
        self.staff = User.objects.create_user(
            email="staff@example.com", password="pw-123456789", is_active=True, is_staff=True
        )
        self.client = APIClient()

    def test_staff_can_delete_a_member_and_their_data(self):
        UserFavorite.objects.create(user=self.member, property_key="X1")
        make_submission(self.member)
        self.client.force_authenticate(self.staff)
        response = self.client.delete(f"/api/mls/studio/users/{self.member.pk}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(get_user_model().objects.filter(pk=self.member.pk).exists())
        self.assertFalse(UserFavorite.objects.exists())
        self.assertFalse(ListingSubmission.objects.exists())

    def test_team_accounts_and_self_are_refused(self):
        self.client.force_authenticate(self.staff)
        other_staff = get_user_model().objects.create_user(
            email="s2@example.com", password="pw-123456789", is_active=True, is_staff=True
        )
        self.assertEqual(self.client.delete(f"/api/mls/studio/users/{other_staff.pk}/").status_code, 400)
        self.assertEqual(self.client.delete(f"/api/mls/studio/users/{self.staff.pk}/").status_code, 400)
        self.assertTrue(get_user_model().objects.filter(pk=other_staff.pk).exists())

    def test_members_cannot_delete_accounts(self):
        self.client.force_authenticate(self.member)
        other = get_user_model().objects.create_user(email="o@example.com", password="pw-123456789", is_active=True)
        self.assertEqual(self.client.delete(f"/api/mls/studio/users/{other.pk}/").status_code, 403)
        self.assertTrue(get_user_model().objects.filter(pk=other.pk).exists())
