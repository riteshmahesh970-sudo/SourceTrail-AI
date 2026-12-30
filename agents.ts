import { type Entry, rank, terms, guides } from "./catalog.ts";
import { type Profile, check, valid } from "./matching.ts";
import {
  type Store,
  type Notebook,
  type Role,
  session,
} from "./agentMemory.ts";
import {
  fit,
  sourceTool,
  indexCheck,
  trusted,
  cautions,
  type SourceState,
  type Probe,
} from "./agentTools.ts";

export const actions = {
  Supervisor: ["focus", "widen"],
  Research: ["terms", "vectors"],
  Verification: ["guides", "postings"],
  Risk: ["history", "signals"],
  Career: ["profile", "feedback"],
  Critic: ["refill", "finish"],
} as const;
export type PlanInput = {
  role: Role;
  size: number;
  warnings: number;
  history: number;
  preferred: string;
};
export type Planner = (
  input: PlanInput,
  signal: AbortSignal,
) => Promise<string>;
export type Handoff = {
  from: Role | "You";
  to: Role | "You";
  message: string;
  ids: string[];
  action?: string;
  policy?: "local" | "ollama" | "device" | "fallback";
};
export type Candidate = {
  row: Entry;
  source: SourceState;
  risks: string[];
  match: ReturnType<typeof check>;
  affinity: number;
  score: number;
  reason: string;
  repeat: boolean;
};
export type Report = {
  goal: string;
  picks: Candidate[];
  held: Candidate[];
  log: Handoff[];
  examined: number;
  rechecks: number;
  memory: "off" | "saved" | "unavailable";
  plannerFallback: boolean;
};
export type Goal = {
  query: string;
  rows: Entry[];
  profile: Profile;
  today: string;
  memory?: Store;
  remember?: boolean;
  explore?: boolean;
  probe?: Probe;
  planner?: Planner;
  plannerKind?: "device" | "ollama";
  signal?: AbortSignal;
  onMessage?: (m: Handoff) => void | Promise<void>;
};
type Batch = { rows: Candidate[]; more: boolean; round: number };
type Mail =
  | { to: "Supervisor"; kind: "start" | "report"; items: Candidate[] }
  | { to: "Research"; take: number }
  | { to: "Verification"; batch: Batch; requested?: string }
  | { to: "Risk"; batch: Batch; final: boolean }
  | { to: "Career"; batch: Batch }
  | { to: "Critic"; batch: Batch };
type Reply = { mail: Mail; text: string; ids: string[] };
type RoleMail<R extends Role> = Extract<Mail, { to: R }>;
type Choice = {
  action: string;
  policy: "local" | "ollama" | "device" | "fallback";
};
type Agent<R extends Role> = {
  receive: (m: RoleMail<R>) => Promise<Reply | null>;
};

function planWith(
  model: Planner | undefined,
  signal: AbortSignal,
  kind: "device" | "ollama" = "ollama",
) {
  let unavailable = false,
    calls = 0;
  return {
    failed: () => unavailable,
    async choose<R extends Role>(
      role: R,
      preferred: (typeof actions)[R][number],
      size: number,
      warnings: number,
      history: number,
    ): Promise<Choice> {
      if (!model || unavailable || calls >= 8)
        return { action: preferred, policy: "local" };
      calls++;
      try {
        const answer = await model(
          { role, preferred, size: Math.min(100000, size), warnings, history },
          signal,
        );
        signal.throwIfAborted();
        if (!(actions[role] as readonly string[]).includes(answer))
          throw Error("Unknown action");
        return { action: answer, policy: kind };
      } catch {
        signal.throwIfAborted();
        unavailable = true;
        return { action: preferred, policy: "fallback" };
      }
    },
  };
}
const ids = (items: Candidate[]) => items.map((x) => x.row.id);
const badSource = (s: SourceState) =>
  ["missing", "previous", "changed", "unavailable"].includes(s);
function holdReason(item: Candidate) {
  if (!trusted(item.row)) return "Insufficient source evidence";
  if (item.match.status === "past")
    return "Student application date has passed";
  if (item.match.status === "outside")
    return "A listed profile requirement is unmet";
  if (item.match.status === "review")
    return "Sources describe different audiences";
  if (item.source === "previous")
    return "Earlier source change needs a fresh check";
  if (item.source === "missing") return "Missing from the current board";
  if (item.source === "changed")
    return "Source changed. Review the original again";
  if (item.source === "unavailable") return "Requested source check failed";
  if (item.risks.length) return "Warning signs need a manual check";
  return "";
}

// Every role has a separate closure and notebook. A role may only pass work via a typed message.
export async function runTeam(input: Goal): Promise<Report> {
  const goal = input.query.trim();
  if (
    !goal ||
    goal.length > 320 ||
    !terms(goal).length ||
    !valid(input.profile)
  )
    throw Error("Enter a subject or organisation.");
  const profile = { ...input.profile };
  const signal = input.signal ?? new AbortController().signal;
  signal.throwIfAborted();
  const memory = session(input.remember ? input.memory : undefined);
  const model = fit(input.rows),
    reader = sourceTool(input.probe, signal),
    planner = planWith(input.planner, signal, input.plannerKind);
  const log: Handoff[] = [];
  let current: Choice | undefined;
  async function choose<R extends Role>(
    role: R,
    preferred: (typeof actions)[R][number],
    size: number,
    warnings = 0,
    history = 0,
  ) {
    current = await planner.choose(role, preferred, size, warnings, history);
    return current.action;
  }
  const emit = async (event: Handoff) => {
    signal.throwIfAborted();
    log.push(event);
    await input.onMessage?.({ ...event, ids: [...event.ids] });
    signal.throwIfAborted();
  };
  const report: Report = {
    goal,
    picks: [],
    held: [],
    log,
    examined: 0,
    rechecks: 0,
    memory: "off",
    plannerFallback: false,
  };
  function supervisor(book: Notebook): Agent<"Supervisor"> {
    return {
      async receive(mail) {
        if (mail.kind === "start") {
          const prior = book.get("last");
          const strategy = await choose(
            "Supervisor",
            prior === "short" || input.probe ? "widen" : "focus",
            input.rows.length,
            0,
            book.all().length,
          );
          const take = strategy === "widen" ? 9 : 5;
          return {
            mail: { to: "Research", take },
            ids: [],
            text:
              "Find up to " +
              take +
              " candidates for three places." +
              (prior === "short" ? " Last review fell short." : ""),
          };
        }
        const eligible = mail.items.filter((x) => !holdReason(x));
        report.picks = eligible.sort((a, b) => b.score - a.score).slice(0, 3);
        report.held = mail.items.filter((x) => !!holdReason(x));
        report.examined = mail.items.length;
        book.put("last", report.picks.length < 3 ? "short" : "full");
        return null;
      },
    };
  }
  function researcher(book: Notebook): Agent<"Research"> {
    let pool: Entry[] = [],
      round = 0,
      method = "terms";
    return {
      async receive(mail) {
        if (!round) {
          const history = book.all();
          method = await choose(
            "Research",
            terms(goal).length > 1 || history.length ? "vectors" : "terms",
            input.rows.length,
            0,
            history.length,
          );
          const find = (tool: string) =>
            tool === "terms" ? rank(input.rows, goal) : model.search(goal);
          pool = find(method);
          const seen = new Set(pool.map((row) => row.id));
          // A sparse title search can be repaired with terms found only in an evidence excerpt.
          if (pool.length < mail.take) {
            const other = method === "terms" ? "vectors" : "terms";
            const extra = find(other).filter((x) => !seen.has(x.id));
            if (!pool.length && extra.length) method = other;
            pool.push(...extra);
          }
          pool = pool.filter(
            (r, i, a) => a.findIndex((x) => x.id === r.id) === i && trusted(r),
          );
          // Explore unseen records within the matching set on subsequent runs.
          if (history.length && input.explore)
            pool.sort(
              (a, b) => Number(!!book.get(a.id)) - Number(!!book.get(b.id)),
            );
        }
        round++;
        const rows = pool.splice(0, mail.take).map((row, i): Candidate => {
          const r = row.board ? row : guides.find((g) => g.id === row.id)!;
          book.put(r.id, method);
          return {
            row: r,
            match: check(r, {}, input.today),
            source: "snapshot",
            risks: [],
            reason: "",
            score: 1 / (1 + i + (round - 1) * 5),
            affinity: 0,
            repeat: false,
          };
        });
        if (!rows.length)
          return {
            mail: { to: "Supervisor", kind: "report", items: [] },
            text: "No supported match. No query terms were dropped.",
            ids: [],
          };
        return {
          mail: {
            to: "Verification",
            batch: { rows, round, more: pool.length > 0 },
          },
          ids: ids(rows),
          text:
            (round > 1 ? "Replacement search" : "Search") +
            " found " +
            rows.length +
            " candidates. Check their source evidence.",
        };
      },
    };
  }
  function verifier(book: Notebook): Agent<"Verification"> {
    return {
      async receive({ batch, requested }) {
        const eligible = batch.rows.filter(
          (x) => x.source === "snapshot" && reader.canRead(x.row),
        );
        let targets: Candidate[] = [];
        if (requested) targets = eligible.filter((x) => x.row.id === requested);
        else if (eligible.length) {
          const type = await choose(
            "Verification",
            eligible.some((x) => x.row.issue || book.get(x.row.id))
              ? "guides"
              : "postings",
            eligible.length,
            0,
            book.all().length,
          );
          eligible.sort((a, b) =>
            type === "guides"
              ? Number(!!a.row.board) - Number(!!b.row.board)
              : Number(!!b.row.board) - Number(!!a.row.board),
          );
          const paths = new Set<string>();
          for (const item of eligible) {
            const key = item.row.board || item.row.id;
            if (!paths.has(key) && paths.size >= 2) continue;
            paths.add(key);
            targets.push(item);
          }
        }
        await Promise.all(
          targets.map(async (x) => {
            x.source = await reader.read(x.row, book);
          }),
        );
        signal.throwIfAborted();
        for (const x of batch.rows) {
          if (x.source === "snapshot" && (requested || !reader.canRead(x.row)))
            x.source = indexCheck(x.row, book);
        }
        const count = batch.rows.filter((x) => badSource(x.source)).length;
        return {
          mail: { to: "Risk", batch, final: !!requested },
          ids: ids(requested ? targets : batch.rows),
          text: requested
            ? "Returned the requested check. " + count + " source concerns."
            : "Checked " +
              batch.rows.length +
              " citations against the index. " +
              targets.length +
              " online comparisons attempted.",
        };
      },
    };
  }
  function risk(book: Notebook): Agent<"Risk"> {
    return {
      async receive({ batch, final }) {
        const watched = batch.rows.filter(
          (x) => book.get(x.row.id) === "watch",
        );
        for (const x of batch.rows) x.risks = cautions(x.row);
        const pending = batch.rows.filter(
          (x) => x.source === "snapshot" && reader.canRead(x.row),
        );
        if (!final && pending.length) {
          const strategy = await choose(
            "Risk",
            watched.length ? "history" : "signals",
            pending.length,
            batch.rows.filter((x) => x.risks.length > 0).length,
            watched.length,
          );
          const urgency = (x: Candidate) =>
            (x.row.issue ? 4 : 0) +
            x.risks.length * 2 +
            (strategy === "history" && watched.includes(x) ? 6 : 0);
          const target = pending.sort((a, b) => urgency(b) - urgency(a))[0];
          return {
            mail: { to: "Verification", batch, requested: target.row.id },
            ids: [target.row.id],
            text:
              "Check one more source before ranking. " +
              target.row.org +
              " needs an independent lookup.",
          };
        }
        let flagged = 0;
        for (const x of batch.rows) {
          const concern = badSource(x.source) || x.risks.length || x.row.issue;
          if (concern) flagged++;
          book.put(x.row.id, concern ? "watch" : "clear");
        }
        return {
          mail: { to: "Career", batch },
          ids: ids(batch.rows),
          text:
            flagged +
            " items need source or risk review. Check profile requirements separately.",
        };
      },
    };
  }
  function career(book: Notebook): Agent<"Career"> {
    const predict = model.preferences(book);
    return {
      async receive({ batch }) {
        const votes = book.all().length;
        const policy = votes
          ? await choose("Career", "feedback", batch.rows.length, 0, votes)
          : "profile";
        let disqualified = 0;
        for (const x of batch.rows) {
          x.match = check(x.row, profile, input.today);
          x.affinity = predict(x.row.id);
          x.score +=
            x.match.weight + x.affinity * (policy === "feedback" ? 3 : 0.5);
          if (x.match.status === "outside") disqualified++;
        }
        batch.rows.sort((a, b) => b.score - a.score);
        return {
          mail: { to: "Critic", batch },
          ids: ids(batch.rows),
          text:
            disqualified +
            " outside listed requirements. Ranked with " +
            votes +
            (votes === 1 ? " rating." : " ratings.") +
            " Audit this selection.",
        };
      },
    };
  }
  function critic(book: Notebook): Agent<"Critic"> {
    const reviewed: Candidate[] = [];
    return {
      async receive({ batch }) {
        for (const item of batch.rows) {
          item.reason = holdReason(item);
          item.repeat = book.get(item.row.id) === "held";
          book.put(item.row.id, item.reason ? "held" : "recommended");
          reviewed.push(item);
        }
        const good = reviewed.filter((x) => !x.reason).length;
        if (good < 3 && batch.more && batch.round < 3) {
          const action = await choose(
            "Critic",
            "refill",
            reviewed.length,
            reviewed.length - good,
            book.all().length,
          );
          if (action === "refill" || !good)
            return {
              mail: { to: "Research", take: 5 },
              ids: ids(batch.rows.filter((x) => x.reason)),
              text:
                "Only " +
                good +
                " suitable candidates so far. Find alternatives without relaxing the query.",
            };
        }
        return {
          mail: { to: "Supervisor", kind: "report", items: reviewed },
          ids: ids(reviewed),
          text:
            "Reviewed " +
            reviewed.length +
            " candidates. Held " +
            (reviewed.length - good) +
            " for manual review.",
        };
      },
    };
  }
  const team = {
    Supervisor: supervisor(memory.notebook("Supervisor")),
    Research: researcher(memory.notebook("Research")),
    Verification: verifier(memory.notebook("Verification")),
    Risk: risk(memory.notebook("Risk")),
    Career: career(memory.notebook("Career")),
    Critic: critic(memory.notebook("Critic")),
  };
  async function dispatch(m: Mail) {
    switch (m.to) {
      case "Supervisor":
        return team.Supervisor.receive(m);
      case "Research":
        return team.Research.receive(m);
      case "Verification":
        return team.Verification.receive(m);
      case "Risk":
        return team.Risk.receive(m);
      case "Career":
        return team.Career.receive(m);
      case "Critic":
        return team.Critic.receive(m);
    }
  }
  let message: Mail = { to: "Supervisor", kind: "start", items: [] };
  await emit({
    from: "You",
    to: "Supervisor",
    message: "Build a shortlist from the current index.",
    ids: [],
  });
  for (let turn = 0; turn < 26; turn++) {
    current = undefined;
    const next: Reply | null = await dispatch(message);
    signal.throwIfAborted();
    if (!next) {
      report.rechecks = reader.count();
      report.plannerFallback = planner.failed();
      await emit({
        from: "Supervisor",
        to: "You",
        message:
          report.picks.length +
          " shortlisted, " +
          report.held.length +
          " held for review.",
        ids: ids(report.picks),
      });
      if (input.remember)
        report.memory = memory.commit() ? "saved" : "unavailable";
      return report;
    }
    await emit({
      from: message.to,
      to: next.mail.to,
      message: next.text,
      ids: next.ids,
      ...(current as Choice | undefined),
    });
    message = next.mail;
  }
  throw Error("Agent turn limit reached");
}
