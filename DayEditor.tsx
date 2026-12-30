import { useState } from "react";
import {
  CalendarClock,
  Check,
  CircleAlert,
  Database,
  Download,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import {
  categories,
  clock,
  minutesOf,
  modes,
  repeats,
  type Draft,
  type Proposal,
  type Task,
} from "./dayIntent.ts";
import {
  duplicate,
  initialDesk,
  parseDesk,
  validDraft,
  type Desk,
} from "./dayPlan.ts";
import { Modal, download } from "./ui.tsx";

export const recLabel = {
  once: "Once",
  daily: "Every day",
  weekdays: "Weekdays",
  weekly: "Weekly",
  monthly: "Monthly",
};
const timing = {
  any: "Flexible",
  at: "Fixed at",
  by: "Finish by",
  after: "Start after",
};
export function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID)
    return crypto.randomUUID();
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
}
export function newItem(day: string, start?: number, duration = 20): Proposal {
  return {
    draft: {
      title: "",
      date: day,
      category: "Personal",
      kind: start == null ? "any" : "at",
      time: start ?? 540,
      repeat: "once",
      duration,
      urgent: false,
    },
    source: "",
    warnings: [],
  };
}
export type Editor = { proposals: Proposal[]; edit?: Task };
type Base = {
  desk: Desk;
  close: () => void;
  save: (next: Desk, message: string, day?: string, remember?: boolean) => void;
};
export function EditorDialog({
  value,
  desk,
  save,
  close,
}: Base & { value: Editor }) {
  const [rows, update] = useState(() =>
    value.proposals.map((p) => ({ ...p, original: p.draft.category })),
  );
  const [problem, notice] = useState("");
  const edit = value.edit;
  const [checked, acknowledge] = useState(false);
  const check = rows.some(
    (p, i) =>
      p.warnings.length ||
      duplicate(desk.tasks, p.draft, edit?.id) ||
      rows
        .slice(0, i)
        .some(
          (r) =>
            r.draft.title.trim().toLowerCase() ===
              p.draft.title.trim().toLowerCase() &&
            r.draft.date === p.draft.date &&
            r.draft.time === p.draft.time,
        ),
  );
  const add = () => {
    if (rows.some((x) => !validDraft(x.draft)))
      return notice("Check the title, date and length of every task.");
    if (
      rows.some(
        (x) =>
          x.draft.repeat === "weekdays" &&
          [0, 6].includes(new Date(x.draft.date + "T12:00:00").getDay()),
      )
    )
      return notice("Choose a Monday to Friday start for weekday routines.");
    if (check && !checked)
      return notice(
        "Review the highlighted details and confirm before saving.",
      );
    const tasks = desk.tasks.filter((t) => t.id !== edit?.id);
    if (tasks.length + rows.length > 500)
      return notice(
        "This planner holds 500 tasks. Remove old tasks to make room.",
      );
    for (const { draft, original } of rows) {
      const id = edit?.id || uid();
      tasks.push({
        ...draft,
        title: draft.title.trim(),
        id,
        done: edit?.done || [],
        skip: edit?.skip || [],
        taught: !!(desk.learn && (draft.category !== original || edit?.taught)),
      });
    }
    save(
      { ...desk, tasks },
      edit
        ? "Changes saved."
        : rows.length === 1
          ? "Task added."
          : rows.length + " tasks added.",
      rows[0].draft.date,
    );
  };
  return (
    <Modal
      title={
        edit ? "Edit task" : rows[0]?.source ? "Review your plan" : "Add a task"
      }
      close={close}
    >
      <form
        className="dd-form"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        {edit && edit.repeat !== "once" && (
          <p>
            Edits apply to this entire routine. You can skip or move a single
            date from your plan.
          </p>
        )}
        {!!rows[0]?.source && (
          <p>
            Check the dates, times and estimated lengths below. Only the
            approved tasks are saved.
          </p>
        )}
        {rows.map(({ draft: d, source, warnings }, i) => {
          const change = (a: Partial<Draft>) => {
            acknowledge(false);
            notice("");
            update(
              rows.map((v, j) =>
                j === i ? { ...v, draft: { ...d, ...a } } : v,
              ),
            );
          };
          const dup =
            duplicate(desk.tasks, d, edit?.id) ||
            rows
              .slice(0, i)
              .some(
                (r) =>
                  r.draft.title.trim().toLowerCase() ===
                    d.title.trim().toLowerCase() &&
                  r.draft.date === d.date &&
                  r.draft.time === d.time,
              );
          return (
            <fieldset key={i}>
              <legend>
                {edit
                  ? "Task details"
                  : rows.length > 1
                    ? "Task " + (i + 1)
                    : "Details"}
              </legend>
              {(source || rows.length > 1) && (
                <div className="dd-source">
                  <span>{source ? "“" + source + "”" : "Manual task"}</span>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      className="icon"
                      aria-label={"Remove draft " + (i + 1)}
                      onClick={() => update(rows.filter((_, j) => j !== i))}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              )}
              {[
                ...warnings,
                ...(dup
                  ? ["Possible duplicate. Check this task before adding it."]
                  : []),
              ].map((w) => (
                <div key={w} className="dd-warn">
                  <CircleAlert />
                  {w}
                </div>
              ))}
              <label>
                Task
                <input
                  required
                  maxLength={240}
                  value={d.title}
                  placeholder="What needs doing?"
                  onChange={(e) => change({ title: e.target.value })}
                />
              </label>
              <div className="dd-fields">
                <label>
                  Date
                  <input
                    type="date"
                    required
                    min="1900-01-01"
                    max="2199-12-31"
                    value={d.date}
                    onChange={(e) => change({ date: e.target.value })}
                  />
                </label>
                <label>
                  Minutes
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={720}
                    required
                    value={d.duration || ""}
                    onChange={(e) =>
                      change({ duration: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Timing
                  <select
                    value={d.kind}
                    onChange={(e) =>
                      change({
                        kind: e.target.value as Draft["kind"],
                        time: d.kind === "any" && !d.time ? 540 : d.time,
                      })
                    }
                  >
                    {modes.map((m) => (
                      <option value={m} key={m}>
                        {timing[m]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Time
                  <input
                    type="time"
                    required={d.kind !== "any"}
                    disabled={d.kind === "any"}
                    value={
                      d.kind === "any" || !Number.isFinite(d.time)
                        ? ""
                        : clock(d.time)
                    }
                    onChange={(e) =>
                      change({ time: minutesOf(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Area
                  <select
                    value={d.category}
                    onChange={(e) =>
                      change({ category: e.target.value as Draft["category"] })
                    }
                  >
                    {categories.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Repeat
                  <select
                    value={d.repeat}
                    onChange={(e) =>
                      change({ repeat: e.target.value as Draft["repeat"] })
                    }
                  >
                    {repeats.map((v) => (
                      <option value={v} key={v}>
                        {recLabel[v]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="dd-toggle">
                <input
                  type="checkbox"
                  checked={d.urgent}
                  onChange={(e) => change({ urgent: e.target.checked })}
                />
                High priority
              </label>
            </fieldset>
          );
        })}
        {check && (
          <label className="dd-toggle dd-warn">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => acknowledge(e.target.checked)}
            />
            I checked the highlighted details
          </label>
        )}
        {problem && (
          <p role="alert" className="warn">
            {problem}
          </p>
        )}
        <div className="dd-buttons">
          {edit ? (
            <button
              type="button"
              className="text danger"
              onClick={() => {
                if (
                  confirm(
                    "Delete this " +
                      (edit.repeat === "once"
                        ? "task"
                        : "whole routine and its completion history") +
                      "?",
                  )
                )
                  save(
                    {
                      ...desk,
                      tasks: desk.tasks.filter((x) => x.id !== edit.id),
                    },
                    "Task deleted.",
                  );
              }}
            >
              <Trash2 />
              Delete
            </button>
          ) : (
            rows.length < 16 && (
              <button
                type="button"
                className="text"
                onClick={() =>
                  update([
                    ...rows,
                    { ...newItem(rows[0].draft.date), original: "Personal" },
                  ])
                }
              >
                <Plus />
                Another task
              </button>
            )
          )}
          <button className="primary" type="submit">
            <Check />
            {edit
              ? "Save changes"
              : rows.length === 1
                ? "Add task"
                : "Add " + rows.length + " tasks"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function SettingsDialog({ desk, save, close }: Base) {
  const [start, setStart] = useState(clock(desk.start)),
    [end, setEnd] = useState(clock(desk.end));
  const [learn, toggle] = useState(desk.learn),
    [alerts, setAlerts] = useState(desk.alerts);
  const [error, notice] = useState("");
  async function restore(file?: File) {
    if (!file) return;
    try {
      if (file.size > 2000000) throw Error();
      const backup = parseDesk(await file.text());
      if (
        confirm(
          "Replace this planner with " +
            backup.tasks.length +
            " tasks from the selected file?",
        )
      )
        save(backup, "Planner restored.");
    } catch {
      notice("Choose a valid SourceTrail Daily backup under 2 MB.");
    }
  }
  return (
    <Modal title="Planner settings" close={close}>
      <div className="dd-form">
        <h3 className="row">
          <CalendarClock />
          Planning hours
        </h3>
        <p>
          Flexible tasks fit inside this window. Fixed appointments keep their
          stated time.
        </p>
        <div className="dd-fields">
          <label>
            Start
            <input
              type="time"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            End
            <input
              type="time"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
        <label className="dd-toggle">
          <input
            type="checkbox"
            checked={learn}
            onChange={(e) => toggle(e.target.checked)}
          />
          Learn from my area corrections
        </label>
        <small>
          Uses up to 80 corrected tasks to improve sorting. Turning it off
          forgets these examples.
        </small>
        <label className="dd-toggle">
          <input
            type="checkbox"
            checked={alerts}
            onChange={(e) => setAlerts(e.target.checked)}
          />
          Show upcoming appointments in this tab
        </label>
        <small>
          Shows fixed tasks starting in the next ten minutes while Daily is
          open. Export a day to your calendar for device reminders.
        </small>
        {error && (
          <p role="alert" className="warn">
            {error}
          </p>
        )}
        <button
          className="primary"
          onClick={() => {
            if (!start || !end || minutesOf(start) >= minutesOf(end))
              return notice("End time must be later on the same day.");
            save(
              {
                ...desk,
                start: minutesOf(start),
                end: minutesOf(end),
                alerts,
                learn,
                tasks: learn
                  ? desk.tasks
                  : desk.tasks.map((t) => ({ ...t, taught: false })),
              },
              "Settings saved.",
              undefined,
              false,
            );
          }}
        >
          <Check />
          Save settings
        </button>
        <hr />
        <h3 className="row">
          <Database />
          Your data
        </h3>
        <p>
          Daily stores tasks on this browser, unencrypted. Backups include
          personal details. Keep them private. Opportunities has its own data
          and settings.
        </p>
        <div className="dd-actions">
          <button
            className="secondary"
            onClick={() => download("SourceTrail-Daily-backup.json", desk)}
          >
            <Download />
            Back up
          </button>
          <label className="secondary dd-import">
            <Upload />
            Restore
            <input
              aria-label="Restore backup"
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                void restore(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <button
          className="text danger"
          onClick={() => {
            if (
              confirm(
                "Remove all Daily tasks, history and settings from this browser?",
              )
            )
              save(initialDesk(), "Daily planner cleared.", undefined, false);
          }}
        >
          Clear Daily data
        </button>
      </div>
    </Modal>
  );
}
