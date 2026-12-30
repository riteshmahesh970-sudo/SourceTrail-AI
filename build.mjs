import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const read = (path) => readFileSync(path, "utf8");
const data = (path) => readFileSync(path).toString("base64");
const embed = (path) =>
  JSON.stringify(read("node_modules/pdfjs-dist/build/" + path + ".min.mjs"));
const out = await build({
  entryPoints: ["main.tsx"],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  target: "es2022",
  jsx: "automatic",
  define: {
    "process.env.NODE_ENV": '"production"',
    ST_WASM: JSON.stringify(
      gzipSync(
        readFileSync(
          "node_modules/@wllama/wllama/esm/single-thread/wllama.wasm",
        ),
      ).toString("base64"),
    ),
    PDF_SCRIPT: embed("pdf"),
    PDF_ENGINE: embed("pdf.worker"),
  },
  legalComments: "inline",
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const css = (
  read("style.css") +
  "\n" +
  read("daily.css") +
  "\n" +
  read("v8.css") +
  "\n" +
  read("setup.css") +
  "\n" +
  read("personal.css")
)
  .replace(
    "__INTER__",
    data(
      "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
    ),
  )
  .replace(
    "__MANROPE__",
    data(
      "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
    ),
  )
  .replace("__SKY__", data("skyline.webp"));
const components = [
  "@wllama/wllama",
  "@huggingface/jinja",
  "@noble/hashes",
  "fflate",
  "react",
  "react-dom",
  "scheduler",
  "three",
  "lucide-react",
  "pdfjs-dist",
  "@fontsource-variable/inter",
  "@fontsource-variable/manrope",
];
const notices = components
  .map(
    (n) =>
      n +
      "\n" +
      read(
        "node_modules/" +
          n +
          (n === "@wllama/wllama" ? "/LICENCE" : "/LICENSE"),
      ),
  )
  .join("\n\n")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;");
const icon =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23081217'/%3E%3Cpath d='M5 32L20 5l15 27h-8L20 18l-7 14Z' fill='%23ffbf78'/%3E%3C/svg%3E";
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="st-runtime" content="__ST_RUNTIME__"><meta name="st-token" content="__ST_TOKEN__"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#081217"><meta name="referrer" content="no-referrer"><title>SourceTrail V9 · Personal assistant</title><link rel="icon" href="' +
  icon +
  '"><style>' +
  css +
  '</style></head><body><noscript>Open in a current browser with JavaScript enabled.</noscript><div id="root"></div><template id="third-party-licenses">' +
  notices +
  "</template><script>" +
  js +
  "</script></body></html>";
const render = (mode) =>
  html.replace("__ST_RUNTIME__", mode).replace("__ST_TOKEN__", "");
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html);
writeFileSync("dist/android.html", render("android"));
writeFileSync("dist/SourceTrail-V9.html", render("offline"));
await build({
  entryPoints: ["worker.ts"],
  bundle: true,
  format: "esm",
  outfile: "dist/worker.js",
  minify: true,
  target: "es2022",
  define: { SITE_HTML: JSON.stringify(render("web")) },
});
console.log(
  "Phone HTML",
  Buffer.byteLength(html),
  "bytes. Worker gzip",
  gzipSync(read("dist/worker.js")).length,
  "bytes.",
);
await build({
  entryPoints: ["watch-goal.ts"],
  platform: "node",
  target: "node24",
  bundle: true,
  format: "cjs",
  outfile: "dist/autopilot.cjs",
});
await build({
  stdin: {
    contents: 'import {run} from "./checkoutRunner.ts"; void run();',
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  outfile: "dist/checkout.cjs",
});
