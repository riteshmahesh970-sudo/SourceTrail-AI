import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { gunzipSync } from "fflate";
import type { Wllama } from "@wllama/wllama/esm/index.js";

declare const ST_WASM: string;
export const packs = [
  {
    id: "smol",
    label: "SmolLM2 135M",
    size: 105454432,
    file: "SmolLM2-135M-Instruct-Q4_K_M.gguf",
    sha: "2e8040ceae7815abe0dcb3540b9995eaa1fa0d2ca9e797d0a635ae4433c68c2d",
    description: "Smallest download. Try short drafts and simple questions.",
  },
  {
    id: "qwen",
    label: "Qwen2.5 0.5B",
    size: 397808192,
    file: "Qwen2.5-0.5B-Instruct-Q4_K_M.gguf",
    sha: "6eb923e7d26e9cea28811e1a8e852009b21242fb157b26149d3b188f3a8c8653",
    description: "Larger model for longer answers. Uses more memory and time.",
  },
] as const;
export type Pack = (typeof packs)[number];
export type Choice = "tools" | Pack["id"] | "desktop";
export const choiceKey = "sourcetrail-v9-model";
let sessionChoice: Choice | undefined;
export function saveChoice(id: Choice) {
  sessionChoice = id;
  if (session.has(id)) localStorage.removeItem(choiceKey);
  else localStorage.setItem(choiceKey, id);
}
export function modelChoice(): Choice {
  if (sessionChoice) return sessionChoice;
  try {
    const raw = localStorage.getItem(choiceKey);
    if (raw === "smol" || raw === "qwen") return raw;
    if (
      raw === "desktop" &&
      document
        .querySelector('meta[name="st-runtime"]')
        ?.getAttribute("content") === "desktop"
    )
      return raw;
  } catch {}
  return "tools";
}
export function sourceURL(p: Pack) {
  return (
    "https://huggingface.co/bartowski/" +
    p.file.split("-Q4_")[0] +
    "-GGUF/resolve/main/" +
    p.file +
    "?download=true"
  );
}
export const getPack = (id: string) => packs.find((p) => p.id === id);
const session = new Map<string, Blob>();
export async function verifyPack(
  file: Blob,
  p: Pack,
  signal: AbortSignal,
  progress?: (percent: number) => void,
) {
  signal.throwIfAborted();
  if (file.size !== p.size)
    throw Error("Wrong size. Select the complete " + p.file + " file.");
  const hash = sha256.create(),
    block = 4 * 1024 * 1024;
  for (let i = 0; i < file.size; i += block) {
    const bytes = new Uint8Array(await file.slice(i, i + block).arrayBuffer());
    signal.throwIfAborted();
    if (i === 0 && String.fromCharCode(...bytes.subarray(0, 4)) !== "GGUF")
      throw Error("This is not a GGUF model.");
    hash.update(bytes);
    progress?.(Math.floor((100 * Math.min(i + block, file.size)) / file.size));
  }
  if (bytesToHex(hash.digest()) !== p.sha)
    throw Error("Model checksum mismatch. Get the exact version linked here.");
}
async function store<T>(
  write: boolean,
  action: (table: IDBObjectStore) => IDBRequest<T>,
  signal?: AbortSignal,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const request = indexedDB.open("sourcetrail-v9-weights", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onerror = request.onblocked = () =>
      no(Error("Model storage unavailable."));
    request.onsuccess = () => ok(request.result);
  });
  try {
    signal?.throwIfAborted();
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction("files", write ? "readwrite" : "readonly");
      const r = action(tx.objectStore("files"));
      const abort = () => {
        try {
          tx.abort();
        } catch {}
      };
      signal?.addEventListener("abort", abort, { once: true });
      tx.oncomplete = () => {
        signal?.removeEventListener("abort", abort);
        ok(r.result);
      };
      tx.onerror = tx.onabort = () => {
        signal?.removeEventListener("abort", abort);
        no(Error("Model storage unavailable."));
      };
    });
  } finally {
    db.close();
  }
}
// Prefer a private streamed file so writing a 398 MB model never requires
// copying the full buffer into JS. Older WebViews can use IndexedDB instead.
const filename = (p: Pack) => "sourcetrail-" + p.sha + ".gguf";
async function privateFile(p: Pack) {
  try {
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(filename(p));
    const copy = await handle.getFile();
    if (copy.size === p.size) return copy;
  } catch {}
}
async function persistPrivate(p: Pack, file: Blob, signal: AbortSignal) {
  const root = await navigator.storage.getDirectory();
  const handle = await root.getFileHandle(filename(p), { create: true });
  signal.throwIfAborted();
  const writer = await handle.createWritable();
  // pipeTo commits only when the stream closes. Abort discards the partial write.
  await file.stream().pipeTo(writer, { signal });
  if ((await handle.getFile()).size !== p.size)
    throw Error("Incomplete local file.");
}
async function persistDatabase(p: Pack, file: Blob, signal: AbortSignal) {
  // Some browsers reject a direct IndexedDB put of a file-picker-backed
  // Blob. Create independent slices, releasing each temporary byte buffer.
  const parts: Blob[] = [];
  const step = 4 * 1024 * 1024;
  for (let off = 0; off < file.size; off += step) {
    signal.throwIfAborted();
    parts.push(new Blob([await file.slice(off, off + step).arrayBuffer()]));
  }
  signal.throwIfAborted();
  await store(true, (t) => t.put(new Blob(parts), p.sha), signal);
}
export async function installed(p: Pack) {
  if (session.has(p.id)) return "session";
  if (await privateFile(p)) return "saved";
  try {
    return (await store(false, (t) => t.count(p.sha))) > 0
      ? "saved"
      : "missing";
  } catch {
    return "missing";
  }
}
export async function putPack(
  p: Pack,
  file: Blob,
  signal: AbortSignal,
  progress?: (value: number) => void,
) {
  await verifyPack(file, p, signal, progress);
  signal.throwIfAborted();
  try {
    await persistPrivate(p, file, signal);
  } catch (reason) {
    signal.throwIfAborted();
    // These stores share an origin quota. Avoid allocating a large secondary
    // copy if the device has already denied the disk space.
    if (
      (reason as Error)?.name === "QuotaExceededError" ||
      typeof indexedDB === "undefined"
    ) {
      session.set(p.id, file);
      return "session";
    }
    try {
      await persistDatabase(p, file, signal);
    } catch {
      signal.throwIfAborted();
      session.set(p.id, file);
      return "session";
    }
  }
  session.delete(p.id);
  return "saved";
}
export async function deletePack(p: Pack) {
  let removed = session.delete(p.id);
  if (await privateFile(p)) {
    await (await navigator.storage.getDirectory()).removeEntry(filename(p));
    removed = true;
  }
  try {
    await store(true, (t) => t.delete(p.sha));
  } catch (e) {
    if (!removed) throw e;
  }
  if ((await installed(p)) !== "missing")
    throw Error("Local storage is busy. Try removing the model again.");
}

export type RequestText = {
  system: string;
  text: string;
  choices?: number;
  tokens?: number;
  update?: (text: string) => void;
};
export type Generate = (q: RequestText) => Promise<string>;
export type Model = { generate: Generate; close: () => Promise<void> };
export function choiceGrammar(n: number) {
  if (!Number.isInteger(n) || n < 2 || n > 10)
    throw Error("Invalid choice count.");
  return "root ::= [0-" + (n - 1) + "]";
}
function clean(s: string) {
  return s
    .replace(/<\|/g, "< |")
    .replace(/\|>/g, "| >")
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, " ");
}
// Keep the normal UI light. Wasm is decoded only after a user selects a model.
function wasmURL() {
  const raw = atob(ST_WASM),
    bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return URL.createObjectURL(
    new Blob([new Uint8Array(gunzipSync(bytes))], { type: "application/wasm" }),
  );
}
export async function loadOnDevice(
  p: Pack,
  file: Blob,
  signal: AbortSignal,
  state: (s: string) => void,
): Promise<Model> {
  state("Checking " + p.label + "…");
  await verifyPack(file, p, signal);
  if (typeof Worker === "undefined" || typeof WebAssembly === "undefined")
    throw Error(
      "This browser cannot run local models. Update Android System WebView or switch to built-in tools.",
    );
  state("Loading " + p.label + " on this device…");
  const { Wllama } = await import("@wllama/wllama/esm/index.js");
  signal.throwIfAborted();
  const url = wasmURL();
  let llm: Wllama | undefined;
  let closed = false;
  let fail!: (reason: Error) => void;
  const interruption = new Promise<never>((_, reject) => {
    fail = reject;
  });
  function abort() {
    fail(Error("Model stopped."));
  }
  signal.addEventListener("abort", abort, { once: true });
  const watch = async <T>(work: Promise<T>, ms: number) => {
    const timer = setTimeout(
      () =>
        fail(Error("Model timed out. Try a shorter goal or a smaller model.")),
      ms,
    );
    try {
      return await Promise.race([work, interruption]);
    } finally {
      clearTimeout(timer);
    }
  };
  async function close() {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", abort);
    URL.revokeObjectURL(url);
    // The pinned runtime can be inside a long prompt decode. Terminate the
    // dedicated worker on interruption instead of waiting for another token.
    const worker = (llm as unknown as { proxy?: { worker?: Worker } })?.proxy
      ?.worker;
    if (worker) worker.terminate();
    else if (llm) await llm.exit().catch(() => {});
  }
  try {
    llm = new Wllama(
      { "single-thread/wllama.wasm": url },
      {
        suppressNativeLog: true,
        logger: {
          debug() {},
          log() {},
          warn() {},
          error(event: unknown) {
            if (
              typeof ErrorEvent !== "undefined" &&
              event instanceof ErrorEvent
            )
              fail(Error("Cannot start model worker. Check WebView support."));
          },
        },
      },
    );
    await watch(
      llm.loadModel([file], {
        n_threads: 1,
        n_ctx: 1536,
        n_batch: 128,
        seed: 42,
      }),
      120000,
    );
    signal.throwIfAborted();
    const engine = llm;
    return {
      close,
      generate: async (q) => {
        signal.throwIfAborted();
        if (closed) throw Error("Model is closed.");
        const n = q.choices ? 1 : Math.min(q.tokens ?? 140, 240);
        const messages = [
          { role: "system" as const, content: clean(q.system.slice(0, 850)) },
          { role: "user" as const, content: clean(q.text.slice(0, 2700)) },
        ];
        const prompt = await watch(engine.formatChat(messages, true), 12000);
        const length = (await watch(engine.tokenize(prompt, true), 12000))
          .length;
        if (length + n + 3 > 1536)
          throw Error(
            "Input is too long for the phone model. Shorten the goal or clear this chat.",
          );
        const answer = await watch(
          engine.createCompletion(prompt, {
            nPredict: n,
            abortSignal: signal,
            sampling: q.choices
              ? { temp: 0, grammar: choiceGrammar(q.choices) }
              : { temp: 0.25, top_p: 0.9, penalty_repeat: 1.08 },
            onNewToken: (_t, _piece, text) => {
              if (!signal.aborted) q.update?.(text);
            },
          }),
          210000,
        );
        signal.throwIfAborted();
        if (!answer.trim())
          throw Error("The model returned no text. Try a shorter question.");
        return answer.trim();
      },
    };
  } catch (e) {
    await close();
    throw e;
  }
}
export async function openModel(
  choice: Choice,
  signal: AbortSignal,
  state: (s: string) => void,
): Promise<Model | undefined> {
  if (choice === "tools") return;
  if (choice === "desktop") {
    if (
      document
        .querySelector('meta[name="st-runtime"]')
        ?.getAttribute("content") !== "desktop"
    )
      throw Error("Desktop-only model.");
    const token =
      document
        .querySelector('meta[name="st-token"]')
        ?.getAttribute("content") || "";
    return {
      close: async () => {},
      generate: async (q) => {
        signal.throwIfAborted();
        const res = await fetch("/api/personal/chat", {
          method: "POST",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            "X-SourceTrail": token,
          },
          signal: AbortSignal.any([signal, AbortSignal.timeout(100000)]),
          body: JSON.stringify({
            system: clean(q.system.slice(0, 850)),
            text: clean(q.text.slice(0, 2700)),
            choices: q.choices || 0,
            tokens: q.tokens || 140,
          }),
        });
        if (!res.ok)
          throw Error(
            "The desktop model is unavailable. Check the local Ollama setting.",
          );
        const { answer } = await res.json();
        if (typeof answer !== "string" || !answer.trim())
          throw Error("Invalid model response.");
        return answer.slice(0, 3000);
      },
    };
  }
  const p = getPack(choice);
  if (!p) throw Error("Unknown model.");
  const file =
    session.get(choice) ??
    (await privateFile(p)) ??
    (await store<Blob | undefined>(false, (t) => t.get(p.sha)).catch(
      () => undefined,
    ));
  if (!file)
    throw Error(
      "Import the model again in Models or switch to built-in tools.",
    );
  return loadOnDevice(p, file, signal, state);
}
