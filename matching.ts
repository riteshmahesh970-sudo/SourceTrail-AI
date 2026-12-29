import { type Entry, terms } from "./catalog.ts";
import { schedule } from "./review.ts";
export type Profile = Partial<
  Record<
    | "degree"
    | "year"
    | "semester"
    | "completed"
    | "grade"
    | "school"
    | "percent"
    | "adult"
    | "citizen"
    | "interests"
    | "city",
    string
  >
>;
export type Decision = "pass" | "fail" | "unknown";
export const bounded: Record<string, number> = {
  year: 8,
  semester: 16,
  completed: 16,
  grade: 10,
  school: 100,
  percent: 100,
};
export function valid(p: Profile) {
  return (
    Object.entries(p).every(([k, v]) => {
      if (!v) return true;
      if (k === "degree") return ["UG", "PG", "PhD", "School"].includes(v);
      if (["citizen", "adult"].includes(k)) return ["yes", "no"].includes(v);
      if (["interests", "city"].includes(k))
        return typeof v === "string" && v.length <= 160;
      return (
        Object.hasOwn(bounded, k) &&
        /^\d{1,3}(?:\.\d{1,2})?$/.test(v) &&
        +v <= bounded[k] &&
        (!["year", "completed", "semester"].includes(k) ||
          Number.isInteger(+v)) &&
        (!["year", "semester"].includes(k) || +v >= 1)
      );
    }) &&
    (!(p.completed && p.semester) || Number(p.completed) <= Number(p.semester))
  );
}
export function evaluate(rule: string, p: Profile): Decision {
  const parts = rule.split("|").map((c) => {
    const [k, t] = c.split(":");
    const v = p[k as keyof Profile];
    if (!v || !valid(p)) return "unknown";
    if (Object.hasOwn(bounded, k))
      return (t.startsWith("=") ? +v === Number(t.slice(1)) : +v >= +t)
        ? "pass"
        : "fail";
    return v === t ? "pass" : "fail";
  });
  return parts.includes("pass")
    ? "pass"
    : parts.includes("unknown")
      ? "unknown"
      : "fail";
}
export function check(r: Entry, p: Profile, today: string) {
  const rules = (r.checks || []).map((rule) => ({
    rule,
    result: evaluate(rule, p),
  }));
  const status = schedule(r, today)[0]?.closed
    ? "past"
    : r.issue
      ? "review"
      : rules.some((x) => x.result === "fail")
        ? "outside"
        : !rules.length || rules.some((x) => x.result === "unknown")
          ? "unknown"
          : "matches";
  const interests = terms(p.interests || "");
  const itemWords = terms([r.org, r.title, r.tags, r.summary].join(" "));
  const overlap = interests.filter((t) => itemWords.includes(t));
  const city = terms(p.city || "").some((t) => terms(r.place).includes(t));
  const weight =
    overlap.length * 3 +
    (city ? 4 : 0) +
    { matches: 5, review: 0, unknown: 0, outside: -25, past: -35 }[status];
  return { status, weight, rules, overlap, city };
}
export function simulate(
  rows: Entry[],
  p: Profile,
  newGrade: string,
  today: string,
) {
  if (!newGrade || !valid({ ...p, grade: newGrade })) return [];
  return rows
    .map((e) => ({
      e,
      before: check(e, p, today).status,
      after: check(e, { ...p, grade: newGrade }, today).status,
    }))
    .filter((x) => x.before !== x.after);
}
export function calendar(
  title: string,
  day: string,
  id: string,
  now = new Date(),
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    Number.isNaN(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    throw Error("Invalid date");
  const safe = (s: string) =>
    s.replace(/[\r\n]/g, " ").replace(/[\\,;]/g, "\\$&");
  const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SourceTrail//EN",
    "BEGIN:VEVENT",
    "UID:" + id.replace(/[^\w-]/g, "") + "@sourcetrail.local",
    "DTSTAMP:" + stamp,
    "DTSTART;VALUE=DATE:" + day.replaceAll("-", ""),
    "SUMMARY:" + safe(title),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-P1D",
    "DESCRIPTION:Check application",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
