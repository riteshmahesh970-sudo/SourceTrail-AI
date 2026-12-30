import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from fastapi.testclient import TestClient
from server import application


class CheckoutIntegration(TestCase):
    def setUp(self):
        d = TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.db = Path(d.name) / "app.sqlite"
        with patch("server.secrets.token_urlsafe", return_value="token"):
            self.app = application(self.db)
        self.base = "/api/checkout/"

    def test_disabled_and_rejected(self):
        with (
            TestClient(self.app) as c,
            patch.dict(os.environ, {"ST_DUFFEL_TOKEN": "", "ST_RZP_KEY_ID": ""}),
        ):
            for op in ["history", "confirm", "prepare", "search"]:
                self.assertEqual(c.post(self.base + op, json={}).status_code, 403)
            c.headers.update({"X-SourceTrail": "token"})
            self.assertIsNone(c.post(self.base + "options", json={}).json()["flight"])
            self.assertEqual(
                c.post(self.base + "prepare", json={"input": "a" * 5000}).status_code,
                413,
            )
            self.assertEqual(c.post(self.base + "other", json={}).status_code, 404)
            self.assertEqual(
                c.post(
                    self.base + "confirm",
                    json={},
                    headers={"sec-fetch-site": "cross-site"},
                ).status_code,
                403,
            )

    def test_bridge_sqlite_and_owner_only_configuration(self):
        with (
            TestClient(self.app, headers={"X-SourceTrail": "token"}) as c,
            patch.dict(
                os.environ,
                {"ST_DUFFEL_TOKEN": "duffel_test_dummy", "ST_RZP_KEY_ID": ""},
            ),
        ):
            self.assertEqual(
                c.post(self.base + "options", json={}).json(),
                {"flight": "test", "payout": None, "accounts": []},
            )
            self.assertEqual(
                c.post(self.base + "history", json={}).json(), {"rows": []}
            )
            self.assertEqual(
                c.post(self.base + "search", json={"from": "123"}).status_code, 400
            )
            self.assertEqual(
                c.post(self.base + "prepare", json={"channel": "payout"}).status_code,
                409,
            )
            self.assertTrue(
                self.db.with_name(self.db.name + ".checkout.sqlite3").exists()
            )
