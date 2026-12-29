/** Role-local, bounded, deliberately small records. No transcripts or raw queries. */
export const roles = [
  "Supervisor",
  "Research",
  "Verification",
  "Risk",
  "Career",
  "Critic",
] as const;
export type Role = (typeof roles)[number];
export type Store = Pick<Storage, "getItem" | "removeItem" | "setItem">;
const prefix = "sourcetrail-7:agent:";
const limit = 80;
const patterns: Record<Role, RegExp> = {
  Supervisor: /^short$|^full$/,
  Research: /^(terms|vectors)$/,
  Verification:
    /^(?:indexed|missing|(?:changed:)?(?:[a-f0-9]{64}(?:-[a-f0-9]{64})?|[0-9T:.Z+-]{16,40}))$/,
  Risk: /^(watch|clear)$/,
  Career: /^(helpful|dismissed)$/,
  Critic: /^(held|recommended)$/,
};
function allowed(role: Role, id: unknown, data: unknown) {
  return (
    typeof id === "string" &&
    /^[a-z][a-z0-9-]{0,79}$/.test(id) &&
    typeof data === "string" &&
    patterns[role].test(data)
  );
}
function decode(role: Role, raw: string | null) {
  const items = new Map<string, string>();
  if (!raw || raw.length > 24000) return items;
  try {
    const values = JSON.parse(raw);
    if (Array.isArray(values))
      for (const pair of values.slice(-limit))
        if (
          Array.isArray(pair) &&
          pair.length === 2 &&
          allowed(role, pair[0], pair[1])
        )
          items.set(pair[0], pair[1]);
  } catch {
    /* Ignore a damaged partition, preserve other roles. */
  }
  return items;
}

export interface Notebook {
  get(id: string): string | undefined;
  put(id: string, value: string): void;
  all(): [string, string][];
}
export function browserStore(): Store | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
export function clearAgents(storage: Store | undefined, one?: Role) {
  if (!storage) return false;
  let ok = true;
  for (const r of roles)
    if (!one || r === one) {
      try {
        storage.removeItem(prefix + r);
      } catch {
        ok = false;
      }
    }
  return ok;
}

/** Each role only receives its own capability. Writes are staged until the team finishes. */
export function session(store?: Store) {
  const old = new Map<Role, string | null>(),
    maps = new Map<Role, Map<string, string>>();
  let usable = !!store;
  for (const role of roles) {
    let raw = null;
    try {
      raw = store?.getItem(prefix + role) ?? null;
    } catch {
      usable = false;
    }
    old.set(role, raw);
    maps.set(role, decode(role, raw));
  }
  function notebook(role: Role): Notebook {
    const data = maps.get(role)!;
    return {
      get: (id) => data.get(id),
      put(id, value) {
        if (!allowed(role, id, value)) throw Error("Invalid memory entry");
        data.delete(id);
        data.set(id, value);
        if (data.size > limit) data.delete(data.keys().next().value!);
      },
      all: () => Array.from(data),
    };
  }
  function commit() {
    if (!usable || !store) return false;
    const written: Role[] = [];
    try {
      // Do not resurrect entries erased by another tab while tools were running.
      for (const r of roles)
        if (store.getItem(prefix + r) !== old.get(r)) return false;
      for (const r of roles) {
        const entries = notebook(r).all();
        if (!entries.length) continue;
        const serialized = JSON.stringify(entries);
        if (old.get(r) === serialized) continue;
        store.setItem(prefix + r, serialized);
        written.push(r);
      }
      return true;
    } catch {
      for (const role of written) {
        const value = old.get(role);
        try {
          if (value == null) store.removeItem(prefix + role);
          else store.setItem(prefix + role, value);
        } catch {
          /* best effort if device storage fails */
        }
      }
      return false;
    }
  }
  return { notebook, commit };
}

export function rate(
  store: Store | undefined,
  id: string,
  vote: "helpful" | "dismissed",
) {
  const s = session(store);
  s.notebook("Career").put(id, vote);
  return s.commit();
}
