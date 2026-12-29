import test from "node:test";
import assert from "node:assert/strict";
import { runTeam, type Goal, type PlanInput, actions } from "../agents.ts";
import {
  session,
  rate,
  clearAgents,
  roles,
  type Store,
} from "../agentMemory.ts";
import { sourceTool, trusted, fit } from "../agentTools.ts";
import { entries, blank, base } from "../watch.ts";
import { guides, type Entry } from "../catalog.ts";
const today = "2026-12-29";
const all = entries(blank());
const task = (query: string, extra: Partial<Goal> = {}) =>
  runTeam({ query, profile: {}, today, rows: all, ...extra });
const guide = (id: string) => guides.find((x) => x.id === id)!;
class FakeStorage implements Store {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}
const remember = (memory = new FakeStorage()) => ({ memory, remember: true });
const fake = (i: number, danger = false): Entry => {
  const r = base("stripe")[0];
  const title =
    "Research Intern " + i + (danger ? " Share OTP immediately" : "");
  return {
    ...r,
    id: "stripe-" + i,
    title,
    evidence: title + " · " + r.place,
    url: "https://stripe.com/jobs/" + i,
  };
};
const simulated = (danger: number, n: number) =>
  Array.from({ length: n }, (_, i) => fake(i, i < danger));
const page = async () => ({ hash: "a".repeat(64), checked: today });
test("actors send domain messages and return only traceable, supported results", async () => {
  const r = await task("India");
  assert.deepEqual(
    new Set(r.log.map((m) => m.from)),
    new Set(["You", ...roles]),
  );
  assert.ok(r.picks.every((x) => trusted(x.row) && !x.reason));
  assert.equal(r.picks.length, 3);
  assert.ok(r.held.some((x) => x.row.id === "explore"));
  for (let i = 1; i < r.log.length; i++)
    assert.equal(r.log[i].from, r.log[i - 1].to);
});
test("partial term matches are not substituted and downstream work is skipped", async () => {
  const r = await task("unicorn croissant internship", {
    probe: async () => assert.fail("unexpected network"),
  });
  assert.equal(r.picks.length, 0);
  assert.equal(r.examined, 0);
  assert.ok(!r.log.some((m) => m.from === "Risk"));
});
test("empty stopwords, invalid profiles and excessive input are refused", async () => {
  for (const s of ["", "a", " ".repeat(3), "xy".repeat(200)])
    await assert.rejects(task(s));
  await assert.rejects(task("internship", { profile: { grade: "11" } }));
});
test("a Critic challenge dispatches a second search which changes the outcome", async () => {
  const r = await task("internship", { rows: simulated(5, 10) });
  assert.ok(r.log.some((e) => e.from === "Critic" && e.to === "Research"));
  assert.equal(r.held.length, 5);
  assert.equal(r.picks.length, 3);
  assert.ok(r.held.every((x) => x.risks.includes("secret")));
  assert.equal(new Set([...r.held, ...r.picks].map((x) => x.row.id)).size, 8);
});
test("collaboration is bounded and cannot suppress warnings when all matches fail", async () => {
  const r = await task("internship", {
    rows: simulated(40, 40),
    planner: async () => "finish",
  });
  assert.ok(r.log.length <= 26);
  assert.ok(r.examined <= 19);
  assert.equal(r.picks.length, 0);
  assert.equal(r.log.filter((e) => e.from === "Research").length, 3);
});
test("eligible, unknown, conflicting and expired records stay distinct", async () => {
  const p = { citizen: "yes", grade: "9" };
  const r = await task("ISRO", { profile: p });
  assert.equal(
    r.picks.find((x) => x.row.id === "isro")?.match.status,
    "matches",
  );
  assert.equal(
    r.picks.find((x) => x.row.id === "isro-project")?.match.status,
    "unknown",
  );
  for (const q of ["Explore Microsoft", "NMMSS"])
    assert.equal((await task(q)).picks.length, 0);
  assert.equal(
    (
      await task("ISRO", {
        profile: { citizen: "no", grade: "1", percent: "42" },
      })
    ).picks.length,
    0,
  );
});
test("local model selects legal tools and sees only allowed count fields", async () => {
  const data = remember();
  rate(data.memory, "isro", "helpful");
  const calls: PlanInput[] = [];
  const r = await task("India", {
    ...data,
    profile: { interests: "private topic" },
    probe: page,
    planner: async (input) => {
      calls.push(input);
      return actions[input.role][0];
    },
  });
  assert.ok(calls.length > 3 && calls.length <= 8);
  assert.ok(r.log.some((m) => m.policy === "ollama"));
  assert.ok(!JSON.stringify(calls).includes("private topic"));
  for (const c of calls)
    assert.deepEqual(Object.keys(c).sort(), [
      "history",
      "preferred",
      "role",
      "size",
      "warnings",
    ]);
  assert.ok(!r.picks.some((x) => x.row.id === "explore"));
});
test("an unsupported planner action or outage falls back once per run", async () => {
  for (const fail of [false, true]) {
    let n = 0;
    const r = await task("ISRO", {
      planner: async () => {
        n++;
        if (fail) throw Error("timeout");
        return "submit";
      },
    });
    assert.equal(n, 1);
    assert.equal(r.plannerFallback, true);
    assert.ok(r.picks.length);
    assert.ok(r.log.some((e) => e.policy === "fallback"));
  }
});
test("Risk delegates a recheck and respects the source cap", async () => {
  const calls: string[] = [];
  const r = await task("India", {
    probe: async (path) => {
      calls.push(path);
      return page();
    },
  });
  assert.equal(r.rechecks, 3);
  assert.equal(calls.length, 3);
  assert.equal(new Set(calls).size, 3);
  assert.ok(r.log.some((x) => x.from === "Risk" && x.to === "Verification"));
  assert.ok(
    calls.every((x) => /^\/api\/(guide\?id|feed\?board)=[a-z0-9-]+$/.test(x)),
  );
});
test("one call per board, missing and changed postings are held", async () => {
  const rows = simulated(0, 4);
  let n = 0;
  const r = await task("internship", {
    rows,
    probe: async () => {
      n++;
      return {
        checked: today,
        rows: [rows[0], { ...rows[1], place: "Elsewhere" }],
      };
    },
  });
  assert.equal(n, 1);
  assert.equal(r.picks.length, 1);
  assert.equal(r.picks[0].source, "compared");
  assert.deepEqual(r.held.map((x) => x.source).sort(), [
    "changed",
    "missing",
    "missing",
  ]);
});
test("failed probes and damaged source data stay unresolved", async () => {
  for (const probe of [
    async () => {
      throw Error("off");
    },
    async () => ({ checked: "bad" }),
    async () => ({ checked: today, hash: "bad" }),
  ]) {
    const r = await task("ISRO", { probe });
    assert.equal(r.picks.length, 0);
    assert.ok(r.held.every((x) => x.source === "unavailable"));
  }
});
test("page changes remain held after repeated runs and reset only with explicit erasure", async () => {
  const a = remember();
  const original = await task("ISRO", { ...a, probe: page });
  assert.ok(original.picks.every((x) => x.source === "baseline"));
  assert.ok(
    (await task("ISRO", { ...a, probe: page })).picks.every(
      (x) => x.source === "compared",
    ),
  );
  const changed = async () => ({ hash: "b".repeat(64), checked: today });
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await task("ISRO", { ...a, probe: changed })).picks.length,
      0,
    );
  assert.ok(clearAgents(a.memory, "Verification"));
  assert.ok((await task("ISRO", { ...a, probe: changed })).picks.length);
});
test("only known board and guide URLs are allowed", async () => {
  const bad = [
    { ...guide("isro"), url: "https://other.invalid" },
    { ...guide("isro"), evidence: "" },
    { ...fake(0), url: "file:///tmp/a" },
    { ...fake(1), other: "https://example.org" },
    { ...fake(2), board: "unknown" },
    { ...fake(2), id: "stripe-??" },
  ];
  assert.ok(bad.every((r) => !trusted(r)));
  assert.equal((await task("internship", { rows: bad })).examined, 0);
  assert.equal(
    await sourceTool(undefined, new AbortController().signal).read(
      fake(1),
      session().notebook("Verification"),
    ),
    "snapshot",
  );
});
test("persistent partitions survive runs but no raw profile or query is serialized", async () => {
  const a = remember();
  await task("show me ISRO", {
    ...a,
    profile: { interests: "secret private", grade: "7.43" },
    probe: page,
  });
  rate(a.memory, "isro", "helpful");
  const value = JSON.stringify(Array.from(a.memory.data));
  for (const s of ["show me", "secret private", "7.43", "query", "profile"])
    assert.ok(!value.includes(s));
  const before = session(a.memory);
  for (const r of roles) assert.ok(before.notebook(r).all().length > 0);
  assert.equal((await task("ISRO", a)).log[1].action, "widen");
  clearAgents(a.memory, "Career");
  assert.equal(session(a.memory).notebook("Career").all().length, 0);
  assert.deepEqual(
    session(a.memory).notebook("Verification").all(),
    before.notebook("Verification").all(),
  );
  clearAgents(a.memory);
  assert.equal(a.memory.data.size, 0);
});
test("memory disabled does not read or write existing notebooks", async () => {
  const a = remember();
  rate(a.memory, "isro", "dismissed");
  const before = [...a.memory.data];
  const r = await task("ISRO", { ...a, remember: false });
  assert.deepEqual([...a.memory.data], before);
  assert.equal(r.memory, "off");
  assert.ok(r.picks.every((x) => !x.affinity));
});
test("TF-IDF feedback changes ordering without weakening evidence rules", async () => {
  const a = remember();
  const first = await task("ISRO", a);
  const id = first.picks[1].row.id;
  rate(a.memory, id, "helpful");
  rate(a.memory, first.picks[0].row.id, "dismissed");
  const next = await task("ISRO", a);
  assert.equal(next.picks[0].row.id, id);
  assert.ok(next.picks[0].affinity > 0);
  rate(a.memory, "nmmss", "helpful");
  assert.equal((await task("NMMSS", a)).picks.length, 0);
  assert.deepEqual(fit(all).search("  "), []);
});
test("research can intentionally prefer unseen opportunities", async () => {
  const a = remember(),
    rows = simulated(0, 16);
  const f = await task("internship", { ...a, rows }),
    s = await task("internship", { ...a, rows, explore: true });
  assert.ok(!s.picks.some((x) => f.picks.some((y) => y.row.id === x.row.id)));
});
test("role schemas, retention limits and corrupt storage", () => {
  const store = new FakeStorage(),
    s = session(store),
    n = s.notebook("Career");
  assert.throws(() => n.put("isro", "full"));
  assert.throws(() => n.put("$$", "helpful"));
  for (let i = 0; i < 100; i++) n.put("role-" + i, "helpful");
  assert.equal(n.all().length, 80);
  assert.equal(n.get("role-0"), undefined);
  assert.ok(s.commit());
  const key = [...store.data.keys()][0];
  for (const bad of ["{", '[["isro","clear"]]', "[]", "x".repeat(24001)]) {
    store.setItem(key, bad);
    assert.deepEqual(session(store).notebook("Career").all(), []);
  }
});
test("a concurrent clear invalidates stale memory writes", () => {
  const store = new FakeStorage();
  rate(store, "isro", "helpful");
  const s = session(store);
  clearAgents(store);
  s.notebook("Career").put("gsoc", "helpful");
  assert.equal(s.commit(), false);
  assert.equal(store.data.size, 0);
});
test("storage failures are visible, with rollback of partial writes", async () => {
  const local = new FakeStorage();
  local.setItem = (k, v) => {
    if (k.endsWith(":Risk")) throw Error("full");
    local.data.set(k, v);
  };
  assert.equal((await task("ISRO", remember(local))).memory, "unavailable");
  assert.equal(local.data.size, 0);
  local.getItem = () => {
    throw Error("blocked");
  };
  local.removeItem = () => {
    throw Error("blocked");
  };
  assert.equal(clearAgents(local), false);
  assert.equal(clearAgents(undefined), false);
  assert.equal((await task("ISRO", remember(local))).memory, "unavailable");
});
test("stopping at a handoff or during a source check saves nothing", async () => {
  for (const mode of ["handoff", "source", "planner"]) {
    const a = remember(),
      c = new AbortController();
    await assert.rejects(
      task("ISRO", {
        ...a,
        signal: c.signal,
        planner: async (i) => {
          if (mode === "planner") c.abort();
          return i.preferred;
        },
        onMessage: (m) => {
          if (mode === "handoff" && m.from === "Critic") c.abort();
        },
        probe: async () => {
          if (mode === "source") c.abort();
          return page();
        },
      }),
    );
    assert.equal(a.memory.data.size, 0);
  }
});
test("offline agent history distinguishes index review from a live comparison", async () => {
  const a = remember();
  await task("ISRO", a);
  rate(a.memory, "isro", "helpful");
  const s = session(a.memory);
  for (const role of roles) assert.ok(s.notebook(role).all().length);
  assert.equal(s.notebook("Verification").get("isro"), "indexed");
  const first = await task("ISRO", { ...a, probe: page });
  assert.equal(first.picks[0].source, "baseline");
  const offline = await task("ISRO", a);
  assert.equal(offline.picks[0].source, "snapshot");
  assert.equal(
    session(a.memory).notebook("Verification").get("isro"),
    "a".repeat(64),
  );
  await task("ISRO", {
    ...a,
    probe: async () => ({ hash: "b".repeat(64), checked: today }),
  });
  const pending = await task("ISRO", a);
  assert.equal(pending.picks.length, 0);
  assert.equal(pending.held[0].source, "previous");
  assert.equal(
    (await task("ISRO", { ...a, probe: page })).picks[0].source,
    "compared",
  );
});
test("Verification remembers missing board records until the source is rechecked", async () => {
  const rows = simulated(0, 3),
    a = { ...remember(), rows };
  await task("internship", a);
  assert.equal(
    session(a.memory).notebook("Verification").get(rows[0].id),
    rows[0].updated,
  );
  await task("internship", {
    ...a,
    probe: async () => ({ checked: today, rows: [rows[0]] }),
  });
  const held = await task("internship", a);
  assert.equal(held.held.length, 2);
  assert.ok(held.held.every((x) => x.source === "previous"));
  assert.equal(
    (
      await task("internship", {
        ...a,
        probe: async () => ({ checked: today, rows }),
      })
    ).picks.length,
    3,
  );
});
