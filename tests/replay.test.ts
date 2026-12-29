import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../review.ts";
import { normalize } from "../catalog.ts";
import { blank, refresh, base } from "../watch.ts";
const read = (...bodies: string[]) =>
  analyze(bodies.map((body, i) => ({ body, name: String(i) })));
const uncertain = [
  "Application fee ₹500k",
  "Stipend up to INR 15000",
  "Salary USD 30k",
  "Fee ₹1,00",
  "Fee INR 500 plus tax",
  "Fee ₹600 or ₹800",
  "Deadline 29 February 2025",
  "Apply by 2 Marching 2027",
  "Tentative deadline 15 Sept 2027",
  "Deadline 31 Feb 2027 or 3 May 2027",
  "Minimum CGPA > 7",
  "Minimum CGPA 7%",
  "Minimum CGPA: 7,5",
  "Minimum CGPA: -1",
  "Minimum CGPA: 8/9",
];
for (const example of uncertain)
  test("manual review · " + example, () => {
    const r = read(example);
    assert.equal(r.claims.length, 0);
    assert.ok(r.needsReview);
  });
test("pay periods are normalized but stay distinct", () => {
  assert.equal(
    read("Daily stipend: INR 500", "Stipend ₹500 per day").groups[0].status,
    "same",
  );
  assert.equal(
    read("Annual salary INR 50000", "Salary INR 50000 monthly").groups[0]
      .status,
    "conflict",
  );
});
test("district and institute names do not change an application deadline into verification", () => {
  for (const label of ["District College", "Institute of Technology"])
    assert.equal(
      read(label + " application deadline: 1 May 2027").claims[0].field,
      "Application deadline",
    );
});
test("one to four notices and capped review excerpts", () => {
  assert.throws(() => read(...Array(5).fill("fee")));
  const r = read("Deadline: 12 June 2027\n".repeat(300));
  assert.equal(r.claims.length, 240);
  assert.equal(r.skipped.length, 20);
});
test("source time requires a timezone to support comparisons", () => {
  for (const updated_at of ["2026-10-01T12:00:00", null, 1234])
    assert.throws(() =>
      normalize("stripe", {
        jobs: [
          {
            title: "Summer Intern",
            id: 1,
            absolute_url: "https://stripe.com/jobs/1",
            updated_at,
          },
        ],
        meta: { total: 1 },
      }),
    );
});
test("only a successful recheck can mark an opportunity absent", async () => {
  const original = base("stripe");
  const s = blank(),
    checked = "2026-12-30T00:00:00Z";
  const failed = await refresh(
    s,
    async () => ({ checked, rows: [{ ...original[0], updated: "yesterday" }] }),
    ["stripe"],
  );
  assert.deepEqual(failed.changes, []);
  assert.deepEqual(failed.failed, ["stripe"]);
  const ok = await refresh(s, async () => ({ checked, rows: [] }), ["stripe"]);
  assert.equal(ok.changes.length, original.length);
  assert.ok(ok.changes.every((x) => x.kind === "absent"));
});
