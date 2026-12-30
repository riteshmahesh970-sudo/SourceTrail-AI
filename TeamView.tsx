import { AutopilotView, type Pilot } from "./AutopilotView.tsx";
import { getPack, modelChoice, openModel, type Model } from "./models.ts";
import { useState, useRef, useEffect } from "react";
import {
  Network,
  Radar,
  ShieldCheck,
  ShieldAlert,
  GraduationCap,
  ListChecks,
  Bookmark,
  BookmarkCheck,
  Trash2,
  Download,
  Square,
  Sparkles,
  Database,
  Activity,
} from "lucide-react";
import { type Entry, collected } from "./catalog.ts";
import { type Profile } from "./matching.ts";
import {
  actions,
  type Handoff,
  type Report,
  runTeam,
  type Candidate,
} from "./agents.ts";
import {
  browserStore,
  session,
  clearAgents,
  roles,
  rate,
  type Role,
} from "./agentMemory.ts";
import {
  useT,
  useLabels,
  api,
  today,
  download,
  local,
  portable,
  Source,
} from "./ui.tsx";
const icons = {
  Supervisor: Network,
  Research: Radar,
  Verification: ShieldCheck,
  Risk: ShieldAlert,
  Career: GraduationCap,
  Critic: ListChecks,
};
const purpose = {
  Supervisor: "Plans the search and adjusts scope after a short list.",
  Research: "Finds matches and can prioritize unexplored candidates.",
  Verification:
    "Checks citations and compares live sources to saved baselines.",
  Risk: "Flags suspicious language and requests another check when needed.",
  Career: "Checks listed requirements and learns from your ratings.",
  Critic: "Holds weak matches and requests alternatives.",
};
const remembers = {
  Supervisor: "Last shortlist size category",
  Research: "Reviewed IDs and search methods",
  Verification: "Index checks, page fingerprints and posting dates",
  Risk: "Warning status by ID",
  Career: "Your helpful and dismissed ratings",
  Critic: "Previous review decisions by ID",
};
const states = {
  snapshot: "Index only",
  previous: "Unresolved change in saved history",
  compared: "Source matched the saved snapshot",
  baseline: "Page baseline recorded for this run",
  missing: "Missing from board",
  changed: "Change detected",
  unavailable: "Source unavailable",
};
const warnings: Record<string, string> = {
  secret: "Request for a password or code",
  money: "Payment language",
  pressure: "Pressure or promises",
  short: "Short link",
  instructions: "Embedded instructions",
};
type Props = {
  pilot: Pilot;
  initial: string;
  rows: Entry[];
  profile: Profile;
  saved: string[];
  open: (s: string) => void;
  toggle: (r: Entry) => void;
};

function AgentMap({ events }: { events: Handoff[] }) {
  const who = events.at(-1)?.to;
  return (
    <div className="agent-map" aria-label="Agent activity">
      {roles.map((r) => {
        const Icon = icons[r],
          sent = events.filter((e) => e.from === r).length;
        return (
          <div
            className={
              "agent-node " + (who === r ? "working" : sent ? "visited" : "")
            }
            key={r}
            title={purpose[r]}
          >
            <div>
              <Icon />
            </div>
            <span>{r}</span>
            <small>
              {who === r ? "Working" : sent ? sent + " sent" : "Ready"}
            </small>
          </div>
        );
      })}
    </div>
  );
}

export function TeamView({
  pilot,
  initial,
  rows,
  profile,
  saved,
  open,
  toggle,
}: Props) {
  const t = useT(),
    labels = useLabels();
  const [query, edit] = useState(initial || "AI internships"),
    [report, finish] = useState<Report>(),
    [events, setEvents] = useState<Handoff[]>([]);
  const [remember, setRemember] = useState(false),
    [explore, preferNew] = useState(false),
    [live, setLive] = useState(false);
  const device = getPack(modelChoice());
  const [model, setModel] = useState(false),
    [available, configure] = useState(false);
  const [running, setRunning] = useState(false),
    [error, fail] = useState(""),
    [info, announce] = useState("");
  const [version, reload] = useState(0);
  const active = useRef<AbortController | null>(null);
  const memory = remember ? session(browserStore()) : undefined;
  useEffect(() => {
    const c = new AbortController();
    if (local)
      api("/api/agents/options", undefined, c.signal)
        .then((data) => configure(data.configured === true))
        .catch(() => {});
    return () => {
      c.abort();
      active.current?.abort();
      active.current = null;
      pilot.manual.current = false;
    };
  }, []);
  useEffect(() => {
    if (!report && !active.current) return;
    active.current?.abort();
    active.current = null;
    pilot.manual.current = false;
    setRunning(false);
    finish(undefined);
    setEvents([]);
    announce("The profile changed. Run a new review for updated checks.");
  }, [profile]);
  const stop = () => {
    active.current?.abort();
    active.current = null;
    pilot.manual.current = false;
    setRunning(false);
    announce("Review stopped. No agent memory was written.");
    setEvents([]);
  };
  async function run() {
    if (active.current || pilot.status) return;
    pilot.manual.current = true;
    setRunning(true);
    fail("");
    announce("");
    finish(undefined);
    setEvents([]);
    const controller = new AbortController();
    active.current = controller;
    const onPhone = model && device;
    let runtime: Model | undefined;
    const budget = setTimeout(
      () => controller.abort(),
      onPhone ? 240000 : 60000,
    );
    try {
      if (onPhone) {
        runtime = await openModel(onPhone.id, controller.signal, announce);
        controller.signal.throwIfAborted();
        announce("");
      }
      const result = await runTeam({
        query,
        rows,
        profile,
        today: today(),
        remember,
        explore: remember && explore,
        memory: remember ? browserStore() : undefined,
        signal: controller.signal,
        probe:
          !portable && live
            ? (path, signal) => api(path, undefined, signal)
            : undefined,
        plannerKind: runtime ? "device" : "ollama",
        planner: runtime
          ? async (input) => {
              const options = actions[input.role];
              const digit = await runtime!.generate({
                system:
                  "Choose the most helpful next action for the " +
                  input.role +
                  " agent. Reply 0 for " +
                  options[0] +
                  " or 1 for " +
                  options[1] +
                  ".",
                text:
                  "Candidates " +
                  input.size +
                  ", issues " +
                  input.warnings +
                  ", past decisions " +
                  input.history +
                  ". Default action " +
                  input.preferred +
                  ".",
                choices: 2,
              });
              if (digit !== "0" && digit !== "1")
                throw Error("Invalid choice.");
              return options[Number(digit)];
            }
          : local && available && model
            ? async (input, signal) =>
                (await api("/api/agents/plan", input, signal)).action
            : undefined,
        onMessage: async (m) => {
          setEvents((prev) => [...prev, m]);
          // Yield to the UI between agent turns so the stop control remains responsive.
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        },
      });
      if (active.current !== controller) return;
      finish(result);
      reload((n) => n + 1);
      if (result.memory === "unavailable")
        fail(
          "Memory could not be saved. Storage may be blocked, full or changed in another tab.",
        );
    } catch (err) {
      if (active.current === controller)
        fail(
          controller.signal.aborted
            ? "Time limit reached. Try without online checks."
            : err instanceof Error && err.message.startsWith("Enter")
              ? err.message
              : onPhone
                ? "Check your model in Assistant → Models, or turn off model choices and retry."
                : "Review could not finish. Try another query or use the local index.",
        );
    } finally {
      clearTimeout(budget);
      await runtime?.close();
      if (active.current === controller) {
        active.current = null;
        pilot.manual.current = false;
        setRunning(false);
      }
    }
  }
  function erase(role?: Role) {
    if (
      !confirm(
        "Clear " + (role || "all six agents’") + " memory in this browser?",
      )
    )
      return;
    const ok = clearAgents(browserStore(), role);
    reload((n) => n + 1);
    announce(
      ok
        ? "Memory cleared. Run another review to see the effect."
        : "Browser storage unavailable.",
    );
  }
  function vote(r: Entry, value: "helpful" | "dismissed") {
    if (!rate(browserStore(), r.id, value)) {
      fail("Could not save the rating on this device.");
      return;
    }
    reload((n) => n + 1);
    announce("Career will use your rating on the next review.");
  }
  function card(item: Candidate) {
    const r = item.row,
      marked = saved.includes(r.id),
      v = memory?.notebook("Career").get(r.id);
    return (
      <article className="agent-result" key={r.id}>
        <div className="split">
          <b className={item.reason ? "warn" : "mint"}>
            {item.reason || labels[item.match.status]}
          </b>
          <button
            className={"icon " + (marked ? "gold" : "")}
            aria-label={"Save " + r.title}
            aria-pressed={marked}
            onClick={() => toggle(r)}
          >
            {marked ? <BookmarkCheck /> : <Bookmark />}
          </button>
        </div>
        <h3>
          <button onClick={() => open(r.id)}>{r.title}</button>
        </h3>
        <p>
          {r.org} · {r.place} · {r.pay || "Pay unconfirmed"}
        </p>
        <small>
          {states[item.source]}
          {item.repeat ? " · Previously held" : ""}
        </small>
        {item.risks.map((code) => (
          <small className="warn" key={code}>
            {warnings[code] || code}
          </small>
        ))}
        {item.match.overlap.length > 0 && (
          <small>Shared interests · {item.match.overlap.join(", ")}</small>
        )}
        {Math.abs(item.affinity) > 0.05 && (
          <small>
            {item.affinity > 0
              ? "Similar to helpful ratings"
              : "Similar to dismissed ratings"}
          </small>
        )}
        <details>
          <summary>{t("See evidence", "स्रोत देखें", "ಆಧಾರ ನೋಡಿ")}</summary>
          <Source r={r} />
        </details>
        <div className="actions">
          <button className="text" onClick={() => open(r.id)}>
            {t("Review details", "विवरण", "ವಿವರಗಳು")}
          </button>
          {remember && report?.memory === "saved" && !item.reason && (
            <div className="vote">
              {(["helpful", "dismissed"] as const).map((x) => (
                <button
                  key={x}
                  aria-pressed={v === x}
                  onClick={() => vote(r, x)}
                >
                  {x === "helpful" ? "Helpful" : "Not for me"}
                </button>
              ))}
            </div>
          )}
        </div>
      </article>
    );
  }
  return (
    <div className="wrap lower agent-view">
      <div className="agent-head">
        <div className="row eyebrow">
          <Network /> {t("Agent team", "एजेंट टीम", "ಏಜೆಂಟ್ ತಂಡ")}
        </div>
        <h1>
          {t("Build my shortlist", "मेरे लिए विकल्प खोजें", "ನನ್ನ ಆಯ್ಕೆಗಳನ್ನು ಹುಡುಕಿ")}
        </h1>
        <p>
          {t(
            "Six agents look for matches, compare evidence and hold back uncertain results.",
            "छह एजेंट अवसर और स्रोत जाँचते हैं।",
            "ಆರು ಏಜೆಂಟ್‌ಗಳು ಅವಕಾಶಗಳು ಮತ್ತು ಮೂಲಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತವೆ.",
          )}
        </p>
        <form
          className="goal-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <input
            type="search"
            value={query}
            aria-label="Review goal"
            onChange={(e) => edit(e.target.value)}
            maxLength={320}
            disabled={running}
            placeholder="Subject, company or location"
          />
          {running ? (
            <button
              key="stop"
              type="button"
              className="secondary"
              onClick={stop}
            >
              <Square />
              {t("Stop", "रोकें", "ನಿಲ್ಲಿಸಿ")}
            </button>
          ) : (
            <button
              key="run"
              className="primary"
              disabled={!query.trim() || !!pilot.status}
            >
              <Sparkles />
              {t("Run team", "टीम चलाएँ", "ತಂಡ ನಡೆಸಿ")}
            </button>
          )}
        </form>
        <div className="quick">
          <span>{t("Try", "आजमाएँ", "ಪ್ರಯತ್ನಿಸಿ")}</span>
          {["India", "Scholarships", "Explore Microsoft", "ISRO"].map((v) => (
            <button disabled={running} key={v} onClick={() => edit(v)}>
              {v}
            </button>
          ))}
        </div>
        <div className="agent-settings">
          <label>
            <input
              type="checkbox"
              disabled={running}
              checked={remember}
              onChange={(e) => {
                setRemember(e.target.checked);
                announce("");
              }}
            />
            {t("Use agent memory", "एजेंट मेमोरी", "ಏಜೆಂಟ್ ನೆನಪು")}
          </label>
          {remember && (
            <label>
              <input
                type="checkbox"
                disabled={running}
                checked={explore}
                onChange={(e) => preferNew(e.target.checked)}
              />
              Prefer unseen matches
            </label>
          )}
          {!portable && (
            <label>
              <input
                type="checkbox"
                disabled={running}
                checked={live}
                onChange={(e) => setLive(e.target.checked)}
              />
              Check up to 3 sources online
            </label>
          )}
          {(available || device) && (
            <label>
              <input
                type="checkbox"
                disabled={running}
                checked={model}
                onChange={(e) => setModel(e.target.checked)}
              />
              Use {device?.label || "local Ollama"} for tool choices
            </label>
          )}
        </div>
        <small>
          {remember
            ? "Saves decisions, ratings and source history on this device. Clear any agent below."
            : "Memory is off for manual reviews. They ignore previous history and save no new entries."}{" "}
          {portable ? "Offline index · " + collected : ""}
        </small>
      </div>
      <AutopilotView
        pilot={pilot}
        rows={rows}
        disabled={running}
        settings={{ query, remember, explore, live, model: model && !device }}
        show={(result) => {
          fail("");
          announce("Showing the last Autopilot review.");
          edit(result.goal);
          finish(result);
          setEvents(result.log);
        }}
      />
      <AgentMap events={events} />
      {error && (
        <p className="warn" role="alert">
          {error}
        </p>
      )}
      <div role="status" className="agent-status">
        {info || events.at(-1)?.message || ""}
      </div>
      <div className="team-columns">
        <section>
          {report ? (
            <>
              <div className="split wraprow">
                <h2>
                  {t("Your shortlist", "आपके विकल्प", "ನಿಮ್ಮ ಆಯ್ಕೆಗಳು")}{" "}
                  <span className="mint">· {report.picks.length}</span>
                </h2>
                <button
                  className="secondary"
                  onClick={() =>
                    download("SourceTrail-agent-review.json", report)
                  }
                >
                  <Download />
                  JSON
                </button>
              </div>
              <p>
                “{report.goal}” · {report.examined} reviewed · {report.rechecks}{" "}
                online checks attempted
              </p>
              <small>
                Check openings and requirements at the source. Export includes
                the goal, matching interests and evidence.
              </small>
              {report.plannerFallback && (
                <p className="warn">
                  Model unavailable or invalid. Local policies completed this
                  review.
                </p>
              )}
              {!report.picks.length && (
                <div className="well">
                  <h3>{t("No shortlist yet", "कोई मेल नहीं", "ಹೊಂದಾಣಿಕೆ ಇಲ್ಲ")}</h3>
                  <p>
                    {report.held.length
                      ? "Review the items below before deciding."
                      : "Try fewer keywords or a different employer. Searches cover the selected index only."}
                  </p>
                </div>
              )}
              {report.picks.map(card)}
              {!!report.held.length && (
                <>
                  <h2 className="held-heading">
                    {t("Needs review", "जाँच बाकी", "ಪರಿಶೀಲಿಸಿ")} ·{" "}
                    {report.held.length}
                  </h2>
                  {report.held.map(card)}
                </>
              )}
            </>
          ) : (
            <>
              <h2>
                {running
                  ? t("Review in progress", "जाँच जारी", "ಪರಿಶೀಲನೆ ನಡೆಯುತ್ತಿದೆ")
                  : t("Who does what", "कौन क्या करता है", "ಯಾರ ಕೆಲಸ ಏನು")}
              </h2>
              <div className="roster">
                {roles.map((r) => {
                  const Icon = icons[r];
                  return (
                    <div key={r}>
                      <Icon />
                      <b>{r}</b>
                      <small>{purpose[r]}</small>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
        <aside>
          <div className="agent-log">
            <h3>
              <Activity />
              {t("Agent handoffs", "एजेंट संदेश", "ಏಜೆಂಟ್ ಸಂದೇಶಗಳು")}
            </h3>
            {!events.length ? (
              <p>
                Run the team to see requests, checks and follow-ups here. All
                decisions stay within SourceTrail. Agents cannot submit
                applications or contact employers.
              </p>
            ) : (
              <ol>
                {events.map((m, i) => (
                  <li key={i}>
                    <strong>
                      {m.from} <span>to</span> {m.to}
                    </strong>
                    <small>{m.message}</small>
                    {m.action && (
                      <small className="mint">
                        {m.action} · {m.policy}
                      </small>
                    )}
                    {!!m.ids.length && (
                      <details>
                        <summary>{m.ids.length} records</summary>
                        {m.ids.map((id) => (
                          <small key={id}>
                            {rows.find((x) => x.id === id)?.title || id}
                          </small>
                        ))}
                      </details>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
          <details className="agent-memory" data-rev={version}>
            <summary>
              <Database />
              {t("Manage memory", "मेमोरी प्रबंधित करें", "ನೆನಪು ನಿರ್ವಹಿಸಿ")}
            </summary>
            <p>
              Memory is optional and unencrypted. A saved Autopilot schedule has
              its own memory setting. Pause or delete it to stop automatic
              writes. Clearing an agent leaves the others intact.
            </p>
            {roles.map((r) => (
              <div className="memory-row" key={r}>
                <div>
                  <b>
                    {r}
                    {memory ? " · " + memory.notebook(r).all().length : ""}
                  </b>
                  <small>{remembers[r]}</small>
                </div>
                <button
                  className="icon"
                  disabled={running || !!pilot.status}
                  aria-label={"Clear " + r + " memory"}
                  onClick={() => erase(r)}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <button
              className="text danger"
              disabled={running || !!pilot.status}
              onClick={() => erase()}
            >
              Clear all agent memory
            </button>
          </details>
          <small>
            Local TF-IDF search and rule checks.{" "}
            {device
              ? "Manual reviews can use your selected model. Automatic reviews use local rules."
              : local
                ? "Use an installed Ollama model with the desktop flag to enable assisted decisions."
                : "Choose a model in Assistant → Models for manual team reviews."}{" "}
            Activity details are in English.
          </small>
        </aside>
      </div>
    </div>
  );
}
