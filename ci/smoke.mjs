import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const app = (
  await import(pathToFileURL(process.argv[2] || "dist/release/worker.js"))
).default;
const origin = "https://release.test:4182";
const get = (path, options) =>
  app.fetch(new Request(origin + path, options), {});
const response = await get("/");
assert.equal(response.status, 200);
assert.equal(
  await response.text(),
  readFileSync("dist/index.html", "utf8")
    .replace("__ST_RUNTIME__", "web")
    .replace("__ST_TOKEN__", ""),
);
const manifest = await (await get("/download/manifest.json")).json();
assert.equal(manifest.name, "SourceTrail-V9.apk");
const apk = readFileSync("dist/release/" + manifest.name);
assert.equal(createHash("sha256").update(apk).digest("hex"), manifest.sha256);
assert.equal(manifest.size, apk.length);
const url = "/download/" + manifest.name;
const head = await get(url, { method: "HEAD" });
assert.equal(head.body, null);
assert.equal(head.headers.get("Content-Length"), String(apk.length));
assert.equal(
  head.headers.get("Content-Type"),
  "application/vnd.android.package-archive",
);
const dl = await get(url);
assert.equal(dl.status, 200);
assert.deepEqual(Buffer.from(await dl.arrayBuffer()), apk);
assert.equal((await get("/download/.env")).status, 404);
assert.equal((await get(url, { method: "POST" })).status, 405);
assert.equal((await get("/api/checkout/options")).status, 403);
const headers = {
  Origin: origin,
  "X-SourceTrail-Checkout": "1",
  "Content-Type": "application/json",
};
const post = { method: "POST", headers, body: "{}" };
assert.deepEqual(await (await get("/api/checkout/options", post)).json(), {
  flight: null,
  payout: null,
  accounts: [],
});
assert.equal((await get("/api/checkout/confirm", post)).status, 403);
console.log(
  "Delivery smoke passed for web UI, Android download, checksum, blocked routes and disabled checkout.",
);

const wrongOrigin = {
  ...post,
  headers: { ...headers, Origin: "https://release.test" },
};
assert.equal((await get("/api/checkout/options", wrongOrigin)).status, 403);
console.log("A request from a different port was rejected.");
