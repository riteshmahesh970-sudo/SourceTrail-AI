import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { setTimeout as delay } from "node:timers/promises";
const file = readFileSync("dist/SourceTrail-Mobile-v6.html", "utf8");

async function setup(
  t: TestContext,
  options: { blocked?: boolean; cache?: string } = {},
) {
  const failures: string[] = [];
  const log = new VirtualConsole();
  log
    .on("jsdomError", (e) => failures.push(e.message))
    .on("error", (e) => failures.push(String(e)));
  const dom = new JSDOM(file, {
    url: options.blocked
      ? "file:///SourceTrail-Mobile-v6.html"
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
      w.fetch = async () => {
        failures.push("Unexpected outbound request");
        throw Error("offline");
      };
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
