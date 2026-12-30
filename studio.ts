import { zipSync, strToU8 } from "fflate";
import { client, css, server, tests, validation } from "./kit.ts";

const specs = {
  bookings: [
    "Bookings",
    "Reserve a time and manage requests in one place.",
    "Name,Service,Date,Email",
    "Requested,Confirmed,Complete",
    "Add booking",
  ],
  inventory: [
    "Inventory",
    "Track what is on the shelf and plan the next restock.",
    "Product,Quantity,Price,Supplier",
    "Available,Low stock,Ordered",
    "Add product",
  ],
  leads: [
    "Enquiries",
    "Show your work, then collect and follow up on enquiries.",
    "Name,Email,Project,Message",
    "New,Contacted,Won",
    "Save enquiry",
  ],
  orders: [
    "Orders",
    "Take orders and follow each one through delivery.",
    "Customer,Item,Quantity,Amount",
    "Received,Preparing,Delivered",
    "Add order",
  ],
  events: [
    "Guests",
    "Welcome guests and track attendance for the big day.",
    "Name,Email,Guests",
    "Invited,Attending,Checked in",
    "Add guest",
  ],
  expenses: [
    "Expenses",
    "See spending and review expenses by category.",
    "Item,Amount,Category,Date",
    "Planned,Paid,Reimbursed",
    "Add expense",
  ],
  tracker: [
    "Tasks",
    "Capture ideas, set deadlines and see the work getting done.",
    "Title,Owner,Date",
    "To do,In progress,Done",
    "Add task",
  ],
} as const;
export type Pattern = keyof typeof specs;
export const patterns = Object.keys(specs) as Pattern[];
export const colors = {
  forest: "#115444",
  ocean: "#174c78",
  plum: "#673665",
  sunset: "#963f24",
  night: "#202640",
};
export type Hue = keyof typeof colors;
export type Brief = {
  name: string;
  kind: Pattern;
  hue: Hue;
  columns: string;
  steps: string;
  intro: string;
};
export type Schema = {
  key: string;
  name: string;
  title: string;
  action: string;
  states: string[];
  intro: string;
  color: string;
  fields: { key: string; label: string; type: string }[];
};
export type Files = Record<string, string>;
export type Project = {
  schema: Schema;
  files: Files;
  log: { role: string; gives: string; to: string }[];
  checks: string[];
};
const nameCase = (s: string) =>
  s.trim().replace(/\b[a-z]/g, (c) => c.toUpperCase());
export function brief(kind: Pattern, name: string, hue: Hue = "forest"): Brief {
  const [, intro, columns, steps] = specs[kind];
  return { name, kind, hue, columns, steps, intro };
}
export const demoPrompts = [
  "Build a teal appointment app called Willow Clinic",
  "Create a blue inventory manager called North Supply",
  "Build a plum portfolio website called Amara Studio",
  "Make an orange order tracker called Sunrise Bakery",
  "Create an event RSVP website called Summit Night",
  "Make a monthly expense tracker called Pocketbook",
];
export function planProject(raw: string, previous?: Brief): Brief {
  const text = raw.trim();
  if (!text || text.length > 600)
    throw Error("Describe your project in 1–600 characters.");
  const signals: [RegExp, Pattern][] = [
    [
      /appointment|salon|clinic|booking|reservation|schedule|barber/i,
      "bookings",
    ],
    [/inventory|stock|warehouse/i, "inventory"],
    [/portfolio|contact form|leads|enquir|agency|landing page/i, "leads"],
    [/rsvp|event|guest/i, "events"],
    [/expense|spend|budget/i, "expenses"],
    [/order|bakery|café|restaurant|shop|store/i, "orders"],
    [/tasks?|to-?do|project|kanban/i, "tracker"],
  ];
  const kind =
    signals.find(([r]) => r.test(text))?.[1] || previous?.kind || "tracker";
  const palette: [RegExp, Hue][] = [
    [/blue|ocean/i, "ocean"],
    [/orange|red|sunset/i, "sunset"],
    [/plum|purple|violet/i, "plum"],
    [/dark|midnight|night theme/i, "night"],
    [/green|teal|forest/i, "forest"],
  ];
  const hue =
    palette.find(([r]) => r.test(text))?.[1] || previous?.hue || "forest";
  const title = text.match(
    /(?:named|called|rename to|name it)\s+["“]?([^,;."”\n]{1,56}?)(?=\s+(?:with|using|and add)\b|[,;."”\n]|$)/i,
  )?.[1];
  const b =
    previous && kind === previous.kind
      ? { ...previous, hue }
      : brief(kind, previous?.name || specs[kind][0] + " desk", hue);
  if (title) b.name = nameCase(title);
  const fields = text.match(/(?:with fields?|fields?:)\s+([^.;\n]+)/i)?.[1];
  if (fields) b.columns = fields.replace(/\s+and\s+/gi, ", ");
  const extra = text.match(
    /\badd (?:an? )?([a-z ]{1,28}?) (?:column|field)\b/i,
  )?.[1];
  if (extra) b.columns += ", " + nameCase(extra);
  const drop = text.match(
    /\bremove (?:the )?([a-z ]{1,28}?) (?:column|field)\b/i,
  )?.[1];
  if (drop)
    b.columns = b.columns
      .split(",")
      .filter((s) => s.trim().toLowerCase() !== drop.toLowerCase())
      .join(",");
  return b;
}
function pieces(raw: string, min: number, max: number) {
  const a = raw.split(",").map((s) => s.trim());
  if (
    a.length < min ||
    a.length > max ||
    a.some((s) => !s || s.length > 30 || /[\x00-\x1f]/.test(s)) ||
    new Set(a.map((s) => s.toLowerCase())).size !== a.length
  )
    throw Error(
      "Use " +
        min +
        "–" +
        max +
        " distinct comma-separated labels, each up to 30 characters.",
    );
  return a;
}
function fieldType(s: string) {
  if (/\b(email|e-mail)\b/i.test(s)) return "email";
  if (/\b(date|birthday|deadline)\b/i.test(s)) return "date";
  if (/\b(amount|quantity|price|qty|count|guests|cost|total|stock)\b/i.test(s))
    return "number";
  return "text";
}
export function design(b: Brief): Schema {
  if (
    !Object.hasOwn(specs, b.kind) ||
    !Object.hasOwn(colors, b.hue) ||
    !b.name.trim() ||
    b.name.length > 60 ||
    !b.intro.trim() ||
    b.intro.length > 190
  )
    throw Error("Check the name, description, type and color.");
  const fields = pieces(b.columns, 1, 8).map((label, i) => ({
      key: "f" + i,
      label,
      type: fieldType(label),
    })),
    states = pieces(b.steps, 2, 6);
  const key = encodeURIComponent(
    JSON.stringify([b.name, b.kind, fields, states]),
  );
  return {
    key,
    name: b.name.trim(),
    title: specs[b.kind][0],
    action: specs[b.kind][4],
    intro: b.intro,
    color: colors[b.hue],
    fields,
    states,
  };
}
const escape = (t: string) =>
  t
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function frontend(s: Schema) {
  const js = JSON.stringify(s).replaceAll("<", "\\u003c");
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">',
    "<title>" +
      escape(s.name) +
      "</title><style>:root{--ink:" +
      s.color +
      "}" +
      css +
      "</style></head><body>",
    "<header><div><b>" +
      escape(s.title) +
      '</b><span id="mode"></span></div><h1>' +
      escape(s.name) +
      "</h1><p>" +
      escape(s.intro) +
      '</p><a href="#record">' +
      escape(s.action) +
      " ↓</a></header>",
    '<main><form id="record"><h2>' +
      escape(s.action) +
      '</h2><div id="fields"></div><label>Status<select id="status" name="status"></select></label><button id="save">' +
      escape(s.action) +
      '</button><button id="cancel" type="button">Clear</button><p id="info" role="status"></p></form>',
    "<section><h2>" +
      escape(s.title) +
      ' <span id="count"></span></h2><div class="tools"><input id="search" aria-label="Search" type="search" placeholder="Search records"><select id="filter" aria-label="Filter by status"><option value="">All stages</option></select></div><div id="items"></div></section></main>',
    '<script>"use strict";const schema=' + js + ";",
    validation.replace("export function", "function"),
    client,
    "</scr" + "ipt></body></html>",
  ].join("\n");
}
export function verifyFiles(f: Files) {
  const checks: string[] = [];
  for (const key of [
    "index.html",
    "schema.sql",
    "validation.mjs",
    "schema.json",
    "server.mjs",
    "app.test.mjs",
  ])
    if (!f[key]?.trim()) throw Error("Missing " + key);
  const schema = JSON.parse(f["schema.json"]);
  if (
    !Array.isArray(schema.fields) ||
    !schema.fields.length ||
    !f["index.html"].includes(
      "const schema=" + JSON.stringify(schema).replaceAll("<", "\\u003c") + ";",
    )
  )
    throw Error("Frontend and schema differ. Regenerate from the brief.");
  checks.push("Shared fields");
  if (
    !f["schema.sql"].includes("entries") ||
    !f["server.mjs"].includes("schema.sql")
  )
    throw Error("Database contract missing.");
  checks.push("SQLite schema");
  for (const token of ["api/records", "POST", "PUT", "DELETE", "GET", "x-app"])
    for (const name of ["server.mjs", "index.html"])
      if (!f[name].toLowerCase().includes(token.toLowerCase()))
        throw Error("Check " + token + " in " + name);
  checks.push("API paths");
  if (!f["app.test.mjs"].includes("serve("))
    throw Error("Check the test harness.");
  checks.push("Test harness");
  return checks;
}
export function buildProject(b: Brief): Project {
  const log: Project["log"] = [];
  const pass = (role: string, gives: string, to: string) =>
    log.push({ role, gives, to });
  const schema = design(b);
  pass("Planner", schema.name + " · " + schema.title, "Database");
  const files: Files = {
    "schema.json": JSON.stringify(schema, null, 2),
    "schema.sql":
      "CREATE TABLE IF NOT EXISTS entries (id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL CHECK (json_valid(payload)));\n",
  };
  pass(
    "Database",
    schema.fields.length + " fields and " + schema.states.length + " stages",
    "Backend",
  );
  files["validation.mjs"] = validation;
  files["server.mjs"] = server;
  pass("Backend", "Local CRUD API with SQLite persistence", "Frontend");
  files["index.html"] = frontend(schema);
  pass("Frontend", "Responsive form, search, filters and editor", "Coding");
  files["package.json"] = JSON.stringify(
    {
      name: "studio-app",
      private: true,
      type: "module",
      scripts: { start: "node server.mjs", test: "node --test app.test.mjs" },
      engines: { node: ">=24" },
    },
    null,
    2,
  );
  files["app.test.mjs"] = tests;
  files[".gitignore"] = "*.sqlite*\n";
  files["README.md"] =
    "# " +
    schema.name.replace(/[^\p{L}\p{N} .-]/gu, "") +
    "\n\nOpen index.html directly for a single-browser demo. For the full app use Node.js 24, run npm test then npm start in this folder and open http://127.0.0.1:8787/. There are no npm packages to install. The web server uses workspace.sqlite. A standalone HTML file uses separate browser storage. Clear local data by removing the database while stopped or clearing the browser's site data.\n\nThis is a local single-user project. Everyone able to access the local endpoint can edit every record. Keep the server on loopback. Use synthetic data. Before real public use add authentication, authorization, backups, privacy reviews and deployment controls. Review code changes before running them. Changing a schema requires a fresh database or your own migration.\n";
  pass("Coding", "Project files and executable integration test", "QA");
  const checks = verifyFiles(files);
  pass(
    "QA",
    checks.length +
      " static checks passed. Run npm test in the ZIP to exercise the server.",
    "You",
  );
  return { schema, files, checks, log };
}
export function packageProject(f: Files) {
  verifyFiles(f);
  const files: Record<string, Uint8Array> = {};
  for (const [k, v] of Object.entries(f)) {
    if (
      !/^[A-Za-z0-9_.-]{1,48}$/.test(k) ||
      [".", "..", "__proto__"].includes(k) ||
      v.length > 180000
    )
      throw Error("Invalid file name or size.");
    files["my-app/" + k] = strToU8(v);
  }
  return zipSync(files);
}
