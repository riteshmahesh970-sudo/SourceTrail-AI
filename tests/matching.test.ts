import { test } from "node:test";
import assert from "node:assert/strict";
import { guides } from "../catalog.ts";
import { evaluate, check, valid, simulate, calendar } from "../matching.ts";
const today = "2026-12-29";
const entry = (id: string) => guides.find((x) => x.id === id)!;
test("numeric boundaries preserve alternative marks", () => {
  const rule = "grade:6.32|percent:60";
  assert.equal(evaluate(rule, { grade: "6.31" }), "unknown");
  assert.equal(evaluate(rule, { grade: "6.32" }), "pass");
  assert.equal(evaluate(rule, { grade: "6.31", percent: "60" }), "pass");
  assert.equal(evaluate(rule, { grade: "6.31", percent: "59" }), "fail");
});
test("unknown and conflicting are never positive", () => {
  assert.equal(check(entry("explore"), { year: "2" }, today).status, "review");
  assert.equal(
    check(entry("nmmss"), { degree: "School" }, today).status,
    "past",
  );
  assert.equal(check(entry("gsoc"), {}, today).status, "unknown");
  assert.equal(
    check(entry("reliance"), { degree: "UG", year: "2", school: "99" }, today)
      .status,
    "outside",
  );
});
test("what-if leaves the actual profile alone", () => {
  const p = { citizen: "yes", grade: "6", percent: "50" };
  const changes = simulate(guides, p, "7.1", today);
  assert.equal(changes[0].after, "matches");
  assert.equal(p.grade, "6");
});
test("preferences influence order and do not change requirements", () => {
  const a = check(
    entry("spectrum"),
    { city: "Bangalore", interests: "engineering" },
    today,
  );
  assert.ok(a.weight > 0);
  assert.equal(a.status, "unknown");
});
test("invalid and inconsistent values", () => {
  for (const p of [
    { grade: "11" },
    { school: "-1" },
    { year: "1.5" },
    { semester: "3", completed: "6" },
    { degree: "fake" },
  ])
    assert.equal(valid(p), false);
});
test("calendar injection blocked and invalid date refused", () => {
  assert.throws(() => calendar("a", "2026-02-29", "x"));
  assert.ok(
    !calendar("a\nATTENDEE:me", "2028-02-29", "x").includes("\nATTENDEE"),
  );
});
