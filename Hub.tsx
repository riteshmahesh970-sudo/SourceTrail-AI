import { AgentCenter, AgentEntry, memoryKey } from "./AgentCenter.tsx";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  AudioLines,
  Boxes,
  Braces,
  CalendarClock,
  CalendarPlus,
  SlidersHorizontal,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Download,
  Goal,
  Mail,
  Mic,
  Plane,
  Plus,
  Radio,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  bookKey,
  blankBook,
  briefToday,
  compose,
  devices,
  loadBook,
  money,
  route,
  rupees,
  ticket,
  totals,
  type Tool,
  type Book,
  type Trip,
  type Message,
} from "./actions.ts";
import { Bills } from "./Bills.tsx";
import { CheckoutPanel } from "./CheckoutPanel.tsx";
import { returned } from "./bills.ts";
import { native, isAndroid } from "./mobile.ts";
import { api, local, download } from "./ui.tsx";
import { uid } from "./DayEditor.tsx";
import { Setup } from "./Setup.tsx";
import {
  firstVisit,
  dismissSetup,
  agendaDraft,
  emailForPlan,
  storeAddress,
  calendarEntry,
} from "./connections.ts";
import { shortDate, offset, niceTime } from "./dayIntent.ts";
import { planDay, calendar, type Desk } from "./dayPlan.ts";
const cards = [
  [
    "Personal",
    "Goals & memory",
    "Set a focus and keep preferences on this device.",
    Goal,
  ],
  [
    "Messages",
    "Email & WhatsApp",
    "Prepare a message and check the recipient.",
    Mail,
  ],
  ["Money", "Money", "Log expenses and see your monthly balance.", Wallet],
  ["Business", "Business", "Track stock and customer follow-ups.", Boxes],
  [
    "Travel",
    "Travel",
    "Track tickets, departure times and booking references.",
    Plane,
  ],
  [
    "Payments",
    "Pay a bill",
    "Review UPI payments and track recurring bills.",
    CreditCard,
  ],
  [
    "Devices",
    "Device controls",
    "Open apps, maps, timers and settings.",
    Smartphone,
  ],
  [
    "Automation",
    "Automation",
    "Manage daily briefings, trip and bill alerts.",
    Radio,
  ],
  ["Studio", "Code studio", "Build a website with a local database.", Braces],
] as const;
const prompts = [
  "Build a booking app",
  "Log an expense",
  "Send a WhatsApp message",
  "Open maps",
];
function initial() {
  try {
    const text = localStorage.getItem(bookKey);
    return { book: text ? loadBook(text) : blankBook(), temporary: false };
  } catch {
    return { book: blankBook(), temporary: true };
  }
}
export function syncPhone(d: Desk, b: Book) {
  if (!isAndroid()) return;
  const insight = briefToday(b);
  return native("sync", {
    tasks: d.tasks.map((t) => ({
      title: t.title,
      date: t.date,
      repeat: t.repeat,
      kind: t.kind,
      time: t.time,
      skip: t.skip,
      done: t.done,
    })),
    bills: b.bills
      .filter((x) => x.state !== "recorded")
      .map((x) => ({ day: x.due, check: x.state !== "open" })),
    trips: b.trips.map((x) => ({
      day: x.day,
      time: x.departure || "",
      booked: x.confirmed,
    })),
    low: insight.low.length,
    follow: b.clients.map((c) => c.day),
  });
}
export function updatePhone(d: Desk) {
  if (isAndroid())
    try {
      syncPhone(d, initial().book);
    } catch {}
}
function openURL(url: string) {
  if (isAndroid()) {
    if (native("open", { url }) !== "ok")
      throw Error("No compatible app was found. Check your installed apps.");
  } else if (url.startsWith("https://"))
    window.open(url, "_blank", "noopener,noreferrer");
  else window.location.assign(url);
}
const blank = route("");
function value(f: FormData, k: string) {
  return String(f.get(k) || "").trim();
}
const languages = { "en-IN": "English", "hi-IN": "हिन्दी", "kn-IN": "ಕನ್ನಡ" };
const speechHints = {
  "en-IN": "Try “show expenses” or “open camera”.",
  "hi-IN": "कहें “खर्च” या “कैमरा खोलो”।",
  "kn-IN": "“ಖರ್ಚು” ಅಥವಾ “ಕ್ಯಾಮೆರಾ” ಎಂದು ಹೇಳಿ.",
};
function MessagePanel({ initial }: { initial: Message }) {
  const [m, change] = useState(initial),
    [review, check] = useState(false),
    [info, say] = useState(""),
    [busy, wait] = useState(false);
  function patch(data: Partial<Message>) {
    change({ ...m, ...data });
    check(false);
    say("");
  }
  function approve() {
    try {
      compose(m);
      check(true);
    } catch (e) {
      say((e as Error).message);
    }
  }
  async function direct() {
    if (busy || !review) return;
    wait(true);
    say("");
    try {
      const a = await api("/api/outbox/prepare", m);
      if (!a.ready) {
        say(a.reason || "This channel is not configured.");
        return;
      }
      if (
        !confirm(
          "Send once from " +
            a.sender +
            " to " +
            m.recipient +
            " now?\n" +
            m.subject +
            "\n" +
            m.body,
        )
      )
        return;
      check(false);
      const result = await api("/api/outbox/send", { id: a.id });
      say(
        result.accepted
          ? "Provider accepted the message. Delivery is unconfirmed."
          : "Delivery is unknown. Check your provider before trying again.",
      );
    } catch {
      say("No confirmation. Check your provider before retrying.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="v-chips">
        {(["Email", "WhatsApp"] as const).map((x) => (
          <button
            key={x}
            aria-pressed={m.channel === x}
            disabled={busy}
            onClick={() => patch({ channel: x, recipient: "", subject: "" })}
          >
            {x}
          </button>
        ))}
      </div>
      <fieldset disabled={busy}>
        <label>
          {m.channel === "Email"
            ? "Email address"
            : "WhatsApp number with country code"}
          <input
            type={m.channel === "Email" ? "email" : "tel"}
            maxLength={200}
            value={m.recipient}
            onChange={(e) => patch({ recipient: e.target.value })}
            placeholder={m.channel === "Email" ? "name@example.org" : "+91…"}
          />
        </label>
        {m.channel === "Email" && (
          <label>
            Subject
            <input
              maxLength={140}
              value={m.subject}
              onChange={(e) => patch({ subject: e.target.value })}
            />
          </label>
        )}
        <label>
          Message
          <textarea
            value={m.body}
            maxLength={1200}
            onChange={(e) => patch({ body: e.target.value })}
          />
        </label>
        <button
          className="text"
          onClick={() =>
            patch({
              body: "Hi, just following up on our last conversation. Do you have an update when you get a chance?",
              subject: "Following up",
            })
          }
        >
          Use follow-up draft
        </button>
        {!review ? (
          <button className="primary" onClick={approve}>
            Review message
            <ChevronRight />
          </button>
        ) : (
          <div className="v-review">
            <b>
              {m.channel} · {m.recipient}
            </b>
            <p>{m.subject}</p>
            <p>{m.body}</p>
            <small>
              {m.channel === "WhatsApp"
                ? "Opening WhatsApp shares this number and text with WhatsApp. "
                : ""}
              Check the draft in your app and tap Send there.
            </small>
            <div className="v-row">
              <button
                className="primary"
                onClick={() => {
                  try {
                    openURL(compose(m));
                    say("Handoff requested. Check your messaging app to send.");
                  } catch (e) {
                    say((e as Error).message);
                  }
                }}
              >
                <ArrowUpRight />
                Open {m.channel}
              </button>
              {local && (
                <button className="secondary" onClick={() => void direct()}>
                  <Send />
                  Send via configured provider
                </button>
              )}
            </div>
          </div>
        )}
      </fieldset>
      {info && (
        <p className="v-notice" role="status">
          {info}
        </p>
      )}
      <small>
        Direct delivery requires desktop SMTP or WhatsApp Business
        configuration. Use it only for recipients who expect your message.
      </small>
    </>
  );
}
export function Hub({
  savePlan,
  desk,
  day,
  planner,
  studio,
  opportunities,
}: {
  savePlan: (d: Desk) => boolean;
  desk: Desk;
  day: string;
  planner: (text: string) => void;
  studio: (text: string) => void;
  opportunities: () => void;
}) {
  const [seed] = useState(initial);
  const [agent, showAgent] = useState<
    "agent" | "models" | "permissions" | undefined
  >(() =>
    location.hash === "#agent"
      ? "agent"
      : location.hash === "#models"
        ? "models"
        : undefined,
  );
  const [setup, showSetup] = useState(firstVisit);
  const [eventId, chooseEvent] = useState("");
  const [b, set] = useState(seed.book),
    [tool, select] = useState<Tool>(),
    [query, type] = useState(""),
    [parsed, parse] = useState(blank);
  const [text, say] = useState(""),
    [language, choose] = useState(b.language),
    [speaking, busy] = useState(false),
    [date, month] = useState(day.slice(0, 7));
  const [clock, tick] = useState("08:00"),
    [running, enable] = useState(false);
  const [health, inspect] = useState<{
    due: number;
    last: number;
    support: boolean;
    agenda: boolean;
    exported: number;
    agendaProblem: boolean;
    late: number;
  }>();
  const [refTrip, linkTrip] = useState<string>();
  const voice = useRef<{ abort: () => void } | null>(null);
  const insight = briefToday(b, day),
    balance = totals(b, date),
    plan = planDay(desk, day);
  const android = isAndroid();
  const available = plan.slots.filter((s) => !s.clash);
  const current = useRef({ desk, b });
  current.current = { desk, b };
  function rearm() {
    try {
      return syncPhone(current.current.desk, current.current.b) === "ok"
        ? "Android schedule saved."
        : "Could not refresh the schedule. Check Android settings.";
    } catch {
      return "Could not refresh alerts. Try again.";
    }
  }
  function turnOn(time: string) {
    const r = native("enable", { time });
    if (r === "permission")
      return "Allow notifications if you want alerts. Check the status after returning from Android settings.";
    if (r !== "ok")
      return "Could not enable alerts. Check notification settings.";
    const result = rearm();
    phoneState();
    return result;
  }
  function phoneState() {
    if (android) {
      try {
        const s = JSON.parse(native("status"));
        enable(s.enabled);
        inspect(s);
        tick(s.time || "08:00");
      } catch {}
    }
  }
  useEffect(() => {
    function callback() {
      if (!android) return;
      try {
        const data = JSON.parse(native("result") || "{}");
        if (!data.ref) return;
        const prev = initial().book,
          next = returned(prev, data.ref, data.status);
        if (next !== prev) localStorage.setItem(bookKey, JSON.stringify(next));
        set(next);
        native("consume", { ref: data.ref });
        select("Payments");
        say(
          "Payment app returned. Verify the bank and biller records before marking this paid.",
        );
      } catch {}
    }
    const receive = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      busy(false);
      if (detail?.payment) callback();
      if (detail?.enabled) say(rearm());
      if (detail?.text) type(detail.text.slice(0, 600));
      if (detail?.message) say(detail.message);
      phoneState();
    };
    const reload = (e: StorageEvent) => {
      if (e.key === bookKey) {
        set(initial().book);
        say("Assistant data changed in another tab.");
      }
    };
    callback();
    window.addEventListener("st-native", receive);
    window.addEventListener("storage", reload);
    phoneState();
    return () => {
      voice.current?.abort();
      window.removeEventListener("st-native", receive);
      window.removeEventListener("storage", reload);
    };
  }, []);
  function save(
    next: Book,
    message = "Saved on this device.",
    persist = false,
  ) {
    let clean: Book;
    try {
      clean = loadBook(JSON.stringify(next));
    } catch (e) {
      say((e as Error).message);
      return false;
    }
    try {
      if (seed.temporary) throw Error();
      if (persist && JSON.stringify(initial().book) !== JSON.stringify(b)) {
        say("Another tab changed your records. Reopen this screen.");
        set(initial().book);
        return false;
      }
      localStorage.setItem(bookKey, JSON.stringify(clean));
      set(clean);
      say(message);
      try {
        const r = syncPhone(desk, clean);
        if (android && r !== "off" && r !== "ok")
          say("Records saved, but Android could not refresh alerts.");
      } catch {
        say("Records saved, but Android could not refresh alerts.");
      }
    } catch {
      if (persist) {
        say("Local storage is unavailable. Nothing submitted.");
        return false;
      }
      set(clean);
      say("Temporary changes only. Export before leaving this page.");
    }
    return true;
  }
  function go(t?: Tool, r = blank) {
    say("");
    linkTrip(undefined);
    parse(r);
    if (t === "Studio") return studio(r.prompt);
    if (t === "Planner") return planner(r.prompt);
    if (t === "Opportunities") return opportunities();
    select(t);
    window.scrollTo({ top: 0 });
  }
  function run() {
    const r = route(query);
    if (!r.tool)
      return say(
        "Try naming a task, a payment, a message or an app to build. You can also choose a tool below.",
      );
    go(r.tool, r);
  }
  function listen() {
    if (speaking) {
      voice.current?.abort();
      busy(false);
      return;
    }
    if (
      !confirm(
        "Speech recognition may use your device provider. Avoid speaking private details. Continue?",
      )
    )
      return;
    if (android) {
      if (native("voice", { language }) === "ok") busy(true);
      else say("No compatible speech app found.");
      return;
    }
    const w = window as any;
    const R = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!R)
      return say("Use the microphone on your keyboard or type a request.");
    try {
      const rec = new R();
      voice.current = rec;
      rec.lang = language;
      rec.onresult = (e: any) =>
        type(String(e.results[0][0].transcript).slice(0, 600));
      rec.onend = () => busy(false);
      rec.onerror = () => {
        busy(false);
        say("Could not hear that. Type or use keyboard dictation.");
      };
      rec.start();
      busy(true);
    } catch {
      busy(false);
      say("Microphone unavailable.");
    }
  }
  function speak() {
    const line =
      language === "hi-IN"
        ? "आज के काम " + plan.slots.length + ". ध्यान दें " + plan.problems.length
        : language === "kn-IN"
          ? "ಇಂದಿನ ಕೆಲಸಗಳು " +
            plan.slots.length +
            ". ಪರಿಶೀಲಿಸಿ " +
            plan.problems.length
          : "Today has " +
            plan.slots.length +
            " planned slots and " +
            plan.problems.length +
            " issues. " +
            insight.summary;
    if (android) {
      if (native("speak", { language, line }) !== "ok")
        say("Speech output unavailable.");
      return;
    }
    if (!window.speechSynthesis) return say("Speech output unavailable.");
    const u = new SpeechSynthesisUtterance(line);
    u.lang = language;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }
  function handle(fn: (data: FormData) => boolean) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      try {
        if (fn(new FormData(e.currentTarget))) e.currentTarget.reset();
      } catch (err) {
        say((err as Error).message);
      }
    };
  }
  function remove(k: "ledger" | "stock" | "clients" | "trips", id: string) {
    if (confirm("Remove this entry from your assistant?"))
      save({ ...b, [k]: b[k].filter((x) => x.id !== id) }, "Entry removed.");
  }
  function renderList(
    k: "ledger" | "stock" | "clients" | "trips",
    id: string,
    first: string,
    second: string,
    buttons?: React.ReactNode,
  ) {
    return (
      <div className="v-line" key={id}>
        <div>
          <b>{first}</b>
          <small>{second}</small>
        </div>
        {buttons}
        <button
          aria-label={"Remove " + first}
          className="icon"
          onClick={() => remove(k, id)}
        >
          <Trash2 />
        </button>
      </div>
    );
  }
  if (agent && !tool)
    return (
      <AgentCenter
        start={agent}
        goal={query}
        desk={desk}
        book={b}
        save={savePlan}
        send={(msg) => {
          showAgent(undefined);
          go("Messages", { ...blank, msg });
        }}
        exit={() => {
          showAgent(undefined);
          if (location.hash === "#agent" || location.hash === "#models")
            try {
              history.replaceState(
                null,
                "",
                location.pathname + location.search,
              );
            } catch {}
          window.scrollTo({ top: 0 });
        }}
      />
    );
  if (setup && !tool)
    return (
      <Setup
        alias={b.alias}
        language={language}
        clock={clock}
        running={running}
        temporary={seed.temporary}
        preferences={(alias, language) => {
          if (
            !seed.temporary &&
            (alias !== b.alias || language !== b.language)
          ) {
            if (
              !save(
                {
                  ...b,
                  alias,
                  language,
                  remember: !!alias || language !== "en-IN",
                },
                "Preferences saved.",
                true,
              )
            )
              return false;
          }
          choose(language);
          return true;
        }}
        enable={turnOn}
        disable={() => {
          native("disable");
          phoneState();
        }}
        exit={(destination) => {
          dismissSetup();
          showSetup(false);
          say("");
          window.scrollTo({ top: 0 });
          if (destination === "models") showAgent("models");
          if (destination === "plan") planner("");
          if (destination === "studio") studio("");
        }}
      />
    );
  const active = cards.find((c) => c[0] === tool);
  const useDate = /tomorrow/i.test(parsed.prompt) ? offset(day, 1) : day;
  return (
    <div className="v-hub">
      {!tool ? (
        <div className="v-space v-intro">
          <div className="v-card">
            <div className="v-row">
              <button
                className="text"
                onClick={() => {
                  showSetup(true);
                  window.scrollTo({ top: 0 });
                }}
              >
                <SlidersHorizontal />
                Setup &amp; apps
              </button>
              <select
                className="v-lang"
                aria-label="Voice language"
                value={language}
                onChange={(e) => choose(e.target.value)}
              >
                {Object.entries(languages).map(([l, n]) => (
                  <option value={l} key={l}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <AgentEntry
              open={(view) => {
                showAgent(view);
                window.scrollTo({ top: 0 });
              }}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run();
              }}
            >
              <textarea
                aria-label="Assistant request"
                value={query}
                maxLength={600}
                onChange={(e) => type(e.target.value)}
                placeholder="Book a train from Bengaluru to Mysuru tomorrow…"
              />
              <div className="v-row">
                <button className="secondary" type="button" onClick={listen}>
                  <Mic />
                  {speaking ? "Listening…" : "Speak"}
                </button>
                <button className="primary">
                  Open tool
                  <ArrowUpRight />
                </button>
              </div>
            </form>
            <small>
              {speechHints[language as keyof typeof speechHints]} Review before
              acting.
            </small>
            <div className="v-chips">
              {prompts.map((s) => (
                <button key={s} onClick={() => type(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="v-card v-brief">
            <div className="v-kicker">
              <CalendarClock />
              {shortDate(day)}
            </div>
            <h2>
              {b.remember && b.alias ? "Hi, " + b.alias + "." : "Your briefing"}
            </h2>
            <p>
              {plan.slots.filter((s) => !s.clash).length} scheduled ·{" "}
              {plan.problems.length} need attention · {plan.done.length} done
            </p>
            <p>
              {insight.summary ||
                "Set a goal or add a monthly budget to personalize your daily briefing."}
            </p>
            <button className="text" onClick={speak}>
              <AudioLines />
              Read aloud
            </button>
            <div className="su-drafts">
              <button
                className="text"
                onClick={() =>
                  go("Messages", {
                    ...blank,
                    msg: agendaDraft(day, available, emailForPlan()),
                  })
                }
              >
                <Mail />
                Email my plan
              </button>
              {android && !!available.length && (
                <>
                  <label>
                    Calendar task
                    <select
                      value={eventId}
                      onChange={(e) => chooseEvent(e.target.value)}
                    >
                      <option value="">Select a scheduled task</option>
                      {available.map((s) => (
                        <option key={s.task.id} value={s.task.id}>
                          {niceTime(s.start)} · {s.task.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="text"
                    disabled={!available.some((s) => s.task.id === eventId)}
                    onClick={() => {
                      const s = available.find((s) => s.task.id === eventId);
                      if (!s) return;
                      try {
                        const r = native("calendarEdit", calendarEntry(day, s));
                        say(
                          r === "ok"
                            ? "Review and save the event in Calendar."
                            : "Check your calendar app in Setup & apps.",
                        );
                      } catch (e) {
                        say((e as Error).message);
                      }
                    }}
                  >
                    <CalendarPlus />
                    Review in calendar
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="v-row v-back">
          <button className="text" onClick={() => go()}>
            <ArrowLeft />
            All tools
          </button>
          <b>{active?.[1]}</b>
        </div>
      )}
      {(text || seed.temporary) && (
        <p className="v-notice" role="status">
          {text || "Storage unavailable. Keep a backup before leaving."}
        </p>
      )}
      {!tool ? (
        <div className="v-cards">
          {cards.map(([id, label, desc, Icon]) => (
            <button key={id} className="v-tile" onClick={() => go(id)}>
              <Icon />
              <span>
                <b>{label}</b>
                <small>{desc}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
      ) : (
        <div className="v-card v-panel" key={tool}>
          <h2>{active?.[1]}</h2>
          {tool === "Messages" && <MessagePanel initial={parsed.msg} />}
          {tool === "Personal" && (
            <>
              <form
                onSubmit={handle((f) => {
                  const goal = value(f, "goal");
                  return !!goal && save({ ...b, goals: [goal, ...b.goals] });
                })}
              >
                <label>
                  New goal
                  <input
                    name="goal"
                    maxLength={160}
                    required
                    placeholder="Practise guitar for 20 minutes every day"
                  />
                </label>
                <button className="primary">
                  <Plus />
                  Add goal
                </button>
              </form>
              {b.goals.map((g, i) => (
                <div className="v-line" key={i}>
                  <div>
                    {g}
                    <small>
                      {i === 0 ? "Current focus" : "Goal " + (i + 1)}
                    </small>
                  </div>
                  <button className="text" onClick={() => planner(g)}>
                    Plan
                  </button>
                  <button
                    className="icon"
                    aria-label="Finish goal"
                    onClick={() =>
                      save(
                        { ...b, goals: b.goals.filter((_, j) => i !== j) },
                        "Goal removed.",
                      )
                    }
                  >
                    <CheckCircle2 />
                  </button>
                </div>
              ))}
              <hr />
              <form
                onSubmit={handle((f) => {
                  const remember = f.has("remember");
                  save({
                    ...b,
                    remember,
                    alias: remember ? value(f, "alias") : "",
                    language: remember ? language : "en-IN",
                  });
                  return false;
                })}
              >
                <label>
                  Preferred name
                  <input name="alias" maxLength={40} defaultValue={b.alias} />
                </label>
                <label className="v-toggle">
                  <input
                    name="remember"
                    type="checkbox"
                    defaultChecked={b.remember}
                  />{" "}
                  Remember my name and voice language on this device
                </label>
                <button className="secondary">Save preferences</button>
              </form>
              <p>
                Goals, bills, expenses, stock, follow-ups and saved trip plans
                stay in this browser, unencrypted. Exports can contain private
                information. Planner, Studio and Opportunities each have
                separate data.
              </p>
              <div className="v-row">
                <button
                  className="text"
                  onClick={() => download("SourceTrail-Assistant.json", b)}
                >
                  <Download />
                  Export assistant data
                </button>
                <label className="secondary v-import">
                  Restore
                  <input
                    type="file"
                    accept=".json"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        if (f.size > 3000000) throw Error();
                        const next = loadBook(await f.text());
                        if (
                          confirm("Replace your saved assistant records?") &&
                          save(next)
                        )
                          choose(next.language);
                      } catch {
                        say("Invalid backup.");
                      }
                    }}
                  />
                </label>
                <button
                  className="text"
                  onClick={() => {
                    if (
                      confirm(
                        "Clear assistant records, goals, the saved agenda address and app choices? Planner data and Android permissions stay unchanged.",
                      )
                    ) {
                      if (
                        !save(blankBook(), "Assistant records cleared.", true)
                      )
                        return;
                      choose("en-IN");
                      go();
                      try {
                        localStorage.removeItem(memoryKey);
                        if (android) {
                          if (native("clearConnections") !== "ok")
                            throw Error();
                        } else storeAddress("");
                        say("Assistant records and app choices cleared.");
                      } catch {
                        say(
                          "Records cleared. Check the saved address and app choices in Setup & apps.",
                        );
                      }
                    }
                  }}
                >
                  Clear records
                </button>
              </div>
            </>
          )}
          {tool === "Money" && (
            <>
              <div className="v-fields">
                <label>
                  Month
                  <input
                    type="month"
                    value={date}
                    onChange={(e) => month(e.target.value || day.slice(0, 7))}
                  />
                </label>
                <form
                  onSubmit={handle((f) =>
                    save({ ...b, budget: money(value(f, "limit")) }),
                  )}
                >
                  <label>
                    Monthly budget in ₹
                    <input
                      required
                      name="limit"
                      inputMode="decimal"
                      placeholder={b.budget ? rupees(b.budget) : "5000"}
                    />
                  </label>
                  <button className="text">Set budget</button>
                </form>
              </div>
              <div className="v-stats">
                {[
                  ["Income", balance.income],
                  ["Spent", balance.spend],
                  ["Net", balance.net],
                ].map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <b>{rupees(+v)}</b>
                  </div>
                ))}
              </div>
              {b.budget > 0 && (
                <>
                  <progress
                    max={b.budget}
                    value={Math.min(balance.spend, b.budget)}
                  />
                  <p>
                    {rupees(Math.abs(balance.left))}{" "}
                    {balance.left < 0 ? "above budget" : "left in budget"}
                  </p>
                </>
              )}
              {balance.groups.map(([c, v]) => (
                <div className="v-line" key={c}>
                  <div>{c}</div>
                  <b>{rupees(v)}</b>
                </div>
              ))}
              <form
                onSubmit={handle((f) => {
                  const record = {
                    id: uid(),
                    kind: value(f, "kind") as "income" | "expense",
                    category: value(f, "category"),
                    name: value(f, "name"),
                    cents: money(value(f, "value")),
                    day: value(f, "day"),
                  };
                  month(record.day.slice(0, 7));
                  return save({ ...b, ledger: [record, ...b.ledger] });
                })}
              >
                <label>
                  Description
                  <input name="name" maxLength={80} required />
                </label>
                <div className="v-fields">
                  <label>
                    Type
                    <select name="kind">
                      <option value="expense">Expense</option>
                      <option value="income">Income</option>
                    </select>
                  </label>
                  <label>
                    Amount in ₹
                    <input
                      name="value"
                      inputMode="decimal"
                      defaultValue={parsed.amount}
                      required
                    />
                  </label>
                  <label>
                    Category
                    <select name="category">
                      {[
                        "Household",
                        "Food",
                        "Transport",
                        "Rent",
                        "Business",
                        "Health",
                        "Leisure",
                        "Other",
                      ].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Date
                    <input name="day" type="date" defaultValue={day} required />
                  </label>
                </div>
                <button className="primary">Add entry</button>
              </form>
              {b.ledger
                .filter((e) => e.day.startsWith(date + "-"))
                .map((e) =>
                  renderList(
                    "ledger",
                    e.id,
                    e.name,
                    shortDate(e.day) + " · " + e.kind + " · " + rupees(e.cents),
                  ),
                )}
            </>
          )}
          {tool === "Business" && (
            <>
              <p>
                {insight.low.length} items at or below reorder level ·{" "}
                {insight.due.length} follow-ups due.
              </p>
              <form
                onSubmit={handle((f) =>
                  save({
                    ...b,
                    stock: [
                      {
                        id: uid(),
                        name: value(f, "name"),
                        quantity: Number(f.get("quantity")),
                        threshold: Number(f.get("threshold")),
                      },
                      ...b.stock,
                    ],
                  }),
                )}
              >
                <label>
                  Product
                  <input name="name" maxLength={80} required />
                </label>
                <div className="v-fields">
                  <label>
                    Stock
                    <input
                      name="quantity"
                      type="number"
                      min={0}
                      max={99999999}
                      required
                    />
                  </label>
                  <label>
                    Reorder at
                    <input
                      name="threshold"
                      type="number"
                      required
                      min={0}
                      max={99999999}
                    />
                  </label>
                </div>
                <button className="primary">Add product</button>
              </form>
              {b.stock.map((x) =>
                renderList(
                  "stock",
                  x.id,
                  x.name + " · " + x.quantity,
                  x.quantity <= x.threshold
                    ? "Restock soon"
                    : "Reorder at " + x.threshold,
                  <>
                    <button
                      aria-label={"Decrease " + x.name}
                      className="secondary"
                      disabled={!x.quantity}
                      onClick={() =>
                        save({
                          ...b,
                          stock: b.stock.map((s) =>
                            s === x ? { ...s, quantity: s.quantity - 1 } : s,
                          ),
                        })
                      }
                    >
                      −
                    </button>
                    <button
                      className="secondary"
                      aria-label={"Increase " + x.name}
                      onClick={() =>
                        save({
                          ...b,
                          stock: b.stock.map((s) =>
                            s === x ? { ...s, quantity: s.quantity + 1 } : s,
                          ),
                        })
                      }
                    >
                      +
                    </button>
                  </>,
                ),
              )}
              {insight.low.length > 0 && (
                <button
                  className="text"
                  onClick={() =>
                    planner(
                      insight.low
                        .slice(0, 16)
                        .map((s) => "Order stock for " + s.name)
                        .join("\n"),
                    )
                  }
                >
                  Plan restocking
                </button>
              )}
              <hr />
              <form
                onSubmit={handle((f) =>
                  save({
                    ...b,
                    clients: [
                      {
                        id: uid(),
                        name: value(f, "name"),
                        note: value(f, "note"),
                        day: value(f, "day"),
                      },
                      ...b.clients,
                    ],
                  }),
                )}
              >
                <h3>Customer follow-ups</h3>
                <label>
                  Customer
                  <input name="name" required maxLength={80} />
                </label>
                <label>
                  Topic
                  <input name="note" maxLength={160} required />
                </label>
                <label>
                  Follow up on
                  <input name="day" type="date" defaultValue={day} required />
                </label>
                <button className="primary">Add follow-up</button>
              </form>
              {b.clients.map((x) =>
                renderList(
                  "clients",
                  x.id,
                  x.name,
                  shortDate(x.day) + " · " + x.note,
                  <button
                    className="text"
                    onClick={() =>
                      go("Messages", {
                        ...blank,
                        msg: {
                          ...blank.msg,
                          subject: "Following up",
                          body:
                            "Hi " +
                            x.name +
                            ", I'm following up about " +
                            x.note +
                            ". Is there a convenient time to talk?",
                        },
                      })
                    }
                  >
                    Draft
                  </button>,
                ),
              )}
            </>
          )}
          {tool === "Travel" && (
            <>
              <p>
                Save your route and departure time. Enter stations or stops on
                IRCTC or redBus. Flight searches share your route and date with
                Google Flights. Confirm the fare and ticket there.
              </p>
              <form
                onSubmit={handle((f) => {
                  const trip: Trip = {
                    id: uid(),
                    kind: value(f, "kind") as Trip["kind"],
                    from: value(f, "from"),
                    to: value(f, "to"),
                    day: value(f, "day"),
                    departure: value(f, "departure"),
                    confirmed: false,
                  };
                  ticket(trip, day);
                  return save(
                    { ...b, trips: [trip, ...b.trips] },
                    "Trip saved. No reservation yet.",
                  );
                })}
              >
                <div className="v-fields">
                  <label>
                    From
                    <input
                      name="from"
                      maxLength={80}
                      defaultValue={parsed.from}
                      required
                    />
                  </label>
                  <label>
                    To
                    <input
                      name="to"
                      maxLength={80}
                      defaultValue={parsed.to}
                      required
                    />
                  </label>
                  <label>
                    Transport
                    <select name="kind" defaultValue={parsed.kind}>
                      <option>Train</option>
                      <option>Bus</option>
                      <option>Flight</option>
                    </select>
                  </label>
                  <label>
                    Travel date
                    <input
                      name="day"
                      type="date"
                      min={day}
                      defaultValue={useDate}
                      required
                    />
                  </label>
                  <label>
                    Departure in phone time (optional)
                    <input type="time" name="departure" />
                  </label>
                </div>
                <button className="primary">Save trip</button>
              </form>
              {b.trips.map((x) =>
                renderList(
                  "trips",
                  x.id,
                  x.from + " → " + x.to,
                  x.kind +
                    " · " +
                    shortDate(x.day) +
                    (x.departure ? " · " + x.departure : "") +
                    (x.confirmed
                      ? x.order
                        ? " · Provider reservation"
                        : " · Marked booked by you"
                      : " · Planned") +
                    (x.reference ? " · " + x.reference : ""),
                  <div className="v-chips">
                    {x.day >= day && !x.confirmed && (
                      <button
                        onClick={() => {
                          try {
                            openURL(ticket(x, day));
                          } catch (e) {
                            say((e as Error).message);
                          }
                        }}
                      >
                        Open{" "}
                        {x.kind === "Train"
                          ? "IRCTC"
                          : x.kind === "Bus"
                            ? "redBus"
                            : "Flights"}
                      </button>
                    )}
                    {!x.order && (
                      <button
                        onClick={() => {
                          if (!x.confirmed) {
                            linkTrip(x.id);
                            return;
                          }
                          save(
                            {
                              ...b,
                              trips: b.trips.map((t) =>
                                t === x
                                  ? { ...t, confirmed: false, reference: "" }
                                  : t,
                              ),
                            },
                            "Local status reset. No ticket cancelled.",
                          );
                        }}
                      >
                        {x.confirmed ? "Undo status" : "I booked it"}
                      </button>
                    )}
                    {refTrip === x.id && (
                      <form
                        onSubmit={handle((f) => {
                          const v = value(f, "reference");
                          if (!/^[A-Za-z0-9][A-Za-z0-9 -]{2,39}$/.test(v))
                            throw Error("Enter a valid booking reference.");
                          const saved = save(
                            {
                              ...b,
                              trips: b.trips.map((t) =>
                                t === x
                                  ? { ...t, confirmed: true, reference: v }
                                  : t,
                              ),
                            },
                            "Reference saved by you. No carrier check made.",
                            true,
                          );
                          if (saved) linkTrip(undefined);
                          return saved;
                        })}
                      >
                        <label>
                          PNR or provider reference
                          <input name="reference" maxLength={40} required />
                        </label>
                        <small>
                          Saved unencrypted on this device. Use the carrier to
                          verify your ticket.
                        </small>
                        <button>Save reference</button>
                        <button
                          type="button"
                          onClick={() => linkTrip(undefined)}
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                    <button
                      onClick={() =>
                        planner(
                          "Check " +
                            x.kind +
                            " ticket to " +
                            x.to +
                            " on " +
                            x.day,
                        )
                      }
                    >
                      Plan
                    </button>
                  </div>,
                ),
              )}
              <CheckoutPanel
                channel="flight"
                day={day}
                trip={b.trips.find(
                  (t) => t.day >= day && !t.confirmed && t.kind === "Flight",
                )}
                onBooked={(r) => {
                  const a = r.summary;
                  if (b.trips.some((t) => t.order === r.id))
                    return say("This booking is already saved.");
                  const trip: Trip = {
                    id: uid(),
                    kind: "Flight",
                    day: a.day,
                    from: a.from,
                    to: a.to,
                    departure: a.leave.slice(11, 16),
                    confirmed: true,
                    reference: r.receipt,
                    order: r.id,
                  };
                  const existing = b.trips.find(
                    (t) =>
                      !t.confirmed &&
                      t.kind === "Flight" &&
                      t.from.toUpperCase() === trip.from &&
                      t.to.toUpperCase() === trip.to &&
                      t.day === trip.day,
                  );
                  save(
                    {
                      ...b,
                      trips: [trip, ...b.trips.filter((t) => t !== existing)],
                    },
                    "Reservation saved. Check Activity for current status.",
                    true,
                  );
                }}
              />
            </>
          )}
          {tool === "Payments" && (
            <>
              <Bills
                book={b}
                day={day}
                due={useDate}
                amount={parsed.amount}
                save={save}
                planner={planner}
              />
              <CheckoutPanel channel="payout" day={day} />
            </>
          )}
          {tool === "Devices" && <Devices request={parsed.prompt} say={say} />}
          {tool === "Automation" && (
            <>
              <p>
                On Android, get a recurring briefing with the day's tasks, stock
                and follow-ups. Get reminders for bills, upcoming trips,
                appointments and deadlines. Alerts never send money, book
                tickets or message anyone.
              </p>
              {android ? (
                <>
                  <b>
                    {running
                      ? "Background alerts enabled"
                      : "Background alerts off"}
                  </b>
                  <label>
                    Daily briefing time
                    <input
                      type="time"
                      value={clock}
                      onChange={(e) => tick(e.target.value)}
                    />
                  </label>
                  <button
                    className="primary"
                    disabled={!clock}
                    onClick={() => {
                      if (!clock) return;
                      say(turnOn(clock));
                    }}
                  >
                    {running ? "Update alerts" : "Enable alerts"}
                  </button>
                  {running && (
                    <button
                      className="text"
                      onClick={() => {
                        native("disable");
                        phoneState();
                        say("Alerts stopped and the reminder copy removed.");
                      }}
                    >
                      Disable alerts
                    </button>
                  )}
                  {running && health && (
                    <>
                      <div className="st-charge">
                        <strong>
                          Next alert ·{" "}
                          {health.due
                            ? new Date(health.due).toLocaleString()
                            : "Waiting for schedule"}
                        </strong>
                        <small>
                          Last check ·{" "}
                          {health.last
                            ? new Date(health.last).toLocaleString()
                            : "Pending"}
                        </small>
                        <small>
                          Periodic recovery ·{" "}
                          {health.support ? "Scheduled" : "Unavailable"} ·{" "}
                          {health.late || 0} catch-up notifications
                        </small>
                        <div className="v-chips">
                          <button
                            onClick={() => {
                              const done = native("testAlert");
                              say(
                                done === "ok"
                                  ? "Test notification requested. Check the notification panel."
                                  : "Allow notifications in Android settings.",
                              );
                              phoneState();
                            }}
                          >
                            Test notification
                          </button>
                          <button
                            onClick={() => {
                              const done = native("repair");
                              say(
                                done === "ok"
                                  ? "Rechecked reminders and refreshed schedule."
                                  : "Could not refresh. Check notification permission.",
                              );
                              phoneState();
                            }}
                          >
                            Check schedule
                          </button>
                        </div>
                      </div>
                      <div className="st-charge">
                        <strong>Automatic daily agenda</strong>
                        <p>
                          Android can update one text file with today’s task
                          titles, times, travel reminders and bill counts.
                          Choose a private on-device location. A cloud folder
                          may sync its contents. Changes you make to this file
                          may be overwritten.
                        </p>
                        {health.agenda && (
                          <small>
                            {health.agendaProblem
                              ? "Permission lost or write failed. Choose a new file."
                              : health.exported
                                ? "Last written · " +
                                  new Date(health.exported).toLocaleString()
                                : "Waiting for first write"}
                          </small>
                        )}
                        <div className="v-chips">
                          <button
                            onClick={() => {
                              if (native("agenda") !== "ok")
                                say("The file picker is unavailable.");
                            }}
                          >
                            {health.agenda
                              ? "Choose another file"
                              : "Choose agenda file"}
                          </button>
                          {health.agenda && (
                            <>
                              <button onClick={() => native("writeAgenda")}>
                                Update now
                              </button>
                              <button
                                onClick={() => {
                                  native("stopAgenda");
                                  phoneState();
                                  say(
                                    "Automatic updates stopped. The file stays on your device.",
                                  );
                                }}
                              >
                                Stop file updates
                              </button>
                            </>
                          )}
                        </div>
                        <small>
                          Updates during reminder checks. Disabling alerts also
                          stops file updates.
                        </small>
                      </div>
                      <p>
                        Bill reminders arrive the evening before and on the due
                        date. Trip reminders run the day before and two hours
                        before a saved departure. Set times in your phone’s time
                        zone. A missed alert can be grouped into a catch-up
                        notification within 24 hours.
                      </p>
                    </>
                  )}
                  <p>
                    Uses local Android alarms, including after reboot. Battery
                    restrictions and force stops can delay or prevent delivery.
                    Keep critical alarms in your device clock. Notification text
                    may be visible on the lock screen.
                  </p>
                </>
              ) : (
                <p>
                  For alerts when this page is closed, install the Android build
                  or import a calendar file. A web page can be suspended at any
                  time.
                </p>
              )}
              <h3>Calendar snapshot</h3>
              <p>
                Non-conflicting open tasks for today ·{" "}
                {plan.slots.filter((s) => !s.clash).length}
              </p>
              <button
                className="secondary"
                disabled={!plan.slots.some((s) => !s.clash)}
                onClick={() =>
                  download(
                    "SourceTrail-today.ics",
                    calendar(plan),
                    "text/calendar",
                  )
                }
              >
                Export today
              </button>
              <button className="text" onClick={opportunities}>
                Go to Opportunities for Autopilot
              </button>
            </>
          )}
        </div>
      )}
      <div className="v-bottom">
        <ShieldCheck />
        Local records · External actions need your review
      </div>
    </div>
  );
}
function Devices({
  request,
  say,
}: {
  request: string;
  say: (x: string) => void;
}) {
  const [where, enter] = useState(""),
    [minutes, time] = useState(10);
  const open = (label: string) => {
    if (label === "Maps" && !where.trim()) return say("Enter a destination.");
    if (
      label === "Timer" &&
      (!Number.isInteger(minutes) || minutes < 1 || minutes > 720)
    )
      return say("Choose 1–720 minutes.");
    if (!isAndroid()) {
      if (label === "Maps")
        return openURL(
          "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(where),
        );
      return say("Use the Android app for this device control.");
    }
    const result = native("device", { label, where, minutes });
    say(
      result === "ok"
        ? "Action requested on this device."
        : result === "permission"
          ? "Allow the camera permission, then tap again."
          : "No compatible app or device feature available.",
    );
  };
  return (
    <>
      <p>
        Android uses the phone's installed apps and system settings. Settings
        screens leave the final choice to you. Browser builds support map
        search.
      </p>
      <label>
        Map destination
        <input
          value={where}
          maxLength={180}
          onChange={(e) => enter(e.target.value)}
        />
      </label>
      <label>
        Timer minutes
        <input
          type="number"
          min={1}
          max={720}
          value={minutes}
          onChange={(e) => time(+e.target.value)}
        />
      </label>
      <div className="v-chips">
        {devices.map((label) => (
          <button
            disabled={!isAndroid() && label !== "Maps"}
            key={label}
            aria-pressed={request.toLowerCase().includes(label.toLowerCase())}
            onClick={() => open(label)}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  );
}
