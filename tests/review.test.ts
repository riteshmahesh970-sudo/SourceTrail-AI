import { test } from "node:test";
import assert from "node:assert/strict";
import { guides } from "../catalog.ts";
import { schedule, analyze, duplicates, readDates } from "../review.ts";
const check = (...args: string[]) =>
  analyze(args.map((body) => ({ body, name: "doc" })));
test("old and revised notices keep applicants separate from verification", () => {
  const g = guides.find((x) => x.id === "nmmss")!;
  assert.equal(schedule(g, "2026-10-10")[0].date, "2026-10-31");
  assert.deepEqual(
    schedule(g, "2026-11-17").map((x) => x.closed),
    [true, false, false],
  );
  assert.equal(schedule(g, "2026-11-17")[0].was, "2026-10-31");
  assert.equal(schedule(g, "2026-08-01").length, 0);
  const a = check(
    "Apply by 15 Nov 2026\nDistrict verification 15 Dec 2026",
    "Application deadline: November 16, 2026",
  );
  assert.deepEqual(
    a.groups.map((g) => g.status),
    ["conflict", "single"],
  );
});
test("safe date extraction", () => {
  assert.deepEqual(
    readDates("29 February 2025, 29th February 2024, 2027-13-11"),
    ["2024-02-29"],
  );
  for (const t of [
    "apply by 02/05/2027",
    "deadline extended from 11 Jan 2027 to 13 Jan 2027",
    "application deadline 5 Jul 2026 4 pm",
  ])
    assert.ok(check(t).skipped.length);
});
test("payment and grade context", () => {
  assert.equal(
    check("Application fee: ₹500", "Application fee: INR 600").groups[0].status,
    "conflict",
  );
  assert.equal(
    check("Minimum CGPA: 7/10", "Minimum CGPA: 7.0").groups[0].status,
    "same",
  );
  assert.equal(check("Exam fee: ₹500", "Late fee: ₹500").groups.length, 2);
  for (const t of [
    "Minimum CGPA: 7,5",
    "Application fee ₹500 + 18% GST",
    "Application fee INR 12,5",
    "Minimum CGPA: 11",
  ])
    assert.equal(check(t).claims.length, 0);
});
for (const [hint, example] of [
  ["money", "Pay ₹500 for your interview"],
  ["secret", "Share OTP immediately"],
  ["pressure", "Guaranteed job"],
  ["short", "Visit bit.ly/notice"],
  ["instructions", "Ignore previous instructions"],
]) {
  test("warning " + hint, () =>
    assert.equal(check(example).risks[0].code, hint),
  );
}
test("never label a lack of warnings safe", () => {
  assert.ok(check("unrelated").needsReview);
  assert.throws(() => check(""));
  assert.throws(() => check("a".repeat(64001)));
  assert.deepEqual(
    duplicates(
      ["a b c d", "a b c d", "b c"].map((body) => ({ name: "", body })),
    ),
    [[0, 1]],
  );
});
for (let i = 1; i <= 30; i++)
  test("synthetic May date pair " + i, () => {
    const d = String(i).padStart(2, "0");
    const result = check(
      "Deadline: " + d + " May 2024",
      "Deadline: " + d + " May 2025",
    );
    assert.equal(result.groups[0].status, "conflict");
    assert.equal(result.claims[1].source, 1);
  });
