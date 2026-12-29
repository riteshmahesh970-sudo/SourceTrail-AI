import { test } from "node:test";
import assert from "node:assert/strict";
import { blank, base, diff, refresh, entries } from "../watch.ts";
import worker from "../worker.ts";
const sample = base("stripe"),
  checked = "2026-12-30";
test("failed fetch preserves last good board and generates no removal alerts", async () => {
  const s = blank();
  s.boards.stripe = { checked, rows: sample };
  for (const bad of [
    null,
    { rows: [{}] },
    { checked: "2025-12-01", rows: [] },
  ]) {
    const result = await refresh(s, async () => bad, ["stripe"]);
    assert.deepEqual(result.failed, ["stripe"]);
    assert.equal(result.boards.stripe.rows.length, sample.length);
    assert.equal(result.changes.length, 0);
  }
});
test("same input is idempotent", () =>
  assert.deepEqual(diff("stripe", sample, { checked, rows: sample }), []));
test("the changed location is retained", () => {
  const changes = diff("stripe", sample, {
    checked,
    rows: [{ ...sample[0], place: "new city" }],
  });
  assert.equal(changes.filter((x) => x.kind === "updated").length, 1);
  assert.equal(
    changes.filter((x) => x.kind === "absent").length,
    sample.length - 1,
  );
});
test("mixed refresh leaves healthy boards available", async () => {
  const s = blank(),
    result = await refresh(
      s,
      async (p) => {
        if (p.endsWith("figma")) throw Error();
        return { rows: sample, checked };
      },
      ["stripe", "figma"],
    );
  assert.equal(result.boards.stripe.checked, checked);
  assert.deepEqual(result.failed, ["figma"]);
  assert.equal(entries(s).length, entries({ ...s, ...result }).length);
});
test("worker only serves known feed and guide names", async () => {
  for (const path of [
    "/api/guide?id=user",
    "/api/feed?board=__proto__",
    "/api/feed?board=unknown",
    "/unlisted",
  ])
    assert.equal(
      (await worker.fetch(new Request("https://app.test" + path))).status,
      404,
    );
  assert.equal(
    (await worker.fetch(new Request("https://app.test/", { method: "POST" })))
      .status,
    405,
  );
});
