import { test } from "node:test";
import assert from "node:assert/strict";
import {
  guides,
  sources,
  rank,
  normalize,
  getFeed,
  cleanURL,
} from "../catalog.ts";
import jobs from "../listings.json";
const full = [...guides, ...jobs];
test("unique, cited listings using approved HTTPS targets", () => {
  assert.equal(new Set(full.map((x) => x.id)).size, full.length);
  for (const e of full) {
    assert.ok(e.evidence && e.url.startsWith("https://"));
    if (e.board) cleanURL(e.url, sources[e.board][1], e.board);
  }
});
test("search rejects unrelated and missing terms", () => {
  assert.equal(rank(full, "isro internship")[0].id, "isro");
  assert.equal(rank(full, "Adobe AI research internship")[0].id, "adobe");
  assert.equal(rank(full, "lunar pancake internship").length, 0);
  assert.ok(rank(full, "छात्रवृत्ति").length > 1);
  assert.ok(rank(full, "ವಿದ್ಯಾರ್ಥಿವೇತನ").length > 1);
});
test("unavailable, empty, oversized, truncated and redirected feeds are not authoritative", async () => {
  const row = {
    id: 3,
    title: "Summer Intern",
    absolute_url: "https://example.org/job",
  };
  for (const item of [
    {},
    null,
    { jobs: [] },
    { jobs: [row], meta: { total: 2 } },
    { jobs: [row], meta: { total: 1 } },
  ])
    assert.throws(() => normalize("stripe", item));
  for (const s of ["../../", "__proto__", "constructor"])
    await assert.rejects(getFeed(s));
  for (const res of [
    new Response("", { status: 500 }),
    new Response("x".repeat(4200010)),
  ])
    await assert.rejects(getFeed("figma", async () => res));
});
test("job links are scoped to matching employer", () => {
  for (const link of [
    "http://stripe.com",
    "https://stripe.com.evil.invalid/",
    "https://joe@stripe.com",
  ])
    assert.throws(() => cleanURL(link, "stripe.com", "stripe"));
  assert.throws(() =>
    cleanURL(
      "https://boards.greenhouse.io/other/jobs/2",
      "boards.greenhouse.io",
      "figma",
    ),
  );
});
