import tempfile
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from unittest import TestCase, IsolatedAsyncioTestCase
from unittest.mock import patch
import sqlite3
import httpx
from feeds import Cache, inspect_program, download, normalize
from pipeline import research, PROGRAMS, SEED, BOARDS
from server import application
from fastapi.testclient import TestClient


class OfflineResearch(TestCase):
    def test_empty_means_empty(self):
        self.assertEqual(research("ISRO", [])["brief"], [])

    def test_tiny_corpus(self):
        one = PROGRAMS[:1]
        self.assertEqual(research(one[0]["org"], one)["brief"][0]["id"], one[0]["id"])

    def test_language_aliases(self):
        for query in ["छात्रवृत्ति", "ವಿದ್ಯಾರ್ಥಿವೇತನ"]:
            hits = research(query)["brief"]
            self.assertTrue(hits)
            self.assertTrue(all("scholarship" in r["title"].lower() for r in hits))

    @patch("pipeline.local_order", side_effect=httpx.ReadTimeout("timeout"))
    def test_ranker_unavailable_uses_deterministic_order(self, mock):
        a = research("internship", model="example")
        self.assertIn("invalid", a["mode"])
        self.assertEqual(a["brief"], research("internship")["brief"])

    def test_rank_requests_do_not_bleed_across_threads(self):
        queries = ["ISRO", "Microsoft Explore", "NMMSS", "lunar bread internship"] * 3
        expected = [research(q) for q in queries[:4]]
        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertEqual(list(pool.map(research, queries)), expected * 3)


class Snapshots(TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "test.db"
        self.cache = Cache(self.path)

    def test_concurrent_transactions_across_boards(self):
        def save(b):
            return self.cache.replace(b, [r for r in SEED if r["board"] == b])

        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertTrue(all(pool.map(save, BOARDS)))
        self.assertEqual(len(self.cache.all()), len(PROGRAMS) + len(SEED))
        self.assertEqual(self.cache.events(), [])
        with closing(sqlite3.connect(self.path)) as con:
            self.assertEqual(con.execute("PRAGMA integrity_check").fetchone()[0], "ok")

    def test_update_remove_and_restore(self):
        stripe = self.cache.snapshot("stripe")[1]
        new = [{**stripe[0], "title": "Changed"}, *stripe[1:]]
        for rows in (new, new[1:], new):
            self.cache.replace("stripe", rows)
        self.assertEqual(
            [e["kind"] for e in self.cache.events()], ["new", "absent", "updated"]
        )

    def test_unavailable_is_recoverable_via_api(self):
        def failed(req):
            return httpx.Response(500)

        with patch("server.secrets.token_urlsafe", return_value="test-token"):
            app = application(self.path, transport=httpx.MockTransport(failed))
        with TestClient(app, headers={"X-SourceTrail": "test-token"}) as c:
            self.assertEqual(c.get("/api/feed?board=stripe").status_code, 503)
            self.assertEqual(c.get("/api/snapshots").json(), {})
            self.assertTrue(
                c.post("/api/research", json={"query": "ISRO"}).json()["brief"]
            )
            self.assertEqual(
                c.post(
                    "/api/research", json={"query": "ISRO", "extra": "ignore"}
                ).status_code,
                422,
            )
            self.assertEqual(c.get("/api/changes").json()["events"], [])

    def test_malformed_feed_does_not_replace_cache(self):
        for payload in [
            {"jobs": None, "meta": {"total": 0}},
            {"jobs": [{"id": True, "title": "Intern"}], "meta": {"total": 1}},
        ]:
            with self.assertRaises(ValueError):
                normalize("stripe", payload)


class WatchGuides(IsolatedAsyncioTestCase):
    async def test_optional_markup_does_not_create_false_alert(self):
        pid = next(
            x["id"]
            for x in PROGRAMS
            if ".pdf" not in x["url"].lower() and not x.get("other")
        )
        bodies = [
            ("<nav>" + q + "</nav><article>" + ("content " * 40) + p + "</article>")
            for q, p in [("a", "b"), ("z", "b"), ("z", "c")]
        ]
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(
                lambda r: httpx.Response(200, text=bodies.pop(0))
            )
        ) as c:
            hashes = [await inspect_program(pid, c) for _ in range(3)]
        self.assertEqual(hashes[0], hashes[1])
        self.assertNotEqual(hashes[1], hashes[2])

    async def test_pdf_fingerprint_rejects_non_pdf(self):
        pid = next(x["id"] for x in PROGRAMS if ".pdf" in x["url"].lower())
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(
                lambda r: httpx.Response(200, text="html " * 200)
            )
        ) as c:
            with self.assertRaises(ValueError):
                await inspect_program(pid, c)

    async def test_no_redirect_or_partial_body(self):
        for response in [
            httpx.Response(302, headers={"location": "https://example.org/"}),
            httpx.Response(200, content=b"abc"),
        ]:
            async with httpx.AsyncClient(
                transport=httpx.MockTransport(lambda r: response)
            ) as c:
                with self.assertRaises((httpx.HTTPError, ValueError)):
                    await download(c, "https://example.org/demo")
