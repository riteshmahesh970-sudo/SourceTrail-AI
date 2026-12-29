import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { setTimeout as delay } from "node:timers/promises";
const file = readFileSync("dist/SourceTrail-Mobile-v7.html", "utf8");

async function setup(
  t: TestContext,
  options: { blocked?: boolean; cache?: string; desktop?: typeof fetch } = {},
) {
  const failures: string[] = [];
  const log = new VirtualConsole();
  log
    .on("jsdomError", (e) => failures.push(e.message))
    .on("error", (e) => failures.push(String(e)));
  const documentHTML = options.desktop
    ? readFileSync("dist/index.html", "utf8")
        .replace("__ST_RUNTIME__", "desktop")
        .replace("__ST_TOKEN__", "ui-test")
    : file;
  const dom = new JSDOM(documentHTML, {
    url: options.blocked
      ? "file:///SourceTrail-Mobile-v7.html"
      : "https://offline.test/",
    pretendToBeVisual: true,
    runScripts: "dangerously",
    virtualConsole: log,
    beforeParse(w) {
      w.scrollTo = () => {};
      w.HTMLElement.prototype.scrollIntoView = () => {};
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
      };
      w.HTMLDialogElement.prototype.close = function () {
        this.open = false;
      };
      w.confirm = () => true;
      if (options.desktop) {
        w.AbortSignal = AbortSignal;
        w.AbortController = AbortController;
      }
      w.fetch =
        options.desktop ??
        (async () => {
          failures.push("Unexpected outbound request");
          throw Error("offline");
        });
      w.TextEncoder = TextEncoder;
      w.TextDecoder = TextDecoder;
      if (options.cache) w.localStorage.setItem("sourcetrail-6", options.cache);
    },
  });
  const w = dom.window,
    d = w.document;
  t.after(() => {
    w.close();
    assert.deepEqual(failures, []);
  });
  async function until(fn: () => unknown) {
    for (let n = 0; n < 100; n++) {
      if (fn()) return;
      await delay(10);
    }
    assert.fail("Expected UI state absent. " + failures.join(" "));
  }
  await until(() => d.querySelector("article"));
  const all = (q: string) => Array.from(d.querySelectorAll<HTMLElement>(q));
  const button = (name: string) =>
    all("button").find(
      (b) =>
        b.textContent?.trim() === name || b.getAttribute("aria-label") === name,
    );
  async function click(action: string | HTMLElement) {
    const b = typeof action === "string" ? button(action) : action;
    assert.ok(b, "Missing control " + action);
    b.click();
    await delay(25);
  }
  return { w, d, button, click, all, until };
}

test("standalone file contains its assets, phone mode and licenses", () => {
  assert.ok(file.includes('name="st-runtime" content="offline"'));
  assert.equal((file.match(/<\/script>/gi) || []).length, 1);
  assert.doesNotMatch(
    file,
    /<script[^>]+src=|__ST_TOKEN__|__SKY__|__MANROPE__|__INTER__/i,
  );
  assert.ok(file.includes("data:image/webp;base64,"));
  assert.ok(file.includes("third-party-licenses"));
});

test("offline search, compare, clear and inspect citations", async (t) => {
  const { d, click, all, until } = await setup(t);
  await click("AI internships");
  assert.ok(all("article").length >= 2);
  assert.match(d.querySelector("h2")!.textContent!, /Search results/);
  for (const b of all("article input").slice(0, 4)) await click(b);
  assert.equal(all("article input:checked").length, 3);
  await click(all(".tray button")[0]);
  await until(() => d.querySelector("dialog[open]"));
  assert.equal(all("dialog .compare section").length, 3);
  assert.ok(all("dialog a").length >= 3);
  await click("Close");
  await click("Clear search");
  assert.equal(all("article").length, 9);
});

test("save an item, change a task, reopen from saved and restore from browser storage", async (t) => {
  const { d, w, click, all } = await setup(t);
  await click("Save Space science internship");
  await click("Space science internship");
  await click(all("dialog input[type=checkbox]")[0]);
  await click("Close");
  await click(all("nav button")[2]);
  assert.equal(all("article").length, 1);
  assert.match(d.querySelector("h2")!.textContent!, /Saved/);
  const again = await setup(t, {
    cache: w.localStorage.getItem("sourcetrail-6")!,
  });
  await again.click("Space science internship");
  assert.equal(again.all("dialog input:checked").length, 1);
});

test("compare the sample, clear findings and leave no notice text in browser storage", async (t) => {
  const { d, w, click, all } = await setup(t);
  await click("Check notices");
  await click("Try revised scholarship dates");
  assert.equal(all(".paper blockquote").length, 6);
  assert.match(d.querySelector(".paper")!.textContent!, /2026-11-15/);
  assert.doesNotMatch(
    w.localStorage.getItem("sourcetrail-6")!,
    /District verification: 15 December/,
  );
  await click("Clear all");
  assert.equal(all(".paper").length, 0);
  await click("Add notice");
  assert.equal(all("textarea").length, 3);
});

test("a blocked file origin can still search with a visible persistence warning", async (t) => {
  const { d, click, until } = await setup(t, { blocked: true });
  await until(() => d.querySelector("[role=alert]"));
  await click("AI internships");
  assert.ok(d.querySelector("article"));
});

test("partial cached state is rejected, language switch and offline update guard still work", async (t) => {
  const { w, d, click, all, until } = await setup(t, {
    cache: '{"lang":"en","shelf":{"marks":{},"boards":{}}}',
  });
  await click("Updates");
  assert.ok(all("main input").every((x) => x.hasAttribute("disabled")));
  const select = d.querySelector("select")!;
  select.value = "kn";
  select.dispatchEvent(new w.Event("change", { bubbles: true }));
  await until(() => d.documentElement.lang === "kn");
  assert.ok(d.body.textContent?.includes("ಹುಡುಕಿ"));
});

test("agent team runs offline, explains a held item, and never contacts the network", async (t) => {
  const { all, click, until, button, w } = await setup(t);
  await click("Agent team");
  await click("Explore Microsoft");
  await click("Run team");
  await until(() => all(".agent-result").length === 1);
  assert.match(all(".agent-result")[0].textContent!, /different audiences/);
  assert.ok(all(".agent-result a").length >= 2);
  assert.equal(all(".agent-node.visited").length, 6);
  assert.ok(button("Run team"));
  assert.ok(
    !Object.keys(w.localStorage).some((k) =>
      k.startsWith("sourcetrail-7:agent:"),
    ),
  );
});
test("the packaged interface stores feedback separately and clears just one role", async (t) => {
  const { all, click, until, w } = await setup(t);
  await click("Agents");
  await click("ISRO");
  await click(all(".agent-settings input")[0]);
  await click("Run team");
  await until(() => all(".agent-result").length > 0);
  await click("Helpful");
  assert.ok(
    w.localStorage.getItem("sourcetrail-7:agent:Career")?.includes("helpful"),
  );
  await click("Clear Career memory");
  assert.equal(w.localStorage.getItem("sourcetrail-7:agent:Career"), null);
  assert.ok(w.localStorage.getItem("sourcetrail-7:agent:Research"));
  await click("Clear all agent memory");
  assert.ok(
    !Object.keys(w.localStorage).some((k) =>
      k.startsWith("sourcetrail-7:agent:"),
    ),
  );
});
test("agent results remain usable on file origins that deny persistent storage", async (t) => {
  const { all, click, until } = await setup(t, { blocked: true });
  await click("Agents");
  await click(all(".agent-settings input")[0]);
  await click("Run team");
  await until(() => all(".agent-result").length > 0);
  assert.ok(
    all("[role=alert]").some((e) =>
      e.textContent?.includes("could not be saved"),
    ),
  );
  assert.equal(all(".vote").length, 0);
});
test("existing profile erase clears agent memory too", async (t) => {
  const { all, click, until, w } = await setup(t);
  await click("Agents");
  await click(all(".agent-settings input")[0]);
  await click("Run team");
  await until(() => all(".agent-result").length > 0);
  assert.ok(
    Object.keys(w.localStorage).some((k) =>
      k.startsWith("sourcetrail-7:agent:"),
    ),
  );
  await click("Profile");
  await click("Delete all local app data");
  assert.ok(
    !Object.keys(w.localStorage).some((k) =>
      k.startsWith("sourcetrail-7:agent:"),
    ),
  );
});

test("desktop uses the local action API only by choice, then falls back on a bad response", async (t) => {
  const bodies: string[] = [];
  const { all, click, until } = await setup(t, {
    desktop: async (url, init) => {
      if (url === "/api/agents/options")
        return Response.json({ configured: true });
      if (url === "/api/agents/plan") {
        bodies.push(String(init?.body));
        return Response.json({
          action: bodies.length === 1 ? "widen" : "illegal",
        });
      }
      if (url === "/api/changes")
        return Response.json({ events: [], monitorMinutes: 0 });
      return Response.json({});
    },
  });
  await click("Agents");
  await click("ISRO");
  await click("Run team");
  await until(() => all(".agent-result").length);
  assert.equal(bodies.length, 0);
  const model = all(".agent-settings label").find((e) =>
    e.textContent?.includes("Ollama"),
  )!;
  await click(model.querySelector("input")!);
  await click("Run team");
  await until(() => all(".agent-result").length && bodies.length > 0);
  assert.equal(bodies.length, 2);
  assert.equal(JSON.parse(bodies[0]).role, "Supervisor");
  assert.ok(!bodies.join("").includes("ISRO"));
  assert.ok(
    all(".warn").some((x) =>
      x.textContent?.includes("Local policies completed"),
    ),
  );
  assert.match(all(".agent-log")[0].textContent!, /widen.*ollama/);
});
test("stopping live verification aborts requests without saving agent history", async (t) => {
  const signals: AbortSignal[] = [];
  const { all, click, until, w } = await setup(t, {
    desktop: async (url, init) => {
      if (url === "/api/changes")
        return Response.json({ events: [], monitorMinutes: 0 });
      if (String(url).startsWith("/api/guide?")) {
        const signal = init!.signal!;
        signals.push(signal);
        return new Promise<Response>((_, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason)),
        );
      }
      return Response.json({});
    },
  });
  await click("Agents");
  await click("ISRO");
  await click(all(".agent-settings input")[0]);
  const live = all(".agent-settings label").find((e) =>
    e.textContent?.includes("online"),
  )!;
  await click(live.querySelector("input")!);
  await click("Run team");
  await until(() => signals.length === 2);
  await click("Stop");
  assert.ok(signals.every((signal) => signal.aborted));
  assert.equal(all(".agent-result").length, 0);
  assert.match(all(".agent-status")[0].textContent!, /Review stopped/);
  assert.ok(
    !Object.keys(w.localStorage).some((k) =>
      k.startsWith("sourcetrail-7:agent:"),
    ),
  );
});
test("browser Autopilot starts, survives navigation, repeats, pauses and deletes", async (t) => {
  const { all, button, click, until, w } = await setup(t);
  const key = "sourcetrail-7:autopilot";
  const state = () => JSON.parse(w.localStorage.getItem(key) || "null");
  await click("Agents");
  await click("ISRO");
  assert.equal(state(), null);
  await click("Start Autopilot");
  await until(() => state()?.history.length === 1);
  assert.equal(state().history[0].ids.length, 2);
  await click("View latest review");
  assert.equal(all(".agent-result").length, 2);
  await click("Discover");
  await click("Agents");
  assert.ok(button("Pause Autopilot"));
  await click("Check now");
  await until(() => state().history.length === 2);
  await click("Pause Autopilot");
  assert.equal(state().paused, true);
  await click("Resume Autopilot");
  await until(() => state().history.length === 3);
  await click("Delete schedule");
  assert.equal(state(), null);
  assert.ok(button("Start Autopilot"));
});
test("overdue Autopilot resumes on opening, deduplicates wake events and clears with profile", async (t) => {
  const { click, until, w } = await setup(t);
  const key = "sourcetrail-7:autopilot";
  await click("Agents");
  await click("ISRO");
  await click("Start Autopilot");
  const read = () => JSON.parse(w.localStorage.getItem(key) || "null");
  await until(() => read()?.history.length);
  w.localStorage.setItem(key, JSON.stringify({ ...read(), due: 0 }));
  w.dispatchEvent(new w.StorageEvent("storage", { key }));
  for (let n = 0; n < 4; n++) w.dispatchEvent(new w.Event("pageshow"));
  await until(() => read()?.history.length === 2);
  assert.equal(read().history[0].added, 0);
  await click("Profile");
  await click("Delete all local app data");
  assert.equal(read(), null);
});
test("Autopilot still runs temporarily with blocked file storage", async (t) => {
  const { click, until, all, button } = await setup(t, { blocked: true });
  await click("Agents");
  await click("Start Autopilot");
  await until(() => button("View latest review"));
  assert.match(all(".auto-panel")[0].textContent!, /Temporary schedule/);
  await click("Pause Autopilot");
  assert.ok(button("Resume Autopilot"));
});
