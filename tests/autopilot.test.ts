import test from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import {
  makePlan,
  readPlan,
  storePlan,
  deferred,
  review,
  isDue,
  intervals,
} from "../autopilot.ts";
import { blank, base } from "../watch.ts";
import { sources } from "../catalog.ts";
const options = {
  query: "ISRO",
  remember: false,
  explore: false,
  model: false,
  minutes: 30,
  boards: false,
  live: false,
};
const now = 1800000000000,
  today = "2026-12-29";
const cycle = { today, shelf: blank(), now: () => now };
test("Autopilot runs once immediately, schedules from completion and skips missed intervals", async () => {
  for (const minutes of intervals) {
    const first = makePlan({ ...options, minutes }, now);
    assert.ok(isDue(first, now));
    const { plan: p } = await review(first, cycle);
    assert.equal(p.due, now + 60000 * minutes);
    assert.ok(!isDue(p, p.due - 1));
    assert.ok(isDue(p, p.due));
    const late = now + 1e9;
    const { plan: q } = await review(p, { ...cycle, now: () => late });
    assert.equal(q.due, late + 60000 * minutes);
    assert.equal(q.history.length, 2);
    assert.equal(q.history[0].added, 0);
    assert.equal(q.history[0].removed, 0);
    assert.ok(!isDue({ ...p, paused: true }, late));
    await assert.rejects(review({ ...p, paused: true }, cycle));
  }
});
test("saved schedules are bounded, validated, removable and optional", async () => {
  let raw: string | null = null;
  const store = {
    getItem: () => raw,
    setItem: (_: string, v: string) => {
      raw = v;
    },
    removeItem: () => {
      raw = null;
    },
  };
  const options2 = { ...options, remember: true };
  let p = makePlan(options2, now);
  for (let i = 0; i < 9; i++) p = (await review(p, cycle)).plan;
  assert.equal(p.history.length, 6);
  assert.ok(storePlan(store, p));
  assert.deepEqual(readPlan(store), p);
  assert.ok(storePlan(store));
  assert.equal(readPlan(store), undefined);
  for (const data of [
    "{",
    "x".repeat(15000),
    ...[
      { minutes: 1 },
      { query: " " },
      { query: 2 },
      { query: "a".repeat(321) },
      { live: 1 },
      { due: -1 },
      { history: [{ ...p.history[0], ids: ["//bad"] }] },
      { warnings: "unsafe" },
      { history: [{ ...p.history[0], held: -1 }] },
      { history: Array(7).fill(p.history[0]) },
    ].map((v) => JSON.stringify({ ...p, ...v })),
  ]) {
    raw = data;
    assert.equal(readPlan(store), undefined);
  }
  assert.equal(storePlan(undefined, p), false);
  assert.equal(
    storePlan(
      {
        ...store,
        setItem() {
          throw Error("quota");
        },
      },
      p,
    ),
    false,
  );
});
test("new exclusions change the summary once and stay visible after a retry", async () => {
  const first = await review(makePlan(options, now), cycle);
  const cx = {
    ...cycle,
    shelf: {
      ...blank(),
      profile: { citizen: "no", grade: "1", percent: "42" },
    },
  };
  const next = await review(first.plan, cx);
  assert.equal(next.plan.history[0].newWarnings, 2);
  assert.equal(next.plan.history[0].removed, 2);
  const pending = deferred(next.plan, now);
  assert.equal(pending.due, now + 900000);
  assert.ok(pending.retry);
  assert.deepEqual(pending.history, next.plan.history);
  const after = await review(pending, cx);
  assert.equal(after.plan.history[0].newWarnings, 0);
  assert.equal(after.plan.retry, false);
});
test("automated feed discovery isolates board failures and preserves unrefreshed sources", async () => {
  const p = makePlan({ ...options, boards: true, query: "moonship" }, now);
  const row = base("stripe")[0],
    title = "Moonship internship";
  const added = {
    ...row,
    id: "stripe-123",
    title,
    evidence: title + " · " + row.place,
    url: "https://stripe.com/jobs/123",
  };
  const seen: string[] = [];
  const result = await review(p, {
    ...cycle,
    probe: async (path) => {
      seen.push(path);
      if (path !== "/api/feed?board=stripe") throw Error("blocked");
      return { checked: today, rows: [added] };
    },
  });
  assert.equal(seen.length, Object.keys(sources).length);
  assert.equal(result.failed.length, seen.length - 1);
  assert.equal(result.report.picks[0].row.id, added.id);
  assert.equal(result.plan.history[0].failed, result.failed.length);
  await assert.rejects(
    review(p, {
      ...cycle,
      probe: async () => {
        throw Error("offline");
      },
    }),
    /unavailable/,
  );
});
test("cancel during board refresh prevents ranking and any writes", async () => {
  const c = new AbortController();
  const p = makePlan({ ...options, boards: true, remember: true }, now);
  let calls = 0;
  await assert.rejects(
    review(p, {
      ...cycle,
      signal: c.signal,
      probe: async () => {
        calls++;
        c.abort();
      },
      onMessage() {
        assert.fail("cancelled run");
      },
    }),
  );
  assert.equal(calls, 1);
});
test("offline schedules cannot trigger unselected online tools or model calls", async () => {
  const p = makePlan(options, now);
  const result = await review(p, {
    ...cycle,
    probe: async () => assert.fail("network"),
    planner: async () => assert.fail("model"),
  });
  assert.equal(result.report.picks.length, 2);
  const online = await review(
    { ...p, live: true, model: true },
    {
      ...cycle,
      probe: async () => ({ hash: "a".repeat(64), checked: today }),
      planner: async (x) => x.preferred,
    },
  );
  assert.equal(online.report.rechecks, 2);
  assert.ok(online.report.log.some((m) => m.policy === "ollama"));
});
test("prebuilt headless runner persists its own state, handles repeat runs and rejects bad intervals", (t) => {
  const home = mkdtempSync(join(tmpdir(), "test-sourcetrail-"));
  t.after(() => rmSync(home, { force: true, recursive: true }));
  const run = (...args: string[]) =>
    spawnSync(process.execPath, ["dist/autopilot.cjs", ...args], {
      env: { ...process.env, HOME: home, USERPROFILE: home },
      encoding: "utf8",
      timeout: 10000,
    });
  for (const n of [1, 2]) {
    const out = run("ISRO", "--once", "--remember");
    assert.equal(out.status, 0, out.stderr);
    const data = JSON.parse(
      readFileSync(
        join(home, "SourceTrail-V8", "autopilot", "review.json"),
        "utf8",
      ),
    );
    assert.equal(data.report.memory, "saved");
    assert.equal(data.report.picks.length, 2);
    assert.equal(data.history.length, n);
    assert.equal(data.history[0].added, n === 1 ? 2 : 0);
  }
  assert.equal(run("ISRO", "--every", "0", "--once").status, 1);
  assert.equal(run("--help").status, 0);
  assert.equal(run("--once").status, 2);
});
