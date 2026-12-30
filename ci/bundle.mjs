import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import {
  buildProject,
  planProject,
  packageProject,
  demoPrompts,
} from "../studio.ts";

// Build the signed download only after the APK embeds the tested Android UI.
const name = "SourceTrail-V9.apk";
const binary = readFileSync("dist/" + name);
const manifest = {
  name,
  size: binary.length,
  sha256: createHash("sha256").update(binary).digest("hex"),
};
mkdirSync("dist/release", { recursive: true });
const project = buildProject(planProject(demoPrompts[1]));
writeFileSync("dist/example.zip", packageProject(project.files));
await build({
  entryPoints: ["ci/worker.mjs"],
  bundle: true,
  format: "esm",
  minify: true,
  target: "es2022",
  outfile: "dist/release/worker.js",
  define: {
    DOWNLOAD: JSON.stringify(binary.toString("base64")),
    MANIFEST: JSON.stringify(manifest),
  },
});
console.log(
  "Private release worker gzip bytes",
  gzipSync(readFileSync("dist/release/worker.js")).length,
);
