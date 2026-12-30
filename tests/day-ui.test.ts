import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { setup } from "./browser.ts";
import { dayStore, initialDesk, parseDesk } from "../dayPlan.ts";
import { keyOf, offset, parseNote, type Task } from "../dayIntent.ts";

type UI = Awaited<ReturnType<typeof setup>>;
const read = (u: UI) => parseDesk(u.w.localStorage.getItem(dayStore)!);
async function type(u: UI, selector: string, value: string) {
  const e = u.d.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector,
  )!;
  assert.ok(e, selector);
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(e),
    "value",
  )!.set!;
  setter.call(e, value);
  e.dispatchEvent(new u.w.Event("input", { bubbles: true }));
  e.dispatchEvent(new u.w.Event("change", { bubbles: true }));
  await delay(25);
}
async function submit(u: UI) {
  const add = u.all("dialog button[type=submit]")[0];
  assert.ok(add);
  await u.click(add);
}

test("offline planner asks for approval, handles conflicting appointments, completion and undo", async (t) => {
  const u = await setup(t, { daily: true });
  await u.click("Clash");
  assert.ok(u.button("Add 3 tasks"));
  assert.equal(u.w.localStorage.getItem(dayStore), null);
  await submit(u);
  assert.equal(u.all(".dd-conflict").length, 2);
  assert.equal(u.all(".dd-propose")[1].textContent, "Move to 3:50 pm");
  u.w.confirm = () => false;
  await u.click(u.all(".dd-propose")[1]);
  assert.equal(u.all(".dd-conflict").length, 2);
  u.w.confirm = () => true;
  await u.click(u.all(".dd-propose")[1]);
  assert.equal(u.all(".dd-conflict").length, 0);
  assert.equal(
    read(u).tasks.find((x) => x.title === "Pick up parcel")!.time,
    950,
  );
  assert.equal(
    read(u).tasks.find((x) => x.title === "Meet the plumber")!.time,
    960,
  );
  await u.click("Complete Buy groceries");
  assert.ok(u.button("Reopen Buy groceries"));
  await u.click("Undo");
  assert.ok(u.button("Complete Buy groceries"));
  assert.ok(u.button("Export day to calendar"));
});

test("packaged Daily works without network or persistent storage", async (t) => {
  const u = await setup(t, { daily: true, blocked: true });
  assert.match(
    u.d.body.innerText || u.d.body.textContent || "",
    /blocked storage/,
  );
  await u.click("Family");
  await submit(u);
  assert.ok(u.button("Complete School pickup"));
  assert.match(u.d.querySelector(".dd-warn")!.textContent!, /temporary/);
  await u.click("Complete School pickup");
  assert.ok(u.button("Reopen School pickup"));
});
test("a note needs confirmation for both ambiguous details and duplicate tasks", async (t) => {
  const u = await setup(t, { daily: true });
  await type(u, "textarea", "Pay rent tomorrow by 5");
  await u.click("Plan tasks");
  await submit(u);
  assert.ok(u.all("dialog [role=alert]").length);
  assert.equal(u.w.localStorage.getItem(dayStore), null);
  await u.click(u.all("dialog .dd-warn input")[0]);
  await submit(u);
  assert.equal(read(u).tasks.length, 1);
  await type(u, "textarea", "Pay rent tomorrow by 5");
  await u.click("Plan tasks");
  assert.match(u.d.querySelector("dialog")!.textContent!, /duplicate/);
  await u.click("Close");
  assert.equal(read(u).tasks.length, 1);
});
test("shop example, focus task, routine tabs, reload, switching workspaces and separate reset", async (t) => {
  const u = await setup(t, { daily: true });
  await u.click("Shop");
  await submit(u);
  await u.click("15 min");
  assert.match(u.d.querySelector(".dd-focus")!.textContent!, /Call supplier/);
  await u.click("Fix this time");
  assert.equal(read(u).tasks[0].time, 480);
  assert.equal(read(u).tasks[0].kind, "at");
  await u.click("Routines");
  await u.click("New routine");
  await type(
    u,
    'dialog input[placeholder="What needs doing?"]',
    "Sort the stock",
  );
  await submit(u);
  const raw = u.w.localStorage.getItem(dayStore)!;
  const a = await setup(t, { daily: true, cache: raw });
  await a.click("Routines");
  assert.ok(a.button("Edit Sort the stock"));
  assert.equal(a.all(".dd-library").length, 1);
  await a.click("All tasks");
  assert.equal(a.all(".dd-library").length, 5);
  await type(a, "input[type=search]", "supplier");
  assert.equal(a.all(".dd-library").length, 1);
  await a.click("Opportunities");
  await a.until(() => !!a.d.querySelector("article"));
  await a.click("Save Space science internship");
  const opp = a.w.localStorage.getItem("sourcetrail-6");
  await a.click("Daily planner");
  await a.until(() => !!a.d.querySelector(".dd-hero"));
  assert.equal(a.w.localStorage.getItem(dayStore), raw);
  await a.click("Planner settings");
  await a.click("Clear Daily data");
  assert.equal(a.w.localStorage.getItem(dayStore), null);
  assert.equal(a.w.localStorage.getItem("sourcetrail-6"), opp);
});
test("user corrections persist only when chosen and can be forgotten", async (t) => {
  const u = await setup(t, { daily: true });
  await u.click("Planner settings");
  await u.click(u.all("dialog input[type=checkbox]")[0]);
  await u.click("Save settings");
  assert.equal(read(u).learn, true);
  await type(u, "textarea", "Juniper tomorrow");
  await u.click("Plan tasks");
  await type(u, "dialog .dd-fields label:nth-child(5) select", "Shop");
  await submit(u);
  assert.equal(read(u).tasks[0].taught, true);
  await type(u, "textarea", "Juniper next Wednesday");
  await u.click("Plan tasks");
  assert.equal(
    u.d.querySelector<HTMLSelectElement>(
      "dialog .dd-fields label:nth-child(5) select",
    )!.value,
    "Shop",
  );
  await u.click("Close");
  await u.click("Planner settings");
  await u.click(u.all("dialog input[type=checkbox]")[0]);
  await u.click("Save settings");
  assert.equal(read(u).tasks[0].taught, false);
});
test("invalid saved data is protected until the user explicitly clears or restores it", async (t) => {
  const u = await setup(t, { daily: true, cache: "broken" });
  await u.click("Family");
  await submit(u);
  assert.equal(u.w.localStorage.getItem(dayStore), "broken");
  assert.match(
    u.d.querySelector(".dd-warn")!.textContent!,
    /could not be read/,
  );
  await u.click("Planner settings");
  await u.click("Clear Daily data");
  await u.click("Home");
  await submit(u);
  assert.equal(read(u).tasks.length, 3);
});
test("an overdue task can be moved from a past day after a user decision", async (t) => {
  const today = keyOf(new Date());
  const t1: Task = {
    ...parseNote("Pay bill", today)[0].draft,
    date: offset(today, -1),
    done: [],
    skip: [],
    id: "1",
  };
  const u = await setup(t, {
    daily: true,
    cache: JSON.stringify({ ...initialDesk(), tasks: [t1] }),
  });
  await u.click("Find a new time");
  assert.ok(read(u).tasks[0].date >= today);
  assert.equal(read(u).tasks[0].kind, "at");
  await u.click("Undo");
  assert.equal(read(u).tasks[0].date, t1.date);
});
test("manual drafts can be removed, incomplete input stays editable and the day jump is honored", async (t) => {
  const u = await setup(t, { daily: true });
  const target = offset(keyOf(new Date()), 4);
  await type(u, "input[aria-label='Jump to date']", target);
  await u.click("Add task");
  await u.click("Another task");
  await u.click("Remove draft 2");
  assert.equal(u.all("dialog fieldset").length, 1);
  await type(
    u,
    'dialog input[placeholder="What needs doing?"]',
    "Clean the garage",
  );
  await submit(u);
  assert.equal(read(u).tasks[0].date, target);
  await u.click("Edit Clean the garage");
  await u.click("Delete");
  assert.equal(read(u).tasks.length, 0);
});
test("Ask my plan reads a saved day, opens answers and offers an editable free slot without an automatic write", async (t) => {
  const u = await setup(t, { daily: true });
  await u.click("Clash");
  await submit(u);
  const stored = u.w.localStorage.getItem(dayStore);
  await type(u, "textarea", "Any clashes tomorrow?");
  await u.click("Ask question");
  assert.equal(u.all(".dd-answer button").length, 2);
  await u.click(u.all(".dd-answer button")[1]);
  assert.equal(u.all(".dd-conflict").length, 2);
  await u.click("Ask my plan");
  await u.click("When am I free for 45 minutes tomorrow?");
  await u.click(u.all(".dd-answer button")[0]);
  assert.equal(
    u.d.querySelector<HTMLInputElement>("dialog input[type=number]")!.value,
    "45",
  );
  await u.click("Close");
  await u.click("Ask my plan");
  await type(u, "dialog input[type=search]", "How much have I paid?");
  await u.click("Check my plan");
  assert.equal(u.all(".dd-answer button").length, 0);
  assert.equal(u.w.localStorage.getItem(dayStore), stored);
});
