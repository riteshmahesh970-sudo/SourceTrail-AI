import {
  dateOf,
  keyOf,
  niceTime,
  offset,
  shortDate,
  validDay,
  type Category,
  type Task,
} from "./dayIntent.ts";
import {
  available,
  describe,
  focusChoice,
  pending,
  planDay,
  type Desk,
} from "./dayPlan.ts";

export type AnswerRow = {
  title: string;
  detail: string;
  day: string;
  slot?: { start: number; duration: number };
};
export type Answer = { title: string; summary: string; rows: AnswerRow[] };
const examples =
  "Try “Which bills are due this week?”, “Any clashes tomorrow?” or “What fits in 15 minutes?”";
const unsupported: Answer = {
  title: "I can check your Daily plan",
  summary: examples,
  rows: [],
};
export const isQuestion = (s: string) =>
  /^(?:who|what|where|when|why|how|which|show me|list my|can i|do i|am i|are there|is there|any)\b|\?\s*$/i.test(
    s.trim(),
  );
const filters: [RegExp, Category][] = [
  [/\b(bills?|payments?|renewals?|rent)\b/, "Bills"],
  [/\b(shop|business|store|orders?)\b/, "Shop"],
  [/\b(family|caregiving|kids)\b/, "Family"],
  [/\b(errands?|shopping)\b/, "Errands"],
  [/\b(home|chores?|housework)\b/, "Home"],
  [/\b(personal|exercise)\b/, "Personal"],
];
export function answerPlan(
  text: string,
  d: Desk,
  selected: string,
  now = new Date(),
): Answer {
  const q = text.trim().toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ");
  const today = keyOf(now);
  if (
    !q ||
    q.length > 240 ||
    /\b(?:next month|yesterday|last|yesterday's|(?:mon|tues|wednes|thurs|fri|satur|sun)day|day after tomorrow|tonight|next year|weekend|morning|afternoon|evening|how much|total cost|balance|cancel|delete|reset|send|purchase|book|paid|completed|done)\b|\d[\/.:-]\d|\b\d+\s*(?:am|pm)\b/.test(
      q,
    )
  )
    return unsupported;
  const dates = [
    ...q.matchAll(
      /\b(today|tomorrow|this week|next week|next (?:7|seven) days)\b/g,
    ),
  ];
  if (dates.length > 1) return unsupported;
  let start = selected,
    n = 1;
  const weekday = (dateOf(today).getDay() + 6) % 7;
  const range = dates[0]?.[0];
  if (range === "tomorrow") start = offset(today, 1);
  if (range === "today") start = today;
  if (range === "this week") {
    start = today;
    n = 7 - weekday;
  }
  if (range === "next week") {
    start = offset(today, 7 - weekday);
    n = 7;
  }
  if (range?.endsWith("days")) {
    start = today;
    n = 7;
  }
  const days = Array.from({ length: n }, (_, i) => offset(start, i));
  if (start < today || !days.every(validDay))
    return {
      ...unsupported,
      summary: "Choose today or a future date to check your plan.",
    };
  const scope =
    shortDate(start) + (n > 1 ? " – " + shortDate(days[n - 1]) : "");
  const area = filters.filter(([re]) => re.test(q));
  const urgent = /\b(urgent|priority|important)\b/.test(q);
  const clash =
    /\b(clash(?:es)?|conflicts?|overlaps?|problems?|attention)\b/.test(q);
  const overdue = /\b(overdue|missed|late|left over)\b/.test(q);
  const gap =
    /\b(free|gap|space|available|open slot|find time|spare time)\b/.test(q);
  const focus =
    /\b(fits?|do in|finish in|do with|have \d+ (mins?|minutes?|hours?))\b/.test(
      q,
    );
  if (
    area.length > 1 ||
    [overdue, focus, gap, clash].filter(Boolean).length > 1 ||
    ((gap || focus) && (area.length || urgent))
  )
    return unsupported;
  const match = (t: Task) =>
    (!area.length || t.category === area[0][1]) && (!urgent || t.urgent);
  if (overdue) {
    if (range) return unsupported;
    const tasks = pending(d, today).filter(match);
    return {
      title: "Overdue · " + tasks.length,
      summary:
        "Unfinished one-time tasks from earlier days. Check My day to reschedule.",
      rows: tasks.slice(0, 20).map((t) => ({
        title: t.title,
        detail: shortDate(t.date) + " · " + t.category,
        day: t.date,
      })),
    };
  }
  if (gap || focus) {
    const length = q.match(/\b(\d+)\s*(min(?:ute)?s?|hrs?|hours?)\b/);
    const minutes = length
      ? Number(length[1]) * (length[2].startsWith("h") ? 60 : 1)
      : 30;
    if (
      minutes < 1 ||
      minutes > 720 ||
      /\b(half|quarter|couple)\b/.test(q) ||
      /(\d+\s*(?:hr|hour)s?).*\d+\s*m/.test(q)
    )
      return unsupported;
    for (const day of days) {
      const plan = planDay(d, day, now);
      if (gap) {
        const time = available(plan.free, minutes);
        if (time !== undefined)
          return {
            title: minutes + " minutes free",
            summary:
              "First opening in Daily within your planning hours. External calendars are excluded.",
            rows: [
              {
                title: describe(day, time),
                detail: "Plan a task here",
                day,
                slot: { start: time, duration: minutes },
              },
            ],
          };
      } else {
        const job = focusChoice(d, plan, minutes, now);
        if (job)
          return {
            title: "Fits in " + minutes + " minutes",
            summary: job.reason + ". Other scheduled tasks still fit.",
            rows: [
              {
                title: job.task.title,
                detail: describe(day, job.start) + " – " + niceTime(job.end),
                day,
              },
            ],
          };
      }
    }
    return {
      title: focus ? "No short task found" : "No free block found",
      summary:
        scope +
        " · " +
        minutes +
        " min within planning hours. Try a different duration.",
      rows: [],
    };
  }
  const fixed = /\b(appointments?|meetings?|fixed)\b/.test(q);
  const by = /\b(deadlines?)\b/.test(q);
  const next = /\b(?:up next|what(?:'s| is) next|do next)\b/.test(q);
  if (
    !fixed &&
    !by &&
    !next &&
    !clash &&
    !area.length &&
    !urgent &&
    !/\b(tasks?|plan|schedule|due|agenda|planned|to do|left|on my list|coming up)\b/.test(
      q,
    )
  )
    return unsupported;
  const include = (t: Task) =>
    match(t) && (!fixed || t.kind === "at") && (!by || t.kind === "by");
  const rows: AnswerRow[] = [];
  for (const day of days) {
    const plan = planDay(d, day, now);
    if (!next)
      for (const p of plan.problems) {
        if (include(p.task))
          rows.push({
            title: p.task.title,
            detail: shortDate(day) + " · " + p.reason,
            day,
          });
      }
    if (!clash)
      for (const s of plan.slots) {
        if (!s.clash && include(s.task))
          rows.push({
            title: s.task.title,
            detail: describe(day, s.start) + " · " + s.note,
            day,
          });
      }
  }
  const label =
    [
      urgent ? "Priority" : "",
      area[0]?.[1],
      fixed ? "Appointments" : "",
      by ? "Deadlines" : "",
      clash ? "Needs attention" : "",
    ]
      .filter(Boolean)
      .join(" · ") || "Open tasks";
  if (next)
    return {
      title: "Next on your schedule",
      summary: scope + (rows.length ? "" : " · No matching time scheduled."),
      rows: rows.slice(0, 1),
    };
  return {
    title: label + " · " + rows.length,
    summary:
      scope +
      (rows.length > 20
        ? " · Showing the first 20."
        : rows.length
          ? " · Tap a task to see its day."
          : " · No matching open tasks in Daily."),
    rows: rows.slice(0, 20),
  };
}
