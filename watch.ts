import {
  type Entry,
  fingerprint,
  guides,
  sources,
  cleanURL,
} from "./catalog.ts";
import { type Profile } from "./matching.ts";
import snapshot from "./listings.json";
export type Mark = { row: Entry; stage: string; due: string; done: string[] };
export type Alert = {
  kind: string;
  what: string;
  time: string;
  id: string;
  details?: string;
};
export type RecordSet = { checked: string; rows: Entry[] };
export type Shelf = {
  marks: Record<string, Mark>;
  profile: Profile;
  boards: Record<string, RecordSet>;
  hashes: Record<string, string>;
  events: Alert[];
  failed: string[];
  watch: boolean;
  notify: boolean;
  searches: string[];
};
export const blank = (): Shelf => ({
  marks: {},
  profile: {},
  boards: {},
  hashes: {},
  events: [],
  failed: [],
  watch: false,
  notify: false,
  searches: [],
});
export const base = (b: string) => snapshot.filter((x) => x.board === b);
export function entries(s: Shelf): Entry[] {
  const data = Object.keys(sources).map((b) => [
    ...(s.boards[b]?.rows || base(b)),
  ]);
  // Interleave companies so that a single board cannot dominate the first screen.
  const result: Entry[] = guides.slice();
  for (let i = 0; i < Math.max(...data.map((r) => r.length)); i++)
    for (const rows of data) if (rows[i]) result.push(rows[i]);
  return result;
}
export function diff(board: string, before: Entry[], set: RecordSet): Alert[] {
  const { checked: time, rows } = set,
    ids = new Set();
  if (
    !Object.hasOwn(sources, board) ||
    !Array.isArray(rows) ||
    rows.length > 5000 ||
    !Number.isFinite(Date.parse(time))
  )
    throw Error("Malformed snapshot");
  for (const r of rows) {
    if (
      r.board !== board ||
      !r.id.startsWith(board + "-") ||
      ids.has(r.id) ||
      typeof r.title !== "string" ||
      !r.title ||
      typeof r.place !== "string" ||
      !r.place ||
      !r.updated ||
      !Number.isFinite(Date.parse(r.updated)) ||
      r.org !== sources[board][0] ||
      !Array.isArray(r.steps)
    )
      throw Error("Malformed entry");
    cleanURL(r.url, sources[board][1], board);
    ids.add(r.id);
  }
  const old = new Map(before.map((r) => [r.id, r]));
  const changes: Alert[] = [];
  for (const r of rows) {
    const p = old.get(r.id);
    if (!p || fingerprint(p) !== fingerprint(r))
      changes.push({
        time,
        id: r.id,
        kind: p ? "updated" : "new",
        what: r.org + " · " + r.title,
        details: p
          ? [
              p.title !== r.title ? p.title : "",
              p.place !== r.place ? p.place + " → " + r.place : "",
              p.updated?.slice(0, 10),
            ]
              .filter(Boolean)
              .join(" · ")
          : r.place,
      });
  }
  for (const p of before)
    if (!ids.has(p.id))
      changes.push({
        time,
        id: p.id,
        kind: "absent",
        what: p.org + " · " + p.title,
      });
  return changes;
}
export async function refresh(
  s: Shelf,
  request: (path: string) => Promise<any>,
  keys = Object.keys(sources),
) {
  const changes: Alert[] = [],
    failed: string[] = [],
    boards = { ...s.boards },
    hashes = { ...s.hashes };
  const ids = Object.keys(s.marks).filter((id) =>
    guides.some((g) => g.id === id),
  );
  const jobs = [...keys, ...ids];
  let next = 0;
  async function runner() {
    while (next < jobs.length) {
      const b = jobs[next++];
      try {
        if (Object.hasOwn(sources, b)) {
          const result: RecordSet = await request("/api/feed?board=" + b);
          if (
            s.boards[b] &&
            Date.parse(result.checked) < Date.parse(s.boards[b].checked)
          )
            throw Error("Stale source");
          changes.push(...diff(b, s.boards[b]?.rows || base(b), result));
          boards[b] = result;
        } else {
          const result = await request("/api/guide?id=" + b);
          if (
            !Number.isFinite(Date.parse(result.checked)) ||
            !/^[0-9a-f]{64}(-[0-9a-f]{64})?$/.test(result.hash)
          )
            throw Error("Bad fingerprint");
          if (hashes[b] && hashes[b] !== result.hash)
            changes.push({
              time: result.checked,
              id: b,
              kind: "guide",
              what: s.marks[b].row.title,
            });
          hashes[b] = result.hash;
        }
      } catch {
        failed.push(b);
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, runner));
  return { boards, hashes, failed, changes, total: jobs.length };
}
