import { useEffect, useState, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  Network,
  Bookmark,
  Globe,
  Mic,
  RefreshCw,
  Bell,
  UserRound,
  Compass as CompassIcon,
  FileSearch,
  SlidersHorizontal,
  History,
  GitCompareArrows,
  X,
  Printer,
  Download,
  Plus,
  MessageSquare,
  CalendarDays,
  CalendarRange,
  Sparkles,
  LoaderCircle,
} from "lucide-react";
import { Compass } from "./Compass.tsx";
import {
  type Entry,
  guides,
  rank,
  sources,
  collected,
  terms,
} from "./catalog.ts";
import { check, valid } from "./matching.ts";
import {
  blank,
  refresh,
  entries,
  type Shelf,
  type Mark,
  diff,
  base,
} from "./watch.ts";
import {
  api,
  download,
  Locale,
  Announcement,
  useT,
  type Lang,
  useLabels,
  today,
  ProfileForm,
  Detail,
  Card,
  Modal,
  Source,
  portable,
  local,
  stages,
} from "./ui.tsx";
import { useAutopilot } from "./AutopilotView.tsx";
import { DailyDesk } from "./DailyDesk.tsx";
import { TeamView } from "./TeamView.tsx";
import { browserStore, clearAgents } from "./agentMemory.ts";
import { Notices } from "./notices.tsx";
const storage = "sourcetrail-6";
function read() {
  try {
    const value = JSON.parse(localStorage.getItem(storage) || "null");
    if (value?.shelf?.marks && ["kn", "hi", "en"].includes(value.lang)) {
      for (const [board, block] of Object.entries<any>(value.shelf.boards))
        diff(board, [], block);
      const s = value.shelf as Shelf;
      if (
        !valid(s.profile) ||
        Object.values(s.profile).some((v) => typeof v !== "string") ||
        ![s.events, s.failed, s.searches].every(Array.isArray) ||
        !s.hashes ||
        !s.searches.every((q) => typeof q === "string") ||
        !s.failed.every((f) => typeof f === "string") ||
        !s.events.every(
          (e) =>
            e &&
            typeof e.kind === "string" &&
            typeof e.what === "string" &&
            typeof e.time === "string",
        ) ||
        typeof s.watch !== "boolean" ||
        typeof s.notify !== "boolean"
      )
        throw Error();
      for (const [id, m] of Object.entries(s.marks)) {
        if (
          id !== m.row.id ||
          !Array.isArray(m.done) ||
          typeof m.due !== "string" ||
          !stages.includes(m.stage)
        )
          throw Error();
        if (m.row.board)
          diff(m.row.board, [], { rows: [m.row], checked: collected });
        else {
          const original = guides.find((g) => g.id === id);
          if (!original) throw Error();
          m.row = original;
        }
      }
      return value as { shelf: Shelf; lang: Lang };
    }
  } catch {}
  return { shelf: blank(), lang: "en" as Lang };
}
const start = read();
const sorts = ["default", "match", "new"];
function MarkIcon() {
  return (
    <svg viewBox="0 0 44 44" width="39" height="39" fill="none" aria-hidden>
      <path fill="#ffbd75" d="M3 36L22 3l7 12-5 8-3-6-11 19H3Z" />
      <path
        fill="#ffdbab"
        d="M15 36 28 14l13 22H15Zm10-6h6l-3-6Z"
        fillRule="evenodd"
      />
    </svg>
  );
}
function App({ lang, language }: { lang: Lang; language: (v: Lang) => void }) {
  const t = useT(),
    l = useLabels();
  const [s, setS] = useState<Shelf>(start.shelf);
  const [memory, mem] = useState(false),
    [msg, say] = useState(""),
    timer = useRef<number>(0);
  const [daily, switchSpace] = useState(
    () => location.hash !== "#opportunities",
  );
  useEffect(() => {
    const changed = () => {
      switchSpace(location.hash !== "#opportunities");
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  const [agentGoal, setAgentGoal] = useState("");
  const [tab, show] = useState("discover"),
    [modal, pop] = useState("");
  const [q, query] = useState(""),
    [draft, enter] = useState(""),
    [kind, filter] = useState(""),
    [sort, order] = useState("default");
  const [options, expand] = useState(false),
    [region, where] = useState(""),
    [condition, conditionSet] = useState("");
  const [count, limit] = useState(9),
    [compare, pick] = useState<string[]>([]);
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(""),
    [mic, speaking] = useState(false);
  const [replay, trace] = useState<any>(),
    [thinking, think] = useState(false);
  const [feedback, write] = useState(""),
    [rating, rate] = useState(""),
    [elapsed, setElapsed] = useState(0);
  const [background, setBackground] = useState<any>();
  const microphone = useRef<any>(null),
    running = useRef(false),
    attempt = useRef(0),
    version = useRef(0);
  const searchTop = useRef<HTMLDivElement>(null);
  const list = useMemo(() => entries(s), [s.boards]);
  const byId = (id: string) =>
    list.find((r) => r.id === id) || s.marks[id]?.row;
  const selected = compare.map(byId).filter((x): x is Entry => !!x);
  const gone = (r: Entry) => !!r.board && !list.some((x) => x.id === r.id);
  const marked = Object.keys(s.marks);
  const saved = tab === "saved",
    discovery = tab === "discover";
  const nav = [
    ["discover", t("Discover", "खोजें", "ಹುಡುಕಿ"), CompassIcon],
    ["notices", t("Check notices", "सूचना जाँच", "ಸೂಚನೆ"), FileSearch],
    ["saved", t("Saved", "सहेजे", "ಉಳಿಸಿದವು"), Bookmark],
    ["updates", t("Updates", "अपडेट", "ನವೀಕರಣ"), Bell],
    ["agents", t("Agents", "एजेंट", "ಏಜೆಂಟ್"), Network],
  ] as const;
  const cats = ["", "Internship", "Scholarship", "Early career", "Program"];
  const notify = (text: string) => {
    say(text);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => say(""), 4300);
  };
  const pilot = useAutopilot(s, setS, notify, busy);
  const allSaved = marked.map((id) => byId(id)!);
  const catalog = saved ? allSaved : list;
  const searchable = useMemo(() => rank(catalog, q), [catalog, q]);
  const results = useMemo(() => {
    const rows = searchable.filter(
      (r) =>
        (!kind || r.kind === kind) &&
        (!region ||
          (region === "guide"
            ? !r.board
            : region === "board"
              ? !!r.board
              : region === "india"
                ? /india|bangalore|bengaluru|hyderabad|mumbai|delhi/i.test(
                    r.place,
                  )
                : /remote/i.test(r.place))) &&
        (!condition || check(r, s.profile, today()).status === condition),
    );
    if (sort === "new")
      rows.sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
    if (sort === "match") {
      const weights = new Map(
        rows.map((r) => [r.id, check(r, s.profile, today()).weight]),
      );
      rows.sort((a, b) => weights.get(b.id)! - weights.get(a.id)!);
    }
    return rows;
  }, [searchable, kind, region, condition, sort, s.profile]);
  const reset = () => {
    query("");
    enter("");
    filter("");
    where("");
    conditionSet("");
    order("default");
    limit(9);
    expand(false);
  };
  const changeTab = (key: string) => {
    microphone.current?.abort();
    if (key === "agents") setAgentGoal(draft.trim() || q);
    show(key);
    pop("");
    reset();
    window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    limit(9);
  }, [kind, q, region, condition, sort, tab]);
  useEffect(() => {
    document.documentElement.lang = daily ? "en" : lang;
    document.title = daily
      ? "SourceTrail V9 · Personal assistant"
      : "SourceTrail AI · Opportunities & notice review";
    if (daily) microphone.current?.abort();
  }, [daily, lang]);
  useEffect(() => {
    try {
      localStorage.setItem(storage, JSON.stringify({ lang, shelf: s }));
      mem(false);
    } catch {
      mem(true);
    }
  }, [s, lang]);
  const saveMark = (mark: Mark) =>
    setS((prev) => ({
      ...prev,
      marks: { ...prev.marks, [mark.row.id]: mark },
    }));
  const toggle = (r: Entry) => {
    if (s.marks[r.id]) {
      const item = s.marks[r.id];
      if (
        (item.done.length || item.due || item.stage !== "Saved") &&
        !confirm(
          t(
            "Remove this saved item and its progress?",
            "सहेजी प्रगति हटाएँ?",
            "ಪ್ರಗತಿ ಅಳಿಸಬೇಕೇ?",
          ),
        )
      )
        return;
      setS((a) => {
        const marks = { ...a.marks };
        delete marks[r.id];
        return { ...a, marks };
      });
      notify(t("Removed from saved", "हटाया गया", "ತೆಗೆದಿದೆ"));
    } else {
      saveMark({ row: r, stage: "Saved", due: "", done: [] });
      notify(t("Saved on this device", "इस डिवाइस पर सहेजा", "ಇಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ"));
    }
  };
  const track = (r: Entry) => {
    if (!!compare.includes(r.id)) pick(compare.filter((id) => id !== r.id));
    else if (compare.length < 3) pick([...compare, r.id]);
    else notify(t("Choose up to three items", "अधिकतम तीन", "ಮೂರು ಮಾತ್ರ"));
  };
  const runSearch = (v: string) => {
    const x = v.trim().slice(0, 320);
    query(x);
    enter(x);
    if (x)
      setS((prev) => ({
        ...prev,
        searches: [x, ...prev.searches.filter((y) => y !== x)].slice(0, 8),
      }));
    if (x)
      requestAnimationFrame(() =>
        searchTop.current?.scrollIntoView({
          block: "start",
          behavior: "instant",
        }),
      );
  };
  function listen() {
    if (mic) {
      microphone.current?.abort();
      return;
    }
    const Recognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    const fallback = t(
      "Voice input unavailable. Type a search instead.",
      "आवाज़ उपलब्ध नहीं। लिखकर खोजें।",
      "ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ. ಹುಡುಕಾಟ ಟೈಪ್ ಮಾಡಿ.",
    );
    if (!Recognition) return notify(fallback);
    if (
      !confirm(
        t(
          "Your browser may send audio to its speech service. Start voice search?",
          "ब्राउज़र ऑडियो भेज सकता है। शुरू करें?",
          "ಬ್ರೌಸರ್ ಧ್ವನಿಯನ್ನು ಕಳುಹಿಸಬಹುದು. ಆರಂಭಿಸಲೇ?",
        ),
      )
    )
      return;
    const rec = new Recognition();
    microphone.current = rec;
    rec.lang = lang + "-IN";
    rec.interimResults = false;
    rec.onresult = (ev: any) => runSearch(ev.results[0][0].transcript);
    rec.onerror = () => notify(fallback);
    rec.onend = () => speaking(false);
    try {
      rec.start();
      speaking(true);
    } catch {
      speaking(false);
      notify(fallback);
    }
  }
  async function sync(automatic = false) {
    if (running.current || portable) return;
    const n = ++attempt.current;
    running.current = true;
    setBusy(true);
    const items =
      Object.keys(sources).length +
      marked.filter((id) => !s.marks[id].row.board).length;
    let done = 0;
    setProgress("0 / " + items);
    try {
      const result = await refresh(s, async (path) => {
        try {
          return await api(path);
        } finally {
          done++;
          if (n === attempt.current) setProgress(done + " / " + items);
        }
      });
      if (n !== attempt.current) return;
      const { changes, boards, failed, hashes, total } = result;
      const important = changes.filter((x) => !!s.marks[x.id]);
      setS((prev) => ({
        ...prev,
        boards,
        hashes,
        failed,
        events: [
          {
            kind: "sync",
            id: "",
            what:
              total - failed.length + " / " + total + " · " + changes.length,
            time: new Date().toISOString(),
          },
          ...important,
          ...changes.filter((c) => !s.marks[c.id]),
          ...prev.events,
        ].slice(0, 180),
      }));
      if (!automatic || failed.length || important.length)
        notify(
          total -
            failed.length +
            " / " +
            total +
            " " +
            t("sources checked", "स्रोत जाँचे", "ಮೂಲಗಳ ಪರಿಶೀಲನೆ") +
            " · " +
            changes.length +
            " " +
            t("changes", "बदलाव", "ಬದಲಾವಣೆ"),
        );
      if (
        s.notify &&
        important.length &&
        window.Notification?.permission === "granted"
      ) {
        try {
          new Notification("SourceTrail AI", {
            body:
              important.length +
              " " +
              t("saved items changed", "सहेजे विकल्प बदले", "ಉಳಿಸಿದವು ಬದಲಾಗಿವೆ"),
          });
        } catch {}
      }
    } finally {
      if (n === attempt.current) {
        running.current = false;
        setBusy(false);
        setProgress("");
      }
    }
  }
  const syncRef = useRef(sync);
  syncRef.current = sync;
  useEffect(() => {
    if (!s.watch || portable) return;
    const job = setInterval(() => void syncRef.current(true), 30 * 60000);
    return () => clearInterval(job);
  }, [s.watch]);
  useEffect(() => {
    if (!local) return;
    let active = true;
    api("/api/changes")
      .then((data) => {
        if (active) setBackground(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tab, busy]);
  useEffect(() => {
    if (!local) return;
    const n = attempt.current;
    api("/api/snapshots")
      .then((data) => {
        if (n !== attempt.current) return;
        for (const b of Object.keys(data)) diff(b, base(b), data[b]);
        setS((prev) => {
          const boards = { ...prev.boards };
          for (const b of Object.keys(data)) {
            if (
              Object.hasOwn(sources, b) &&
              (!boards[b] ||
                Date.parse(data[b].checked) > Date.parse(boards[b].checked))
            ) {
              boards[b] = data[b];
            }
          }
          return { ...prev, boards };
        });
      })
      .catch(() => {});
  }, []);
  async function investigate() {
    const run = ++version.current;
    const evidence = results.slice(0, 6);
    pop("research");
    trace({ records: evidence, question: q });
    if (local && q && !kind && !region && !condition && !saved) {
      think(true);
      try {
        const report = await api("/api/research", q);
        if (version.current === run)
          trace({
            records: report.brief.map((x: any) => byId(x.id)).filter(Boolean),
            report,
            question: q,
          });
      } catch {
        if (version.current === run)
          notify(
            t(
              "Using local index only",
              "स्थानीय सूची उपयोग में है",
              "ಸ್ಥಳೀಯ ಪಟ್ಟಿ ಮಾತ್ರ",
            ),
          );
      } finally {
        if (version.current === run) think(false);
      }
    }
  }
  function clear() {
    if (
      !confirm(
        t(
          "Clear this browser’s Opportunities data including the profile, Autopilot schedule and agent memory? Your Daily planner is separate.",
          "इस ब्राउज़र का डेटा हटाएँ?",
          "ಈ ಬ್ರೌಸರ್‌ನ ಡೇಟಾ ಅಳಿಸಲೇ?",
        ),
      )
    )
      return;
    attempt.current++;
    version.current++;
    running.current = false;
    setBusy(false);
    think(false);
    trace(undefined);
    pick([]);
    write("");
    rate("");
    setElapsed(0);
    try {
      localStorage.removeItem(storage);
    } catch {}
    const planRemoved = pilot.remove();
    if (!clearAgents(browserStore()) || !planRemoved)
      notify("Agent storage unavailable. Check your browser settings.");
    setS(blank());
    language("en");
    changeTab("discover");
  }
  const detail = byId(modal),
    close = () => {
      version.current++;
      think(false);
      pop("");
    };
  const upcoming = Object.values(s.marks)
    .filter((m) => m.due && m.stage !== "Closed")
    .sort((a, b) => a.due.localeCompare(b.due));
  const eventName: Record<string, string> = {
    new: t("Added", "नया", "ಹೊಸದು"),
    updated: t("Revised", "संशोधित", "ಪರಿಷ್ಕೃತ"),
    absent: t("Missing from board", "सूची से गायब", "ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲ"),
    guide: t("Page changed · review", "स्रोत में बदलाव", "ಮೂಲ ಬದಲಾವಣೆ"),
    sync: t("Sources checked · changes", "जाँच · बदलाव", "ಪರಿಶೀಲನೆ · ಬದಲಾವಣೆ"),
  };
  const manual = (
    <button
      className="secondary refresh"
      onClick={() => void sync()}
      disabled={busy || portable}
    >
      {busy ? <LoaderCircle className="spin" /> : <RefreshCw />}
      {busy ? progress : t("Refresh sources", "स्रोत जाँचें", "ಮೂಲ ಪರಿಶೀಲಿಸಿ")}
    </button>
  );
  const profileButton = (
    <button
      className="profile"
      aria-label={t("Profile", "प्रोफ़ाइल", "ಪ್ರೊಫೈಲ್")}
      onClick={() => pop("profile")}
    >
      <UserRound />
      <span>{t("Profile", "प्रोफ़ाइल", "ಪ್ರೊಫೈಲ್")}</span>
    </button>
  );
  const searchForm = (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        runSearch(draft);
      }}
    >
      <Search />
      <input
        type="search"
        value={draft}
        maxLength={320}
        onChange={(e) => {
          enter(e.target.value);
          if (!e.target.value) query("");
        }}
        aria-label={t("Search opportunities", "अवसर खोजें", "ಅವಕಾಶ ಹುಡುಕಿ")}
        placeholder={
          window.matchMedia?.("(max-width: 510px)").matches
            ? t("Try “AI”", "खोजें", "ಹುಡುಕಿ")
            : t(
                "Try “AI internships” or “scholarships”",
                "इंटर्नशिप या छात्रवृत्ति खोजें",
                "ಇಂಟರ್ನ್‌ಶಿಪ್ ಅಥವಾ ವಿದ್ಯಾರ್ಥಿವೇತನ",
              )
        }
      />
      <button
        type="button"
        className={"icon" + (mic ? " listening" : "")}
        onClick={listen}
        aria-label={t("Voice search", "आवाज़ से खोज", "ಧ್ವನಿ ಹುಡುಕಾಟ")}
      >
        <Mic />
      </button>
      <button className="primary">{t("Search", "खोजें", "ಹುಡುಕಿ")}</button>
    </form>
  );
  if (daily)
    return (
      <Locale.Provider value="en">
        <DailyDesk
          brand={<MarkIcon />}
          openOpportunities={() => {
            location.hash = "opportunities";
          }}
        />
      </Locale.Provider>
    );
  return (
    <Announcement.Provider value={msg}>
      <header className={discovery ? "summit" : ""}>
        <div className="wrap top">
          <button
            className="brand"
            aria-label="SourceTrail AI"
            onClick={() => changeTab("discover")}
          >
            <MarkIcon />
            SourceTrail<span>AI</span>
          </button>
          <nav>
            {nav.map(([key, label, Icon]) => (
              <button
                className={tab === key ? "active" : ""}
                key={key}
                onClick={() => changeTab(key)}
                aria-current={key === tab ? "page" : undefined}
              >
                <Icon />
                {label}
                {key === "saved" && marked.length > 0 && (
                  <sup>{marked.length}</sup>
                )}
              </button>
            ))}
          </nav>
          <div className="row tools">
            <button
              className="open-dd"
              aria-label="Daily planner"
              onClick={() => {
                location.hash = "daily";
              }}
            >
              <CalendarRange />
              <span>Daily</span>
            </button>
            <label className="language">
              <Globe />
              <select
                value={lang}
                onChange={(e) => language(e.target.value as Lang)}
                aria-label="Language"
              >
                <option value="en">EN</option>
                <option value="hi">हिंदी</option>
                <option value="kn">ಕನ್ನಡ</option>
              </select>
            </label>
            {profileButton}
          </div>
        </div>
        {discovery && (
          <div className="wrap scene">
            <div className="intro">
              <h1>
                {t("Find your ", "अपना ", "ನಿಮ್ಮ ")}
                <em>{t("next move.", "अगला कदम चुनें।", "ಮುಂದಿನ ಹೆಜ್ಜೆ.")}</em>
              </h1>
              <p>
                {t(
                  "Explore internships, scholarships and graduate roles. Check every source.",
                  "इंटर्नशिप, छात्रवृत्ति और नौकरियों के मूल स्रोत जाँचें।",
                  "ಇಂಟರ್ನ್‌ಶಿಪ್, ವಿದ್ಯಾರ್ಥಿವೇತನ ಮತ್ತು ಹುದ್ದೆಗಳ ಮೂಲ ಪರಿಶೀಲಿಸಿ.",
                )}
              </p>
              {searchForm}
              <div className="quick">
                <button
                  className="team-launch"
                  onClick={() => changeTab("agents")}
                >
                  <Network />
                  {t("Agent team", "एजेंट टीम", "ಏಜೆಂಟ್ ತಂಡ")}
                </button>
                <span>{t("Try", "आज़माएँ", "ಹುಡುಕಿ")}</span>
                {["AI internships", "India", "Scholarships", "Remote"].map(
                  (phrase, i) => (
                    <button
                      key={phrase}
                      onClick={() => {
                        reset();
                        runSearch(phrase);
                      }}
                    >
                      {
                        [
                          t("AI internships", "AI इंटर्नशिप", "AI ಇಂಟರ್ನ್‌ಶಿಪ್"),
                          t("India", "भारत", "ಭಾರತ"),
                          l.Scholarship,
                          t("Remote", "रिमोट", "ರಿಮೋಟ್"),
                        ][i]
                      }
                    </button>
                  ),
                )}
              </div>
            </div>
            <Compass label={t("Toggle motion", "गति बदलें", "ಚಲನೆ ಬದಲಿಸಿ")} />
          </div>
        )}
      </header>
      <main>
        {memory && (
          <p role="alert" className="warn wrap">
            {t(
              "Browser storage blocked or full. Changes are temporary.",
              "संग्रह उपलब्ध नहीं।",
              "ಸಂಗ್ರಹ ಲಭ್ಯವಿಲ್ಲ.",
            )}
          </p>
        )}
        {tab === "agents" ? (
          <TeamView
            pilot={pilot}
            initial={agentGoal}
            rows={list}
            profile={s.profile}
            saved={marked}
            open={pop}
            toggle={toggle}
          />
        ) : tab === "notices" ? (
          <Notices />
        ) : tab === "updates" ? (
          <div className="wrap lower">
            <div className="split wraprow">
              <h1>{t("Source updates", "स्रोत अपडेट", "ಮೂಲ ನವೀಕರಣ")}</h1>
              {manual}
            </div>
            <div className="grid2">
              <div className="well">
                <h3>{t("Monitoring", "निगरानी", "ನಿಗಾ")}</h3>
                <p>
                  {portable
                    ? t(
                        "Offline copy. To refresh, open the hosted or desktop edition.",
                        "ताज़ा जानकारी के लिए ऑनलाइन संस्करण खोलें।",
                        "ನವೀಕರಣಕ್ಕೆ ಆನ್‌ಲೈನ್ ಆವೃತ್ತಿ ತೆರೆಯಿರಿ.",
                      )
                    : t(
                        "Check ten boards and your saved guide pages. The first guide check sets a baseline. A changed page needs review.",
                        "दस बोर्ड और सहेजे पेज जाँचें। पहली जाँच आधार तय करती है।",
                        "ಹತ್ತು ಬೋರ್ಡ್ ಮತ್ತು ಉಳಿಸಿದ ಮೂಲ ಪರಿಶೀಲಿಸಿ. ಮೊದಲ ಪರಿಶೀಲನೆ ಆಧಾರವಾಗುತ್ತದೆ.",
                      )}
                </p>
                <label className="task">
                  <input
                    type="checkbox"
                    checked={s.watch}
                    disabled={portable}
                    onChange={(e) => {
                      setS({ ...s, watch: e.target.checked });
                      if (e.target.checked) void sync();
                    }}
                  />
                  {t(
                    "Check every 30 minutes while open",
                    "खुले रहने पर हर 30 मिनट जाँचें",
                    "ತೆರೆದಾಗ ಪ್ರತಿ 30 ನಿಮಿಷಕ್ಕೆ ಪರಿಶೀಲಿಸಿ",
                  )}
                </label>
                <label className="task">
                  <input
                    type="checkbox"
                    checked={s.notify}
                    disabled={portable}
                    onChange={async (e) => {
                      const want = e.target.checked;
                      try {
                        if (
                          want &&
                          (!window.Notification ||
                            (await Notification.requestPermission()) !==
                              "granted")
                        )
                          throw Error();
                        if (want)
                          new Notification("SourceTrail AI", {
                            body: t(
                              "Saved item alerts enabled",
                              "सूचनाएँ चालू",
                              "ಸೂಚನೆ ಸಕ್ರಿಯ",
                            ),
                          });
                        setS((a) => ({ ...a, notify: want }));
                      } catch {
                        notify(
                          t(
                            "Notifications unavailable. Changes are shown here.",
                            "इस डिवाइस पर उपलब्ध नहीं।",
                            "ಸೂಚನೆ ಲಭ್ಯವಿಲ್ಲ.",
                          ),
                        );
                      }
                    }}
                  />
                  {t(
                    "Notify me of saved item changes",
                    "बदलाव की सूचना दें",
                    "ಉಳಿಸಿದ ಬದಲಾವಣೆ ತಿಳಿಸಿ",
                  )}
                </label>
                <small>
                  {t(
                    "Browsers can pause background tabs. Use calendar reminders for important dates.",
                    "ब्राउज़र जाँच रोक सकता है। कैलेंडर भी उपयोग करें।",
                    "ಬ್ರೌಸರ್ ನಿಗಾ ನಿಲ್ಲಿಸಬಹುದು. ಕ್ಯಾಲೆಂಡರ್ ಬಳಸಿ.",
                  )}
                </small>
              </div>
              <div className="well">
                <h3>{t("My reminders", "मेरे रिमाइंडर", "ನನ್ನ ಜ್ಞಾಪನೆಗಳು")}</h3>
                {!upcoming.length && (
                  <p>
                    {t(
                      "Open a saved item and set your reminder date.",
                      "सहेजे विकल्प में तारीख जोड़ें।",
                      "ಉಳಿಸಿದ ಅವಕಾಶದಲ್ಲಿ ದಿನಾಂಕ ಸೇರಿಸಿ.",
                    )}
                  </p>
                )}
                {upcoming.map((m) => (
                  <button
                    className="line"
                    onClick={() => pop(m.row.id)}
                    key={m.row.id}
                  >
                    <CalendarDays />
                    <span className={m.due <= today() ? "warn" : ""}>
                      {m.due}
                    </span>{" "}
                    {m.row.title}
                  </button>
                ))}
              </div>
            </div>
            {s.failed.length > 0 && (
              <p className="warn">
                {t(
                  "Unavailable · retained previous data",
                  "अभी उपलब्ध नहीं",
                  "ಲಭ್ಯವಿಲ್ಲ",
                )}{" "}
                · {s.failed.join(", ")}
              </p>
            )}
            <details className="well">
              <summary>{t("Source coverage", "स्रोत सूची", "ಮೂಲಗಳು")}</summary>
              {Object.entries(sources).map(([k, [org]]) => (
                <div className="split rule" key={k}>
                  <span>{org}</span>
                  <span>
                    {s.boards[k]?.checked
                      ? new Date(s.boards[k].checked).toLocaleString()
                      : collected + " · " + t("Snapshot", "स्नैपशॉट", "ಪ್ರತಿ")}
                  </span>
                </div>
              ))}
              <p>
                {t(
                  "Guide text is curated. Monitoring detects page changes but never rewrites the criteria.",
                  "मूल स्रोत में बदलाव अलग दिखता है।",
                  "ಮೂಲದಲ್ಲಿನ ಬದಲಾವಣೆ ಪ್ರತ್ಯೇಕವಾಗಿ ಕಾಣುತ್ತದೆ.",
                )}
              </p>
            </details>
            <h2>{t("Change history", "बदलाव", "ಬದಲಾವಣೆ")}</h2>
            {!s.events.length && (
              <p>
                {t(
                  "No refreshes yet.",
                  "अभी कोई जाँच नहीं।",
                  "ಇನ್ನೂ ಪರಿಶೀಲನೆ ಆಗಿಲ್ಲ.",
                )}
              </p>
            )}
            {s.events.map((a, i) => (
              <button
                className="event"
                key={i}
                disabled={!byId(a.id)}
                onClick={() => pop(a.id)}
              >
                <span>{eventName[a.kind]}</span>
                <div>
                  {a.what}
                  <small>{a.details}</small>
                </div>
                <small>{new Date(a.time).toLocaleString()}</small>
              </button>
            ))}
            {background && (
              <details className="well">
                <summary>
                  Desktop monitor · {background.monitorMinutes || "off"}{" "}
                  {background.monitorMinutes ? "min" : ""}
                </summary>
                {background.events.map((e: any) => (
                  <p key={e.n}>
                    {e.stamp} · {e.kind} · {e.title}
                  </p>
                ))}
              </details>
            )}
          </div>
        ) : (
          <div
            className={"wrap lower" + (saved ? " savelist" : "")}
            ref={searchTop}
          >
            <div className="split wraprow listingtop">
              <div>
                <div className="row">
                  <h2>
                    {saved
                      ? t("Saved opportunities", "सहेजे अवसर", "ಉಳಿಸಿದ ಅವಕಾಶಗಳು")
                      : q
                        ? t("Search results", "परिणाम", "ಫಲಿತಾಂಶ")
                        : t("Opportunities", "अवसर", "ಅವಕಾಶಗಳು")}
                  </h2>
                  <span className="number">{results.length}</span>
                </div>
                <small>
                  {q ? "“" + q + "” · " : ""}
                  {saved
                    ? t(
                        "Stored in this browser",
                        "इस ब्राउज़र में सहेजा",
                        "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಉಳಿದಿದೆ",
                      )
                    : portable
                      ? t("Offline snapshot", "ऑफ़लाइन", "ಆಫ್‌ಲೈನ್") +
                        " · " +
                        collected
                      : Object.keys(s.boards).length
                        ? Object.keys(s.boards).length +
                          " / " +
                          Object.keys(sources).length +
                          " " +
                          t(
                            "boards refreshed · see Updates for dates",
                            "बोर्ड जाँचे",
                            "ಪರಿಶೀಲಿಸಿದ ಬೋರ್ಡ್",
                          )
                        : t("Saved index", "सहेजी सूची", "ಉಳಿಸಿದ ಪಟ್ಟಿ") +
                          " · " +
                          collected +
                          " · 10 " +
                          t("employer boards", "बोर्ड", "ಬೋರ್ಡ್")}
                </small>
              </div>
              <div className="row wraprow">
                {!saved && !portable && manual}
                <button
                  className="secondary"
                  disabled={!results.length}
                  onClick={() => void investigate()}
                >
                  <Sparkles />
                  {t("Research brief", "सारांश", "ಸಾರಾಂಶ")}
                </button>
              </div>
            </div>
            {saved && marked.length > 0 && searchForm}
            {!saved && !!s.failed.length && (
              <button
                className="text warn"
                onClick={() => changeTab("updates")}
              >
                {s.failed.length}{" "}
                {t(
                  "sources unavailable. Previous data retained.",
                  "स्रोत उपलब्ध नहीं।",
                  "ಮೂಲಗಳು ಲಭ್ಯವಿಲ್ಲ.",
                )}
              </button>
            )}
            <div className="split filterline">
              <div className="pills">
                {cats.map((k) => (
                  <button
                    key={k}
                    className={kind === k ? "on" : ""}
                    aria-pressed={kind === k}
                    onClick={() => filter(k)}
                  >
                    {k ? l[k] : t("All", "सभी", "ಎಲ್ಲ")}
                  </button>
                ))}
              </div>
              <button
                className={
                  "quiet filter" +
                  (options || region || condition || sort !== "default"
                    ? " gold"
                    : "")
                }
                onClick={() => expand(!options)}
                aria-expanded={options}
              >
                <SlidersHorizontal />
                {t("Filters", "फ़िल्टर", "ಫಿಲ್ಟರ್")}
              </button>
            </div>
            {options && (
              <div className="well options">
                <label>
                  {t("Location or source", "क्षेत्र या स्रोत", "ಸ್ಥಳ ಅಥವಾ ಮೂಲ")}
                  <select
                    value={region}
                    onChange={(e) => where(e.target.value)}
                  >
                    {["", "india", "remote", "board", "guide"].map((f, i) => (
                      <option key={f} value={f}>
                        {
                          [
                            t("All", "सभी", "ಎಲ್ಲ"),
                            t("India", "भारत", "ಭಾರತ"),
                            t("Remote", "रिमोट", "ರಿಮೋಟ್"),
                            t("Employer boards", "नियोक्ता", "ಉದ್ಯೋಗದಾತ"),
                            t("Guides", "गाइड", "ಮಾರ್ಗದರ್ಶಿ"),
                          ][i]
                        }
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Profile check", "प्रोफ़ाइल", "ಪ್ರೊಫೈಲ್")}
                  <select
                    value={condition}
                    onChange={(e) => conditionSet(e.target.value)}
                  >
                    {[
                      "",
                      "matches",
                      "outside",
                      "unknown",
                      "review",
                      "past",
                    ].map((f) => (
                      <option key={f} value={f}>
                        {l[f] || t("All", "सभी", "ಎಲ್ಲ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Order", "क्रम", "ಕ್ರಮ")}
                  <select value={sort} onChange={(e) => order(e.target.value)}>
                    {sorts.map((s, i) => (
                      <option key={s} value={s}>
                        {
                          [
                            t("Relevance", "प्रासंगिक", "ಪ್ರಸ್ತುತ"),
                            t("Profile fit", "प्रोफ़ाइल अनुसार", "ಪ್ರೊಫೈಲ್ ಪ್ರಕಾರ"),
                            t(
                              "Recent posting edits",
                              "हाल के बदलाव",
                              "ಇತ್ತೀಚಿನ ತಿದ್ದುಪಡಿ",
                            ),
                          ][i]
                        }
                      </option>
                    ))}
                  </select>
                </label>
                <button className="text" onClick={reset}>
                  {t("Reset", "हटाएँ", "ಮರುಹೊಂದಿಸಿ")}
                </button>
              </div>
            )}
            {!results.length && (
              <div className="empty">
                <BookIcon />
                <h3>
                  {saved && !marked.length
                    ? t(
                        "Your shortlist starts here",
                        "अभी कुछ सहेजा नहीं",
                        "ಉಳಿಸಿದ ಅವಕಾಶಗಳಿಲ್ಲ",
                      )
                    : t("No matching entries", "कोई मिलान नहीं", "ಹೊಂದಿಕೆ ಇಲ್ಲ")}
                </h3>
                <p>
                  {saved && !marked.length
                    ? t(
                        "Use the bookmark on an opportunity to save it.",
                        "बुकमार्क दबाएँ।",
                        "ಬುಕ್‌ಮಾರ್ಕ್ ಬಳಸಿ.",
                      )
                    : t(
                        "Try fewer words or clear your filters. The index covers selected sources.",
                        "कम शब्द खोजें।",
                        "ಕಡಿಮೆ ಪದಗಳನ್ನು ಬಳಸಿ.",
                      )}
                </p>
                <button
                  className="primary"
                  onClick={() => (saved ? changeTab("discover") : reset())}
                >
                  {t("Show opportunities", "अवसर देखें", "ಅವಕಾಶ ನೋಡಿ")}
                </button>
              </div>
            )}
            <div className="cards">
              {results.slice(0, count).map((r) => (
                <Card
                  key={r.id}
                  r={r}
                  profile={s.profile}
                  mark={s.marks[r.id]}
                  selected={compare.includes(r.id)}
                  compare={() => track(r)}
                  open={() => pop(r.id)}
                  toggle={() => toggle(r)}
                  absent={gone(r)}
                />
              ))}
            </div>
            {results.length > count && (
              <button
                className="secondary more"
                onClick={() => limit(count + 12)}
              >
                <Plus />
                {t("Show more", "और देखें", "ಇನ್ನಷ್ಟು ನೋಡಿ")}
              </button>
            )}
            {q && (
              <button className="text more" onClick={reset}>
                {t("Clear search", "खोज हटाएँ", "ಹುಡುಕಾಟ ತೆಗೆಯಿರಿ")}
              </button>
            )}
            {!!s.searches.length && (
              <div className="quick recent">
                <History />
                {s.searches.map((x) => (
                  <button key={x} onClick={() => runSearch(x)}>
                    {x}
                  </button>
                ))}
                <button onClick={() => setS({ ...s, searches: [] })}>
                  {t("Clear history", "इतिहास हटाएँ", "ಇತಿಹಾಸ ಅಳಿಸಿ")}
                </button>
              </div>
            )}
          </div>
        )}
      </main>
      <footer className="wrap split">
        <small>
          SourceTrail AI · v7.0 ·{" "}
          {local ? "Desktop" : portable ? "Offline" : "Web"}
        </small>
        <button className="text" onClick={() => pop("pilot")}>
          <MessageSquare />
          {t("Test & give feedback", "प्रतिक्रिया", "ಪ್ರತಿಕ್ರಿಯೆ")}
        </button>
      </footer>
      {!!selected.length && (
        <div className="tray">
          <button
            className="primary"
            onClick={() => pop("compare")}
            disabled={selected.length < 2}
          >
            <GitCompareArrows />
            {t("Compare", "तुलना", "ಹೋಲಿಕೆ")} ({selected.length}/3)
          </button>
          <button
            className="icon"
            aria-label="Clear comparison"
            onClick={() => pick([])}
          >
            <X />
          </button>
        </div>
      )}
      {modal === "profile" && (
        <Modal
          title={t("Your profile", "आपकी प्रोफ़ाइल", "ನಿಮ್ಮ ಪ್ರೊಫೈಲ್")}
          close={close}
        >
          <ProfileForm
            profile={s.profile}
            clear={clear}
            save={(p) => {
              setS({ ...s, profile: p });
              close();
              order(Object.keys(p).length ? "match" : "default");
              notify(t("Profile updated", "प्रोफ़ाइल बदली", "ಪ್ರೊಫೈಲ್ ಬದಲಾಗಿದೆ"));
            }}
          />
        </Modal>
      )}
      {detail && (
        <Modal title={detail.title} close={close}>
          <Detail
            r={detail}
            alert={notify}
            profile={s.profile}
            mark={s.marks[detail.id]}
            toggle={() => toggle(detail)}
            record={saveMark}
            checked={
              detail.board ? s.boards[detail.board]?.checked?.slice(0, 10) : ""
            }
            absent={gone(detail)}
          />
        </Modal>
      )}
      {modal === "compare" && (
        <Modal
          title={t("Compare opportunities", "तुलना", "ಹೋಲಿಕೆ")}
          close={close}
          wide
        >
          <div className="compare">
            {selected.map((r) => (
              <section className="well" key={r.id}>
                <small>{r.org}</small>
                <h3>{r.title}</h3>
                <p>
                  {l[r.kind]} · {r.place}
                </p>
                <p>
                  {r.pay || t("Pay unknown", "राशि अज्ञात", "ವೇತನ ತಿಳಿದಿಲ್ಲ")} ·{" "}
                  {r.period || t("Check timing", "समय जाँचें", "ಅವಧಿ ನೋಡಿ")}
                </p>
                <b className="warn">{l[check(r, s.profile, today()).status]}</b>
                <p>{r.summary}</p>
                <Source r={r} />
              </section>
            ))}
          </div>
          <div className="actions">
            <button
              className="secondary"
              onClick={() => download("SourceTrail-comparison.json", selected)}
            >
              <Download />
              JSON
            </button>
            <button className="secondary" onClick={() => window.print()}>
              <Printer />
              PDF
            </button>
          </div>
        </Modal>
      )}
      {modal === "research" && replay && (
        <Modal
          title={t("Research brief", "शोध सारांश", "ಸಂಶೋಧನಾ ಸಾರಾಂಶ")}
          close={close}
        >
          <p>
            {replay.question || t("Current selection", "चुनी सूची", "ಆಯ್ಕೆ")} ·{" "}
            {t(
              "Up to six sources. Confirm openings before applying.",
              "छह तक विकल्प। आवेदन से पहले जाँचें।",
              "ಆರು ಆಯ್ಕೆಗಳು. ಅರ್ಜಿ ಮುಂಚೆ ಪರಿಶೀಲಿಸಿ.",
            )}
          </p>
          {thinking ? (
            <p role="status">
              {t("Reviewing sources…", "जाँच हो रही है…", "ಪರಿಶೀಲನೆ…")}
            </p>
          ) : (
            <>
              <details className="well">
                <summary>
                  {t("Research trace", "जाँच के चरण", "ಸಂಶೋಧನಾ ಹಂತಗಳು")}
                </summary>
                <p>
                  {replay.report?.mode ||
                    t(
                      "Browser · keyword and rule checks",
                      "ब्राउज़र · शब्द और नियम",
                      "ಬ್ರೌಸರ್ · ಪದ ಮತ್ತು ನಿಯಮ",
                    )}
                </p>
                {replay.report ? (
                  replay.report.trace.map((a: any) => (
                    <p key={a.step}>{Object.values(a).join(" · ")}</p>
                  ))
                ) : (
                  <>
                    <p>{terms(replay.question).join(" · ")}</p>
                    <p>
                      {catalog.length} {t("indexed", "सूचीबद्ध", "ಪಟ್ಟಿ")} ·{" "}
                      {results.length}{" "}
                      {t("after filters", "फ़िल्टर के बाद", "ಶೋಧನೆಯ ನಂತರ")} ·{" "}
                      {replay.records.length}{" "}
                      {t("in brief", "सारांश में", "ಸಾರಾಂಶದಲ್ಲಿ")}
                    </p>
                  </>
                )}
              </details>
              {replay.records.map((r: Entry) => (
                <section className="well" key={r.id}>
                  <h3>{r.title}</h3>
                  <p>{r.summary || r.place}</p>
                  <b>{l[check(r, s.profile, today()).status]}</b>
                  {replay.report?.brief
                    .find((x: any) => x.id === r.id)
                    ?.limits.map((item: string) => (
                      <p className="warn" key={item}>
                        {item}
                      </p>
                    ))}
                  <Source r={r} />
                </section>
              ))}
              {!replay.records.length && (
                <p>{t("No supported result", "मिलान नहीं", "ಹೊಂದಿಕೆ ಇಲ್ಲ")}</p>
              )}
              <div className="actions">
                <button
                  className="secondary"
                  onClick={() => download("SourceTrail-research.json", replay)}
                >
                  <Download />
                  JSON
                </button>
                <button className="secondary" onClick={() => window.print()}>
                  <Printer />
                  PDF
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
      {modal === "pilot" && (
        <Modal
          title={t("Usability test", "उपयोग परीक्षण", "ಬಳಕೆ ಪರೀಕ್ಷೆ")}
          close={close}
        >
          <p>
            {t(
              "Try finding an internship, compare two options and identify the revised student date in Check notices.",
              "इंटर्नशिप खोजें, दो विकल्पों की तुलना करें और बदली तारीख देखें।",
              "ಇಂಟರ್ನ್‌ಶಿಪ್ ಹುಡುಕಿ, ಎರಡು ಆಯ್ಕೆ ಹೋಲಿಸಿ, ಬದಲಾದ ದಿನಾಂಕ ನೋಡಿ.",
            )}
          </p>
          <button
            className="secondary"
            onClick={() => {
              setElapsed(Date.now());
              close();
              notify(
                t(
                  "Timer started · return here to finish",
                  "समय शुरू",
                  "ಸಮಯ ಆರಂಭ",
                ),
              );
            }}
          >
            {t("Start timed trial", "शुरू करें", "ಆರಂಭಿಸಿ")}
          </button>
          <label>
            {t("Tasks completed", "पूरे कार्य", "ಪೂರ್ಣಗೊಂಡ ಕಾರ್ಯಗಳು")}
            <select value={rating} onChange={(e) => rate(e.target.value)}>
              {["", "0", "1", "2", "3"].map((x) => (
                <option key={x} value={x}>
                  {x || "—"}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t(
              "What was confusing? Omit personal details.",
              "क्या मुश्किल लगा? निजी जानकारी न लिखें।",
              "ಏನು ಕಷ್ಟವಾಯಿತು? ಖಾಸಗಿ ವಿವರ ಬೇಡ.",
            )}
            <textarea
              value={feedback}
              maxLength={600}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <p>
            {t(
              "This downloads a local feedback file. Nothing is sent.",
              "फ़ाइल आपके पास रहेगी।",
              "ಫೈಲ್ ನಿಮ್ಮಲ್ಲೇ ಉಳಿಯುತ್ತದೆ.",
            )}
          </p>
          <button
            className="primary"
            disabled={!rating || !elapsed}
            onClick={() =>
              download("SourceTrail-feedback.json", {
                version: 7,
                tasks: +rating,
                feedback,
                lang,
                seconds: Math.floor((Date.now() - elapsed) / 1000),
              })
            }
          >
            <Download />
            JSON
          </button>
        </Modal>
      )}
      {msg && !modal && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </Announcement.Provider>
  );
}
function BookIcon() {
  return <CompassIcon size={28} />;
}
function Root() {
  const [lang, set] = useState(start.lang);
  return (
    <Locale.Provider value={lang}>
      <App lang={lang} language={set} />
    </Locale.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
