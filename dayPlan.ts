import {
  categories,
  clock,
  dateOf,
  keyOf,
  modes,
  niceTime,
  offset,
  repeats,
  sameTitle,
  shortDate,
  validDay,
  type Draft,
  type Task,
} from "./dayIntent.ts";
export const dayStore = "sourcetrail-daily-1";
export type Desk = {
  tasks: Task[];
  start: number;
  end: number;
  learn: boolean;
  alerts: boolean;
};
export const initialDesk = (): Desk => ({
  tasks: [],
  start: 8 * 60,
  end: 21 * 60,
  learn: false,
  alerts: false,
});
const minute = (n: number) => Number.isInteger(n) && n >= 0 && n < 1440;
export function validDraft(x: Draft) {
  return (
    !!x &&
    typeof x.title === "string" &&
    !!x.title.trim() &&
    x.title.length <= 240 &&
    validDay(x.date) &&
    minute(x.time) &&
    Number.isInteger(x.duration) &&
    x.duration > 0 &&
    x.duration <= 720 &&
    modes.includes(x.kind) &&
    repeats.includes(x.repeat) &&
    typeof x.urgent === "boolean" &&
    categories.includes(x.category)
  );
}
export function parseDesk(text: string): Desk {
  if (
    text.length > 2_000_000 ||
    new TextEncoder().encode(text).byteLength > 2_000_000
  )
    throw Error("Backup too large.");
  const d: Desk = JSON.parse(text);
  if (
    !d ||
    !minute(d.start) ||
    !minute(d.end) ||
    d.start >= d.end ||
    typeof d.learn !== "boolean" ||
    typeof d.alerts !== "boolean" ||
    !Array.isArray(d.tasks) ||
    d.tasks.length > 500
  )
    throw Error("Invalid planner settings.");
  const seen = new Set<string>();
  const tasks = d.tasks.map((t) => {
    if (
      !validDraft(t) ||
      typeof t.id !== "string" ||
      !/^[a-z0-9-]{1,72}$/i.test(t.id) ||
      seen.has(t.id) ||
      ![t.done, t.skip].every(
        (days) =>
          Array.isArray(days) && days.length <= 3600 && days.every(validDay),
      ) ||
      (t.taught !== undefined && typeof t.taught !== "boolean")
    )
      throw Error("Invalid task record.");
    seen.add(t.id);
    const {
      id,
      title,
      date,
      kind,
      time,
      duration,
      category,
      repeat,
      urgent,
      done,
      skip,
      taught,
    } = t;
    return {
      id,
      title,
      date,
      kind,
      time,
      duration,
      category,
      repeat,
      urgent,
      done,
      skip,
      ...(taught === undefined ? {} : { taught }),
    };
  });
  return {
    start: d.start,
    end: d.end,
    learn: d.learn,
    alerts: d.alerts,
    tasks,
  };
}
export function occurs(t: Task, day: string) {
  if (day < t.date || t.skip.includes(day)) return false;
  if (t.repeat === "once") return day === t.date;
  const target = dateOf(day),
    anchor = dateOf(t.date);
  if (t.repeat === "daily") return true;
  if (t.repeat === "weekdays") return ![0, 6].includes(target.getDay());
  if (t.repeat === "weekly") return target.getDay() === anchor.getDay();
  // End of month clips to the last valid date, then restores the original day.
  const last = new Date(
    target.getFullYear(),
    target.getMonth() + 1,
    0,
  ).getDate();
  return target.getDate() === Math.min(anchor.getDate(), last);
}
export const openOn = (t: Task, day: string) =>
  occurs(t, day) && !t.done.includes(day);
export function duplicate(items: Task[], draft: Draft, except?: string) {
  return items.some(
    (t) =>
      t.id !== except &&
      openOn(t, draft.date) &&
      sameTitle(t.title, draft.title) &&
      t.kind === draft.kind &&
      (t.kind === "any" || t.time === draft.time),
  );
}
export function complete(d: Desk, id: string, day: string): Desk {
  return {
    ...d,
    tasks: d.tasks.map((t) =>
      t.id !== id || !occurs(t, day)
        ? t
        : {
            ...t,
            done: t.done.includes(day)
              ? t.done.filter((s) => s !== day)
              : [...t.done, day].slice(-3600),
          },
    ),
  };
}
export function move(
  d: Desk,
  id: string,
  day: string,
  to: string,
  start: number,
  newId: string,
): Desk {
  const task = d.tasks.find((t) => t.id === id);
  if (
    !task ||
    !openOn(task, day) ||
    !validDay(to) ||
    !minute(start) ||
    start + task.duration > 1440
  )
    throw Error("Invalid move.");
  const updated: Task = { ...task, date: to, kind: "at", time: start };
  if (duplicate(d.tasks, updated, id))
    throw Error("A similar task is already there.");
  if (task.repeat === "once")
    return { ...d, tasks: d.tasks.map((t) => (t === task ? updated : t)) };
  if (d.tasks.length >= 500) throw Error("No space for another task.");
  return {
    ...d,
    tasks: [
      ...d.tasks.map((t) =>
        t === task ? { ...t, skip: [...t.skip, day].slice(-3600) } : t,
      ),
      {
        ...updated,
        id: newId,
        repeat: "once",
        done: [],
        skip: [],
        taught: false,
      },
    ],
  };
}
export type Block = { start: number; end: number };
export type Slot = Block & { task: Task; note: string; clash: boolean };
export type Problem = {
  task: Task;
  reason: string;
  proposal?: { date: string; time: number };
};
export type Plan = {
  slots: Slot[];
  problems: Problem[];
  done: Task[];
  free: Block[];
  today: string;
  day: string;
  now: number;
};
export const minutesNow = (now: Date) => now.getHours() * 60 + now.getMinutes();
export function gaps(start: number, end: number, blocks: Block[]) {
  let head = start;
  const free: Block[] = [];
  for (const b of [...blocks].sort((a, b) => a.start - b.start)) {
    if (b.start >= end) break;
    if (b.start > head) free.push({ start: head, end: b.start });
    head = Math.max(head, b.end);
  }
  if (head < end) free.push({ start: head, end });
  return free;
}
export function available(
  free: Block[],
  duration: number,
  start = 0,
  end = 1440,
) {
  for (const range of free) {
    const t = Math.max(start, range.start);
    if (t + duration <= Math.min(end, range.end)) return t;
  }
}
const overlaps = (a: Block, b: Block) => a.start < b.end && a.end > b.start;
const value = (t: Task) =>
  100 + (t.urgent ? 450 : 0) + (t.kind === "by" ? 120 : 0);
const deadline = (t: Task) => (t.kind === "by" ? t.time : 1440);
function scheduleDay(d: Desk, day: string, now: Date): Plan {
  const today = keyOf(now),
    current = minutesNow(now);
  const start =
    day === today ? Math.max(d.start, Math.ceil(current / 5) * 5) : d.start;
  const rows = d.tasks.filter((t) => occurs(t, day));
  const done = rows.filter((t) => t.done.includes(day)),
    waiting = rows.filter((t) => !t.done.includes(day));
  const fixed: Slot[] = waiting
    .filter((t) => t.kind === "at")
    .map((task) => ({
      task,
      start: task.time,
      end: task.time + task.duration,
      note: "Fixed time",
      clash: false,
    }));
  const risks: Problem[] = [];
  for (const s of fixed) {
    const other = fixed.find((t) => t !== s && overlaps(s, t));
    const issue =
      s.end > 1440
        ? "This appointment crosses midnight. Split it into two tasks."
        : other
          ? "Overlaps with “" + other.task.title + "”"
          : day < today || (day === today && s.end <= current)
            ? "The scheduled time has passed."
            : "";
    if (issue) {
      s.clash = true;
      s.note = issue;
      risks.push({ task: s.task, reason: issue });
    }
  }
  const flex = waiting.filter((t) => t.kind !== "at");
  const orders = [
    (a: Task, b: Task) =>
      deadline(a) - deadline(b) ||
      value(b) - value(a) ||
      a.duration - b.duration,
    (a: Task, b: Task) =>
      value(b) - value(a) ||
      deadline(a) - deadline(b) ||
      a.duration - b.duration,
    (a: Task, b: Task) => value(b) / b.duration - value(a) / a.duration,
    (a: Task, b: Task) => b.duration - a.duration || deadline(a) - deadline(b),
  ];
  // Explore competing schedules. Prioritize urgent work, then feasible deadlines and capacity.
  const candidates = orders.map((compare) => {
    const slots = [...fixed],
      problems = [...risks];
    let score = 0;
    const free = gaps(start, d.end, slots);
    for (const task of [...flex].sort(compare)) {
      const min = task.kind === "after" ? task.time : 0;
      const pos = available(free, task.duration, min, deadline(task));
      if (pos == null) {
        problems.push({
          task,
          reason:
            task.kind === "by"
              ? "No free block before " + niceTime(task.time) + "."
              : "No uninterrupted " +
                task.duration +
                " min block left in your planning hours.",
        });
        continue;
      }
      const end = pos + task.duration,
        i = free.findIndex((t) => pos >= t.start && end <= t.end),
        gap = free[i];
      free.splice(
        i,
        1,
        ...[
          { start: gap.start, end: pos },
          { start: end, end: gap.end },
        ].filter((t) => t.end > t.start),
      );
      slots.push({
        task,
        start: pos,
        end,
        clash: false,
        note:
          task.kind === "by"
            ? "Due by " + niceTime(task.time)
            : task.kind === "after"
              ? "After " + niceTime(task.time)
              : task.urgent
                ? "Priority task"
                : "Flexible",
      });
      score += value(task);
    }
    return {
      slots: slots.sort((a, b) => a.start - b.start),
      problems,
      free,
      score,
    };
  });
  const best = candidates.sort((a, b) => b.score - a.score)[0];
  return {
    day,
    today,
    now: current,
    slots: best.slots,
    free: day < today ? [] : best.free,
    done,
    problems: best.problems,
  };
}
// Search around the requested time with just this appointment lifted.
// Ties prefer later slots. Every alternative still requires approval.
function closest(plan: Plan, d: Desk, t: Task) {
  const start =
    plan.day === plan.today
      ? Math.max(d.start, Math.ceil(plan.now / 5) * 5)
      : d.start;
  const free = gaps(
    start,
    d.end,
    plan.slots.filter((s) => s.task.id !== t.id),
  );
  let best: number | undefined;
  for (const block of free) {
    if (block.end - block.start < t.duration) continue;
    const candidate = Math.max(
      block.start,
      Math.min(block.end - t.duration, t.time),
    );
    if (
      best === undefined ||
      Math.abs(candidate - t.time) <= Math.abs(best - t.time)
    )
      best = candidate;
  }
  return best;
}

export function planDay(d: Desk, day: string, now = new Date()): Plan {
  const result = scheduleDay(d, day, now);
  if (result.problems.length && day >= result.today) {
    const tomorrow = offset(day, 1);
    const next = scheduleDay(d, tomorrow, now);
    for (const p of result.problems) {
      const local =
        p.task.kind === "at"
          ? closest(result, d, p.task)
          : available(
              result.free,
              p.task.duration,
              p.task.kind === "after" ? p.task.time : 0,
            );
      // Always present a move as a suggestion. Never overwrite a deadline or a fixed time automatically.
      const other = available(next.free, p.task.duration);
      if (local !== undefined) p.proposal = { date: day, time: local };
      else if (
        other !== undefined &&
        p.task.repeat === "once" &&
        validDay(tomorrow)
      )
        p.proposal = { date: tomorrow, time: other };
    }
  }
  return result;
}
export function nextSlot(
  d: Desk,
  day: string,
  duration: number,
  now = new Date(),
) {
  for (let i = 0; i < 7; i++) {
    const date = offset(day, i);
    if (!validDay(date)) break;
    const free = scheduleDay(d, date, now).free,
      time = available(free, duration);
    if (time !== undefined) return { date, time };
  }
}
export function pending(d: Desk, today: string) {
  return d.tasks
    .filter((t) => t.repeat === "once" && t.date < today && openOn(t, t.date))
    .sort((a, b) => a.date.localeCompare(b.date));
}
export const describe = (date: string, time: number) =>
  shortDate(date) + " · " + niceTime(time);
const escapeICS = (s: string) =>
  s
    .replaceAll("\\", "\\\\")
    .replace(/[\r\n]+/g, "\\n")
    .replace(/[,;]/g, (x) => "\\" + x);
const compact = (s: string) => s.replaceAll("-", "");
function fold(line: string) {
  const rows: string[] = [];
  let size = 0,
    text = "";
  for (const c of line) {
    const length = new TextEncoder().encode(c).length;
    if (size + length > 75) {
      rows.push(text);
      text = " ";
      size = 1;
    }
    text += c;
    size += length;
  }
  return [...rows, text].join("\r\n");
}
export function calendar(plan: Plan, stamp = new Date()) {
  const events = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SourceTrail//Daily//EN",
    "CALSCALE:GREGORIAN",
  ];
  const dt = (m: number) =>
    compact(m === 1440 ? offset(plan.day, 1) : plan.day) +
    "T" +
    clock(m % 1440).replace(":", "") +
    "00";
  const created = stamp.toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
  for (const s of plan.slots.filter((s) => !s.clash)) {
    events.push(
      "BEGIN:VEVENT",
      "UID:" + s.task.id + "-" + compact(plan.day) + "@sourcetrail.local",
      "DTSTAMP:" + created,
      "DTSTART:" + dt(s.start),
      "DTEND:" + dt(s.end),
      "SUMMARY:" + escapeICS(s.task.title),
      "BEGIN:VALARM",
      "TRIGGER:-PT10M",
      "ACTION:DISPLAY",
      "DESCRIPTION:Task reminder",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  return [...events, "END:VCALENDAR", ""].map(fold).join("\r\n");
}

/** Find a short job we could start at the next planning boundary. A trial
 * replan must still fit every currently scheduled task. Bound the search on
 * crowded days and prefer the original ordering when scores match. */
export function focusChoice(d: Desk, plan: Plan, minutes: number, now: Date) {
  if (plan.day < plan.today) return;
  const start =
    plan.day === plan.today
      ? Math.max(d.start, Math.ceil(minutesNow(now) / 5) * 5)
      : d.start;
  const fixed = plan.slots.filter((s) => s.task.kind === "at");
  const options = plan.slots
    .filter(
      ({ task: t }) =>
        t.kind !== "at" &&
        t.duration <= minutes &&
        start + t.duration <= d.end &&
        (t.kind !== "after" || start >= t.time) &&
        start + t.duration <= deadline(t) &&
        !fixed.some((s) => overlaps(s, { start, end: start + t.duration })) &&
        (t.repeat === "once" || d.tasks.length < 500),
    )
    .sort(
      (a, b) =>
        value(b.task) - value(a.task) ||
        deadline(a.task) - deadline(b.task) ||
        a.start - b.start,
    );
  const safe = new Set(plan.problems.map((p) => p.task.id));
  for (const { task } of options.slice(0, 6)) {
    const test = {
      ...d,
      tasks: d.tasks.map((t) =>
        t.id === task.id ? { ...t, kind: "at" as const, time: start } : t,
      ),
    };
    const trial = scheduleDay(test, plan.day, now);
    if (trial.problems.some((p) => !safe.has(p.task.id))) continue;
    return {
      task,
      start,
      end: start + task.duration,
      reason:
        task.kind === "by"
          ? "Due by " + niceTime(task.time)
          : task.urgent
            ? "High priority"
            : "Fits around your other plans",
    };
  }
}

export function nextOccurrence(t: Task, today: string) {
  if (t.repeat === "once" || t.date >= today) return t.date;
  for (let i = 0; i <= 62; i++) {
    const date = offset(today, i);
    if (!validDay(date)) break;
    if (occurs(t, date)) return date;
  }
  return t.date;
}
