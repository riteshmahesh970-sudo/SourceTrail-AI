import { initialDesk, dayStore } from "../dayPlan.ts";
import { keyOf, parseNote } from "../dayIntent.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { blankBook, bookKey, compose } from "../actions.ts";
import {
  agendaDraft,
  calendarEntry,
  usable,
  welcomeKey,
} from "../connections.ts";
import { type Slot } from "../dayPlan.ts";
import { setup } from "./browser.ts";

type UI = Awaited<ReturnType<typeof setup>>;
async function enter(u: UI, q: string, value: string) {
  const field = u.d.querySelector<HTMLInputElement | HTMLSelectElement>(q)!;
  const select = field.tagName === "SELECT";
  Object.getOwnPropertyDescriptor(
    select ? u.w.HTMLSelectElement.prototype : u.w.HTMLInputElement.prototype,
    "value",
  )!.set!.call(field, value);
  field.dispatchEvent(
    new u.w.Event(select ? "change" : "input", { bubbles: true }),
  );
  await delay(30);
}
function handset() {
  const actions: any[] = [];
  const choice = () => ({
    apps: [{ id: "example.app", label: "Mail" }],
    selected: "",
  });
  const data = {
    email: choice(),
    chat: choice(),
    calendar: choice(),
    upi: { apps: [], selected: "" },
    camera: false,
    flash: true,
    notifications: false,
    address: "",
  };
  const status = { time: "08:00", enabled: false };
  const android = (a: any) => {
    actions.push(a);
    switch (a.action) {
      case "connections":
        return JSON.stringify(data);
      case "status":
        return JSON.stringify(status);
      case "result":
        return "{}";
      case "enable":
        if (!data.notifications) return "permission";
        status.enabled = true;
        status.time = a.time;
        break;
      case "allowFlash":
        return "permission";
      case "chooseApp":
        data.email.selected = a.id;
        break;
      case "forgetAccount":
        data.address = "";
        break;
      case "disable":
        status.enabled = false;
        break;
    }
    return "ok";
  };
  return { actions, data, status, android };
}
async function event(u: UI, detail: object) {
  u.w.dispatchEvent(new u.w.CustomEvent("st-native", { detail }));
  await delay(40);
}
test("first start is optional and does not open apps or prompt for permissions", async (t) => {
  const h = handset(),
    u = await setup(t, { start: "", android: h.android });
  assert.ok(u.button("Continue"));
  await u.click("Skip for now");
  assert.ok(u.button("Setup & apps"));
  assert.equal(u.w.localStorage.getItem(welcomeKey), "seen");
  assert.equal(u.w.localStorage.getItem(bookKey), null);
  assert.ok(
    h.actions.every((a) =>
      ["sync", "status", "result", "connections"].includes(a.action),
    ),
  );
});
test("an existing assistant starts directly, leaving its records intact", async (t) => {
  const original = JSON.stringify({ ...blankBook(), goals: ["Pick up order"] });
  const u = await setup(t, { start: "", storage: { [bookKey]: original } });
  assert.equal(u.all(".v-tile").length, 9);
  await u.click("Setup & apps");
  await u.click("Continue");
  await u.click("Skip for now");
  assert.equal(u.w.localStorage.getItem(bookKey), original);
});
test("offline preferences and agenda address go into a reviewable draft only", async (t) => {
  const u = await setup(t, { start: "#setup" });
  await enter(u, ".su-card input", "Maya");
  await enter(u, ".su-card select", "kn-IN");
  await u.click("Continue");
  await enter(u, 'input[type="email"]', "maya@example.org");
  await u.click("Save address");
  assert.ok(u.button("Forget address"));
  await u.click("Review setup");
  await u.click("Start using SourceTrail");
  assert.equal(u.w.location.hash, "");
  assert.equal(
    JSON.parse(u.w.localStorage.getItem(bookKey)!).language,
    "kn-IN",
  );
  assert.match(u.d.body.textContent!, /Hi, Maya/);
  await u.click("Email my plan");
  assert.equal(
    u.d.querySelector<HTMLInputElement>('input[type="email"]')!.value,
    "maya@example.org",
  );
  assert.ok(u.button("Review message"));
  assert.equal(u.button("Open Email"), undefined);
  await u.click("All tools");
  await u.click("Setup & apps");
  await u.click("Continue");
  await u.click("Forget address");
  assert.equal(u.w.localStorage.getItem("sourcetrail-agenda-address"), null);
});
test("blocked file storage does not trap users in setup", async (t) => {
  const u = await setup(t, { start: "#setup", blocked: true });
  await u.click("Continue");
  await enter(u, 'input[type="email"]', "a@example.org");
  await u.click("Save address");
  assert.match(u.d.body.textContent!, /blocked storage/);
  await u.click("Review setup");
  await u.click("Start using SourceTrail");
  assert.ok(u.button("Open tool"));
});
test("Android notification grant arms the chosen time on the first tap and resyncs; disable stops it", async (t) => {
  const h = handset(),
    u = await setup(t, { start: "", android: h.android });
  await enter(u, 'input[type="time"]', "07:20");
  await u.click("Enable alerts");
  const count = h.actions.filter((a) => a.action === "sync").length;
  assert.equal(h.actions.find((a) => a.action === "enable").time, "07:20");
  h.data.notifications = true;
  Object.assign(h.status, { enabled: true, time: "07:20" });
  await event(u, { enabled: "now" });
  assert.equal(h.actions.filter((a) => a.action === "sync").length, count + 1);
  assert.equal(h.actions.filter((a) => a.action === "enable").length, 1);
  await u.click("Test alert");
  assert.equal(h.actions.filter((a) => a.action === "testAlert").length, 1);
  await u.click("Disable alerts");
  assert.ok(u.button("Enable alerts"));
});
test("permission refusal and a cancelled address picker leave all workspaces accessible", async (t) => {
  const h = handset(),
    u = await setup(t, { start: "", android: h.android });
  await u.click("Enable alerts");
  await event(u, { message: "Notifications are off." });
  assert.equal(u.button("Test alert"), undefined);
  await u.click("Allow flashlight");
  await event(u, { message: "Flashlight permission remains off." });
  assert.match(u.d.body.textContent!, /remains off/);
  await u.click("Continue");
  await u.click("Choose Google address");
  await event(u, { refresh: "accounts" });
  assert.equal(u.button("Forget address"), undefined);
  await u.click("Review setup");
  await u.click("Open code studio");
  assert.ok(u.button("Build project"));
});
test("Android app defaults, removed packages and address removal are visible without sending", async (t) => {
  const h = handset(),
    u = await setup(t, { start: "#setup", android: h.android });
  await u.click("Continue");
  const selector = 'select[aria-label="Email app"]';
  await enter(u, selector, "example.app");
  assert.equal(h.data.email.selected, "example.app");
  assert.equal(
    u.d.querySelector<HTMLSelectElement>('select[aria-label="UPI app"]')!
      .disabled,
    true,
  );
  h.data.email.apps = [];
  await event(u, { refresh: "resumed" });
  assert.match(u.d.querySelector(selector)!.textContent!, /Unavailable/);
  await enter(u, selector, "");
  assert.equal(h.data.email.selected, "");
  await u.click("Choose Google address");
  h.data.address = "a@example.org";
  await event(u, { refresh: "accounts" });
  assert.match(u.d.body.textContent!, /a@example.org/);
  await u.click("Forget address");
  assert.equal(h.data.address, "");
  assert.ok(
    !h.actions.some((a) => ["pay", "open", "calendarEdit"].includes(a.action)),
  );
});
test("desktop configuration checks never request a message, order, payout or history", async (t) => {
  const calls: string[] = [];
  const u = await setup(t, {
    start: "",
    desktop: async (path, o) => {
      if (path === "/api/changes") return Response.json([]);
      if (path === "/api/snapshots") return Response.json({});
      calls.push(String(path));
      assert.equal(new Headers(o?.headers).get("X-SourceTrail"), "ui-test");
      return Response.json(
        path === "/api/setup/status"
          ? { model: "available", email: true, whatsapp: false }
          : { flight: "test", payout: null },
      );
    },
  });
  await u.click("Continue");
  assert.deepEqual(calls, []);
  await u.click("Check services");
  await u.until(() => u.d.body.textContent?.includes("Model found"));
  assert.match(u.d.body.textContent!, /Test mode/);
  assert.deepEqual(calls, ["/api/setup/status", "/api/checkout/options"]);
});
test("an unreachable host shows a failed check instead of reporting disabled services", async (t) => {
  const u = await setup(t, {
    start: "",
    desktop: async (path) => {
      if (path === "/api/changes") return Response.json([]);
      if (path === "/api/snapshots") return Response.json({});
      throw Error("unavailable");
    },
  });
  await u.click("Continue");
  await u.click("Check services");
  await u.until(() => u.all(".su-status").length === 2);
  assert.ok(
    u.all(".su-status").every((x) => x.textContent!.includes("Check failed")),
  );
});
test("agenda drafts skip conflicts, respect message size, and keep whole entries", () => {
  const task = (title: string, clash = false) =>
    ({ task: { title }, start: 600, end: 630, clash }) as Slot;
  const draft = agendaDraft(
    "2026-12-30",
    [
      task("Skip me", true),
      ...Array.from({ length: 45 }, () => task("Order " + "x".repeat(70))),
    ],
    "a@example.org",
  );
  assert.doesNotMatch(draft.body, /Skip me/);
  assert.match(draft.body, /more in SourceTrail/);
  assert.ok(draft.body.length <= 1200);
  assert.match(compose(draft), /^mailto:a@example.org/);
  assert.throws(() =>
    compose({ ...draft, recipient: "a@example.org?cc=x@example.org" }),
  );
});
test("calendar editor preserves local times across midnight and rejects conflicting tasks", () => {
  const slot = {
    task: { title: "Close shop" },
    start: 1410,
    end: 1440,
    clash: false,
  } as Slot;
  const e = calendarEntry("2026-11-14", slot);
  assert.equal(new Date(e.start).getHours(), 23);
  assert.equal(new Date(e.end).getDate(), 15);
  assert.throws(() => calendarEntry("2026-11-14", { ...slot, clash: true }));
  assert.equal(
    usable({ apps: [{ label: "A", id: "a" }], selected: "b" }),
    false,
  );
  assert.equal(usable({ apps: [], selected: "" }), false);
});

test("an unavailable UPI app blocks handoff before any pending attempt is saved", async (t) => {
  const h = handset();
  const u = await setup(t, { start: "", android: h.android });
  await u.click("Skip for now");
  await u.click(u.all(".v-tile")[5]);
  for (const [k, v] of Object.entries({
    bill: "Water",
    payee: "Example",
    address: "example@bank",
    cost: "12.25",
  }))
    u.d.querySelector<HTMLInputElement>('input[name="' + k + '"]')!.value = v;
  await u.click("Review payment");
  await u.click("Open UPI app");
  assert.match(u.d.body.textContent!, /No compatible UPI app/);
  assert.ok(!h.actions.some((a) => a.action === "pay"));
  assert.equal(u.w.localStorage.getItem(bookKey), null);
});

test("only the chosen calendar event leaves the planner after review is requested", async (t) => {
  // Both appointments must still be upcoming in the planner's local time.
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date(2026, 11, 30, 8, 0).getTime(),
  });
  const h = handset(),
    now = new Date(),
    day = keyOf(now);
  const tasks = ["Inspect parcel at 9 am", "Call Maya at 3 pm"].map((q, i) => ({
    ...parseNote(q, day, day, [], now)[0].draft,
    date: day,
    id: "task-" + i,
    done: [],
    skip: [],
  }));
  const u = await setup(t, {
    start: "",
    clock: Date,
    android: h.android,
    storage: { [dayStore]: JSON.stringify({ ...initialDesk(), tasks }) },
  });
  await enter(u, ".su-drafts select", "task-1");
  assert.equal(h.actions.filter((a) => a.action === "calendarEdit").length, 0);
  await u.click("Review in calendar");
  const calls = h.actions.filter((a) => a.action === "calendarEdit");
  assert.equal(calls.length, 1);
  assert.deepEqual(Object.keys(calls[0]).sort(), [
    "action",
    "end",
    "start",
    "title",
  ]);
  assert.equal(calls[0].title, tasks[1].title);
  assert.equal(new Date(calls[0].start).getHours(), 15);
});

test("address selection on Android pre-fills a draft without copying the address into local storage", async (t) => {
  const h = handset(),
    u = await setup(t, { start: "", android: h.android });
  await u.click("Continue");
  await u.click("Choose Google address");
  h.data.address = "me@example.org";
  await event(u, { refresh: "accounts" });
  await u.click("Review setup");
  await u.click("Start using SourceTrail");
  await u.click("Email my plan");
  assert.equal(
    u.d.querySelector<HTMLInputElement>('input[type="email"]')!.value,
    h.data.address,
  );
  assert.doesNotMatch(JSON.stringify(u.w.localStorage), /me@example.org/);
  assert.ok(!h.actions.some((a) => a.action === "open"));
});
test("clearing assistant records removes the separately saved address and leaves the planner intact", async (t) => {
  const savedDay = JSON.stringify(initialDesk());
  const u = await setup(t, {
    start: "",
    storage: {
      [dayStore]: savedDay,
      "sourcetrail-agenda-address": "a@example.org",
    },
  });
  await u.click(u.all(".v-tile")[0]);
  await u.click("Clear records");
  assert.equal(u.w.localStorage.getItem("sourcetrail-agenda-address"), null);
  assert.deepEqual(
    JSON.parse(u.w.localStorage.getItem(dayStore)!),
    initialDesk(),
  );
});
