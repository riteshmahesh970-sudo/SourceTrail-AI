"""Exercise the optional local planner without depending on model weights or a live daemon."""

import json
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient
from pydantic import ValidationError

from agent_policy import MENU, TASK, Observation, build_policy
from server import application


def request(role="Supervisor"):
    return {
        "role": role,
        "preferred": MENU[role][0],
        "size": 15,
        "warnings": 1,
        "history": 0,
    }


def choice(action):
    return httpx.Response(200, json={"response": json.dumps({"action": action})})


class Decisions(TestCase):
    def invoke(self, serve, role="Supervisor"):
        graph = build_policy("offline", httpx.MockTransport(serve))
        return graph.invoke(
            {"observation": Observation(**request(role))}, {"recursion_limit": 5}
        )["action"]

    def test_all_roles_constrained_and_separate(self):
        self.assertEqual(set(MENU), set(TASK))
        for role, options in MENU.items():
            with self.subTest(role=role):

                def serve(req, role=role, options=options):
                    self.assertEqual(
                        str(req.url), "http://127.0.0.1:11434/api/generate"
                    )
                    data = json.loads(req.content)
                    self.assertIn(role, data["system"])
                    self.assertEqual(
                        data["format"]["properties"]["action"]["enum"], list(options)
                    )
                    self.assertEqual(json.loads(data["prompt"]), request(role))
                    self.assertEqual(data["model"], "offline")
                    return choice(options[1])

                self.assertEqual(self.invoke(serve, role), options[1])

    def test_retry_one_illegal_cross_role_proposal(self):
        replies = iter([choice("postings"), choice("widen")])
        self.assertEqual(self.invoke(lambda r: next(replies)), "widen")

    def test_extra_fields_and_malformed_responses_cannot_be_actions(self):
        for value in [
            '{"action":"focus","url":"file:///tmp/x"}',
            "[]",
            "invalid",
            '{"action":"sudo"}',
            '{"action":null}',
        ]:
            calls = []

            def serve(r, calls=calls, value=value):
                calls.append(1)
                return httpx.Response(200, json={"response": value})

            self.assertEqual(self.invoke(serve), "")
            self.assertEqual(len(calls), 2)

    def test_timeout_and_redirect_end_the_turn(self):
        for redirect in (True, False):
            calls = []

            def serve(req, redirect=redirect, calls=calls):
                calls.append(req)
                if redirect:
                    return httpx.Response(
                        302, headers={"Location": "https://example.org"}
                    )
                raise httpx.ReadTimeout("offline")

            self.assertEqual(self.invoke(serve), "")
            self.assertEqual(len(calls), 1)

    def test_huge_responses_and_bad_envelopes_are_rejected(self):
        self.assertEqual(
            self.invoke(lambda r: httpx.Response(200, content=b"a" * 66000)), ""
        )
        self.assertEqual(self.invoke(lambda r: httpx.Response(200, json={})), "")

    def test_invalid_input_types_fail_closed(self):
        for extra in [
            {"query": "Private text"},
            {"history": 81},
            {"history": -1},
            {"warnings": "2"},
            {"size": True},
            {"preferred": "finish"},
            {"role": "admin"},
        ]:
            with self.assertRaises(ValidationError):
                Observation(**(request() | extra))

    def test_parallel_decisions_do_not_leak_state(self):
        def serve(req):
            obs = json.loads(json.loads(req.content)["prompt"])
            return choice(MENU[obs["role"]][1])

        graph = build_policy("local", httpx.MockTransport(serve))

        def run(role):
            return graph.invoke({"observation": Observation(**request(role))})["action"]

        roles = list(MENU) * 3
        with ThreadPoolExecutor(max_workers=5) as pool:
            self.assertEqual(list(pool.map(run, roles)), [MENU[r][1] for r in roles])


class AgentRoutes(TestCase):
    def client(self, model="", transport=None):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        with (
            patch("server.secrets.token_urlsafe", return_value="token"),
            patch(
                "server.build_policy",
                side_effect=lambda name: build_policy(name, transport),
            ),
        ):
            app = application(Path(folder.name) / "boards.sqlite3", model=model)
        return self.enterContext(TestClient(app, headers={"X-SourceTrail": "token"}))

    def test_no_model_required(self):
        c = self.client()
        self.assertEqual(c.get("/api/agents/options").json(), {"configured": False})
        self.assertEqual(c.post("/api/agents/plan", json=request()).status_code, 503)

    def test_agent_policy_endpoint_obeys_local_guard_and_schema(self):
        c = self.client("local", httpx.MockTransport(lambda r: choice("focus")))
        url = "/api/agents/plan"
        self.assertEqual(c.get("/api/agents/options").json(), {"configured": True})
        self.assertEqual(c.post(url, json=request()).json(), {"action": "focus"})
        for h in [{"X-SourceTrail": "bad"}, {"Sec-Fetch-Site": "cross-site"}]:
            self.assertEqual(c.post(url, json=request(), headers=h).status_code, 403)
        self.assertEqual(
            c.post(url, json=request() | {"goal": "text"}).status_code, 422
        )
        self.assertEqual(
            c.post(url, json=request() | {"goal": "x" * 6000}).status_code, 413
        )

    def test_failed_planner_is_recoverable(self):
        c = self.client(
            "unreachable", httpx.MockTransport(lambda r: httpx.Response(503))
        )
        self.assertEqual(c.post("/api/agents/plan", json=request()).status_code, 503)
        self.assertEqual(c.get("/api/changes").status_code, 200)
