"""The Connections email fields move to info@homeatlas.ca."""

import importlib
import os
from unittest import mock

from django.apps import apps as global_apps
from django.test import TestCase

from homepage.models import IntegrationSettings

migration = importlib.import_module("homepage.migrations.0017_connections_info_email")


class ConnectionsEmailMigrationTests(TestCase):
    def setUp(self):
        # The test database already ran this migration; start from nothing.
        IntegrationSettings.objects.all().delete()

    def run_forwards(self, env=None):
        with mock.patch.dict("os.environ", {}, clear=False):
            # Earlier requests copy saved Connections into the environment.
            for name in ("DEFAULT_FROM_EMAIL", "REALTOR_INBOX_EMAIL", "WEB_PUSH_VAPID_SUBJECT"):
                os.environ.pop(name, None)
            os.environ.update(env or {})
            migration.forwards(global_apps, None)
        return IntegrationSettings.objects.order_by("id").first().values

    def test_old_addresses_are_replaced(self):
        IntegrationSettings.objects.create(
            values={"defaultFromEmail": "no-reply@vsell4u.ca", "realtorInboxEmail": "info@estate-4u.com", "ghlUserId": "u1"}
        )
        values = self.run_forwards()
        self.assertEqual(values["defaultFromEmail"], "info@homeatlas.ca")
        self.assertEqual(values["realtorInboxEmail"], "info@homeatlas.ca")
        self.assertEqual(values["webPushSubject"], "mailto:info@homeatlas.ca")
        self.assertEqual(values["ghlUserId"], "u1")

    def test_old_server_env_value_is_overridden(self):
        values = self.run_forwards({"DEFAULT_FROM_EMAIL": "no-reply@vsell4u.ca", "REALTOR_INBOX_EMAIL": "agent@example.com"})
        self.assertEqual(values["defaultFromEmail"], "info@homeatlas.ca")
        # A real inbox someone chose is left alone.
        self.assertNotIn("realtorInboxEmail", values)
