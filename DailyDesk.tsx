import { useMemo, useState, useEffect, useRef, type ReactNode } from "react";
import {
  AlarmClock,
  Bot,
  Code2,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleAlert,
  Clock3,
  Compass,
  Download,
  Home,
  Leaf,
  Lightbulb,
  ListChecks,
  Moon,
  MessageCircleQuestion,
  PenLine,
  Plus,
  Repeat2,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Sun,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import {
  clock,
  dateOf,
  keyOf,
  niceTime,
  offset,
  parseNote,
  shortDate,
  validDay,
  type Task,
} from "./dayIntent.ts";
import {
  complete,
  dayStore,
  focusChoice,
  nextOccurrence,
  describe,
  initialDesk,
  minutesNow,
  move,
  nextSlot,
  openOn,
  parseDesk,
  pending,
  planDay,
  calendar,
  type Desk,
  type Problem,
} from "./dayPlan.ts";
import {
  newItem,
  uid,
  recLabel,
  EditorDialog,
  SettingsDialog,
  type Editor,
} from "./DayEditor.tsx";
import { Hub, updatePhone } from "./Hub.tsx";
import { Studio } from "./Studio.tsx";
import { AskDay } from "./AskDay.tsx";
import { isQuestion } from "./dayAnswers.ts";
import { download } from "./ui.tsx";

const samples = {
  Family:
    "Take dad to his appointment tomorrow at 10 am for 45 minutes; School pickup tomorrow at 4 pm; Buy groceries tomorrow for 30 minutes",
  Shop: "Call supplier by 11 am tomorrow; Pack orders tomorrow for 45 minutes; Meet customer tomorrow at 3 pm; Send invoice tomorrow by 6 pm",
  Home: "Pay ₹850 electricity bill tomorrow by 5 pm; Water plants daily at 7 am for 10 minutes; Clean kitchen tomorrow for 30 min",
  Personal:
    "Go for a walk every weekday at 7 am for 30 minutes; Read book after 7 pm for 20 min; Call a friend tomorrow at 6 pm",
  Clash:
    "Meet the plumber tomorrow at 4 pm for 45 min; Pick up parcel tomorrow at 4:15 pm for 10 min; Buy groceries tomorrow",
};
const symbols = {
  Home,
  Family: Users,
  Shop: Store,
  Bills: WalletCards,
  Errands: ShoppingBag,
  Personal: Leaf,
};
const tabs = [
  ["hub", "Assistant", Bot],
  ["plan", "My day", CalendarDays],
  ["studio", "Studio", Code2],
  ["all", "All tasks", ListChecks],
  ["routines", "Routines", Repeat2],
] as const;
type Tab = (typeof tabs)[number][0];
function loadDesk(): { desk: Desk; error: string; raw: string | null } {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(dayStore);
    return { desk: raw ? parseDesk(raw) : initialDesk(), error: "", raw };
  } catch {
    return {
      desk: initialDesk(),
      error: raw
        ? "Saved tasks could not be read. Restore a valid backup or clear Daily data in settings."
        : "Your browser blocked storage. Back up this plan before leaving.",
      raw,
    };
  }
}
function timeInfo(task: Task) {
  return task.kind === "any"
    ? "Flexible"
    : (task.kind === "by" ? "By " : task.kind === "after" ? "After " : "") +
        niceTime(task.time);
}
function SunDial({ now }: { now: Date }) {
  const n = minutesNow(now),
    hh = n / 2,
    mm = n * 6,
    second = now.getSeconds();
  return (
    <div className="dd-dial" aria-hidden="true">
      <svg viewBox="0 0 260 260" fill="none">
        <defs>
          <linearGradient id="ddGold" x1="0" x2=".8" y1=".2" y2=".9">
            <stop stopColor="#fff1cf" />
            <stop offset=".52" stopColor="#eda760" />
            <stop offset="1" stopColor="#fcdfac" />
          </linearGradient>
          <radialGradient id="ddGlass" cx=".35" cy=".3" r=".8">
            <stop stopColor="#356271" stopOpacity=".52" />
            <stop offset=".72" stopColor="#061e29" stopOpacity=".78" />
            <stop offset="1" stopColor="#001019" stopOpacity=".94" />
          </radialGradient>
        </defs>
        <circle
          cx="130"
          cy="130"
          r="126"
          stroke="#b4d4db"
          strokeOpacity=".34"
          strokeDasharray="1 3"
        />
        <circle
          cx="130"
          cy="130"
          r="118"
          fill="url(#ddGlass)"
          stroke="url(#ddGold)"
          strokeWidth="1.6"
        />
        <circle
          cx="130"
          cy="130"
          r="113"
          stroke="#f6c689"
          strokeOpacity=".45"
        />
        {Array.from({ length: 60 }, (_, i) => (
          <line
            key={i}
            x1="130"
            y1="24"
            x2="130"
            y2={i % 5 ? 28 : 35}
            transform={"rotate(" + i * 6 + " 130 130)"}
            stroke={i % 5 ? "#b6c8c9" : "#ffd499"}
            strokeWidth={i % 5 ? 1 : 2}
          />
        ))}
        <g fill="#ffe7c5" fontSize="14" fontFamily="Inter" textAnchor="middle">
          <text x="130" y="53">
            12
          </text>
          <text x="212" y="135">
            3
          </text>
          <text x="130" y="216">
            6
          </text>
          <text x="48" y="135">
            9
          </text>
        </g>
        <g strokeLinecap="round">
          <line
            x1="130"
            y1="130"
            x2="130"
            y2="78"
            transform={"rotate(" + hh + " 130 130)"}
            stroke="#fff4db"
            strokeWidth="5"
          />
          <line
            x1="130"
            y1="130"
            x2="130"
            y2="55"
            transform={"rotate(" + mm + " 130 130)"}
            stroke="#fff4db"
            strokeWidth="3"
          />
          <g
            className="dd-sweep"
            style={{ animationDelay: "-" + second + "s" }}
          >
            <line
              x1="130"
              y1="149"
              x2="130"
              y2="30"
              stroke="#ffb968"
              strokeWidth="1.4"
            />
            <circle cx="130" cy="35" r="3" fill="#ffd9a1" />
          </g>
        </g>
        <circle cx="130" cy="130" r="6" fill="#ffcb8d" />
        <circle cx="130" cy="130" r="2.5" fill="#422c1e" />
      </svg>
    </div>
  );
}
export function DailyDesk({
  brand,
  openOpportunities,
}: {
  brand: ReactNode;
  openOpportunities: () => void;
}) {
  const [seed] = useState(loadDesk);
  const [desk, setDesk] = useState(seed.desk),
    [issue, warn] = useState(seed.error);
  const disk = useRef(seed.raw);
  useEffect(() => {
    if (!issue) updatePhone(desk);
  }, [desk, issue]);
  const [now, setNow] = useState(() => new Date());
  const today = keyOf(now);
  const [starter, setStarter] = useState("");
  const [tab, changeTab] = useState<Tab>(
      location.hash === "#daily"
        ? "plan"
        : location.hash === "#studio"
          ? "studio"
          : "hub",
    ),
    [date, pick] = useState(today),
    [note, type] = useState(""),
    [filter, search] = useState("");
  const [modal, show] = useState<Editor | "settings" | "ask" | null>(null);
  const [question, ask] = useState("");
  function askAbout(text: string) {
    ask(text);
    show("ask");
  }
  const [message, say] = useState(""),
    [backup, undo] = useState<Desk>();
  const [length, choose] = useState(30);
  const [help, hint] = useState("");
  const [scroll, jump] = useState(0);
  const board = useRef<HTMLDivElement>(null),
    lastToday = useRef(today);
  const alertTimer = useRef(0);
  const [dismissed, dismiss] = useState("");
  function inform(text: string) {
    say(text);
    window.clearTimeout(alertTimer.current);
    alertTimer.current = window.setTimeout(() => {
      say("");
      undo(undefined);
    }, 6500);
  }
  useEffect(() => {
    const tick = () => setNow(new Date());
    const t = window.setInterval(tick, 30000);
    function resync(e: StorageEvent) {
      if (e.key !== dayStore && e.key !== null) return;
      const result = loadDesk();
      disk.current = result.raw;
      setDesk(result.desk);
      warn(result.error);
      show(null);
      undo(undefined);
      inform("Plan updated in another tab.");
    }
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("storage", resync);
    return () => {
      window.clearInterval(t);
      window.clearTimeout(alertTimer.current);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("storage", resync);
    };
  }, []);
  useEffect(() => {
    if (lastToday.current !== today) {
      if (date === lastToday.current) pick(today);
      lastToday.current = today;
    }
  }, [today, date]);
  useEffect(() => {
    if (scroll) board.current?.scrollIntoView({ block: "start" });
  }, [scroll]);
  function save(
    next: Desk,
    text: string,
    day?: string,
    canUndo = true,
    requireStorage = false,
  ) {
    if (
      seed.raw &&
      seed.error &&
      disk.current === seed.raw &&
      text !== "Daily planner cleared." &&
      text !== "Planner restored."
    ) {
      show(null);
      inform("Open settings to restore or clear unreadable data.");
      return;
    }
    try {
      const last = localStorage.getItem(dayStore);
      if (last !== disk.current) {
        const saved = loadDesk();
        disk.current = saved.raw;
        setDesk(saved.desk);
        warn(saved.error);
        show(null);
        inform("Another tab updated this planner. Check the latest tasks.");
        return;
      }
      if (text === "Daily planner cleared.") {
        localStorage.removeItem(dayStore);
        disk.current = null;
      } else {
        const raw = JSON.stringify(next);
        parseDesk(raw);
        localStorage.setItem(dayStore, raw);
        disk.current = raw;
      }
      warn("");
    } catch {
      if (requireStorage) return false;
      warn("Changes are temporary. Back up this plan before leaving.");
    }
    if (day && validDay(day)) {
      pick(day);
      changeTab("plan");
      jump((n) => n + 1);
    }
    if (text === "Daily planner cleared.") {
      type("");
      search("");
      pick(today);
      changeTab("plan");
    }
    undo(canUndo ? desk : undefined);
    setDesk(next);
    show(null);
    hint("");
    inform(text);
    return true;
  }
  function review(text: string) {
    if (isQuestion(text)) return askAbout(text.trim());
    try {
      const proposals = parseNote(
        text,
        today,
        date,
        desk.learn ? desk.tasks : [],
      );
      show({ proposals });
      hint("");
    } catch (e) {
      hint(e instanceof Error ? e.message : "Check your note.");
    }
  }
  function edit(task: Task) {
    show({
      proposals: [{ draft: task, source: "", warnings: [] }],
      edit: task,
    });
  }
  const plan = useMemo(() => planDay(desk, date, now), [desk, date, now]),
    min = minutesNow(now);
  const ready = useMemo(
    () => nextSlot(desk, date < today ? today : date, length, now),
    [desk, date, today, length, now],
  );
  const focus = useMemo(
    () => focusChoice(desk, plan, length, now),
    [desk, plan, length, now],
  );
  const late = pending(desk, today);
  const soon = desk.alerts
    ? desk.tasks.filter(
        (t) =>
          openOn(t, today) &&
          t.kind === "at" &&
          t.time >= min &&
          t.time <= min + 10,
      )
    : [];
  const noticeKey = soon.map((t) => t.id + t.time).join(" ") + today;
  const first = offset(date, -((dateOf(date).getDay() + 6) % 7));
  const dayList = Array.from({ length: 7 }, (_, i) => offset(first, i));
  const visible = desk.tasks
    .filter(
      (task) =>
        (tab !== "routines" || task.repeat !== "once") &&
        (task.title + " " + task.category)
          .toLowerCase()
          .includes(filter.trim().toLowerCase()),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time);
  const open = plan.slots.filter((s) => !s.clash);
  const count = open.length + plan.problems.length + plan.done.length;
  const title =
    date === today
      ? "Today"
      : date === offset(today, 1)
        ? "Tomorrow"
        : shortDate(date);
  const DayIcon = now.getHours() < 6 || now.getHours() > 18 ? Moon : Sun;
  function resolve(p: Problem, from = date) {
    const dest = p.proposal;
    if (!dest) return;
    const t = p.task;
    if (
      !confirm(
        "Set “" +
          t.title +
          "” for " +
          describe(dest.date, dest.time) +
          "? " +
          (t.kind === "at"
            ? "Only your plan changes. Arrange any real appointment separately."
            : t.kind === "by"
              ? "This changes the plan only. Your original deadline still applies."
              : "This sets a fixed time for this occurrence."),
      )
    )
      return;
    try {
      save(
        move(desk, t.id, from, dest.date, dest.time, uid()),
        "Time changed.",
        dest.date,
      );
    } catch (e) {
      inform(e instanceof Error ? e.message : "Choose a different time.");
    }
  }
  function row(t: Task, caption: string, day: string, done = false, info = "") {
    const Symbol = symbols[t.category];
    return (
      <div className={"dd-line" + (done ? " is-done" : "")} key={t.id}>
        {tab !== "plan" && t.repeat !== "once" ? (
          <Repeat2 />
        ) : (
          <button
            className="dd-check"
            aria-label={(done ? "Reopen " : "Complete ") + t.title}
            onClick={() =>
              save(
                complete(desk, t.id, day),
                done ? "Task reopened." : "Marked complete.",
              )
            }
          >
            {done ? <CheckCircle2 /> : <Circle />}
          </button>
        )}
        <button className="dd-task" onClick={() => edit(t)}>
          <strong>{t.title}</strong>
          <small>
            <Symbol />
            {t.category} · {caption}
            {t.repeat !== "once" && " · " + recLabel[t.repeat]}
            {t.urgent && " · Priority"}
          </small>
        </button>
        {info && <b className="dd-stamp">{info}</b>}
        <button
          className="icon"
          aria-label={"Edit " + t.title}
          onClick={() => edit(t)}
        >
          <PenLine />
        </button>
      </div>
    );
  }
  function view(key: Tab) {
    setStarter("");
    changeTab(key);
    search("");
    if (key === "plan") pick(today);
    window.scrollTo({ top: 0 });
  }
  function select(s: string) {
    if (validDay(s)) pick(s);
  }
  function create(day = date, start?: number, dur = 20) {
    show({ proposals: [newItem(day, start, dur)] });
  }
  return (
    <div className="dd">
      <header
        className={"summit dd-hero" + (tab !== "plan" ? " dd-compact" : "")}
      >
        <div className="wrap top">
          <button
            className="brand"
            aria-label="SourceTrail V9"
            onClick={() => view("hub")}
          >
            {brand}SourceTrail<span>V9</span>
          </button>
          <nav aria-label="Daily planner">
            {tabs.map(([key, label, Icon]) => (
              <button
                key={key}
                className={tab === key ? "active" : ""}
                aria-current={tab === key ? "page" : undefined}
                onClick={() => view(key)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <div className="row dd-tools">
            <button
              className="dd-switch"
              onClick={openOpportunities}
              aria-label="Opportunities"
            >
              <Compass />
              <span>Opportunities</span>
            </button>
            <button
              className="icon"
              aria-label="Planner settings"
              onClick={() => show("settings")}
            >
              <SlidersHorizontal />
            </button>
          </div>
        </div>
        {tab === "plan" ? (
          <div className="wrap dd-scene">
            <div className="dd-lead">
              <div className="row dd-date">
                <DayIcon />
                {now.toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}{" "}
                <span>·</span> {niceTime(min)}
              </div>
              <h1>
                Plan your <em>day.</em>
              </h1>
              <p>
                Turn a list of errands, bills and appointments into a schedule.
              </p>
              <form
                className="dd-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  review(note);
                }}
              >
                <textarea
                  maxLength={4000}
                  rows={2}
                  value={note}
                  aria-label="Describe your tasks"
                  onChange={(e) => {
                    type(e.target.value);
                    hint("");
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.preventDefault();
                      review(note);
                    }
                  }}
                  placeholder="Pay the bill by 5 pm, buy groceries, call Mum at 6 pm…"
                />
                <button className="primary">
                  {isQuestion(note) ? (
                    <>
                      <MessageCircleQuestion />
                      Ask question
                    </>
                  ) : (
                    <>
                      <Sparkles /> Plan tasks
                    </>
                  )}
                </button>
              </form>
              {today !== date && (
                <small className="dd-use-date">
                  Tasks without a date go on {shortDate(date)}.
                </small>
              )}
              {help && (
                <small role="alert" className="dd-warn">
                  {help}
                </small>
              )}
              <div className="dd-chips">
                <button className="dd-ask-open" onClick={() => askAbout("")}>
                  <MessageCircleQuestion />
                  Ask my plan
                </button>
                <span>Try</span>
                {Object.entries(samples).map(([label, text]) => (
                  <button
                    key={label}
                    onClick={() => {
                      type(text);
                      review(text);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <SunDial now={now} />
          </div>
        ) : tab === "hub" || tab === "studio" ? (
          <div className="wrap v-pagehead">
            <div className="v-kicker">
              {tab === "hub" ? "SourceTrail · V9" : "Developer workspace"}
            </div>
            <h1>
              {tab === "hub" ? (
                <>
                  Your <em>assistant.</em>
                </>
              ) : (
                <>
                  Code <em>studio.</em>
                </>
              )}
            </h1>
            <p>
              {tab === "hub"
                ? "Plan the day, manage a small business or build something new."
                : "Generate a working app, review the code and take it with you."}
            </p>
          </div>
        ) : (
          <div className="wrap dd-pagehead">
            <h1>{tab === "all" ? "All tasks" : "Routines"}</h1>
            <p>
              {tab === "all"
                ? "Search across dates and edit the details of any saved task."
                : "Manage your repeating tasks in one place."}
            </p>
          </div>
        )}
      </header>
      <main className="wrap dd-body" ref={board}>
        {issue && (
          <p role="alert" className="dd-warn">
            {issue}
          </p>
        )}
        {!!soon.length && dismissed !== noticeKey && (
          <div role="status" className="dd-reminder">
            <AlarmClock />
            {soon.map((t) => niceTime(t.time) + " · " + t.title).join(" / ")}
            <button
              className="icon"
              aria-label="Dismiss alert"
              onClick={() => dismiss(noticeKey)}
            >
              <X />
            </button>
          </div>
        )}
        {tab === "hub" ? (
          <Hub
            savePlan={(d) =>
              save(d, "Agent tasks added.", undefined, true, true) === true
            }
            day={today}
            desk={desk}
            opportunities={openOpportunities}
            studio={(input) => {
              view("studio");
              setStarter(input);
            }}
            planner={(input) => {
              view("plan");
              type(input);
            }}
          />
        ) : tab === "studio" ? (
          <Studio start={starter} />
        ) : tab === "plan" ? (
          <>
            <div className="dd-week">
              <button
                className="icon"
                aria-label="Previous week"
                onClick={() => select(offset(date, -7))}
              >
                <ChevronLeft />
              </button>
              {dayList.map((key) => {
                const dateObj = dateOf(key),
                  n = desk.tasks.filter((t) => openOn(t, key)).length;
                return (
                  <button
                    key={key}
                    className={
                      "dd-datepick" +
                      (date === key ? " chosen" : "") +
                      (today === key ? " actual" : "")
                    }
                    onClick={() => select(key)}
                    aria-label={shortDate(key) + ", " + n + " open tasks"}
                    aria-pressed={date === key}
                  >
                    <span>
                      {dateObj.toLocaleDateString("en-GB", {
                        weekday: "short",
                      })}
                    </span>
                    <b>{dateObj.getDate()}</b>
                    {n > 0 && <i />}
                  </button>
                );
              })}
              <button
                className="icon"
                aria-label="Next week"
                onClick={() => select(offset(date, 7))}
              >
                <ChevronRight />
              </button>
            </div>
            <div className="dd-layout">
              <section>
                <div className="dd-heading">
                  <h2>
                    {title}
                    <span>
                      {count > 0 ? " · " + plan.done.length + "/" + count : ""}
                    </span>
                  </h2>
                  <label className="dd-jump icon" title="Jump to date">
                    <CalendarDays />
                    <input
                      aria-label="Jump to date"
                      type="date"
                      min="1900-01-01"
                      max="2199-12-31"
                      value={date}
                      onChange={(e) => select(e.target.value)}
                    />
                  </label>
                  {today !== date && (
                    <button className="text" onClick={() => select(today)}>
                      Today
                    </button>
                  )}
                  <button className="secondary" onClick={() => create()}>
                    <Plus />
                    Add task
                  </button>
                </div>
                {!!plan.problems.length && (
                  <div className="dd-problems">
                    <b className="row">
                      <CircleAlert />
                      Needs attention · {plan.problems.length}
                    </b>
                    {plan.problems.map((p) => (
                      <div className="dd-conflict" key={p.task.id}>
                        <strong>
                          {p.task.title} · {timeInfo(p.task)}
                        </strong>
                        <p>{p.reason}</p>
                        <div className="dd-actions">
                          {p.proposal && (
                            <button
                              className="dd-propose"
                              onClick={() => resolve(p)}
                            >
                              Move to{" "}
                              {p.proposal.date === date
                                ? niceTime(p.proposal.time)
                                : describe(p.proposal.date, p.proposal.time)}
                            </button>
                          )}
                          <button className="text" onClick={() => edit(p.task)}>
                            Edit
                          </button>
                          <button
                            className="text"
                            onClick={() =>
                              save(
                                complete(desk, p.task.id, date),
                                "Marked complete.",
                              )
                            }
                          >
                            Done
                          </button>
                          {p.task.repeat !== "once" && (
                            <button
                              className="text"
                              onClick={() =>
                                save(
                                  {
                                    ...desk,
                                    tasks: desk.tasks.map((t) =>
                                      t === p.task
                                        ? {
                                            ...t,
                                            skip: [...t.skip, date].slice(
                                              -3600,
                                            ),
                                          }
                                        : t,
                                    ),
                                  },
                                  "Skipped one occurrence.",
                                )
                              }
                            >
                              Skip once
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {!count && (
                  <div className="dd-empty">
                    <CalendarPlus />
                    <div>
                      <h3>
                        {date === today
                          ? "Your day is open"
                          : "No tasks on this date"}
                      </h3>
                      <p>
                        Start with a note above or try a sample. Review the
                        suggested times before saving.
                      </p>
                      <button
                        className="text"
                        onClick={() => {
                          type(samples.Clash);
                          review(samples.Clash);
                        }}
                      >
                        Try two overlapping appointments
                      </button>
                    </div>
                  </div>
                )}
                {!!open.length && (
                  <div className="dd-lines">
                    {open.map((s) =>
                      row(
                        s.task,
                        s.task.duration + " min · " + s.note,
                        date,
                        false,
                        niceTime(s.start),
                      ),
                    )}
                  </div>
                )}
                {!!plan.done.length && (
                  <details open className="dd-done">
                    <summary>Completed · {plan.done.length}</summary>
                    {plan.done.map((t) => row(t, timeInfo(t), date, true))}
                  </details>
                )}
                {!!open.length && (
                  <div className="dd-export">
                    <button
                      className="text"
                      onClick={() =>
                        download(
                          "SourceTrail-" + date + ".ics",
                          calendar(plan),
                          "text/calendar;charset=utf-8",
                        )
                      }
                    >
                      <Download />
                      Export day to calendar
                    </button>
                    <small>
                      Imports {open.length} planned{" "}
                      {open.length === 1 ? "task" : "tasks"} with 10-minute
                      reminders. Your calendar controls alerts.
                    </small>
                  </div>
                )}
                {date === today && !!late.length && (
                  <details className="dd-done" open>
                    <summary>
                      Still open from earlier days · {late.length}
                    </summary>
                    {late.map((t) => (
                      <div key={t.id} className="dd-overdue">
                        {row(t, shortDate(t.date), t.date)}
                        <button
                          className="text"
                          onClick={() => {
                            const gap = nextSlot(desk, today, t.duration, now);
                            if (!gap)
                              return inform(
                                "No time available in the next seven days.",
                              );
                            resolve(
                              { task: t, reason: "Overdue", proposal: gap },
                              t.date,
                            );
                          }}
                        >
                          Find a new time
                        </button>
                      </div>
                    ))}
                  </details>
                )}
              </section>
              <aside className="dd-side">
                <div className="dd-free">
                  <div className="dd-heading">
                    <h3 className="row">
                      <Clock3 />
                      Find time
                    </h3>
                    <button
                      className="icon"
                      aria-label="Planning hours"
                      onClick={() => show("settings")}
                    >
                      <SlidersHorizontal />
                    </button>
                  </div>
                  <div className="dd-length">
                    {[15, 30, 45, 60].map((n) => (
                      <button
                        key={n}
                        onClick={() => choose(n)}
                        aria-pressed={n === length}
                      >
                        {n} min
                      </button>
                    ))}
                  </div>
                  {ready ? (
                    <>
                      <b>
                        {ready.date === today
                          ? "Today"
                          : ready.date === offset(today, 1)
                            ? "Tomorrow"
                            : shortDate(ready.date)}{" "}
                        · {niceTime(ready.time)}
                      </b>
                      <small>
                        First free block in your plan, within{" "}
                        {clock(desk.start)}–{clock(desk.end)}.
                      </small>
                      <button
                        className="text"
                        onClick={() => create(ready.date, ready.time, length)}
                      >
                        <CalendarPlus />
                        Use this time
                      </button>
                    </>
                  ) : (
                    <p>No matching block in the next seven days.</p>
                  )}
                  {focus && (
                    <div className="dd-focus" aria-live="polite">
                      <small>What fits in {length} minutes?</small>
                      <b>{focus.task.title}</b>
                      <small>
                        {shortDate(date)} · {niceTime(focus.start)}–
                        {niceTime(focus.end)}
                        <br />
                        {focus.reason}
                      </small>
                      <button
                        className="text"
                        onClick={() =>
                          resolve({
                            task: focus.task,
                            reason: focus.reason,
                            proposal: { time: focus.start, date },
                          })
                        }
                      >
                        <Clock3 /> Fix this time
                      </button>
                    </div>
                  )}
                </div>
                <div className="dd-how">
                  <b className="row">
                    <Lightbulb />
                    How the planner works
                  </b>
                  <p>
                    It keeps appointments fixed and fits flexible tasks around
                    them. Short deadlines and priority tasks come first. Only
                    tasks in Daily are considered.
                  </p>
                </div>
              </aside>
            </div>
          </>
        ) : (
          <>
            <div className="dd-find">
              <label>
                <Search />
                <input
                  type="search"
                  placeholder="Search titles or areas"
                  aria-label="Search tasks"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <button
                className="primary"
                onClick={() => {
                  const p = newItem(today);
                  if (tab === "routines") p.draft.repeat = "daily";
                  show({ proposals: [p] });
                }}
              >
                <Plus />
                {tab === "routines" ? "New routine" : "Add task"}
              </button>
            </div>
            {!visible.length && (
              <div className="dd-empty">
                <ListChecks />
                <div>
                  <h3>
                    {filter
                      ? "No matching tasks"
                      : tab === "all"
                        ? "Your list is empty"
                        : "No routines yet"}
                  </h3>
                  <p>
                    {filter
                      ? "Try another word."
                      : "Add your first task to start planning."}
                  </p>
                </div>
              </div>
            )}
            {visible.map((t) => (
              <div className="dd-library" key={t.id}>
                {row(
                  t,
                  shortDate(t.date) + " · " + timeInfo(t),
                  t.date,
                  t.done.includes(t.date) && t.repeat === "once",
                )}
                <button
                  className="text"
                  onClick={() => {
                    changeTab("plan");
                    pick(nextOccurrence(t, today));
                    jump((n) => n + 1);
                  }}
                >
                  View day
                </button>
              </div>
            ))}
          </>
        )}
      </main>
      <div className="wrap dd-footer">
        <span className="row">
          <ShieldCheck />
          {issue ? "Temporary changes" : "Stored on this device"}
        </span>
        <button className="text" onClick={() => show("settings")}>
          Backups & settings
        </button>
      </div>
      {message && (
        <div className="dd-pop" role="status">
          {message}
          {backup && (
            <button onClick={() => save(backup, "Undone.", undefined, false)}>
              Undo
            </button>
          )}
          <button
            className="icon"
            aria-label="Dismiss message"
            onClick={() => say("")}
          >
            <X />
          </button>
        </div>
      )}
      {modal && modal === "settings" && (
        <SettingsDialog desk={desk} save={save} close={() => show(null)} />
      )}
      {modal === "ask" && (
        <AskDay
          initial={question}
          desk={desk}
          day={date}
          now={now}
          close={() => show(null)}
          open={(r) => {
            show(null);
            if (isQuestion(note)) type("");
            if (r.slot) create(r.day, r.slot.start, r.slot.duration);
            else {
              pick(r.day);
              changeTab("plan");
              jump((n) => n + 1);
            }
          }}
        />
      )}
      {modal && typeof modal !== "string" && (
        <EditorDialog
          value={modal}
          desk={desk}
          save={(next, text, day) => {
            if (modal.proposals.some((x) => x.source)) type("");
            save(next, text, day);
          }}
          close={() => show(null)}
        />
      )}
    </div>
  );
}
