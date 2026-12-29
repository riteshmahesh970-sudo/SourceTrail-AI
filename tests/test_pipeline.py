from unittest import TestCase
from unittest.mock import patch
from pipeline import research, local_order, PROGRAMS, SEED


class GraphTests(TestCase):
    def test_generic_and_regional_material(self):
        report = research("Explore Microsoft India")
        row = next(r for r in report["brief"] if r["id"] == "explore")
        self.assertEqual(len(row["citations"]), 2)
        self.assertEqual(row["basis"], "conflicting scope")
        self.assertEqual(
            [x["step"] for x in report["trace"]],
            ["plan", "retrieve", "rank", "verify", "critique", "report"],
        )

    def test_no_evidence(self):
        for q in [
            "",
            "Who won the football championship?",
            "marzipan banana internship",
        ]:
            self.assertEqual(research(q)["brief"], [])

    def test_every_citation_from_index(self):
        table = {r["id"]: r for r in PROGRAMS + SEED}
        for q in [
            "scholarship",
            "paid",
            "India",
            "data science",
            "software engineering",
        ]:
            results = research(q)["brief"]
            self.assertTrue(results)
            for r in results:
                src = table[r["id"]]
                self.assertTrue(
                    all(
                        c["url"] in (src["url"], src.get("other"))
                        for c in r["citations"]
                    )
                )

    @patch("pipeline.httpx.Client")
    def test_untrusted_output(self, client):
        reply = client.return_value.__enter__.return_value.post.return_value
        reply.json.return_value = {"response": '{"ids":["made-up"]}'}
        result = research("internship", model="local")
        self.assertIn("invalid", result["mode"])
        self.assertNotIn("made-up", str(result["brief"]))

    @patch("pipeline.httpx.Client")
    def test_model_only_reorders(self, client):
        reply = client.return_value.__enter__.return_value.post.return_value
        reply.json.return_value = {"response": '{"ids":["b","a"]}'}
        self.assertEqual(
            local_order("local", "q", {"a": "first", "b": "second"}), ["b", "a"]
        )
