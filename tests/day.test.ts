import test from "node:test";
import assert from "node:assert/strict";
import {
  clock,
  keyOf,
  minutesOf,
  niceTime,
  offset,
  parseNote,
  sameTitle,
  train,
  validDay,
  type Task,
} from "../dayIntent.ts";
import {
  available,
  calendar,
  complete,
  duplicate,
  focusChoice,
  gaps,
  initialDesk,
  move,
  nextOccurrence,
  nextSlot,
  occurs,
  openOn,
  parseDesk,
  pending,
  planDay,
  validDraft,
  describe,
} from "../dayPlan.ts";
const day = "2026-12-30",
  tomorrow = offset(day, 1),
  now = new Date(2026, 11, 30, 9, 0);
const draft = (str: string) => parseNote(str, day, day, [], now)[0].draft;
const task = (title: string, id = "a", edits: Partial<Task> = {}): Task => ({
  ...draft(title),
  id,
  done: [],
  skip: [],
  ...edits,
});
const desk = (...tasks: Task[]) => ({ ...initialDesk(), tasks });

test("calendar math works with local dates across leap days, year changes and noon", () => {
  assert.equal(keyOf(now), day);
  assert.equal(clock(0), "00:00");
  assert.equal(minutesOf("19:55"), 1195);
  assert.equal(niceTime(720), "12:00 pm");
  assert.equal(niceTime(0), "12:00 am");
  assert.equal(niceTime(1440), "12:00 am");
  assert.match(describe(day, 605), /10:05 am/);
  assert.equal(offset("2028-02-28", 1), "2028-02-29");
  assert.equal(offset(day, 2), "2027-01-01");
  for (const x of [
    "2025-02-29",
    "2026-12-32",
    "2026-2-10",
    "2000-13-13",
    0,
    null,
    "bad",
  ])
    assert.ok(!validDay(x));
});
test("a household list keeps quantities and amounts apart from dates", () => {
  const rows = parseNote(
    "1. Pay ₹10,000.50 rent by Friday 5 pm, buy milk, rice and eggs then Call the plumber tomorrow at 16:45\n• Wash 2 shirts",
    day,
  );
  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.map((r) => r.warnings),
    [[], [], [], []],
  );
  assert.deepEqual(rows[0].draft, {
    title: "Pay ₹10,000.50 rent",
    date: "2027-01-01",
    kind: "by",
    time: 1020,
    category: "Bills",
    urgent: false,
    repeat: "once",
    duration: 10,
  });
  assert.equal(rows[1].draft.title, "buy milk, rice and eggs");
  assert.equal(rows[2].draft.time, 1005);
  assert.equal(rows[3].draft.title, "Wash 2 shirts");
});
test("date-free tasks inherit selection while relative dates follow today", () => {
  const a = parseNote(
    "Call friend; Take mum to clinic tomorrow; Water garden today; Pack orders day after tomorrow",
    day,
    "2027-04-30",
  );
  assert.deepEqual(
    a.map((r) => r.draft.date),
    ["2027-04-30", tomorrow, day, "2027-01-01"],
  );
  assert.equal(draft("Call supplier next Wednesday").date, "2027-01-06");
  assert.equal(draft("Run Wednesday").date, day);
  assert.equal(draft("Buy eggs on 5th January").date, "2027-01-05");
  assert.equal(draft("Visit on 10 June 2028").date, "2028-06-10");
  assert.equal(draft("Repair on 2027-04-30").date, "2027-04-30");
});
test("time grammar distinguishes an appointment, a deadline and a minimum", () => {
  assert.equal(draft("Please remind me to visit dad at 12 am").time, 0);
  assert.equal(draft("Call the tailor at 12 pm").time, 720);
  assert.equal(draft("Finish invoice before 4:30 pm").kind, "by");
  const t = draft("URGENT: Pack orders after 19:05 for 1 hour 10 min");
  assert.deepEqual(
    [t.title, t.kind, t.time, t.duration, t.urgent],
    ["Pack orders", "after", 1145, 70, true],
  );
  const after = parseNote(
    "call dad in 3 hours",
    day,
    day,
    [],
    new Date(2026, 11, 30, 22, 47),
  )[0];
  assert.deepEqual(
    [after.draft.date, after.draft.time, after.draft.kind, after.warnings],
    [tomorrow, 107, "at", []],
  );
  assert.equal(draft("Send invoice in 10 minutes").time, 550);
});
test("routines use actual weekdays and preserve month-end anchors", () => {
  const monthly = draft("Pay rent every month on the 1st");
  assert.deepEqual(
    [monthly.date, monthly.repeat, monthly.title],
    ["2027-01-01", "monthly", "Pay rent"],
  );
  const end = task("Pay rent every month on the 31st");
  assert.equal(end.date, tomorrow);
  assert.ok(occurs(end, "2027-02-28"));
  assert.ok(occurs(end, "2027-03-31"));
  assert.ok(!occurs(end, "2027-03-28"));
  assert.ok(occurs(end, "2028-02-29"));
  const w = task("Do yoga every weekday", "a", { date: "2027-01-01" });
  assert.ok(!occurs(w, "2027-01-02"));
  assert.ok(!occurs(w, "2027-01-03"));
  assert.ok(occurs(w, "2027-01-04"));
  assert.equal(
    parseNote("Read weekdays", "2027-01-02")[0].draft.date,
    "2027-01-04",
  );
  const s = task("Meet friends every Monday");
  assert.equal(s.repeat, "weekly");
  assert.equal(s.date, "2027-01-04");
  assert.equal(nextOccurrence(s, "2027-01-05"), "2027-01-11");
  assert.equal(nextOccurrence(s, day), s.date);
  assert.equal(nextOccurrence({ ...s, repeat: "once" }, day), s.date);
});
test("unsupported and risky inputs get an explicit review warning", () => {
  for (const s of [
    "by 5",
    "visit tomorrow 5",
    "Pay by 14 pm",
    "Read at 5:88 am",
    "read at 12:3 pm",
    "call at 24:00",
    "meet 4pm-6pm",
    "check 13/03/27",
    "meet tomorrow morning",
    "visit yesterday",
    "Take dad next week",
    "cancel school pickup",
    "skip delivery",
    "call tomorrow on Friday",
    "meet 2027-02-29",
    "Go on 32nd",
    "visit at noon",
    "read for 0 min",
    "clean for 14 hours",
    "today",
    "walk in 0 minutes",
  ]) {
    assert.ok(parseNote(s, day, day, [], now)[0].warnings.length, s);
  }
  for (const s of [
    "",
    "; ;",
    "x".repeat(241),
    "a".repeat(4001),
    Array(17).fill("call the store").join(";"),
  ])
    assert.throws(() => parseNote(s, day));
  assert.equal(
    parseNote(Array(16).fill("wash clothes").join(";"), day).length,
    16,
  );
});
test("small text classifier separates home, family, business, payments and errands", () => {
  const predict = train();
  for (const [text, cat] of [
    ["Fix the kitchen sink", "Home"],
    ["Call my mother", "Family"],
    ["Stock from vendor", "Shop"],
    ["Renew broadband plan", "Bills"],
    ["Buy fruit and rice", "Errands"],
    ["Practice yoga", "Personal"],
    ["दुकान", "Shop"],
    ["ವಿದ್ಯುತ್ ಬಿಲ್", "Bills"],
    ["ZXQ", "Personal"],
  ])
    assert.equal(predict(text), cat, text);
});
test("only opted-in area corrections influence new drafts and their history is bounded", () => {
  const original = task("Juniper", "x", { category: "Shop" });
  assert.equal(train([original])("Juniper"), "Personal");
  const learn = { ...original, taught: true };
  assert.equal(train([learn])("Juniper"), "Shop");
  assert.equal(
    parseNote("Juniper tomorrow", day, day, [learn])[0].draft.category,
    "Shop",
  );
  assert.equal(
    train([learn, ...Array(80).fill({ ...learn, title: "Pistachio" })])(
      "Juniper",
    ),
    "Personal",
  );
});
test("JSON backups validate data, drop unrelated properties and reject duplicates and oversized lists", () => {
  const t = task("Water plants daily");
  const d = desk(t);
  assert.ok(validDraft(t));
  assert.deepEqual(parseDesk(JSON.stringify({ ...d, alien: 1 })), d);
  assert.equal(
    (
      parseDesk(JSON.stringify(desk({ ...t, ...{ extra: "no" } })))
        .tasks[0] as any
    ).extra,
    undefined,
  );
  for (const change of [
    { start: 1260 },
    { end: 1440 },
    { learn: 1 },
    { alerts: 0 },
    { tasks: null },
    { tasks: [t, t] },
    { tasks: Array(501).fill(t) },
  ])
    assert.throws(() => parseDesk(JSON.stringify({ ...d, ...change })));
  for (const bad of [
    { time: -1 },
    { duration: 0 },
    { date: "2004-02-30" },
    { title: " " },
    { id: "../" },
    { id: "" },
    { kind: "unknown" },
    { category: 0 },
    { repeat: "new" },
    { done: ["yesterday"] },
    { skip: [0] },
    { urgent: "false" },
    { taught: 3 },
  ])
    assert.throws(() =>
      parseDesk(JSON.stringify(desk({ ...t, ...bad } as Task))),
    );
  assert.throws(() => parseDesk("not json"));
  assert.throws(() => parseDesk("a".repeat(2000001)));
  assert.throws(() => parseDesk("ಗ".repeat(700000)), /too large/);
});
test("duplicate alerts account for punctuation, date, time, recurrence and status", () => {
  const t = task("Water plants daily at 7 am");
  assert.ok(sameTitle("Water PLANTS!", "water plants"));
  assert.ok(duplicate([t], draft("water plants tomorrow at 7 am")));
  assert.ok(!duplicate([t], draft("water plants tomorrow at 8 am")));
  assert.ok(!duplicate([t], draft("water plants tomorrow at 7 am"), t.id));
  assert.ok(
    !duplicate(
      [{ ...t, done: [tomorrow] }],
      draft("water plants tomorrow at 7 am"),
    ),
  );
  assert.ok(duplicate([task("Buy rice")], draft("buy rice!")));
});
test("completion, undo and moving a single occurrence leave the rest of a routine intact", () => {
  const original = desk(task("Book reading daily at 2 pm"));
  const done = complete(original, "a", day);
  assert.ok(openOn(original.tasks[0], day));
  assert.ok(!openOn(done.tasks[0], day));
  assert.ok(openOn(done.tasks[0], tomorrow));
  assert.deepEqual(complete(done, "a", day), original);
  assert.deepEqual(complete(done, "b", day), done);
  const changed = move(original, "a", day, day, 600, "b");
  assert.equal(changed.tasks.length, 2);
  assert.ok(!occurs(changed.tasks[0], day));
  assert.ok(occurs(changed.tasks[0], tomorrow));
  assert.equal(changed.tasks[1].time, 600);
  assert.equal(changed.tasks[1].repeat, "once");
  assert.equal(planDay(changed, day, now).slots.length, 1);
  assert.throws(() => move(done, "a", day, day, 600, "b"));
  assert.throws(() => move(original, "a", day, day, 1439, "b"));
  assert.throws(() => move(original, "a", day, "invalid", 500, "b"));
  assert.throws(() => move(original, "notthere", day, day, 600, "b"));
  assert.throws(() =>
    move(desk(...Array(500).fill(original.tasks[0])), "a", day, day, 600, "x"),
  );
});
test("gaps handle nested, consecutive and out-of-bounds appointments", () => {
  assert.deepEqual(
    gaps(500, 650, [
      { start: 450, end: 505 },
      { start: 600, end: 620 },
      { start: 605, end: 610 },
      { start: 620, end: 631 },
      { start: 661, end: 710 },
    ]),
    [
      { start: 505, end: 600 },
      { start: 631, end: 650 },
    ],
  );
  assert.equal(available([{ start: 0, end: 50 }], 10), 0);
  assert.equal(available([{ start: 0, end: 50 }], 10, 40, 49), undefined);
});
test("clashes hold both fixed slots until a suggested move is approved", () => {
  const original = desk(
    task("Plumber tomorrow at 4 pm for 45 min"),
    task("Collect parcel tomorrow at 4:15 pm for 10 min", "b"),
    task("Buy groceries tomorrow", "c"),
  );
  const p = planDay(original, tomorrow, now);
  assert.equal(p.problems.length, 2);
  assert.equal(p.problems[0].proposal!.time, 985);
  assert.equal(p.problems[1].proposal!.time, 950);
  assert.equal(p.slots.filter((s) => s.clash).length, 2);
  const change = move(
    original,
    "b",
    tomorrow,
    tomorrow,
    p.problems[1].proposal!.time,
    "d",
  );
  assert.equal(planDay(change, tomorrow, now).problems.length, 0);
  assert.equal(original.tasks[1].time, 975);
  const collision = desk(task("Call dad at 6pm"), task("Call dad at 5pm", "b"));
  assert.throws(() => move(collision, "b", day, day, 1080, "c"), /similar/);
});
test("deadlines, missed bookings and overnight jobs have visible failures", () => {
  const d = desk(
    task("Pay rent by 9 am"),
    task("Service bike at 7 am", "b"),
    task("Laundry at 23:50 for 1 hour", "c"),
    task("Read after 10 pm", "d"),
  );
  const plan = planDay(d, day, now);
  assert.equal(plan.problems.length, 4);
  assert.match(plan.problems.find((p) => p.task.id === "a")!.reason, /before/);
  assert.match(plan.problems.find((p) => p.task.id === "b")!.reason, /passed/);
  assert.match(
    plan.problems.find((p) => p.task.id === "c")!.reason,
    /midnight/,
  );
  assert.equal(
    plan.problems.find((p) => p.task.id === "d")!.proposal?.date,
    tomorrow,
  );
  assert.equal(calendar(plan).includes("BEGIN:VEVENT"), false);
});
test("urgent jobs win in a short planning window, unscheduled items may move to tomorrow", () => {
  const d = {
    ...desk(
      task("Laundry for 20 min"),
      task("Urgent buy groceries for 20 min", "b"),
    ),
    start: 540,
    end: 560,
  };
  const plan = planDay(d, day, now);
  assert.equal(plan.slots[0].task.id, "b");
  assert.deepEqual(plan.problems[0].proposal, { date: tomorrow, time: 540 });
  assert.equal(
    planDay({ ...d, end: 550 }, day, now).problems[0].proposal,
    undefined,
  );
});
test("free-time search uses the next planning day and stops after seven days", () => {
  const d = {
    ...desk(task("Plumber at 9 am for 1 hour")),
    start: 540,
    end: 600,
  };
  assert.deepEqual(nextSlot(d, day, 45, now), { date: tomorrow, time: 540 });
  assert.equal(nextSlot(d, day, 90, now), undefined);
  assert.equal(
    nextSlot(
      { ...d, tasks: [{ ...d.tasks[0], repeat: "daily" }] },
      day,
      15,
      now,
    ),
    undefined,
  );
  assert.equal(nextSlot(desk(), "2199-12-31", 721 + 60, now), undefined);
  assert.deepEqual(planDay(desk(), offset(day, -1), now).free, []);
});
test("what fits respects the time budget, appointments, urgency and other deadlines", () => {
  const d = desk(
    task("Laundry for 45 min"),
    task("Urgent send invoice for 10 min", "b"),
    task("Call mom after 5 pm", "c"),
  );
  const get = (x: typeof d, m = 15) =>
    focusChoice(x, planDay(x, day, now), m, now);
  assert.equal(get(d)?.task.id, "b");
  assert.equal(get(d)?.start, 540);
  assert.equal(get(d, 5), undefined);
  assert.equal(get(desk(task("Call dad after 2 pm"))), undefined);
  assert.equal(
    get(desk(...d.tasks, task("Visit clinic at 9 am", "d"))),
    undefined,
  );
  const clashing = desk(
    task("Pack orders for 30 min by 9:30 am"),
    task("Call supplier for 10 min", "b"),
  );
  assert.equal(get(clashing), undefined);
  assert.match(get(clashing, 30)!.reason, /Due/);
  assert.equal(
    focusChoice(d, planDay(d, "2026-12-20", now), 30, now),
    undefined,
  );
  assert.equal(
    focusChoice(
      desk(task("Read tomorrow")),
      planDay(desk(task("Read tomorrow")), tomorrow, now),
      30,
      now,
    )?.start,
    480,
  );
});
test("overdue tasks exclude completed one-offs and recurring tasks", () => {
  const past = offset(day, -1),
    d = desk(
      task("Return overdue books yesterday"),
      task("Call mom daily yesterday", "b"),
      task("Pay bill yesterday", "c", { done: [past] }),
    );
  assert.deepEqual(
    pending(d, day).map((t) => t.id),
    ["a"],
  );
  assert.equal(pending(move(d, "a", past, day, 600, "d"), day).length, 0);
});
test("calendar export uses local floating times, alarm, CRLF, UTF-8 folding and escaped titles", () => {
  const label = "A,B;C\\D\r\nBEGIN:VEVENT " + "🛍️".repeat(25);
  const d = desk(
    task("Event at 23:30 for 30 min", "a", { title: label }),
    task("Read", "b", { done: [day] }),
  );
  const ics = calendar(planDay(d, day, now), now);
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  for (const row of ics.split("\r\n")) assert.ok(Buffer.byteLength(row) <= 75);
  assert.equal(ics.split("\r\nBEGIN:VEVENT").length, 2);
  assert.ok(ics.includes("TRIGGER:-PT10M"));
  assert.ok(ics.includes("DTEND:20261231T000000"));
  assert.ok(
    ics
      .replaceAll("\r\n ", "")
      .includes("SUMMARY:A\\,B\\;C\\\\D\\nBEGIN:VEVENT " + "🛍️".repeat(25)),
  );
});
test("100 generated days keep fixed times and account for every job exactly once", () => {
  let seed = 11037;
  function roll(n: number) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed % n;
  }
  const seedTask = task("Task");
  for (let run = 0; run < 100; run++) {
    const d = desk(
      ...Array.from({ length: 24 }, (_, i) => ({
        ...seedTask,
        id: String(i),
        time: roll(1440),
        kind: (["at", "by", "after", "any"] as const)[roll(4)],
        duration: 1 + roll(150),
        urgent: roll(10) > 7,
      })),
    );
    const plan = planDay(d, day, now);
    const all = [
      ...plan.slots.filter((s) => !s.clash).map((s) => s.task.id),
      ...plan.problems.map((p) => p.task.id),
    ];
    assert.deepEqual(all.sort(), d.tasks.map((t) => t.id).sort());
    for (const s of plan.slots) {
      const t = s.task;
      assert.equal(s.end - s.start, t.duration);
      if (t.kind === "at") {
        assert.equal(s.start, t.time);
        continue;
      }
      assert.ok(s.start >= 540 && s.end <= d.end);
      if (t.kind === "by") assert.ok(s.end <= t.time);
      if (t.kind === "after") assert.ok(s.start >= t.time);
      for (const other of plan.slots)
        if (s !== other)
          assert.ok(s.end <= other.start || s.start >= other.end);
    }
  }
});
import { answerPlan, isQuestion } from "../dayAnswers.ts";
test("questions are routed separately and answers use just open occurrences in the requested window", () => {
  const d = desk(
    task("Pay rent every month on the 1st"),
    task("Pay electricity bill daily by 5 pm", "b", { done: [tomorrow] }),
    task("Urgent call supplier tomorrow by 11 am", "c"),
    task("Buy bread tomorrow", "d"),
    task("School pickup tomorrow at 3 pm", "e"),
    task("Service bike yesterday", "f"),
  );
  const raw = JSON.stringify(d);
  const ask = (q: string) => answerPlan(q, d, tomorrow, now);
  assert.equal(isQuestion("What is overdue"), true);
  assert.equal(isQuestion("Buy bread"), false);
  assert.equal(isQuestion("Any clashes?"), true);
  assert.equal(ask("Which bills are due this week?").rows.length, 5);
  assert.equal(ask("Any bills next week?").rows.length, 7);
  assert.equal(ask("What bills for the next 7 days?").rows.length, 7);
  assert.equal(ask("What is due today?").rows.length, 1);
  assert.equal(ask("Which shop jobs tomorrow?").rows[0].title, "call supplier");
  assert.equal(ask("What is urgent?").rows[0].title, "call supplier");
  assert.equal(ask("Tomorrow's errands?").rows.length, 1);
  assert.equal(
    ask("What family appointments tomorrow?").rows[0].title,
    "School pickup",
  );
  assert.equal(ask("Deadlines tomorrow?").rows.length, 1);
  assert.equal(ask("What is overdue?").rows[0].title, "Service bike");
  assert.equal(ask("What’s next?").rows.length, 1);
  assert.equal(ask("Personal tasks tomorrow?").rows.length, 0);
  assert.deepEqual(JSON.stringify(d), raw);
});
test("questions about available time and conflicts return clickable dates with real times", () => {
  const d = desk(
    task("Visit mum tomorrow at 8 am for 30 min"),
    task("Pick up books tomorrow at 8:15 am for 30 min", "b"),
    task("Call supplier tomorrow for 10 minutes", "c"),
  );
  const ask = (q: string) => answerPlan(q, d, day, now);
  assert.equal(ask("Any clashes tomorrow?").rows.length, 2);
  assert.match(ask("Any clashes tomorrow?").rows[0].detail, /Overlaps/);
  assert.deepEqual(
    ask("When am I free for 45 minutes tomorrow?").rows[0].slot,
    { start: 535, duration: 45 },
  );
  assert.equal(ask("When am I free for 1 hour?").rows[0].slot?.duration, 60);
  assert.equal(ask("When am I free?").rows[0].slot?.duration, 30);
  assert.match(ask("What fits in 15 minutes tomorrow?").title, /No short task/);
  assert.equal(
    answerPlan("What can I do in 15 minutes?", desk(task("Call dad")), day, now)
      .rows[0].title,
    "Call dad",
  );
  assert.match(
    answerPlan("When am I free?", { ...desk(), end: 540 }, day, now).title,
    /No free block/,
  );
  assert.match(
    answerPlan("What is next?", desk(), day, now).summary,
    /No matching/,
  );
  assert.match(
    answerPlan("What's my plan?", desk(), offset(day, -1), now).summary,
    /future date/,
  );
});
test("long answers are bounded and unsupported questions do not create facts", () => {
  const d = desk(
    ...Array.from({ length: 25 }, (_, i) =>
      task("Call supplier for 5 min", String(i)),
    ),
  );
  assert.equal(answerPlan("Show my plan", d, day, now).rows.length, 20);
  for (const q of [
    "",
    "x".repeat(241),
    "Free 0 minutes?",
    "Any bills or family tasks?",
    "Free for 20 hours?",
    "What about yesterday?",
    "Any overdue today?",
    "Free half an hour?",
    "When am I free for 1 hour 30 min?",
    "Any free urgent tasks?",
    "What is overdue and free?",
    "How much rent have I paid?",
    "Tomorrow or today?",
    "Delete all tasks",
    "Weather outside?",
  ]) {
    const a = answerPlan(q, d, day, now);
    assert.equal(a.rows.length, 0, q);
    assert.match(a.summary, /Try/, q);
  }
});
