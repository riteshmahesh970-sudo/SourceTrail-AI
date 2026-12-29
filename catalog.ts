import boards from "./boards.json";
import programs from "./programs.json";
export type Entry = {
  id: string;
  title: string;
  org: string;
  kind: string;
  place: string;
  url: string;
  tags: string;
  summary: string;
  steps: string[];
  evidence: string;
  board?: string;
  updated?: string;
  period?: string;
  pay?: string;
  checks?: string[];
  issue?: string;
  timeline?: string[][];
  other?: string;
  second?: string;
};
export const guides: Entry[] = programs;
export const sources = boards as Record<string, string[]>;
export const collected = "2026-12-29";
export const role =
  /\b(interns?|internships?|trainee|apprentice|graduate|university|entry level|new grad|early talent|co-op|new college grad)\b/i;
export function cleanURL(url: string, host: string, board: string) {
  const u = new URL(url);
  if (
    u.protocol !== "https:" ||
    u.host !== host ||
    u.username ||
    u.password ||
    (host.endsWith("greenhouse.io") &&
      !u.pathname.startsWith("/" + board + "/jobs/"))
  )
    throw Error("Untrusted job URL");
  return u.href;
}
export function normalize(board: string, body: any): Entry[] {
  if (!Object.hasOwn(sources, board)) throw Error("Unknown source");
  const [org, host] = sources[board],
    all = body?.jobs;
  if (
    !Array.isArray(all) ||
    !all.length ||
    all.length !== body.meta?.total ||
    all.length > 5000
  )
    throw Error("Incomplete board");
  const seen = new Set<number>(),
    out: Entry[] = [];
  for (const row of all) {
    if (
      typeof row?.title !== "string" ||
      !row.title.trim() ||
      !Number.isSafeInteger(row.id) ||
      seen.has(row.id)
    )
      throw Error("Unexpected listing");
    seen.add(row.id);
    if (
      !role.test(row.title) ||
      /recruiter|intern program manager/i.test(row.title)
    )
      continue;
    const title = row.title.trim().slice(0, 200),
      id = board + "-" + row.id;
    const url = cleanURL(row.absolute_url, host, board);
    const loc = row.metadata?.find(
      (x: any) => x?.name === "Job Posting Location",
    )?.value;
    const place = String(
      [row.location?.name, ...(Array.isArray(loc) ? loc : [])]
        .filter(Boolean)
        .join(" · ") || "Check location",
    ).slice(0, 240);
    if (
      typeof row.updated_at !== "string" ||
      !/(?:Z|[+-]\d\d:\d\d)$/.test(row.updated_at) ||
      !Number.isFinite(Date.parse(row.updated_at))
    )
      throw Error("Missing update time");
    const updated = new Date(row.updated_at).toISOString();
    out.push({
      id,
      title,
      url,
      org,
      board,
      place,
      updated,
      kind: /\bintern/i.test(title) ? "Internship" : "Early career",
      tags: "",
      evidence: title + " · " + place,
      summary: "",
      steps: [],
    });
  }
  return out;
}
export async function getFeed(board: string, fetcher = fetch) {
  if (!Object.hasOwn(sources, board)) throw Error("Unknown board");
  const resp = await fetcher(
    "https://boards-api.greenhouse.io/v1/boards/" + board + "/jobs",
    { redirect: "error", signal: AbortSignal.timeout(14000) },
  );
  if (!resp.ok || !resp.body) throw Error("Source unavailable");
  const reader = resp.body.getReader(),
    decoder = new TextDecoder();
  let raw = "",
    size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 4200000) {
      await reader.cancel();
      throw Error("Source too large");
    }
    raw += decoder.decode(value, { stream: true });
  }
  return normalize(board, JSON.parse(raw + decoder.decode()));
}
const replace: Record<string, string> = {
  interns: "internship",
  intern: "internship",
  internships: "internship",
  scholarships: "scholarship",
  scholar: "scholarship",
  stipend: "paid",
  bengaluru: "bangalore",
  developer: "software",
  programming: "software",
  coding: "software",
  इंटर्नशिप: "internship",
  छात्रवृत्ति: "scholarship",
  इंटर्नशिप्स: "internship",
  भारत: "india",
  रिमोट: "remote",
  ಇಂಟರ್ನ್‌ಶಿಪ್: "internship",
  ಇಂಟರ್ನ್ಶಿಪ್: "internship",
  ವಿದ್ಯಾರ್ಥಿವೇತನ: "scholarship",
  ಬೆಂಗಳೂರು: "bangalore",
  ಭಾರತ: "india",
};
export function terms(s: string) {
  return [
    ...new Set(
      (
        s
          .normalize("NFKC")
          .toLowerCase()
          .replace(
            /machine learning|artificial intelligence|genai|\bml\b/g,
            " ai ",
          )
          .match(/[\p{L}\p{M}\p{N}\u200c+#]+/gu) || []
      )
        .map((x) => (Object.hasOwn(replace, x) ? replace[x] : x))
        .filter(
          (x) =>
            x.length > 1 &&
            !/^(show|me|open|for|find|in|the|or|to|jobs?|student[s]?|roles?|with|and|work|looking|opportunities|from|any|please|near|offer|am|my|an|can|you|there|what|is|are|about|year|second|first|of)$/.test(
              x,
            ),
        ),
    ),
  ];
}
export function rank(rows: Entry[], q: string) {
  const words = terms(q);
  if (!words.length) return q.trim() ? [] : rows.slice();
  return rows
    .map((r) => {
      const name = terms(r.title + " " + r.org),
        facts = terms(
          [r.kind, r.place, r.tags, r.pay || "", r.summary].join(" "),
        );
      const hit = words.filter((w) => name.includes(w) || facts.includes(w));
      // A generic category match must not be enough when the user names a subject.
      const score = hit.reduce((s, w) => s + (name.includes(w) ? 4 : 2), 0);
      return { r, score: hit.length === words.length ? score : 0 };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r);
}
export function fingerprint(e: Entry) {
  return JSON.stringify([
    e.title,
    e.place,
    e.updated,
    e.url,
    e.pay,
    e.checks,
    e.timeline,
  ]);
}
