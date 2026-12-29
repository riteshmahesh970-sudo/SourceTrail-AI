import { terms, cleanURL, guides, sources, type Entry } from "./catalog.ts";
import { analyze } from "./review.ts";
import { diff, type RecordSet } from "./watch.ts";
import type { Notebook } from "./agentMemory.ts";

// Sparse TF-IDF cosine similarity. Fit against the actual local snapshot for each goal.
function words(row: Entry) {
  return terms(
    [
      row.title,
      row.org,
      row.tags,
      row.kind,
      row.place,
      row.summary,
      row.pay || "",
      row.evidence,
      row.second || "",
    ].join(" "),
  );
}
export function fit(rows: Entry[]) {
  const corpus = new Map(rows.map((r) => [r.id, words(r)]));
  const counts = new Map<string, number>();
  for (const terms of corpus.values())
    for (const t of terms) counts.set(t, (counts.get(t) || 0) + 1);
  function vector(keys: string[]) {
    const weights = keys.map(
      (t) => Math.log((corpus.size + 1) / (1 + (counts.get(t) || 0))) + 1,
    );
    const norm = Math.sqrt(weights.reduce((sum, v) => sum + v * v, 0)) || 1;
    return new Map(keys.map((k, i) => [k, weights[i] / norm]));
  }
  const docs = new Map([...corpus].map(([id, t]) => [id, vector(t)]));
  function cosine(id: string, q: Map<string, number>) {
    const doc = docs.get(id);
    let result = 0;
    for (const [t, v] of q) result += v * (doc?.get(t) || 0);
    return result;
  }
  return {
    search(query: string) {
      const q = vector(terms(query));
      if (!q.size) return [];
      // Never silently drop a required term to fill a shortlist.
      return rows
        .filter((r) => [...q.keys()].every((t) => docs.get(r.id)?.has(t)))
        .map((r) => ({ r, score: cosine(r.id, q) }))
        .sort((a, b) => b.score - a.score)
        .map((x) => x.r);
    },
    preferences(book: Notebook) {
      const examples = book.all().filter(([id]) => docs.has(id));
      const centroid = (label: string) => {
        const subset = examples.filter(([, v]) => v === label),
          center = new Map<string, number>();
        for (const [id] of subset)
          for (const [key, v] of docs.get(id)!)
            center.set(key, (center.get(key) || 0) + v / subset.length);
        return center;
      };
      const positive = centroid("helpful"),
        negative = centroid("dismissed");
      return (id: string) => cosine(id, positive) - cosine(id, negative);
    },
  };
}
export type Model = ReturnType<typeof fit>;
export function trusted(r: Entry) {
  try {
    if (!r.evidence?.trim()) return false;
    if (!r.board) {
      const source = guides.find((x) => x.id === r.id);
      return (
        !!source &&
        source.url === r.url &&
        source.other === r.other &&
        source.evidence === r.evidence &&
        source.second === r.second
      );
    }
    return (
      Object.hasOwn(sources, r.board) &&
      r.id.startsWith(r.board + "-") &&
      /^\d{1,16}$/.test(r.id.slice(r.board.length + 1)) &&
      r.org === sources[r.board][0] &&
      !r.other &&
      cleanURL(r.url, sources[r.board][1], r.board) === r.url &&
      !!r.updated &&
      Number.isFinite(Date.parse(r.updated)) &&
      r.evidence === r.title + " · " + r.place
    );
  } catch {
    return false;
  }
}
export type SourceState =
  | "snapshot"
  | "previous"
  | "compared"
  | "baseline"
  | "changed"
  | "missing"
  | "unavailable";
export type Probe = (path: string, signal: AbortSignal) => Promise<unknown>;
// Offline checks can flag an earlier change but can never confirm a live match.
export function indexCheck(r: Entry, book: Notebook): SourceState {
  const prior = book.get(r.id);
  if (!prior) book.put(r.id, r.board ? r.updated! : "indexed");
  if (
    prior &&
    (prior === "missing" ||
      prior.startsWith("changed:") ||
      (r.board && prior !== r.updated))
  )
    return "previous";
  return "snapshot";
}
export function sourceTool(probe: Probe | undefined, signal: AbortSignal) {
  const seen = new Map<string, Promise<unknown>>();
  const pathFor = (row: Entry) =>
    row.board ? "/api/feed?board=" + row.board : "/api/guide?id=" + row.id;
  return {
    count: () => seen.size,
    canRead: (row: Entry) =>
      !!probe && trusted(row) && (seen.has(pathFor(row)) || seen.size < 3),
    async read(r: Entry, book: Notebook): Promise<SourceState> {
      if (!probe || !this.canRead(r)) return "snapshot";
      const path = pathFor(r);
      try {
        if (!seen.has(path))
          seen.set(
            path,
            Promise.resolve().then(() => probe(path, signal)),
          );
        const data = (await seen.get(path)) as RecordSet & { hash?: string };
        if (!Number.isFinite(Date.parse(data.checked)))
          throw Error("Invalid timestamp");
        if (r.board) {
          diff(r.board, [], data);
          const match = data.rows.find((x) => x.id === r.id);
          if (!match) {
            book.put(r.id, "missing");
            return "missing";
          }
          const changed =
            match.url !== r.url ||
            match.place !== r.place ||
            match.title !== r.title ||
            match.updated !== r.updated;
          book.put(r.id, (changed ? "changed:" : "") + match.updated!);
          return changed ? "changed" : "compared";
        }
        if (!data.hash || !/^[a-f0-9]{64}(-[a-f0-9]{64})?$/.test(data.hash))
          throw Error("Invalid page fingerprint");
        const old = book.get(r.id)?.replace(/^changed:/, "");
        if (!old || old === "indexed") {
          book.put(r.id, data.hash);
          return "baseline";
        }
        // Preserve the first live baseline, including when subsequent reviews are offline.
        if (old === data.hash) {
          book.put(r.id, old);
          return "compared";
        }
        book.put(r.id, "changed:" + old);
        return "changed";
      } catch {
        signal.throwIfAborted();
        return "unavailable";
      }
    },
  };
}
export function cautions(r: Entry) {
  const text = [r.evidence, r.second, r.summary].filter(Boolean).join("\n");
  const found = analyze([{ name: r.id, body: text }]);
  return found.risks.map((x) => x.code);
}
