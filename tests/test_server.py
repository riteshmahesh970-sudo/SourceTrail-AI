import asyncio
import tempfile
from pathlib import Path
from unittest import TestCase, IsolatedAsyncioTestCase
import httpx
from feeds import Cache, Monitor, normalize
from pipeline import SEED
from server import application
from fastapi.testclient import TestClient


ROW = {
    "id": 123,
    "title": "Software Engineering Intern",
    "location": {"name": "India"},
    "absolute_url": "https://stripe.com/jobs/123",
    "updated_at": "2026-12-18T10:00:00Z",
}


def data(row=ROW):
    return {"jobs": [row], "meta": {"total": 1}}


class CacheTest(TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "review.sqlite3"
        self.cache = Cache(self.db)

    def test_persistent_idempotent_baseline(self):
        rows = normalize("stripe", data())
        self.cache.replace("stripe", rows)
        n = len(self.cache.events())
        self.assertEqual(Cache(self.db).snapshot("stripe")[1], rows)
        self.cache.replace("stripe", rows)
        self.assertEqual(n, len(self.cache.events()))

    def test_rollback(self):
        rows = normalize("stripe", data())
        original = self.cache.snapshot("stripe")
        with self.assertRaises(ValueError):
            self.cache.replace("stripe", rows * 2)
        self.assertEqual(original, self.cache.snapshot("stripe"))
        self.assertEqual(self.cache.events(), [])

    def test_untrusted_links_and_missing_times(self):
        for d in [
            dict(absolute_url="https://stripe.com.test.invalid"),
            dict(absolute_url="file:///x"),
            dict(updated_at="yesterday"),
            dict(title=""),
        ]:
            with self.assertRaises(ValueError):
                normalize("stripe", data(ROW | d))

    def test_truncated_board(self):
        for payload in [data() | {"jobs": []}, data() | {"meta": {"total": 42}}]:
            with self.assertRaises(ValueError):
                normalize("stripe", payload)


class Streaming(IsolatedAsyncioTestCase):
    async def test_failed_calls_do_not_overwrite_last_snapshot(self):
        for resp in [
            httpx.Response(200, content=b"x" * 4200001),
            httpx.Response(503),
            httpx.Response(301, headers={"Location": "https://example.com"}),
            httpx.Response(200, json={}),
        ]:
            with tempfile.TemporaryDirectory() as tmp:
                async with httpx.AsyncClient(
                    transport=httpx.MockTransport(lambda r: resp)
                ) as c:
                    cache = Cache(Path(tmp) / "x")
                    with self.assertRaises((httpx.HTTPError, ValueError, KeyError)):
                        await Monitor(cache, c).update("stripe")
                    self.assertEqual(
                        cache.snapshot("stripe")[1],
                        [x for x in SEED if x["board"] == "stripe"],
                    )

    async def test_coalesce_simultaneous_calls(self):
        count = 0

        async def serve(r):
            nonlocal count
            count += 1
            await asyncio.sleep(0.01)
            return httpx.Response(200, json=data())

        with tempfile.TemporaryDirectory() as tmp:
            async with httpx.AsyncClient(transport=httpx.MockTransport(serve)) as c:
                m = Monitor(Cache(Path(tmp) / "x"), c)
                await asyncio.gather(*(m.update("stripe") for _ in range(30)))
                self.assertEqual(count, 1)


class Routes(TestCase):
    def setUp(self):
        import re

        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        app = application(
            Path(tmp.name) / "x",
            transport=httpx.MockTransport(lambda r: httpx.Response(200, json=data())),
        )
        self.client = self.enterContext(TestClient(app))
        from pipeline import ROOT

        if (ROOT / "dist/index.html").exists():
            home = self.client.get("/")
            self.assertEqual(home.status_code, 200)
            self.token = re.search('name="st-token" content="([^"]+)"', home.text)[1]
        else:
            from unittest.mock import patch

            with patch("pathlib.Path.read_text", return_value="__ST_TOKEN__"):
                self.token = self.client.get("/").text
        self.head = {"X-SourceTrail": self.token}

    def test_routes(self):
        self.assertEqual(
            self.client.get("/api/feed?board=stripe", headers=self.head).json()["rows"][
                0
            ]["place"],
            "India",
        )
        self.assertEqual(
            self.client.get("/api/feed?board=other", headers=self.head).status_code, 404
        )
        self.assertEqual(
            self.client.get("/api/research", headers=self.head).status_code, 405
        )
        self.assertEqual(
            self.client.get("/api/guide?id=unknown", headers=self.head).status_code, 404
        )
        self.assertEqual(
            self.client.post(
                "/api/research", headers=self.head, json={"query": "ISRO"}
            ).json()["brief"][0]["id"][:4],
            "isro",
        )

    def test_reject_foreign_request(self):
        self.assertEqual(self.client.get("/api/changes").status_code, 403)
        self.assertEqual(
            self.client.get(
                "/api/changes", headers=self.head | {"sec-fetch-site": "cross-site"}
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/", headers={"host": "other.invalid"}).status_code, 400
        )

    def test_request_limits(self):
        for q in ["", " ", "x" * 321]:
            self.assertEqual(
                self.client.post(
                    "/api/research", headers=self.head, json={"query": q}
                ).status_code,
                422,
            )
        self.assertEqual(
            self.client.post(
                "/api/research", headers=self.head, json={"query": "y" * 5000}
            ).status_code,
            413,
        )
