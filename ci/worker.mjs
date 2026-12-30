import app from "../dist/worker.js";
export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith("/download/")) return app.fetch(request, env, ctx);
    const headers = {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    };
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, { status: 405, headers });
    const head = request.method === "HEAD";
    if (path === "/download/manifest.json") {
      return new Response(head ? null : JSON.stringify(MANIFEST), {
        headers: { ...headers, "Content-Type": "application/json" },
      });
    }
    if (path !== "/download/" + MANIFEST.name)
      return new Response(null, { status: 404, headers });
    let bytes = null;
    if (!head) {
      const raw = atob(DOWNLOAD);
      bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    }
    return new Response(bytes, {
      headers: {
        ...headers,
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Disposition": 'attachment; filename="' + MANIFEST.name + '"',
        "Content-Length": String(MANIFEST.size),
      },
    });
  },
};
