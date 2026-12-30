import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Download,
  FileDown,
  History,
  LockKeyhole,
  Mail,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Workflow,
} from "lucide-react";
import {
  saveChoice,
  deletePack,
  getPack,
  installed,
  modelChoice,
  openModel,
  packs,
  putPack,
  sourceURL,
  type Choice,
  type Model,
  type Pack,
} from "./models.ts";
import {
  applyTasks,
  requested,
  runPersonal,
  toolNames,
  tools,
  type Action,
  type Mode,
  type Result,
  type Turn,
} from "./personal.ts";
import { type Book, type Message } from "./actions.ts";
import { describe, type Desk } from "./dayPlan.ts";
import { saveBytes, native, isAndroid } from "./mobile.ts";
import { api, local, download } from "./ui.tsx";
import { uid } from "./DayEditor.tsx";
export const memoryKey = "sourcetrail-personal-v9";
const policyKey = "sourcetrail-permissions-v9";
const label = (v: Choice) =>
  getPack(v)?.label || (v === "desktop" ? "Desktop Ollama" : "Built-in tools");
type View = "agent" | "models" | "permissions";
export function AgentEntry({ open }: { open: (view: View) => void }) {
  return (
    <div className="v9-entry">
      <button aria-label="Personal agent" onClick={() => open("agent")}>
        <span className="v9-symbol">
          <Sparkles />
        </span>
        <span>
          <b>Personal agent</b>
          <small>Ask a question or give it a goal</small>
        </span>
        <ChevronRight />
      </button>
      <button onClick={() => open("models")}>
        <Cpu />
        Models
      </button>
    </div>
  );
}
function link(url: string) {
  if (isAndroid()) {
    if (native("open", { url }) !== "ok")
      throw Error("A browser is required to download the model file.");
  } else window.open(url, "_blank", "noopener,noreferrer");
}
type Status = "saved" | "missing" | "session";
function Models({
  value,
  choose,
  back,
}: {
  value: Choice;
  choose: (id: Choice) => void;
  back: () => void;
}) {
  const [files, update] = useState<Record<string, Status>>({}),
    [status, say] = useState(""),
    [busy, wait] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!busy && status) notice.current?.scrollIntoView({ block: "nearest" });
  }, [busy, status]);
  useEffect(() => {
    let active = true;
    for (const p of packs)
      void installed(p).then((s) => {
        if (active) update((old) => ({ ...old, [p.id]: s }));
      });
    return () => {
      active = false;
      controller.current?.abort();
    };
  }, []);
  function pick(id: Choice) {
    choose(id);
    say(label(id) + " selected. Open Agent to start.");
  }
  async function work(fn: (signal: AbortSignal) => Promise<void>) {
    if (controller.current) return;
    const c = new AbortController();
    controller.current = c;
    wait(true);
    try {
      await fn(c.signal);
    } catch (e) {
      say(
        c.signal.aborted
          ? "Stopped."
          : (e as Error).message || "Could not load the model.",
      );
    } finally {
      controller.current = null;
      wait(false);
    }
  }
  function load(p: Pack, file: File) {
    void work(async (signal) => {
      say("Checking the file…");
      const installed = await putPack(p, file, signal, (pct) =>
        say(
          pct === 100
            ? "Saving " + p.label + " on this device…"
            : "Checking " + p.label + " · " + pct + "%",
        ),
      );
      signal.throwIfAborted();
      update((old) => ({ ...old, [p.id]: installed }));
      choose(p.id);
      say(
        installed === "session"
          ? "Model verified for this session. Your browser could not save it. After reloading, import the same file from Downloads."
          : "File verified and selected. Test the model before your first goal.",
      );
    });
  }
  function check(id: Choice) {
    void work(async (signal) => {
      let m: Model | undefined;
      try {
        say("Testing " + label(id) + "…");
        m = await openModel(id, signal, say);
        if (!m) throw Error("Select a language model.");
        say("Generating a short test response…");
        const r = await m.generate({
          system: "Answer briefly.",
          text: "Say hello in one short sentence.",
          tokens: 20,
        });
        signal.throwIfAborted();
        say(label(id) + " responded · " + r);
      } finally {
        await m?.close();
      }
    });
  }
  return (
    <div className="v9-stack">
      <div>
        <h2>Choose a model</h2>
        <p>
          For chat, download one model in your browser. Return here, tap{" "}
          <strong>Import file</strong> and pick the saved GGUF. Inference runs
          on this device. Start with SmolLM2 on a phone.
        </p>
      </div>
      <div className="v9-slab">
        <div className="v-row">
          <b>Built-in tools</b>
          {value === "tools" ? (
            <span className="su-pill">Selected</span>
          ) : (
            <button
              disabled={busy}
              className="text"
              onClick={() => pick("tools")}
            >
              Use tools only
            </button>
          )}
        </div>
        <small>
          Instant local commands and scheduling. Open-ended chat needs a model
          below.
        </small>
      </div>
      {packs.map((p) => {
        const ready = files[p.id] === "saved" || files[p.id] === "session";
        return (
          <div
            key={p.id}
            className={"v9-slab" + (value === p.id ? " v9-chosen" : "")}
          >
            <div className="v-row">
              <h3>{p.label}</h3>
              <span className="su-pill">
                {value === p.id && ready
                  ? "Selected"
                  : files[p.id] === "saved"
                    ? "Installed"
                    : files[p.id] === "session"
                      ? "Temporary"
                      : Math.ceil(p.size / 1000000) + " MB"}
              </span>
            </div>
            <small>
              {p.description}{" "}
              {files[p.id] === "session"
                ? "Available for this session only."
                : ""}
            </small>
            <div className="v9-actions">
              {!ready && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    try {
                      link(sourceURL(p));
                      say("After download, import " + p.file);
                    } catch (e) {
                      say((e as Error).message);
                    }
                  }}
                >
                  <Download />
                  Get {p.id === "smol" ? "SmolLM2" : "Qwen"}
                </button>
              )}
              {!ready && (
                <label className="v9-import secondary">
                  <Upload />
                  Import file
                  <input
                    type="file"
                    aria-label={"Import " + p.label}
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) load(p, f);
                    }}
                  />
                </label>
              )}
              {ready && value !== p.id && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => pick(p.id)}
                >
                  Use {p.label}
                </button>
              )}
              {ready && (
                <button
                  disabled={busy}
                  className="secondary"
                  onClick={() => check(p.id)}
                >
                  Test model
                </button>
              )}
              {ready && (
                <button
                  disabled={busy}
                  className="text"
                  onClick={() => {
                    if (confirm("Remove " + p.label + " from this app?"))
                      void work(async () => {
                        await deletePack(p);
                        update((old) => ({ ...old, [p.id]: "missing" }));
                        if (value === p.id) choose("tools");
                        say(
                          "Local copy removed. The file in Downloads is separate.",
                        );
                      });
                  }}
                >
                  <Trash2 />
                  Remove
                </button>
              )}
            </div>
            <details>
              <summary>File and checksum</summary>
              <small>{p.file}</small>
              <code>{p.sha}</code>
            </details>
          </div>
        );
      })}
      {local && (
        <div className="v9-slab">
          <div className="v-row">
            <b>Desktop Ollama</b>
            {value === "desktop" && <span className="su-pill">Selected</span>}
          </div>
          <small>
            Uses the model chosen when starting this desktop server. The request
            and enabled tool results stay on this computer.
          </small>
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              void work(async (signal) => {
                const s = await api("/api/setup/status", {}, signal);
                if (s.model !== "available")
                  throw Error(
                    "No model found. Check the server’s --ollama setting.",
                  );
                pick("desktop");
              })
            }
          >
            Check and select Ollama
          </button>
          {value === "desktop" && (
            <button
              className="text"
              disabled={busy}
              onClick={() => check("desktop")}
            >
              Test model
            </button>
          )}
        </div>
      )}
      {status && (
        <p ref={notice} role="status" className="v-notice">
          {status}
        </p>
      )}
      <small>
        Files come from Hugging Face. The app verifies the exact file before
        use. Models need spare RAM and a current WebView or browser. A browser
        may clear local files. Keep your original download.
      </small>
      <div className="v9-actions">
        {busy ? (
          <button
            className="secondary"
            onClick={() => controller.current?.abort()}
          >
            Cancel
          </button>
        ) : (
          <button className="primary" onClick={back}>
            Open agent
            <ArrowUpRight />
          </button>
        )}
      </div>
    </div>
  );
}
function memory() {
  try {
    return (localStorage.getItem(memoryKey) || "").slice(0, 240);
  } catch {
    return "";
  }
}
function permissions() {
  try {
    const list = JSON.parse(localStorage.getItem(policyKey) || "null");
    return Array.isArray(list)
      ? tools.filter((k) => list.includes(k))
      : tools.slice();
  } catch {
    return tools.slice();
  }
}
type Props = {
  start: View;
  goal: string;
  desk: Desk;
  book: Book;
  exit: () => void;
  send: (m: Message) => void;
  save: (next: Desk) => boolean;
};
const samples = [
  [
    "Plan tomorrow",
    "Plan tomorrow: call the supplier; prepare orders; check delivery dates",
  ],
  ["Shop review", "What should I do about my stock and customer follow-ups?"],
  ["Build an app", "Build a shop inventory app called Mango Market"],
  ["Calculate", "Calculate 1250 + 3 * 249"],
  ["Write a reply", "Draft an email about rescheduling Friday’s meeting."],
];
export function AgentCenter(p: Props) {
  const [page, tab] = useState(p.start),
    [choice, select] = useState(modelChoice),
    [mode, setMode] = useState<Mode>("auto"),
    [goal, type] = useState(p.goal);
  const [result, finish] = useState<Result>(),
    [note, say] = useState(""),
    [busy, wait] = useState(false),
    [trace, steps] = useState<string[]>([]),
    [partial, write] = useState("");
  const [enabled, allow] = useState<Action[]>(permissions),
    [memoryText, edit] = useState(memory),
    [saved, remember] = useState(memory);
  const [history, log] = useState<Turn[]>([]),
    [ids, mark] = useState<string[]>([]),
    [added, commit] = useState(false),
    [auto, authorize] = useState(false);
  const active = useRef<AbortController | null>(null);
  const day = useRef(p.desk);
  day.current = p.desk;
  const output = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  function nav(v: View) {
    if (busy) return;
    tab(v);
    authorize(false);
    say("");
    window.scrollTo({ top: 0 });
  }
  function selectModel(id: Choice) {
    select(id);
    finish(undefined);
    authorize(false);
    if (id === "tools") setMode("auto");
    try {
      saveChoice(id);
    } catch {
      say("Model choice will reset when you reload.");
    }
  }
  function saveMemory(value: string) {
    try {
      if (value) localStorage.setItem(memoryKey, value);
      else localStorage.removeItem(memoryKey);
    } catch {
      say("Storage unavailable. Could not update memory.");
      return;
    }
    remember(value);
    edit(value);
    say(value ? "Preferences saved on this device." : "Personal note removed.");
  }
  function toggle(k: Action) {
    const n = enabled.includes(k)
      ? enabled.filter((x) => x !== k)
      : [...enabled, k];
    allow(n);
    finish(undefined);
    authorize(false);
    try {
      localStorage.setItem(policyKey, JSON.stringify(n));
    } catch {
      say("Permissions are temporary on this device.");
    }
  }
  function apply(r: Result, selected: string[]) {
    try {
      if (!enabled.includes("agenda") || !enabled.includes("schedule"))
        throw Error("Scheduling is disabled.");
      const next = applyTasks(day.current, r, selected, new Date(), uid);
      if (!p.save(next))
        throw Error(
          "Could not save this plan. Check storage and reload your tasks.",
        );
      commit(true);
      say(selected.length + " tasks added to My day.");
    } catch (e) {
      say((e as Error).message);
    }
  }
  const canAuto =
    enabled.includes("schedule") &&
    enabled.includes("agenda") &&
    (mode === "auto" || mode === "plan") &&
    /^plan (today|tomorrow):\s*\S/i.test(goal.trim()) &&
    goal.includes(";");
  async function start() {
    if (active.current || !goal.trim()) return;
    const c = new AbortController(),
      signal = c.signal;
    active.current = c;
    const automatic = canAuto && auto;
    authorize(false);
    wait(true);
    say("");
    finish(undefined);
    steps([]);
    write("");
    mark([]);
    commit(false);
    const budget = setTimeout(() => c.abort("timeout"), 300000);
    const step = (s: string) => {
      if (!signal.aborted) steps((old) => [...old, s]);
    };
    const runtime: { current?: Model } = {};
    try {
      await new Promise((ok) => setTimeout(ok, 0));
      signal.throwIfAborted();

      const result = await runPersonal({
        goal,
        mode,
        desk: p.desk,
        book: p.book,
        clock: new Date(),
        enabled,
        memory: saved,
        history,
        signal,
        generate:
          choice === "tools"
            ? undefined
            : async (prompt) => {
                signal.throwIfAborted();
                runtime.current ??= await openModel(choice, signal, step);
                if (!runtime.current) throw Error("Choose a model.");
                signal.throwIfAborted();
                return runtime.current.generate(prompt);
              },
        step,
        stream: (s) => {
          if (!signal.aborted) write(s);
        },
      });
      signal.throwIfAborted();
      const taskIds = result.tasks.map((t) => t.id);
      finish(result);
      mark(taskIds);
      log((old) => [...old, { goal, answer: result.answer }].slice(-8));
      if (automatic && result.explicit && taskIds.length)
        apply(result, taskIds);
      type("");
    } catch (e) {
      if (active.current === c)
        say(
          signal.aborted
            ? signal.reason === "timeout"
              ? "Time limit reached. Try a shorter request."
              : "Stopped. No changes applied."
            : (e as Error).message || "Run failed. Try a smaller model.",
        );
    } finally {
      clearTimeout(budget);
      await runtime.current?.close();
      if (active.current === c) {
        active.current = null;
        wait(false);
        write("");
      }
    }
  }
  const hints = requested(goal, mode);
  return (
    <div className="v-hub v9-center">
      <div className="v-card">
        <div className="v-row v9-head">
          <button className="text" disabled={busy} onClick={p.exit}>
            <ArrowLeft />
            Assistant tools
          </button>
          <span className="v-kicker">
            <LockKeyhole />
            On device
          </span>
        </div>
        <nav className="v9-tabs" aria-label="Personal agent settings">
          {(
            [
              ["agent", "Agent", Sparkles],
              ["models", "Models", Cpu],
              ["permissions", "Tools", SlidersHorizontal],
            ] as const
          ).map(([k, n, Icon]) => (
            <button
              key={k}
              disabled={busy}
              aria-pressed={page === k}
              onClick={() => nav(k)}
            >
              <Icon />
              {n}
            </button>
          ))}
        </nav>
        {page === "models" ? (
          <Models
            value={choice}
            choose={selectModel}
            back={() => nav("agent")}
          />
        ) : page === "permissions" ? (
          <div className="v9-stack">
            <div>
              <h2>Tools & memory</h2>
              <p>
                Choose what this agent can use. Enabled records may be read
                during a goal. Chat mode skips tools. Changes apply to future
                runs.
              </p>
            </div>
            <div className="v9-grid">
              {tools.map((k) => (
                <label key={k} className="v9-checkbox">
                  <input
                    type="checkbox"
                    checked={enabled.includes(k)}
                    onChange={() => toggle(k)}
                  />
                  {toolNames[k]}
                </label>
              ))}
            </div>
            <small>
              Scheduling also needs Daily planner. External messages, bookings,
              payments and device actions always require separate review. The
              agent cannot run shell commands.
            </small>
            <label>
              Personal note · optional
              <textarea
                maxLength={240}
                value={memoryText}
                onChange={(e) => edit(e.target.value)}
                placeholder="Keep my answers short. My shop closes at 6 pm."
              />
            </label>
            <small>
              Saved unencrypted on this device. Your selected model sees this
              note with each request. Leave passwords and payment details out.
            </small>
            <div className="v9-actions">
              <button
                className="secondary"
                onClick={() => saveMemory(memoryText.trim())}
              >
                Save note
              </button>
              <button className="text" onClick={() => saveMemory("")}>
                Forget note
              </button>
            </div>
            <button className="primary" onClick={() => nav("agent")}>
              Open agent
              <ChevronRight />
            </button>
          </div>
        ) : (
          <>
            <div className="v-row">
              <h2>Personal agent</h2>
              <button
                className="text v9-model"
                disabled={busy}
                onClick={() => nav("models")}
              >
                <Cpu />
                {label(choice)}
                <ChevronRight />
              </button>
            </div>
            <small>
              {choice === "tools"
                ? "Start with local tools, or choose a model for open-ended questions."
                : "Your model runs locally. It can make mistakes. Check its answers against the tool results."}
            </small>
            <div className="v-chips">
              {(
                [
                  ["auto", "Auto"],
                  ["work", "Complete a goal"],
                  ["chat", "Chat"],
                  ["plan", "Make a plan"],
                ] as const
              ).map(([k, n]) => (
                <button
                  key={k}
                  disabled={busy}
                  aria-pressed={mode === k}
                  onClick={() => {
                    setMode(k);
                    authorize(false);
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            {(mode === "chat" || mode === "work") && choice === "tools" ? (
              <button className="text" onClick={() => nav("models")}>
                {mode === "work"
                  ? "Choose a model for this goal"
                  : "Choose a chat model"}
                <ChevronRight />
              </button>
            ) : (
              <small>
                {mode === "chat"
                  ? "Ask about any topic. Tools stay off."
                  : mode === "work"
                    ? "Outline, draft, review and refine a result. Uses relevant enabled records. No changes are made."
                    : mode === "plan"
                      ? "Turn a goal into up to five blocks and find free time."
                      : "I’ll choose from your enabled tools and check the results."}
              </small>
            )}
            <textarea
              disabled={busy}
              value={goal}
              maxLength={700}
              aria-label="Agent goal"
              onChange={(e) => {
                type(e.target.value);
                authorize(false);
              }}
              placeholder={
                mode === "work"
                  ? "Write a launch announcement for a bakery with a weekend discount"
                  : mode === "plan"
                    ? "Plan tomorrow: call the supplier; pack orders"
                    : "What would you like to get done?"
              }
            />
            {canAuto && (
              <label className="v9-checkbox">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={auto}
                  onChange={(e) => authorize(e.target.checked)}
                />
                Add the listed tasks to free slots automatically for this run
              </label>
            )}
            <div className="v-row">
              <button
                className="text"
                disabled={busy}
                onClick={() => nav("permissions")}
              >
                <SlidersHorizontal />
                {enabled.length} tools enabled
              </button>
              {busy ? (
                <button
                  className="secondary"
                  onClick={() => active.current?.abort()}
                >
                  <Square />
                  Stop
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={
                    !goal.trim() ||
                    ((mode === "chat" || mode === "work") && choice === "tools")
                  }
                  onClick={start}
                >
                  Run agent
                  <ArrowUpRight />
                </button>
              )}
            </div>
            {!busy && goal.trim() && hints.length > 0 && (
              <small>
                Requested ·{" "}
                {hints
                  .map(
                    (k) => toolNames[k] + (enabled.includes(k) ? "" : " (off)"),
                  )
                  .join(", ")}
              </small>
            )}
            {!busy && !goal && !result && (
              <div className="v-chips">
                {(mode === "work"
                  ? [
                      [
                        "Local business",
                        "Write a short launch announcement for a new bakery offering a weekend discount.",
                      ],
                      [
                        "Interview",
                        "Prepare five practice questions and short model answers for a junior web developer interview.",
                      ],
                      [
                        "Family travel",
                        "Make a practical packing guide for a two-day family trip during the monsoon.",
                      ],
                    ]
                  : mode === "chat"
                    ? [
                        [
                          "Explain a topic",
                          "Explain how an electric motor works in simple words.",
                        ],
                      ]
                    : mode === "plan"
                      ? samples.slice(0, 1)
                      : samples
                ).map(([name, text]) => (
                  <button
                    key={name}
                    onClick={() => {
                      type(text);
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            <div ref={output} className="v9-output">
              {busy && (
                <div role="status" className="v9-live">
                  <Workflow />
                  {trace.at(-1) || "Starting…"}
                </div>
              )}
              {busy && partial && <p className="v9-body">{partial}</p>}
              {result && (
                <div className="v9-stack">
                  <div className="v9-slab">
                    <small>Your goal</small>
                    <b>{result.source}</b>
                    <p className="v9-body">{result.answer}</p>
                  </div>
                  {result.work && (
                    <details>
                      <summary>
                        {result.work.revised
                          ? "Draft reviewed and revised"
                          : "Draft reviewed"}{" "}
                        · View outline
                      </summary>
                      <p className="v9-body">{result.work.outline}</p>
                      {result.work.revised && (
                        <>
                          <b>Initial draft</b>
                          <p className="v9-body">{result.work.draft}</p>
                        </>
                      )}
                      <small>
                        Review uses the same model. Check any important facts
                        yourself.
                      </small>
                    </details>
                  )}
                  {result.findings.map((f) => (
                    <div key={f.tool}>
                      <b className="v9-result">
                        <CheckCircle2 />
                        {toolNames[f.tool]}
                      </b>
                      <p className="v9-body">{f.detail}</p>
                    </div>
                  ))}
                  {result.references.map((r) => (
                    <button
                      className="text"
                      key={r.url}
                      onClick={() => {
                        try {
                          link(r.url);
                        } catch (e) {
                          say((e as Error).message);
                        }
                      }}
                    >
                      {r.label}
                      <ArrowUpRight />
                    </button>
                  ))}
                  {!!result.tasks.length && !added && (
                    <div className="v9-slab">
                      <b>Review time blocks</b>
                      {result.tasks.map((t) => (
                        <label key={t.id} className="v9-checkbox">
                          <input
                            type="checkbox"
                            checked={ids.includes(t.id)}
                            onChange={(e) =>
                              mark(
                                e.target.checked
                                  ? [...ids, t.id]
                                  : ids.filter((id) => id !== t.id),
                              )
                            }
                          />
                          <span>
                            {t.title}
                            <small>
                              {describe(t.date, t.time)} · {t.duration} min
                            </small>
                          </span>
                        </label>
                      ))}
                      <button
                        className="primary"
                        disabled={
                          !ids.length ||
                          !enabled.includes("schedule") ||
                          !enabled.includes("agenda")
                        }
                        onClick={() => apply(result, ids)}
                      >
                        <Plus />
                        Add to My day
                      </button>
                    </div>
                  )}
                  {added && (
                    <b className="v9-result">
                      <CheckCircle2 />
                      Added to My day
                    </b>
                  )}
                  {result.message && (
                    <button
                      className="secondary"
                      onClick={() => p.send(result.message!)}
                    >
                      <Mail />
                      Review in messages
                    </button>
                  )}
                  <div className="v9-actions">
                    {result.project && (
                      <button
                        className="primary"
                        onClick={() => {
                          try {
                            saveBytes(
                              "SourceTrail-project.zip",
                              result.project!,
                              "application/zip",
                            );
                          } catch (e) {
                            say((e as Error).message);
                          }
                        }}
                      >
                        <FileDown />
                        Download app ZIP
                      </button>
                    )}
                    <button
                      className="text"
                      onClick={() => {
                        try {
                          download(
                            "SourceTrail-result.txt",
                            [
                              result.source,
                              result.answer,
                              ...result.findings.map(
                                (f) => toolNames[f.tool] + "\n" + f.detail,
                              ),
                              ...result.references.map((x) => x.url),
                            ].join("\n\n"),
                            "text/plain",
                          );
                        } catch (e) {
                          say((e as Error).message);
                        }
                      }}
                    >
                      <Download />
                      Save result
                    </button>
                  </div>
                </div>
              )}
              {!!trace.length && (
                <details>
                  <summary>Activity · {trace.length} steps</summary>
                  <ol>
                    {trace.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                </details>
              )}
              {!!history.length && (
                <details>
                  <summary>Session history · {history.length}</summary>
                  <small>
                    Only the two latest exchanges are used for follow-up
                    prompts. Leaving the agent clears this chat.
                  </small>
                  {history.map((turn, i) => (
                    <div key={i}>
                      <b>{turn.goal}</b>
                      <p className="v9-body">{turn.answer}</p>
                    </div>
                  ))}
                  <button
                    disabled={busy}
                    className="text"
                    onClick={() => {
                      log([]);
                      finish(undefined);
                      steps([]);
                      say("");
                      type("");
                    }}
                  >
                    <History />
                    Clear session
                  </button>
                </details>
              )}
            </div>
          </>
        )}
        {note && (
          <p className="v-notice" role="status">
            {note}
          </p>
        )}
      </div>
    </div>
  );
}
