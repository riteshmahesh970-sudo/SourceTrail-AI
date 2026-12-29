import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Clock3, Play, Pause, Trash2, RefreshCw } from "lucide-react";
import {
  makePlan,
  planKey,
  readPlan,
  storePlan,
  isDue,
  review,
  deferred,
  type Plan,
  type Options,
} from "./autopilot.ts";
import { browserStore } from "./agentMemory.ts";
import { type Report } from "./agents.ts";
import { type Shelf } from "./watch.ts";
import { type Entry } from "./catalog.ts";
import { api, local, portable, today } from "./ui.tsx";

const date = (v: number) =>
  new Date(v).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const timing = (n: number) =>
  n === 1440 ? "Daily" : n === 180 ? "Every 3 hours" : "Every 30 minutes";

export function useAutopilot(
  shelf: Shelf,
  update: Dispatch<SetStateAction<Shelf>>,
  notify: (s: string) => void,
  refreshing: boolean,
) {
  const [plan, setPlan] = useState(() => readPlan(browserStore()));
  const [latest, setLatest] = useState<Report>();
  const [status, setStatus] = useState("");
  const [problem, warn] = useState("");
  const [transient, temp] = useState(false);
  const current = useRef(plan),
    controller = useRef<AbortController | null>(null),
    manual = useRef(false);
  const volatile = useRef(false);
  const info = useRef({ shelf, notify, refreshing });
  info.current = { shelf, notify, refreshing };
  function cancel() {
    controller.current?.abort();
    controller.current = null;
    setStatus("");
  }
  function save(next?: Plan) {
    const ok = storePlan(browserStore(), next);
    volatile.current = !ok;
    temp(!ok);
    current.current = next;
    setPlan(next);
    if (!ok && !next)
      warn(
        "Storage unavailable. Check this browser’s site data to remove any previous schedule.",
      );
    return ok;
  }
  function remove() {
    cancel();
    setLatest(undefined);
    warn("");
    return save();
  }
  async function tick() {
    const p = current.current;
    if (
      !p ||
      !isDue(p, Date.now()) ||
      controller.current ||
      manual.current ||
      info.current.refreshing
    )
      return;
    const c = new AbortController();
    controller.current = c;
    const cycle = async () => {
      if (c.signal.aborted || p !== current.current) return;
      if (!volatile.current) {
        const disk = readPlan(browserStore());
        if (JSON.stringify(p) !== JSON.stringify(disk)) {
          current.current = disk;
          setPlan(disk);
          setLatest(undefined);
          return;
        }
      }
      const { shelf, notify } = info.current;
      warn("");
      setStatus(
        p.boards && !portable
          ? "Refreshing employer boards…"
          : "Starting the team…",
      );
      const limit = window.setTimeout(() => c.abort(), 90000);
      try {
        const result = await review(p, {
          shelf,
          today: today(),
          memory: p.remember ? browserStore() : undefined,
          signal: c.signal,
          probe: portable
            ? undefined
            : (path, signal) => api(path, undefined, signal),
          planner: local
            ? async (input, signal) =>
                (await api("/api/agents/plan", input, signal)).action
            : undefined,
          onMessage: async (m) => {
            if (controller.current === c)
              setStatus(m.from + " → " + m.to + " · " + m.message);
            await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
          },
        });
        if (controller.current !== c || c.signal.aborted) return;
        const { report, plan: next, boards, changes, failed } = result;
        if (p.boards && !portable)
          update((prev) => {
            // A manual update may have completed while the team worked. Preserve newer snapshots.
            if (prev.boards !== shelf.boards) return prev;
            return {
              ...prev,
              boards,
              failed,
              events: [...changes, ...prev.events].slice(0, 180),
            };
          });
        setLatest(report);
        save(next);
        const s = next.history[0];
        const message =
          "Autopilot · " +
          s.added +
          " new picks · " +
          s.removed +
          " left the shortlist · " +
          s.newWarnings +
          " newly held";
        if (report.memory === "unavailable")
          warn(
            "The review finished but the agent notebooks could not be saved.",
          );
        if (s.failed)
          warn(
            s.failed + " board checks failed. Previous records may be stale.",
          );
        if (s.added || s.removed || s.newWarnings || !p.history.length) {
          notify(message);
          if (shelf.notify && window.Notification?.permission === "granted") {
            try {
              new Notification("SourceTrail AI", { body: message });
            } catch {
              /* In-app notice is still visible. */
            }
          }
        }
      } catch {
        if (controller.current === c) {
          save(deferred(p, Date.now()));
          warn(
            "Review could not finish. Previous results retained. Retrying in 15 minutes.",
          );
        }
      } finally {
        window.clearTimeout(limit);
      }
    };
    try {
      if (navigator.locks?.request) {
        await navigator.locks.request(planKey, { ifAvailable: true }, (lock) =>
          lock ? cycle() : undefined,
        );
      } else await cycle();
    } catch {
      if (controller.current === c)
        warn(
          "This browser could not start the scheduled review. Try again in a moment.",
        );
    } finally {
      if (controller.current === c) {
        controller.current = null;
        setStatus("");
      }
    }
  }
  const work = useRef(tick);
  work.current = tick;
  useEffect(() => {
    const check = () => {
      if (!document.hidden) void work.current();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== planKey) return;
      cancel();
      setLatest(undefined);
      const disk = readPlan(browserStore());
      volatile.current = false;
      temp(false);
      current.current = disk;
      setPlan(disk);
    };
    const timer = window.setInterval(check, 15000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("storage", onStorage);
    check();
    return () => {
      window.clearInterval(timer);
      controller.current?.abort();
      controller.current = null;
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  useEffect(() => {
    return () => {
      if (controller.current) cancel();
    };
  }, [shelf.profile]);
  function start(options: Options) {
    try {
      const next = makePlan(options, Date.now());
      cancel();
      warn("");
      setLatest(undefined);
      save(next);
      void work.current();
    } catch {
      warn("Enter a subject, employer or location first.");
    }
  }
  function pause() {
    const p = current.current;
    if (!p) return;
    cancel();
    warn("");
    save({ ...p, paused: true });
  }
  function now() {
    const p = current.current;
    if (!p || controller.current) return;
    save({ ...p, paused: false, due: Date.now() });
    void work.current();
  }
  return {
    plan,
    latest,
    status,
    problem,
    transient,
    manual,
    start,
    pause,
    now,
    remove,
  };
}
export type Pilot = ReturnType<typeof useAutopilot>;
export function AutopilotView({
  pilot,
  settings,
  rows,
  disabled,
  show,
}: {
  pilot: Pilot;
  settings: Omit<Options, "minutes" | "boards">;
  rows: Entry[];
  disabled: boolean;
  show: (result: Report) => void;
}) {
  const { plan: p, latest, status } = pilot;
  const [minutes, interval] = useState(180),
    [boards, check] = useState(false);
  const last = p?.history[0];
  return (
    <div className="auto-panel">
      <div className="split wraprow">
        <b className="row">
          <Clock3 />
          Autopilot
        </b>
        <span className="auto-badge">
          {!p
            ? "Off"
            : p.paused
              ? "Paused"
              : status
                ? "Reviewing"
                : p.retry
                  ? "Retry scheduled"
                  : "Active"}
        </span>
      </div>
      {!p ? (
        <>
          <p>
            Save this goal and the settings above. Run now and repeat while the
            app is open. Missed reviews catch up once on return.
          </p>
          <div className="auto-actions">
            <select
              aria-label="Review frequency"
              value={minutes}
              onChange={(e) => interval(Number(e.target.value))}
            >
              {[30, 180, 1440].map((n) => (
                <option key={n} value={n}>
                  {timing(n)}
                </option>
              ))}
            </select>
            <button
              className="secondary"
              disabled={disabled || !settings.query.trim()}
              onClick={() => pilot.start({ ...settings, minutes, boards })}
            >
              <Play />
              Start Autopilot
            </button>
          </div>
          {!portable && (
            <label className="auto-option">
              <input
                type="checkbox"
                checked={boards}
                onChange={(e) => check(e.target.checked)}
              />
              Refresh all 10 public boards before each run
            </label>
          )}
          <small>
            Stores the goal, settings and last six summaries in this browser,
            separately from agent memory. Avoid private details.
          </small>
        </>
      ) : (
        <>
          <p>
            <b>{p.query}</b> · {timing(p.minutes)} · Memory{" "}
            {p.remember ? "on" : "off"}
            {p.explore ? " · Prefer unseen" : ""}
            {p.boards && !portable ? " · Refresh 10 boards" : ""}
            {p.live && !portable ? " · Up to 3 source checks" : ""}
            {p.model && local ? " · Local model" : ""}
          </p>
          <small>
            {p.paused
              ? "Automatic reviews paused"
              : status || "Next review · " + date(p.due)}{" "}
            · Settings above apply to manual reviews.
          </small>
          <div className="auto-actions">
            {p.paused ? (
              <button
                className="secondary"
                disabled={disabled}
                onClick={pilot.now}
              >
                <Play />
                Resume Autopilot
              </button>
            ) : (
              <button className="secondary" onClick={pilot.pause}>
                <Pause />
                Pause Autopilot
              </button>
            )}
            {!p.paused && (
              <button
                className="text"
                disabled={disabled || !!status}
                onClick={pilot.now}
              >
                <RefreshCw />
                Check now
              </button>
            )}
            <button
              className="text"
              onClick={() => {
                if (
                  confirm(
                    "Delete this schedule and its summaries? Agent notebooks are managed separately.",
                  )
                )
                  pilot.remove();
              }}
            >
              <Trash2 />
              Delete schedule
            </button>
          </div>
          {last && (
            <div className="auto-latest">
              <strong>Last review · {date(last.at)}</strong>
              <p>
                {last.ids.length} shortlisted · {last.added} new ·{" "}
                {last.removed} removed · {last.held} held for review
              </p>
              {last.ids.map((id) => (
                <small key={id}>
                  {rows.find((r) => r.id === id)?.title ||
                    "No longer in the current index"}
                </small>
              ))}
              {!!last.failed && (
                <small className="warn">
                  {last.failed} board checks failed. Some listings may be stale.
                </small>
              )}
              {latest && (
                <button
                  className="text"
                  disabled={disabled || !!status}
                  onClick={() => show(latest)}
                >
                  View latest review
                </button>
              )}
              {p.history.length > 1 && (
                <details>
                  <summary>Review history</summary>
                  {p.history.slice(1).map((s, i) => (
                    <small key={i}>
                      {date(s.at)} · {s.ids.length} picks · {s.held} held ·{" "}
                      {s.newWarnings} new warnings
                    </small>
                  ))}
                </details>
              )}
            </div>
          )}
        </>
      )}
      {pilot.transient && (
        <small className="warn">
          Temporary schedule only. Storage is blocked or full. Previous saved
          settings may return on reload.
        </small>
      )}
      {pilot.problem && (
        <p className="warn" role="alert">
          {pilot.problem}
        </p>
      )}
    </div>
  );
}
