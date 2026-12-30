import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { setTimeout as delay } from "node:timers/promises";
import { unzipSync, strFromU8 } from "fflate";
import {
  blankBook,
  briefToday,
  compose,
  loadBook,
  money,
  route,
  ticket,
  totals,
  upi,
} from "../actions.ts";
import {
  patterns,
  brief,
  buildProject,
  packageProject,
  planProject,
  demoPrompts,
  verifyFiles,
} from "../studio.ts";
import { setup } from "./browser.ts";

test("assistant routes English requests and supported Hindi and Kannada words", () => {
  for (const [input, tool] of [
    ["Build an inventory website", "Studio"],
    ["Call tomorrow", "Planner"],
    ["बजट", "Money"],
    ["ಕ್ಯಾಮೆರಾ", "Devices"],
    ["email bob@example.net saying hello", "Messages"],
    ["send WhatsApp message", "Messages"],
    ["Find an internship", "Opportunities"],
    ["pay bill", "Payments"],
    ["stock check", "Business"],
    ["Set up alerts", "Automation"],
    ["remember my goals", "Personal"],
  ])
    assert.equal(route(input).tool, tool, input);
  const r = route("Book a train from Bengaluru to Mysuru tomorrow");
  assert.equal(r.tool, "Travel");
  assert.equal(r.from, "Bengaluru");
  assert.equal(r.to, "Mysuru");
  assert.equal(route("weather").tool, undefined);
});
test("expenses are in paise with per-month totals and alert thresholds", () => {
  const b = blankBook();
  for (const s of ["-10", "0", "1.111", "1e2", "1000000000", "NaN"])
    assert.throws(() => money(s));
  b.budget = money("10.55");
  b.ledger = [
    {
      id: "a",
      name: "Bus",
      cents: money("9.99"),
      category: "Transport",
      day: "2026-12-31",
      kind: "expense",
    },
    {
      id: "b",
      name: "Food",
      cents: money("4.75"),
      category: "Food",
      day: "2027-01-01",
      kind: "expense",
    },
  ];
  b.stock = [{ id: "c", name: "Tea", quantity: 5, threshold: 5 }];
  b.clients = [{ id: "d", name: "M", note: "Ping", day: "2026-12-29" }];
  assert.equal(totals(b, "2026-12").left, 56);
  const insight = briefToday(b, "2026-12-30");
  assert.equal(insight.low.length, 1);
  assert.equal(insight.due.length, 1);
  assert.deepEqual(loadBook(JSON.stringify(b)), b);
  assert.throws(() => loadBook(JSON.stringify({ ...b, budget: -5 })));
  assert.throws(() =>
    loadBook(JSON.stringify({ ...b, clients: [...b.clients, ...b.clients] })),
  );
});
test("message, ticket and UPI links encode details and refuse invalid input", () => {
  const m = {
    channel: "Email" as const,
    recipient: "a@example.org",
    subject: "Hello & bye",
    body: "1\n2?cc=abc",
  };
  assert.equal(
    compose(m),
    "mailto:a@example.org?subject=Hello%20%26%20bye&body=1%0A2%3Fcc%3Dabc",
  );
  assert.throws(() => compose({ ...m, subject: "hello\nbcc:other" }));
  assert.equal(
    compose({ ...m, channel: "WhatsApp", recipient: "+91 98765 43210" }),
    "https://wa.me/919876543210?text=1%0A2%3Fcc%3Dabc",
  );
  assert.throws(() =>
    compose({ ...m, channel: "WhatsApp", recipient: "unknown" }),
  );
  const u = new URL(upi("demo@bank", "A & B", "45.9", "bill &am=1"));
  assert.deepEqual(u.searchParams.getAll("am"), ["45.90"]);
  assert.equal(u.searchParams.get("cu"), "INR");
  assert.throws(() => upi("bad", "A", "4", "Rent"));
  const t = {
    id: "a",
    kind: "Train" as const,
    day: "2027-01-01",
    from: "Delhi",
    to: "Goa",
    confirmed: false,
  };
  assert.match(ticket(t, t.day), /^https:\/\/www\.irctc\.co\.in\//);
  assert.match(ticket({ ...t, kind: "Flight" }, t.day), /Delhi%20to%20Goa/);
  assert.throws(() => ticket(t, "2027-02-01"));
});
test("planner supports changing the schema, rejects duplicate fields and catches mismatches", () => {
  let b = planProject(demoPrompts[1]);
  assert.equal(b.kind, "inventory");
  b = planProject("Add a phone field", b);
  assert.match(b.columns, /Phone/);
  b = planProject("Remove the phone field", b);
  assert.doesNotMatch(b.columns, /Phone/);
  assert.throws(() => buildProject({ ...b, columns: "X,X" }));
  const { files, log } = buildProject({
    ...b,
    name: "<script>untrusted</script>",
  });
  assert.ok(!files["index.html"].includes("<script>untrusted"));
  assert.equal(log.length, 6);
  assert.throws(() => verifyFiles({ ...files, "schema.json": "{}" }));
  assert.throws(() => packageProject({ ...files, "../file": "x" }));
});
for (const name of patterns)
  test(
    "generated " +
      name +
      " ZIP runs API and database tests from a clean temporary folder",
    () => {
      const app = buildProject(brief(name, "Local test"));
      const zip = unzipSync(packageProject(app.files));
      const dir = mkdtempSync(join(tmpdir(), "studio-check-"));
      try {
        for (const [key, file] of Object.entries(app.files)) {
          const data = strFromU8(zip["my-app/" + key]);
          assert.equal(data, file);
          writeFileSync(join(dir, key), data);
        }
        execFileSync(process.execPath, ["--test", "app.test.mjs"], {
          cwd: dir,
          timeout: 15000,
          stdio: "pipe",
        });
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
test("exported HTML executes the generated frontend against the actual generated server", async (t) => {
  const app = buildProject(brief("inventory", "Store"));
  const dir = mkdtempSync(join(tmpdir(), "studio-page-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [key, data] of Object.entries(app.files))
    writeFileSync(join(dir, key), data);
  const { serve } = await import(join(dir, "server.mjs"));
  const srv = serve(":memory:", 0);
  t.after(() => srv.close());
  await new Promise<void>((done) => srv.once("listening", done));
  const base = "http://127.0.0.1:" + srv.address().port;
  const errors: string[] = [];
  const log = new VirtualConsole().on("jsdomError", (e) =>
    errors.push(String(e)),
  );
  const dom = new JSDOM(await (await fetch(base)).text(), {
    url: base,
    runScripts: "dangerously",
    virtualConsole: log,
    beforeParse(w) {
      w.fetch = (url, o) => fetch(new URL(String(url), base), o);
      w.confirm = () => true;
    },
  });
  t.after(() => dom.window.close());
  const d = dom.window.document;
  const wait = async (fn: () => unknown) => {
    for (let i = 0; i < 100; i++) {
      if (fn()) return;
      await delay(10);
    }
    assert.fail("Timeout: " + errors.join(" "));
  };
  await wait(() => d.querySelector("#items p"));
  const input = (id: string) =>
    d.querySelector<HTMLInputElement>("[name=" + id + "]")!;
  for (const [i, v] of ["Black tea", "3", "75", "Local supplier"].entries())
    input("f" + i).value = v;
  d.getElementById("save")!.click();
  await wait(() => d.querySelector("article"));
  const rows = async () =>
    (await (await fetch(base + "/api/records")).json()) as { f1: string }[];
  assert.equal((await rows())[0].f1, "3");
  d.querySelector<HTMLButtonElement>("article button")!.click();
  input("f1").value = "9";
  d.getElementById("save")!.click();
  await wait(() =>
    d.querySelector("article")?.textContent?.includes("Quantity · 9"),
  );
  assert.equal((await rows())[0].f1, "9");
  d.querySelector<HTMLButtonElement>("article button:last-child")!.click();
  await wait(() => !d.querySelector("article"));
  assert.deepEqual(await rows(), []);
  assert.deepEqual(errors, []);
});
test("Studio UI builds, routes, edits, saves and stays offline", async (t) => {
  const u = await setup(t, { daily: true });
  await u.click("Studio");
  await u.click("Inventory");
  await u.click("Build project");
  assert.match(u.d.querySelector(".st-demo")!.textContent!, /North Supply/);
  await u.click("Agents");
  assert.equal(u.all(".st-output .v-line").length, 6);
  await u.click("Code");
  assert.ok(u.all(".st-code").length);
  await u.click("Save project");
  assert.ok(u.w.localStorage.getItem("sourcetrail-studio-8"));
  await u.click("Assistant");
  await u.click(u.all(".v-tile")[1]);
  assert.ok(u.button("Review message"));
  await u.click("All tools");
  await u.click(u.all(".v-tile")[6]);
  assert.ok(u.button("Camera")!.hasAttribute("disabled"));
});
test("Desktop Studio lets the user review a multi-role plan before generating files", async (t) => {
  const calls: string[] = [];
  const u = await setup(t, {
    daily: true,
    desktop: async (path, options) => {
      if (path === "/api/changes") return Response.json([]);
      if (path === "/api/snapshots") return Response.json({});
      calls.push(String(path));
      assert.equal(JSON.parse(String(options?.body)).request, demoPrompts[1]);
      return Response.json({
        brief: {
          ...brief("inventory", "Planned shop"),
          columns: "Item,Vendor,Quantity",
        },
        review: { revise: true, note: "Include supplier details." },
      });
    },
  });
  await u.click("Studio");
  await u.click("Inventory");
  await u.click("Plan with local agents");
  await u.until(() => u.button("Build from plan"));
  assert.equal(u.all(".st-demo").length, 0);
  assert.deepEqual(calls, ["/api/studio/plan"]);
  assert.match(u.d.body.textContent!, /Include supplier details/);
  await u.click("Build from plan");
  assert.match(u.d.querySelector(".st-demo")!.textContent!, /Planned shop/);
  await u.click("Agents");
  assert.equal(u.all(".st-output .v-line").length, 9);
  await u.click("Save project");
  assert.match(u.w.localStorage.getItem("sourcetrail-studio-8")!, /Vendor/);
  await u.click("Forget saved project");
  assert.equal(u.w.localStorage.getItem("sourcetrail-studio-8"), null);
});
test("Desktop message review never sends after cancel, requires fresh review after an edit", async (t) => {
  const calls: [string, object][] = [];
  const u = await setup(t, {
    daily: true,
    desktop: async (path, options) => {
      if (path === "/api/changes") return Response.json([]);
      if (path === "/api/snapshots") return Response.json({});
      calls.push([String(path), JSON.parse(String(options?.body))]);
      if (path === "/api/outbox/prepare")
        return Response.json({
          id: "a".repeat(24),
          sender: "local@example.org",
          ready: true,
        });
      return Response.json({ accepted: true });
    },
  });
  await u.click("Assistant");
  await u.click(u.all(".v-tile")[1]);
  const put = async (value: string) => {
    const field = u.d.querySelector<HTMLInputElement>('input[type="email"]')!;
    Object.getOwnPropertyDescriptor(
      u.w.HTMLInputElement.prototype,
      "value",
    )!.set!.call(field, value);
    field.dispatchEvent(new u.w.Event("input", { bubbles: true }));
    await delay(25);
  };
  await put("a@example.org");
  await u.click("Use follow-up draft");
  await u.click("Review message");
  assert.equal(calls.length, 0);
  u.w.confirm = () => false;
  await u.click("Send via configured provider");
  assert.deepEqual(
    calls.map((x) => x[0]),
    ["/api/outbox/prepare"],
  );
  await put("b@example.org");
  assert.ok(!u.button("Send via configured provider"));
  await u.click("Review message");
  u.w.confirm = (text) => String(text).includes("b@example.org");
  await u.click("Send via configured provider");
  assert.deepEqual(
    calls.map((x) => x[0]),
    ["/api/outbox/prepare", "/api/outbox/prepare", "/api/outbox/send"],
  );
  assert.deepEqual(calls[2][1], { id: "a".repeat(24) });
  assert.match(u.d.body.textContent!, /Delivery is unconfirmed/);
});
