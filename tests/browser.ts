import { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { setTimeout as delay } from "node:timers/promises";
export const file = readFileSync("dist/SourceTrail-V9.html", "utf8");

export async function setup(
  t: TestContext,
  options: {
    daily?: boolean;
    clock?: DateConstructor;
    start?: string;
    storage?: Record<string, string>;
    blocked?: boolean;
    cache?: string;
    desktop?: typeof fetch;
    android?: (action: any) => string;
  } = {},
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
    : options.android
      ? readFileSync("dist/android.html", "utf8")
      : file;
  const modeHash =
    options.start ?? (options.daily ? "#daily" : "#opportunities");
  const dom = new JSDOM(documentHTML, {
    url: options.blocked
      ? "file:///SourceTrail-V9.html" + modeHash
      : "https://offline.test/" + modeHash,
    pretendToBeVisual: true,
    runScripts: "dangerously",
    virtualConsole: log,
    beforeParse(w) {
      if (options.clock) w.Date = options.clock;
      w.scrollTo = () => {};
      w.HTMLElement.prototype.scrollIntoView = () => {};
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
      };
      w.HTMLDialogElement.prototype.close = function () {
        this.open = false;
      };
      w.confirm = () => true;
      if (options.android)
        w.prompt = (_key, body) => options.android!(JSON.parse(body!));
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
      for (const [key, value] of Object.entries(options.storage || {}))
        w.localStorage.setItem(key, value);
      if (options.cache)
        w.localStorage.setItem(
          options.daily ? "sourcetrail-daily-1" : "sourcetrail-6",
          options.cache,
        );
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
  await until(() =>
    d.querySelector(
      options.daily || options.start !== undefined ? ".dd-hero" : "article",
    ),
  );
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
