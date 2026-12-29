import { terms } from "./catalog.ts";
import { runTeam, type Goal, type Report } from "./agents.ts";
import { entries, refresh, type Shelf } from "./watch.ts";
import type { Store } from "./agentMemory.ts";

export const planKey = "sourcetrail-7:autopilot";
export const intervals = [30, 180, 1440];
export type Options = {
  query: string;
  minutes: number;
  remember: boolean;
  explore: boolean;
  live: boolean;
  boards: boolean;
  model: boolean;
};
export type Summary = {
  at: number;
  ids: string[];
  held: number;
  added: number;
  removed: number;
  newWarnings: number;
  failed: number;
};
export type Plan = Options & {
  paused: boolean;
  due: number;
  history: Summary[];
  warnings: string[];
  retry: boolean;
};
export function makePlan(options: Options, now: number): Plan {
  const { query, minutes, remember, explore, live, boards, model } = options;
  if (
    typeof query !== "string" ||
    !query.trim() ||
    query.length > 320 ||
    !terms(query).length ||
    !intervals.includes(minutes) ||
    ![remember, explore, live, boards, model].every(
      (x) => typeof x === "boolean",
    )
  )
    throw Error(
      "Use a subject, employer or location and a supported interval.",
    );
  return {
    query: query.trim(),
    minutes,
    remember,
    explore: remember && explore,
    live,
    boards,
    model,
    paused: false,
    due: now,
    history: [],
    warnings: [],
    retry: false,
  };
}
const validTime = (n: number) =>
  Number.isSafeInteger(n) && n >= 0 && n < 8.64e15;
const ids = (v: unknown, max: number) =>
  Array.isArray(v) &&
  v.length <= max &&
  v.every((x) => typeof x === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(x));
export function readPlan(store: Store | undefined): Plan | undefined {
  try {
    const raw = store?.getItem(planKey);
    if (!raw || raw.length > 14000) return;
    const v = JSON.parse(raw) as Plan;
    const p = makePlan(v, v.due);
    if (
      !validTime(v.due) ||
      typeof v.paused !== "boolean" ||
      typeof v.retry !== "boolean" ||
      !ids(v.warnings, 19) ||
      !Array.isArray(v.history) ||
      v.history.length > 6 ||
      !v.history.every(
        (s) =>
          validTime(s.at) &&
          ids(s.ids, 3) &&
          [s.held, s.added, s.removed, s.newWarnings, s.failed].every(
            (x) => Number.isInteger(x) && x >= 0 && x <= 19,
          ),
      )
    )
      return;
    return {
      ...p,
      paused: v.paused,
      retry: v.retry,
      warnings: v.warnings,
      history: v.history,
    };
  } catch {
    return;
  }
}
export function storePlan(store: Store | undefined, p?: Plan) {
  if (!store) return false;
  try {
    if (p) store.setItem(planKey, JSON.stringify(p));
    else store.removeItem(planKey);
    return true;
  } catch {
    return false;
  }
}
export function isDue(p: Plan | undefined, now: number): boolean {
  return !!p && !p.paused && p.due <= now;
}
export function recorded(
  p: Plan,
  report: Report,
  now: number,
  failed = 0,
): Plan {
  const ids = report.picks.map((x) => x.row.id),
    before = p.history[0]?.ids || [],
    warnings = report.held.map((x) => x.row.id);
  const summary = {
    at: now,
    ids,
    held: warnings.length,
    added: ids.filter((id) => !before.includes(id)).length,
    removed: before.filter((id) => !ids.includes(id)).length,
    newWarnings: warnings.filter((id) => !p.warnings.includes(id)).length,
    failed,
  };
  return {
    ...p,
    warnings,
    retry: false,
    due: now + p.minutes * 60000,
    history: [summary, ...p.history].slice(0, 6),
  };
}
export function deferred(p: Plan, now: number): Plan {
  // Keep the previous result and retry once the device has had time to recover.
  return { ...p, retry: true, due: now + 15 * 60000 };
}
export type Cycle = Pick<
  Goal,
  "signal" | "today" | "memory" | "probe" | "planner" | "onMessage"
> & { shelf: Shelf; now?: () => number };
export async function review(p: Plan, c: Cycle) {
  const signal = c.signal ?? new AbortController().signal;
  signal.throwIfAborted();
  if (p.paused) throw Error("Paused");
  const probe = c.probe;
  let boards = c.shelf.boards,
    failed: string[] = [],
    changes: Shelf["events"] = [];
  if (p.boards && probe) {
    // Only the known public boards. No saved guides, profile or query go to the refresh service.
    const update = await refresh({ ...c.shelf, marks: {} }, (path) => {
      signal.throwIfAborted();
      return probe(path, signal);
    });
    signal.throwIfAborted();
    if (update.failed.length === update.total)
      throw Error("All boards unavailable");
    ({ boards, failed, changes } = update);
  }
  const report = await runTeam({
    query: p.query,
    rows: entries({ ...c.shelf, boards }),
    profile: c.shelf.profile,
    today: c.today,
    remember: p.remember,
    memory: c.memory,
    explore: p.explore,
    probe: p.live ? probe : undefined,
    planner: p.model ? c.planner : undefined,
    signal,
    onMessage: c.onMessage,
  });
  return {
    plan: recorded(p, report, (c.now ?? Date.now)(), failed.length),
    report,
    boards,
    changes,
    failed,
  };
}
