import { useState } from "react";
import {
  ArrowUpRight,
  Box,
  Check,
  Code2,
  Download,
  Files,
  GitBranch,
  Play,
  RotateCcw,
  Terminal,
  Trash2,
} from "lucide-react";
import {
  type Brief,
  type Project,
  type Schema,
  type Hue,
  type Pattern,
  brief,
  colors,
  demoPrompts,
  design,
  patterns,
  planProject,
  buildProject,
  packageProject,
} from "./studio.ts";
import { saveBytes } from "./mobile.ts";
import { api, local } from "./ui.tsx";

type Row = Record<string, string>;
function Preview({ schema: s }: { schema: Schema }) {
  const [rows, write] = useState<Row[]>([]),
    [word, filter] = useState(""),
    [index, edit] = useState(-1);
  return (
    <div className="st-demo">
      <div style={{ background: s.color }}>
        <span>{s.title}</span>
        <h2>{s.name}</h2>
        <p>{s.intro}</p>
      </div>
      <form
        key={index + ":" + rows.length}
        onSubmit={(e) => {
          e.preventDefault();
          const row = Object.fromEntries(new FormData(e.currentTarget)) as Row;
          if (rows.length >= 100 && index === -1) return;
          write(
            index < 0
              ? [row, ...rows]
              : rows.map((v, i) => (i === index ? row : v)),
          );
          edit(-1);
          e.currentTarget.reset();
        }}
      >
        <div className="v-fields">
          {s.fields.map((f) => (
            <label key={f.key}>
              {f.label}
              <input
                required
                maxLength={180}
                name={f.key}
                type={f.type}
                min={f.type === "number" ? 0 : undefined}
                step={f.type === "number" ? "0.01" : undefined}
                defaultValue={rows[index]?.[f.key] || ""}
              />
            </label>
          ))}
          <label>
            Status
            <select name="status" defaultValue={rows[index]?.status}>
              {s.states.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <button className="primary" disabled={index < 0 && rows.length >= 100}>
          {index === -1 ? s.action : "Update"}
        </button>
      </form>
      <input
        aria-label="Search preview"
        placeholder="Search preview records"
        type="search"
        value={word}
        onChange={(e) => filter(e.target.value)}
      />
      {rows.map(
        (r, i) =>
          Object.values(r)
            .join(" ")
            .toLowerCase()
            .includes(word.toLowerCase()) && (
            <div key={i} className="v-line">
              <div>
                <b>
                  {r.f0} · {r.status}
                </b>
                <small>
                  {s.fields
                    .slice(1)
                    .map((f) => f.label + " " + r[f.key])
                    .join(" · ")}
                </small>
              </div>
              <button onClick={() => edit(i)}>Edit</button>
              <button
                aria-label="Remove preview entry"
                onClick={() => {
                  write(rows.filter((_, n) => i !== n));
                  edit(-1);
                }}
              >
                <Trash2 />
              </button>
            </div>
          ),
      )}
      <small>
        Form preview · Temporary sample data only. Download the HTML for browser
        storage or the ZIP for the database.
      </small>
    </div>
  );
}
const workspaceKey = "sourcetrail-studio-8";
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(workspaceKey) || "null");
    if (saved) {
      const p = buildProject(saved.brief);
      if (
        Object.keys(p.files).every((k) => typeof saved.files[k] === "string") &&
        Object.keys(p.files).length === Object.keys(saved.files).length
      ) {
        p.files = saved.files;
        return { brief: saved.brief as Brief, project: p };
      }
    }
  } catch {}
  return null;
}
export function Studio({ start = "" }: { start?: string }) {
  const [cache, saved] = useState(restore);
  const [proposal, propose] = useState<{
    brief: Brief;
    review: { revise: boolean; note: string };
    request: string;
  } | null>(null);
  const [prompt, type] = useState(start),
    [b, change] = useState<Brief>(
      start
        ? planProject(start.slice(0, 600))
        : cache?.brief || planProject(demoPrompts[0]),
    );
  const [project, set] = useState<Project | null>(
    start ? null : cache?.project || null,
  );
  const [file, select] = useState("index.html"),
    [page, tab] = useState("Preview"),
    [error, notify] = useState(""),
    [editText, instruct] = useState(""),
    [candidate, review] = useState(""),
    [busy, wait] = useState(false);
  const [dirty, mark] = useState(false);
  async function planWithAgents() {
    const request = prompt.trim();
    if (!local || !request || busy) return;
    wait(true);
    propose(null);
    notify(
      "The local model is planning fields, designing the form and checking the result. Allow up to two minutes.",
    );
    try {
      const result = await api(
        "/api/studio/plan",
        { request },
        undefined,
        120000,
      );
      design(result.brief);
      propose({ ...result, request });
      notify("Review the proposed plan before replacing the current project.");
    } catch {
      notify(
        "No complete plan. Check the installed desktop model and --ollama setting, or use Build project for the offline builder.",
      );
    } finally {
      wait(false);
    }
  }
  function update(next: Partial<Brief>) {
    propose(null);
    change({ ...b, ...next });
    mark(true);
    notify("");
  }
  function generate(input: Brief, agentNote?: string) {
    try {
      const output = buildProject(input);
      if (agentNote)
        output.log.unshift(
          {
            role: "AI data designer",
            gives: input.columns + " · " + input.steps,
            to: "AI interface designer",
          },
          {
            role: "AI interface designer",
            gives: input.intro,
            to: "AI reviewer",
          },
          { role: "AI reviewer", gives: agentNote, to: "Planner" },
        );
      propose(null);
      set(output);
      change(input);
      mark(false);
      type("");
      review("");
      instruct("");
      tab("Preview");
      select("index.html");
      notify(
        "Built " +
          input.name +
          ". Review the preview, agent handoffs and files.",
      );
    } catch (e) {
      notify((e as Error).message);
    }
  }
  function build() {
    try {
      generate(
        prompt.trim()
          ? planProject(prompt, project || dirty ? b : undefined)
          : b,
      );
    } catch (e) {
      notify((e as Error).message);
    }
  }
  function replace(contents: string) {
    if (project)
      set({ ...project, files: { ...project.files, [file]: contents } });
    review("");
    notify(
      "File changed. The form preview uses the brief. Check your edited code before running it.",
    );
  }
  async function code() {
    if (!project || !editText.trim()) return;
    const req = editText.trim();
    if (req.startsWith("replace ") && req.includes(" => ")) {
      const [old, v] = req.slice(8).split(" => ");
      if (!old || v == null || !project.files[file].includes(old))
        return notify("No matching source text.");
      review(project.files[file].replace(old, () => v));
      return;
    }
    if (!local)
      return notify(
        "For local edits, type replace OLD => NEW or edit the source directly. Free-form suggestions require a desktop Ollama model.",
      );
    wait(true);
    notify("Asking the configured local model…");
    try {
      const output = await api("/api/studio/code", {
        filename: file,
        code: project.files[file],
        instruction: req,
      });
      if (!output.code) throw Error();
      review(output.code);
      notify("Review this suggestion carefully. It has not been run.");
    } catch {
      notify(
        "The local model was unavailable. Start the desktop with --ollama and an installed model, or use replace OLD => NEW.",
      );
    } finally {
      wait(false);
    }
  }
  function exportFile(mode: string) {
    if (!project) return;
    try {
      const zip = packageProject(project.files);
      if (mode === "save") {
        localStorage.setItem(
          workspaceKey,
          JSON.stringify({ brief: b, files: project.files }),
        );
        saved({ brief: b, project });
        return notify(
          "One project saved on this device. Preview records stay temporary.",
        );
      }
      if (mode === "zip")
        saveBytes("SourceTrail-project.zip", zip, "application/zip");
      if (mode === "html")
        saveBytes(
          "My-app.html",
          new TextEncoder().encode(project.files["index.html"]),
          "text/html",
        );
      notify(
        mode === "verify"
          ? "Shared fields, API routes, database references and test harness checked. Run npm test in the project to test it."
          : "Export prepared. Check your downloads.",
      );
    } catch (e) {
      notify((e as Error).message);
    }
  }
  return (
    <div className="v-space studio">
      <div className="v-card st-build">
        <div className="v-kicker">
          <Terminal />
          Project brief
        </div>
        <textarea
          maxLength={600}
          value={prompt}
          disabled={busy}
          onChange={(e) => {
            type(e.target.value);
            propose(null);
          }}
          aria-label="Coding request"
          placeholder={
            project
              ? "Try “Add a phone field” or “Rename to Atlas”"
              : "Build a blue inventory app called North Supply"
          }
        />
        <div className="v-chips">
          {[
            "Bookings",
            "Inventory",
            "Portfolio",
            "Orders",
            "Events",
            "Budget",
          ].map((label, i) => (
            <button
              key={label}
              disabled={busy}
              onClick={() => {
                propose(null);
                type(demoPrompts[i]);
                change(planProject(demoPrompts[i]));
                mark(true);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <details
          onToggle={(e) => {
            if (!busy && e.currentTarget.open && prompt.trim()) {
              propose(null);
              try {
                change(planProject(prompt, project || dirty ? b : undefined));
                type("");
                mark(true);
              } catch {}
            }
          }}
        >
          <summary>Customize fields & design</summary>
          <div className="v-fields">
            <label>
              App name
              <input
                maxLength={60}
                value={b.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <label>
              Workflow
              <select
                value={b.kind}
                onChange={(e) =>
                  update(brief(e.target.value as Pattern, b.name, b.hue))
                }
              >
                {patterns.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Theme
              <select
                value={b.hue}
                onChange={(e) => update({ hue: e.target.value as Hue })}
              >
                {Object.keys(colors).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Headline
            <input
              value={b.intro}
              maxLength={190}
              onChange={(e) => update({ intro: e.target.value })}
            />
          </label>
          <label>
            Fields, separated by commas
            <input
              value={b.columns}
              onChange={(e) => update({ columns: e.target.value })}
            />
          </label>
          <label>
            Stages, separated by commas
            <input
              value={b.steps}
              onChange={(e) => update({ steps: e.target.value })}
            />
          </label>
        </details>
        <button className="primary" onClick={build} disabled={busy}>
          <Play />
          {project ? "Rebuild project" : "Build project"}
        </button>
        <small>
          Seven local templates · Node.js 24 + SQLite. Rebuilding replaces the
          editor and preview. Save or download first.
        </small>
        {local && (
          <>
            <button
              className="secondary"
              onClick={planWithAgents}
              disabled={busy || !prompt.trim()}
            >
              Plan with local agents
            </button>
            <small>
              Optional desktop model · Shares this brief with your local Ollama
              model for a new plan.
            </small>
            {proposal && prompt.trim() === proposal.request && (
              <div className="v-fields" aria-label="Proposed project">
                <b>
                  {proposal.brief.name} · {proposal.brief.kind} ·{" "}
                  {proposal.brief.hue}
                </b>
                <span>{proposal.brief.intro}</span>
                <small>Fields · {proposal.brief.columns}</small>
                <small>Stages · {proposal.brief.steps}</small>
                <small>
                  {proposal.review.revise ? "One revision proposed" : "Review"}{" "}
                  · {proposal.review.note}
                </small>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => generate(proposal.brief, proposal.review.note)}
                >
                  Build from plan
                </button>
                <button
                  className="text"
                  onClick={() => {
                    propose(null);
                    notify("");
                  }}
                >
                  Dismiss plan
                </button>
              </div>
            )}
          </>
        )}
        {cache && (
          <button
            className="text"
            onClick={() => {
              if (confirm("Forget the saved project on this device?")) {
                localStorage.removeItem(workspaceKey);
                saved(null);
                notify("Saved copy removed.");
              }
            }}
          >
            Forget saved project
          </button>
        )}
      </div>
      <div className="v-card st-output">
        {error && (
          <p className="v-notice" role="status">
            {error}
          </p>
        )}
        {!project ? (
          <div className="st-empty">
            <div className="st-symbol">
              <Code2 />
            </div>
            <h2>From brief to browser.</h2>
            <p>
              Describe a small app or choose a template. Review its form, see
              what each builder produced, then take the code with you.
            </p>
            {[
              "Planner · Fields and workflow",
              "Database · SQLite schema",
              "Backend · Validated API",
              "Frontend · Responsive interface",
              "Coding · Source and test files",
              "QA · Contract checks",
            ].map((s, i) => (
              <div className="v-line" key={s}>
                <span>0{i + 1}</span>
                <b>{s}</b>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="v-row">
              <h2>{project.schema.name}</h2>
              <small>{Object.keys(project.files).length} files</small>
            </div>
            <div className="v-chips">
              {["Preview", "Agents", "Code"].map((s, i) => {
                const Icon = [Box, GitBranch, Files][i];
                return (
                  <button
                    aria-pressed={page === s}
                    disabled={busy}
                    key={s}
                    onClick={() => tab(s)}
                  >
                    <Icon />
                    {s}
                  </button>
                );
              })}
            </div>
            {page === "Preview" ? (
              <Preview key={project.schema.key} schema={project.schema} />
            ) : page === "Agents" ? (
              <>
                {project.log.map((e) => (
                  <div className="v-line" key={e.role}>
                    <Check />
                    <div>
                      <b>
                        {e.role} → {e.to}
                      </b>
                      <small>{e.gives}</small>
                    </div>
                  </div>
                ))}
                <p>
                  The local team follows a shared schema. Static checks refer to
                  the generated files. Recheck after edits.
                </p>
                <button
                  className="secondary"
                  onClick={() => exportFile("verify")}
                >
                  Check project
                </button>
              </>
            ) : (
              <>
                <label>
                  File
                  <select
                    disabled={busy}
                    value={file}
                    onChange={(e) => {
                      select(e.target.value);
                      review("");
                      instruct("");
                    }}
                  >
                    {Object.keys(project.files).map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
                <textarea
                  disabled={busy}
                  className="st-code"
                  aria-label="Source editor"
                  spellCheck={false}
                  value={project.files[file]}
                  onChange={(e) => replace(e.target.value)}
                />
                <div className="v-row">
                  <b>Coding agent</b>
                  <button
                    className="text"
                    disabled={busy || dirty}
                    onClick={() =>
                      replace(buildProjectFromSchema(project)[file])
                    }
                  >
                    <RotateCcw />
                    Reset file
                  </button>
                </div>
                <label>
                  Propose a change
                  <input
                    maxLength={400}
                    disabled={busy}
                    value={editText}
                    onChange={(e) => {
                      instruct(e.target.value);
                      review("");
                    }}
                    placeholder="replace Search records => Find items"
                  />
                </label>
                <small>
                  Use replace OLD =&gt; NEW.{" "}
                  {local
                    ? "Other prompts share this file with your configured local Ollama model."
                    : "Free-form generation needs a local desktop model."}
                </small>
                <button
                  disabled={busy || !editText.trim()}
                  className="secondary"
                  onClick={() => void code()}
                >
                  <ArrowUpRight />
                  Suggest edit
                </button>
                {candidate && (
                  <>
                    <textarea
                      className="st-code"
                      aria-label="Proposed file"
                      readOnly
                      value={candidate}
                    />
                    <div className="v-row">
                      <button
                        className="primary"
                        onClick={() => replace(candidate)}
                      >
                        Apply edit
                      </button>
                      <button className="text" onClick={() => review("")}>
                        Discard
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
            <div className="v-row v-export">
              <button
                disabled={busy}
                className="primary"
                onClick={() => exportFile("zip")}
              >
                <Download />
                Full project
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => exportFile("html")}
              >
                HTML app
              </button>
              <button
                className="text"
                disabled={busy || dirty}
                onClick={() => exportFile("save")}
              >
                Save project
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
  function buildProjectFromSchema(p: Project) {
    try {
      return buildProject(b).files;
    } catch {
      return p.files;
    }
  }
}
