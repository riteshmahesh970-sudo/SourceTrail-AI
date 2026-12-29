import { getFeed, guides, sources } from "./catalog.ts";
declare const SITE_HTML: string;
const policy =
  "default-src 'none'; frame-ancestors 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'self' blob:; worker-src blob:; base-uri 'none'; form-action 'none'";
const headers = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
  "Content-Security-Policy": policy,
};
const json = (r: any, status = 200) => Response.json(r, { headers, status });
export async function monitor(id: string) {
  const entry = guides.find((g) => g.id === id);
  if (!entry) throw Error("Unknown guide");
  const parts = [];
  for (const link of [entry.url, entry.other]) {
    if (!link) continue;
    const res = await fetch(link.split("#")[0], {
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok || !res.body) throw Error("Unavailable");
    const reader = res.body.getReader(),
      chunks: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > 4200000) {
        await reader.cancel();
        throw Error("Size");
      }
      chunks.push(value);
    }
    let bytes = new Uint8Array(n),
      i = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, i);
      i += chunk.length;
    }
    if (link.toLowerCase().includes(".pdf")) {
      if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-")
        throw Error("Type");
    } else {
      const text = new TextDecoder()
        .decode(bytes)
        .replace(
          /<(script|style|noscript|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,
          " ",
        )
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (
        text.length < 160 ||
        /access denied|verify you are human|enable javascript and cookies/i.test(
          text,
        )
      )
        throw Error("Page incomplete");
      bytes = new TextEncoder().encode(text);
    }
    const h = await crypto.subtle.digest("SHA-256", bytes);
    parts.push(
      Array.from(new Uint8Array(h), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join(""),
    );
  }
  return parts.join("-");
}
export default {
  async fetch(request: Request) {
    const u = new URL(request.url);
    if (request.method !== "GET")
      return json({ error: "Unsupported method" }, 405);
    if (u.pathname === "/" || u.pathname === "/index.html")
      return new Response(SITE_HTML, {
        headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
      });
    if (u.pathname === "/favicon.ico")
      return new Response(null, { status: 204 });
    try {
      if (u.pathname === "/api/feed") {
        const b = u.searchParams.get("board") || "";
        if (!Object.hasOwn(sources, b))
          return json({ error: "Board not listed" }, 404);
        return json({
          rows: await getFeed(b),
          checked: new Date().toISOString(),
        });
      }
      if (u.pathname === "/api/guide") {
        const id = u.searchParams.get("id") || "";
        if (!guides.some((g) => g.id === id))
          return json({ error: "Guide not listed" }, 404);
        return json({
          hash: await monitor(id),
          checked: new Date().toISOString(),
        });
      }
    } catch {
      return json({ error: "Source unavailable. Keep previous results." }, 503);
    }
    return json({ error: "Not found" }, 404);
  },
};
