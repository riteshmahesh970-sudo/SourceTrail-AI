/** Optional headless runner. Bundle with esbuild so the release only needs Node 24. */
import {
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { setTimeout as wait } from "node:timers/promises";
import { getFeed, sources } from "./catalog.ts";
import { blank, diff, type Shelf } from "./watch.ts";
import {
  makePlan,
  review,
  readPlan,
  storePlan,
  deferred,
} from "./autopilot.ts";
import type { Store } from "./agentMemory.ts";

function saveJSON(file: string, data: unknown) {
  const tmp = file + "." + process.pid + ".tmp";
  writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", {
    mode: 0o600,
    flag: "wx",
  });
  renameSync(tmp, file);
}
async function watchGoal() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      once: { type: "boolean" },
      every: { type: "string", default: "180" },
      refresh: { type: "boolean" },
      remember: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help || positionals.length !== 1) {
    console.log(
      'node dist/autopilot.cjs "AI internships" [--every 30|180|1440] [--refresh] [--remember] [--once]',
    );
    if (!values.help) process.exitCode = 2;
    return;
  }
  let plan = makePlan(
    {
      query: positionals[0],
      minutes: Number(values.every),
      boards: !!values.refresh,
      remember: !!values.remember,
      explore: false,
      live: false,
      model: false,
    },
    Date.now(),
  );
  const dir = join(homedir(), "SourceTrail-V8", "autopilot");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stateFile = join(dir, "schedule.json"),
    reportFile = join(dir, "review.json");
  let shelf: Shelf = blank();
  const data = new Map<string, string>();
  const storage: Store = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
  if (existsSync(stateFile)) {
    const prev = JSON.parse(readFileSync(stateFile, "utf8"));
    for (const [k, v] of Object.entries(prev.data)) {
      if (typeof v === "string" && k.startsWith("sourcetrail-7:"))
        data.set(k, v);
    }
    const old = readPlan(storage);
    if (old?.query === plan.query && old.boards === plan.boards) {
      plan = { ...plan, history: old.history, warnings: old.warnings };
      for (const [key, value] of Object.entries(
        prev.boards as Shelf["boards"],
      )) {
        diff(key, [], value);
        shelf.boards[key] = value;
      }
    } else data.clear();
  }
  const c = new AbortController();
  process.once("SIGINT", () => c.abort());
  process.once("SIGTERM", () => c.abort());
  console.log("Review file", reportFile);
  while (!c.signal.aborted) {
    const stamp = new Date();
    try {
      const outcome = await review(plan, {
        shelf,
        memory: plan.remember ? storage : undefined,
        today: new Date(stamp.getTime() - stamp.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10),
        signal: AbortSignal.any([c.signal, AbortSignal.timeout(90000)]),
        probe: plan.boards
          ? async (path, signal) => {
              const board = path.split("board=")[1];
              if (!Object.hasOwn(sources, board)) throw Error("Unknown board");
              const rows = await getFeed(board, (url, opts) =>
                fetch(url, {
                  ...opts,
                  signal: AbortSignal.any([signal, AbortSignal.timeout(14000)]),
                }),
              );
              return { rows, checked: new Date().toISOString() };
            }
          : undefined,
      });
      c.signal.throwIfAborted();
      plan = outcome.plan;
      shelf = { ...shelf, boards: outcome.boards };
      saveJSON(reportFile, {
        checked: new Date().toISOString(),
        failedBoards: outcome.failed,
        history: plan.history,
        report: outcome.report,
      });
      const s = plan.history[0];
      console.log(
        new Date(s.at).toISOString(),
        s.ids.length,
        "picks,",
        s.added,
        "new,",
        s.removed,
        "removed,",
        s.held,
        "held,",
        s.failed,
        "boards unavailable",
      );
    } catch {
      if (c.signal.aborted) break;
      plan = deferred(plan, Date.now());
      console.error(
        "Review failed. Previous report retained.",
        values.once ? "" : "Retrying in 15 minutes.",
      );
      if (values.once) process.exitCode = 1;
    }
    storePlan(storage, plan);
    saveJSON(stateFile, {
      data: Object.fromEntries(data),
      boards: shelf.boards,
    });
    if (values.once) break;
    await wait(Math.max(1000, plan.due - Date.now()), undefined, {
      signal: c.signal,
    }).catch(() => {
      c.signal.throwIfAborted();
    });
  }
}
watchGoal().catch((e) => {
  if (e?.name === "AbortError") return;
  console.error(
    "Could not run Autopilot. Check the goal, interval and local files. Use --help for options.",
  );
  process.exitCode = 1;
});
