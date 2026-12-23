"""Self-service account deletion: close, restore by signing in, purge after 30 days."""

from datetime import timedelta
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.deletion import ACCOUNT_DELETION_GRACE, purge_due_accounts
from accounts.models import EmailChangeRequest, PasswordResetToken

User = get_user_model()

URL = "/api/auth/account/delete/"


def _user(**kwargs):
    kwargs.setdefault("email", "dana@example.com")
    kwargs.setdefault("password", "StrongP@ss1")
    kwargs.setdefault("first_name", "Dana")
    kwargs.setdefault("is_active", True)
    return User.objects.create_user(**kwargs)


def _bearer(user):
    return f"Bearer {RefreshToken.for_user(user).access_token}"


@patch("accounts.services.add_ghl_contact_note", return_value=True)
@patch("accounts.services.add_ghl_tags", return_value=True)
class DeleteAccountViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = _user(ghl_contact_id="ghl_1")
        self.client.credentials(HTTP_AUTHORIZATION=_bearer(self.user))

    def test_requires_sign_in(self, *_):
        r = APIClient().post(URL, {"confirm": self.user.email}, format="json")
        self.assertEqual(r.status_code, 401)

    def test_wrong_confirmation_is_refused(self, *_):
        r = self.client.post(URL, {"confirm": "someone@else.com"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.user.refresh_from_db()
        self.assertIsNone(self.user.deletion_scheduled_at)
        self.assertTrue(self.user.is_active)

    def test_closes_account_emails_user_and_tags_crm(self, mock_tags, mock_note):
        EmailChangeRequest.objects.create(user=self.user, new_email="new@example.com")
        PasswordResetToken.objects.create(user=self.user)

        r = self.client.post(URL, {"confirm": "  DANA@example.com "}, format="json")

        self.assertEqual(r.status_code, 200)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_active)
        self.assertIsNotNone(self.user.deletion_scheduled_at)
        self.assertIn("purge_after", r.data)
        self.assertFalse(EmailChangeRequest.objects.filter(user=self.user).exists())
        self.assertFalse(PasswordResetToken.objects.filter(user=self.user).exists())
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("will be deleted", mail.outbox[0].subject)
        mock_tags.assert_called_once_with("ghl_1", ["account-deleted"])
        mock_note.assert_called_once()

    def test_existing_token_stops_working(self, *_):
        self.client.post(URL, {"confirm": self.user.email}, format="json")
        r = self.client.get("/api/auth/profile/")
        self.assertEqual(r.status_code, 401)

    def test_team_accounts_cannot_self_delete(self, *_):
        author = _user(email="writer@example.com", can_author=True)
        self.client.credentials(HTTP_AUTHORIZATION=_bearer(author))
        r = self.client.post(URL, {"confirm": author.email}, format="json")
        self.assertEqual(r.status_code, 403)
        author.refresh_from_db()
        self.assertIsNone(author.deletion_scheduled_at)


@patch("accounts.services.add_ghl_contact_note", return_value=True)
@patch("accounts.services.add_ghl_tags", return_value=True)
class RestoreBySignInTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = _user()
        self.client.credentials(HTTP_AUTHORIZATION=_bearer(self.user))
        self.client.post(URL, {"confirm": self.user.email}, format="json")
        self.client.credentials()

    def test_password_sign_in_restores(self, *_):
        r = self.client.post(
            "/api/auth/login/", {"email": self.user.email, "password": "StrongP@ss1"}, format="json"
        )
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data["account_restored"])
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_active)
        self.assertIsNone(self.user.deletion_scheduled_at)

    def test_wrong_password_does_not_restore_or_claim_unverified(self, *_):
        r = self.client.post(
            "/api/auth/login/", {"email": self.user.email, "password": "nope"}, format="json"
        )
        self.assertEqual(r.status_code, 401)
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.deletion_scheduled_at)

    def test_resend_verification_does_not_touch_closed_account(self, *_):
        mail.outbox.clear()
        r = self.client.post("/api/auth/resend-verification/", {"email": self.user.email}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(mail.outbox, [])

    def test_register_with_same_email_points_to_sign_in(self, *_):
        r = self.client.post(
            "/api/auth/register/",
            {
                "name": "Dana Two",
                "email": self.user.email,
                "password": "StrongP@ss1",
                "phone": "+15551234567",
                "agree_terms": True,
            },
            format="json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("Sign in to restore", str(r.data["email"]))


@patch("accounts.services.add_ghl_contact_note", return_value=True)
@patch("accounts.services.add_ghl_tags", return_value=True)
class PurgeTests(TestCase):
    def test_purges_only_accounts_past_the_grace_period(self, *_):
        now = timezone.now()
        due = _user(email="due@example.com", is_active=False,
                    deletion_scheduled_at=now - ACCOUNT_DELETION_GRACE - timedelta(minutes=1))
        waiting = _user(email="waiting@example.com", is_active=False,
                        deletion_scheduled_at=now - timedelta(days=29))
        unverified = _user(email="new@example.com", is_active=False)
        staff = _user(email="staff@example.com", is_staff=True,
                      deletion_scheduled_at=now - timedelta(days=60))

        result = purge_due_accounts(now=now)

        self.assertEqual(result["deleted"], 1)
        self.assertFalse(User.objects.filter(pk=due.pk).exists())
        for kept in (waiting, unverified, staff):
            self.assertTrue(User.objects.filter(pk=kept.pk).exists())

    def test_command_dry_run_deletes_nothing(self, *_):
        old = _user(is_active=False, deletion_scheduled_at=timezone.now() - timedelta(days=40))
        call_command("purge_deleted_accounts", "--dry-run", stdout=StringIO())
        self.assertTrue(User.objects.filter(pk=old.pk).exists())
        call_command("purge_deleted_accounts", stdout=StringIO())
        self.assertFalse(User.objects.filter(pk=old.pk).exists())
