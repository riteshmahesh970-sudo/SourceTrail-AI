// Exercise the same single-thread Wasm runtime in Node 24 with local model files.
// Node blobs are thread-local, so pass the wasm to the worker explicitly.
import { readFileSync, openAsBlob } from "node:fs";
import { resolveObjectURL } from "node:buffer";
import { Worker as Thread } from "node:worker_threads";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
const wasm = readFileSync(
  "node_modules/@wllama/wllama/esm/single-thread/wllama.wasm",
);
globalThis.ST_WASM = gzipSync(wasm).toString("base64");
globalThis.document = { baseURI: "https://offline.invalid/" };
globalThis.window = globalThis;
globalThis.Worker = class {
  constructor(url) {
    this.thread = new Thread(
      "const {parentPort,workerData}=require('node:worker_threads');" +
        "globalThis.self=globalThis;globalThis.location={href:'blob:https://offline.invalid/worker'};" +
        "globalThis.importScripts=()=>{throw Error('No worker downloads')};" +
        "globalThis.onmessage=null;globalThis.postMessage=(data,list)=>parentPort.postMessage(data,list);" +
        "globalThis.fetch=async url=>{if(!String(url).startsWith('blob:'))throw Error('No network');return new Response(workerData.wasm,{headers:{'Content-Type':'application/wasm'}})};" +
        "globalThis.process=undefined;" +
        "workerData.code.text().then(source=>{ globalThis.eval(source);parentPort.on('message',data=>globalThis.onmessage({data}));});",
      { eval: true, workerData: { code: resolveObjectURL(url), wasm } },
    );
    this.thread.on("message", (data) => this.onmessage({ data }));
    this.thread.on("error", (err) => {
      console.error("Worker error", err.message);
      this.onerror?.(err);
    });
  }
  postMessage(data, list) {
    this.thread.postMessage(data, list);
  }
  terminate() {
    this.thread.terminate();
  }
};
const { loadOnDevice, getPack } = await import("../models.ts");
const p = getPack(process.argv[2]);
assert.ok(p, "Choose smol or qwen and supply a local GGUF file.");
const signal = new AbortController();
const model = await loadOnDevice(
  p,
  await openAsBlob(process.argv[3]),
  signal.signal,
  console.log,
);
try {
  const text = await model.generate({
    system:
      "Select one number. 0 for a calendar, 1 for expenses. Return the digit only.",
    text: "Check my monthly expenses.",
    choices: 2,
  });
  assert.match(text, /^[01]$/);
  const answer = await model.generate({
    system: "Help with writing. Reply briefly.",
    text: "Write one sentence thanking a friend for a gift.",
    tokens: 40,
  });
  assert.ok(answer.trim().length > 4);
  console.log(
    p.label,
    "verified weights, loaded Wasm, constrained choice",
    text,
    "and generated",
    answer.length,
    "characters.",
  );
  signal.abort();
  await assert.rejects(model.generate({ system: "Check", text: "Stop" }));
} finally {
  await model.close();
}

// Also execute the assembled, offline Android HTML including React, model
// import, and the worker bridge. This is a DOM harness, not an Android device.
import { JSDOM, VirtualConsole } from "jsdom";
import { setTimeout as pause } from "node:timers/promises";
const errors = [];
const vc = new VirtualConsole()
  .on("jsdomError", (e) => errors.push(e.message))
  .on("error", (e) => errors.push(String(e)));
const { window: w } = new JSDOM(readFileSync("dist/android.html", "utf8"), {
  virtualConsole: vc,
  pretendToBeVisual: true,
  url: "https://offline.invalid/#models",
  runScripts: "dangerously",
  beforeParse(w) {
    w.URL.createObjectURL = (blob) => {
      if (blob.type === "application/wasm") {
        assert.equal(blob.size, wasm.length);
      }
      return URL.createObjectURL(blob);
    };
    w.URL.revokeObjectURL = URL.revokeObjectURL;
    Object.assign(w, {
      Worker: globalThis.Worker,
      Blob,
      TextEncoder,
      TextDecoder,
      AbortController,
      AbortSignal,
      scrollTo() {},
      confirm: () => true,
      prompt: (_key, body) =>
        ["status", "connections", "result"].includes(JSON.parse(body).action)
          ? "{}"
          : "ok",
      fetch: async () => {
        errors.push("Network attempted");
        throw Error("Offline");
      },
    });
    w.HTMLElement.prototype.scrollIntoView = () => {};
  },
});
const d = w.document;
const btn = (label) =>
  Array.from(d.querySelectorAll("button")).find(
    (b) => b.textContent.trim() === label && !b.disabled,
  );
const wait = async (predicate) => {
  for (let i = 0; i < 31000; i++) {
    if (errors.length) throw Error(errors.join(" ").slice(0, 300));
    const found = predicate();
    if (found) return found;
    await pause(10);
  }
  throw Error(
    "UI did not finish. " +
      d.querySelector(".v9-center")?.textContent.slice(-360),
  );
};
try {
  const picker = await wait(() =>
    d.querySelector('[aria-label="Import ' + p.label + '"]'),
  );
  Object.defineProperty(picker, "files", {
    value: [await openAsBlob(process.argv[3])],
  });
  picker.dispatchEvent(new w.Event("change", { bubbles: true }));
  await wait(() => btn("Test model"));
  assert.ok(d.querySelector(".v9-chosen")?.textContent.includes(p.label));
  (await wait(() => btn("Open agent"))).click();
  (await wait(() => btn("Chat"))).click();
  const field = await wait(() => d.querySelector('[aria-label="Agent goal"]'));
  Object.getOwnPropertyDescriptor(
    w.HTMLTextAreaElement.prototype,
    "value",
  ).set.call(field, "What is the capital of France? Answer with one word.");
  field.dispatchEvent(new w.Event("input", { bubbles: true }));
  (await wait(() => btn("Run agent"))).click();
  const result = await wait(
    () =>
      d.querySelector(".v9-output .v9-slab .v9-body") ||
      d.querySelector(".v9-center .v-notice"),
  );
  assert.ok(result.matches(".v9-body"), result.textContent.slice(0, 290));
  assert.ok(result.textContent.trim().length > 1);
  assert.deepEqual(errors, []);
  console.log(
    p.label,
    "Android DOM import, selection, and offline chat passed. Answer excerpt:",
    result.textContent.slice(0, 60),
  );
  if (process.argv.includes("--goal")) {
    (await wait(() => btn("Clear session"))).click();
    (await wait(() => btn("Complete a goal"))).click();
    await wait(() => btn("Local business"));
    Object.getOwnPropertyDescriptor(
      w.HTMLTextAreaElement.prototype,
      "value",
    ).set.call(
      field,
      "Write one short thank-you note for the volunteers who cleaned our park.",
    );
    field.dispatchEvent(new w.Event("input", { bubbles: true }));
    (await wait(() => btn("Run agent"))).click();
    const goal = await wait(
      () =>
        d.querySelector(".v9-output .v9-slab .v9-body") ||
        d.querySelector(".v9-center .v-notice"),
    );
    assert.ok(goal.matches(".v9-body"), goal.textContent.slice(0, 290));
    assert.ok(goal.textContent.trim().length > 5);
    assert.match(d.querySelector(".v9-output").textContent, /Draft reviewed/);
    assert.deepEqual(errors, []);
    console.log(
      p.label,
      "draft + model review passed. Answer excerpt:",
      goal.textContent.slice(0, 125),
    );
  }
} finally {
  w.close();
}
