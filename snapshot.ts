// Run manually to review a replacement for the bundled public job index.
import { readFileSync, writeFileSync } from "node:fs";
import { sources, getFeed, normalize } from "./catalog.ts";
const data = [];
for (const b of Object.keys(sources)) {
  const records = process.argv[2]
    ? normalize(
        b,
        JSON.parse(readFileSync(process.argv[2] + "/" + b + ".json", "utf8")),
      )
    : await getFeed(b);
  console.log(b, records.length);
  data.push(...records);
}
writeFileSync("listings.json", JSON.stringify(data, null, 1) + "\n");
