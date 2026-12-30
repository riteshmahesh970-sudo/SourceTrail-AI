from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import json
import os
import httpx
from fastapi.testclient import TestClient
from server import application


class Tools(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.d = Path(tmp.name)
        env = patch.dict(
            os.environ,
            {
                "ST_SMTP_USER": "demo@example.org",
                "ST_SMTP_PASSWORD": "dummy",
                "ST_SMTP_HOST": "smtp.example.org",
                "ST_WA_PHONE_ID": "123456",
                "ST_WA_TOKEN": "fake-token",
            },
        )
        env.start()
        self.addCleanup(env.stop)
        self.requests = []

    def client(self, model=""):
        def fake(req):
            self.requests.append(req)
            if req.url.path == "/api/tags":
                return httpx.Response(200, json={"models": [{"name": "demo:latest"}]})
            if req.url.host == "127.0.0.1" and hasattr(self, "responses"):
                return httpx.Response(
                    200, json={"response": json.dumps(self.responses.pop(0))}
                )
            if req.url.host == "127.0.0.1":
                return httpx.Response(
                    200, json={"response": json.dumps({"code": "new file body"})}
                )
            return httpx.Response(200, json={"messages": [{"id": "accepted-for-test"}]})

        with patch("server.secrets.token_urlsafe", return_value="test"):
            app = application(
                self.d / "records.db", model=model, transport=httpx.MockTransport(fake)
            )
        return TestClient(app, headers={"X-SourceTrail": "test"})

    def payload(self):
        return dict(
            channel="Email", recipient="test@example.org", subject="Test", body="hello"
        )

    def test_personal_chat_checks_configuration_request_and_session(self):
        path = "/api/personal/chat"
        args = dict(system="Choose", text="Help me plan", tokens=42, choices=0)
        for name in ["", "remote-cloud"]:
            with self.client(name) as c:
                self.assertEqual(c.post(path, json=args).status_code, 503)
        with self.client("demo") as c:
            self.assertEqual(
                c.post(path, json=args, headers={"X-SourceTrail": "bad"}).status_code,
                403,
            )
            for bad in [
                dict(url="https://example.org"),
                dict(model="demo"),
                dict(tokens=500),
                dict(choices="2"),
                dict(choices=11),
                dict(text="a" * 2701),
            ]:
                self.assertEqual(c.post(path, json=args | bad).status_code, 422)
        self.assertEqual(self.requests, [])

    def test_personal_model_selects_only_offered_tools(self):
        self.responses = [1, 7, {"action": "send"}]
        args = dict(system="Choose", text="Help me plan", tokens=42, choices=2)
        with self.client("demo") as c:
            path = "/api/personal/chat"
            self.assertEqual(c.post(path, json=args).json(), {"answer": "1"})
            req = self.requests[0]
            self.assertEqual(str(req.url), "http://127.0.0.1:11434/api/generate")
            data = json.loads(req.content)
            self.assertEqual(data["format"], {"type": "integer", "enum": [0, 1]})
            self.assertEqual(data["model"], "demo")
            self.assertEqual(data["options"]["num_predict"], 4)
            for _ in range(2):
                self.assertEqual(c.post(path, json=args).status_code, 503)

    def test_personal_model_open_ended_answer_stays_text(self):
        args = dict(system="Help", text="Suggest an idea", tokens=45, choices=0)
        with self.client("demo") as c:
            r = c.post("/api/personal/chat", json=args)
            self.assertEqual(r.status_code, 200)
            self.assertIn("new file body", r.json()["answer"])
            self.assertEqual(len(self.requests), 1)
            data = json.loads(self.requests[0].content)
            self.assertEqual(data["options"]["num_predict"], 45)
            self.assertNotIn("format", data)

    def test_setup_status_redacts_senders_and_secrets(self):
        with self.client() as c:
            self.assertEqual(
                c.post(
                    "/api/setup/status", json={}, headers={"X-SourceTrail": "bad"}
                ).status_code,
                403,
            )
            self.assertEqual(
                c.post("/api/setup/status", json={}).json(),
                {"email": True, "whatsapp": True, "model": "off"},
            )
            self.assertEqual(self.requests, [])

    def test_setup_checks_only_the_requested_loopback_model(self):
        for name, expected in [
            ("demo", "available"),
            ("demo:latest", "available"),
            ("absent", "missing"),
        ]:
            with self.client(name) as c:
                self.assertEqual(
                    c.post("/api/setup/status", json={}).json()["model"], expected
                )
        self.assertEqual(
            [(r.method, str(r.url)) for r in self.requests],
            [("GET", "http://127.0.0.1:11434/api/tags")] * 3,
        )

    def test_incomplete_senders_remain_off(self):
        with (
            patch.dict(os.environ, {"ST_SMTP_PASSWORD": "", "ST_WA_TOKEN": ""}),
            self.client() as c,
        ):
            self.assertEqual(
                c.post("/api/setup/status", json={}).json(),
                {"email": False, "whatsapp": False, "model": "off"},
            )
            self.assertEqual(self.requests, [])

    def test_unauthorized(self):
        with self.client() as c:
            for headers in [{"X-SourceTrail": "bad"}, {"sec-fetch-site": "cross-site"}]:
                self.assertEqual(
                    c.post(
                        "/api/outbox/prepare", json=self.payload(), headers=headers
                    ).status_code,
                    403,
                )
            self.assertEqual(self.requests, [])

    def test_unconfigured(self):
        with patch.dict(os.environ, {"ST_SMTP_PASSWORD": ""}), self.client() as c:
            self.assertFalse(
                c.post("/api/outbox/prepare", json=self.payload()).json()["ready"]
            )
            self.assertEqual(
                c.post(
                    "/api/studio/code",
                    json=dict(filename="server.mjs", code="x", instruction="check"),
                ).status_code,
                503,
            )

    def test_bad_messages_and_code_names(self):
        with self.client() as c:
            for change in [
                dict(subject="X\r\nBcc: other"),
                dict(recipient="a@example.org,b@example.org"),
                dict(body=" "),
                dict(channel="WhatsApp"),
                dict(subject=""),
                dict(recipient="a@b.org\nbcc@z.org"),
            ]:
                self.assertEqual(
                    c.post(
                        "/api/outbox/prepare", json={**self.payload(), **change}
                    ).status_code,
                    422,
                )
            self.assertEqual(
                c.post(
                    "/api/studio/code",
                    json=dict(filename="../hi", code="x", instruction="test"),
                ).status_code,
                422,
            )
            self.assertFalse(self.requests)

    def test_smtp_confirmation_one_time(self):
        with self.client() as c, patch("assistant_api.smtplib.SMTP_SSL") as ssl:
            user = c.post("/api/outbox/prepare", json=self.payload()).json()
            self.assertNotIn("dummy", json.dumps(user))
            ssl.assert_not_called()
            smtp = ssl.return_value.__enter__.return_value
            smtp.send_message.return_value = {}
            self.assertEqual(
                c.post(
                    "/api/outbox/send",
                    json={"id": user["id"], "recipient": "other@example.org"},
                ).status_code,
                422,
            )
            self.assertTrue(
                c.post("/api/outbox/send", json={"id": user["id"]}).json()["accepted"]
            )
            self.assertEqual(
                c.post("/api/outbox/send", json={"id": user["id"]}).status_code, 409
            )
            smtp.send_message.assert_called_once()
            self.assertEqual(
                smtp.send_message.call_args.args[0]["To"], "test@example.org"
            )

    def test_phone_provider_and_account_change(self):
        with self.client() as c:
            note = dict(
                channel="WhatsApp",
                recipient="+91 98765 43210",
                subject="",
                body="Confirm test",
            )
            ref = c.post("/api/outbox/prepare", json=note).json()["id"]
            self.assertEqual(self.requests, [])
            self.assertTrue(
                c.post("/api/outbox/send", json={"id": ref}).json()["accepted"]
            )
            self.assertEqual(len(self.requests), 1)
            self.assertEqual(self.requests[0].url.host, "graph.facebook.com")
            self.assertEqual(json.loads(self.requests[0].content)["to"], "919876543210")
            ref = c.post("/api/outbox/prepare", json=note).json()["id"]
            with patch.dict(os.environ, {"ST_WA_PHONE_ID": "390101"}):
                self.assertEqual(
                    c.post("/api/outbox/send", json={"id": ref}).status_code, 409
                )
            self.assertEqual(len(self.requests), 1)

    def test_ambiguous_response_is_not_replayed(self):
        with (
            self.client() as c,
            patch("assistant_api.send_email", side_effect=TimeoutError()) as send,
        ):
            ref = c.post("/api/outbox/prepare", json=self.payload()).json()["id"]
            self.assertFalse(
                c.post("/api/outbox/send", json={"id": ref}).json()["accepted"]
            )
            self.assertEqual(
                c.post("/api/outbox/send", json={"id": ref}).status_code, 409
            )
            send.assert_called_once()

    def test_ollama_edit_is_text_only(self):
        with self.client("local-test") as c:
            r = c.post(
                "/api/studio/code",
                json={
                    "code": "let a=1;\n" * 1100,
                    "filename": "server.mjs",
                    "instruction": "rename",
                },
            )
            self.assertEqual(r.json(), {"code": "new file body"})
            self.assertEqual(
                str(self.requests[0].url), "http://127.0.0.1:11434/api/generate"
            )
            self.assertEqual(len(self.requests), 1)

    def test_planning_passes_validated_handoffs_and_requests_one_correction(self):
        data = dict(
            kind="inventory",
            fields=["Item", "Quantity"],
            stages=["Ordered", "Available"],
        )
        screen = dict(name="Book nook", hue="ocean", intro="Count books.")
        review = dict(note="Add author to the stock form.", revise=True)
        self.responses = [
            data,
            screen,
            review,
            {**screen, **data, "fields": ["Book", "Author", "Quantity"]},
        ]
        with self.client("demo") as c:
            r = c.post("/api/studio/plan", json={"request": "Book inventory by author"})
            self.assertEqual(r.status_code, 200, r.text)
            self.assertEqual(r.json()["brief"]["columns"], "Book, Author, Quantity")
            self.assertEqual(r.json()["review"], review)
            self.assertEqual(len(self.requests), 4)
            inputs = [
                json.loads(json.loads(req.content)["prompt"]) for req in self.requests
            ]
            self.assertEqual(inputs[0], {"request": "Book inventory by author"})
            self.assertEqual(inputs[1]["data"], data)
            self.assertEqual(inputs[2]["screen"], screen)
            self.assertEqual(inputs[3]["review"], review)
            self.assertTrue(
                all(
                    str(req.url) == "http://127.0.0.1:11434/api/generate"
                    for req in self.requests
                )
            )
            self.assertFalse(
                any("fake-token" in req.content.decode() for req in self.requests)
            )

    def test_planning_stops_after_review(self):
        self.responses = [
            dict(kind="events", fields=["Name"], stages=["Invited", "Coming"]),
            dict(name="Book fair", hue="plum", intro="RSVP today."),
            dict(note="Try adding a guest.", revise=False),
        ]
        with self.client("demo") as c:
            r = c.post("/api/studio/plan", json={"request": "Guest list"})
            self.assertEqual(r.json()["brief"]["steps"], "Invited, Coming")
            self.assertEqual(len(self.requests), 3)

    def test_planning_fails_closed_on_bad_model_data_or_missing_model(self):
        path = "/api/studio/plan"
        with self.client() as c:
            self.assertEqual(c.post(path, json={"request": "Plan"}).status_code, 503)
        with self.client("demo") as c:
            self.assertEqual(c.post(path, json={"request": " "}).status_code, 422)
            self.assertFalse(self.requests)
            for fields in [["Name", "name"], ["Item, price"], ["Item"] * 9]:
                self.responses = [
                    dict(kind="orders", fields=fields, stages=["New", "Done"])
                ]
                self.assertEqual(
                    c.post(path, json={"request": "Orders"}).status_code, 502
                )
            self.assertEqual(len(self.requests), 3)
