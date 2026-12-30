"""SourceTrail desktop host. No remote account, arbitrary URL fetch or remote LLM."""

import argparse
import asyncio
import os
import secrets
import threading
import webbrowser
from contextlib import asynccontextmanager, suppress
from pathlib import Path

os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"
import httpx
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from assistant_api import register
from checkout_api import register_checkout
from agent_policy import Observation, build_policy
from feeds import GUIDES, Cache, Monitor, inspect_program, iso
from pipeline import BOARDS, ROOT, research


class Query(BaseModel):
    model_config = ConfigDict(extra="forbid")
    query: str = Field(min_length=1, max_length=320)


def application(db, watch=0, model="", transport=None):
    cache = Cache(db)
    agent_policy = build_policy(model) if model else None
    token = secrets.token_urlsafe(24)
    slots = asyncio.Semaphore(2)

    @asynccontextmanager
    async def lifespan(app):
        async with httpx.AsyncClient(transport=transport, timeout=12) as client:
            app.state.monitor = Monitor(cache, client)
            task = asyncio.create_task(app.state.monitor.run(watch)) if watch else None
            try:
                yield
            finally:
                if task:
                    task.cancel()
                    with suppress(asyncio.CancelledError):
                        await task

    app = FastAPI(
        title="SourceTrail V9",
        version="9.0.0",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    register(app, model, transport)
    register_checkout(app,ROOT,Path(db))
    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
    )

    @app.middleware("http")
    async def local(request: Request, call_next):
        if request.url.path.startswith("/api/"):
            if (
                request.headers.get("X-SourceTrail") != token
                or request.headers.get("sec-fetch-site", "same-origin") == "cross-site"
            ):
                return JSONResponse(
                    {"error": "Open the local app again"}, status_code=403
                )
            if request.method == "POST":
                size = request.headers.get("content-length", "")
                limit = {"/api/personal/chat":18000,"/api/studio/code": 140000, "/api/outbox/prepare": 10000}.get(request.url.path,4096)
                if not size.isdecimal() or len(size) > 6 or int(size) > limit:
                    return JSONResponse({"error": "Request too large"}, status_code=413)
        resp = await call_next(request)
        resp.headers.update(
            {
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
                "Referrer-Policy": "no-referrer",
                "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'self' blob:; worker-src blob:; base-uri 'none'; form-action 'none'",
            }
        )
        return resp

    @app.get("/", response_class=HTMLResponse)
    def home():
        return (
            (ROOT / "dist/index.html")
            .read_text("utf8")
            .replace("__ST_RUNTIME__", "desktop")
            .replace("__ST_TOKEN__", token)
        )

    @app.get("/api/feed")
    async def feed(board: str):
        if board not in BOARDS:
            raise HTTPException(404)
        try:
            return await app.state.monitor.update(board)
        except (
            httpx.HTTPError,
            TimeoutError,
            ValueError,
            KeyError,
            TypeError,
            AttributeError,
            OverflowError,
        ):
            raise HTTPException(
                503, "Board unavailable. Previous snapshot retained."
            ) from None

    @app.get("/api/guide")
    async def guide(id: str):
        if id not in GUIDES:
            raise HTTPException(404)
        try:
            async with slots:
                digest = await inspect_program(id, app.state.monitor.client)
            return {"hash": digest, "checked": iso()}
        except (httpx.HTTPError, TimeoutError, ValueError):
            raise HTTPException(503, "Source could not be checked.") from None

    @app.get("/api/changes")
    def changes():
        return {"events": cache.events(), "monitorMinutes": watch}

    @app.get("/api/snapshots")
    def snapshots():
        return {
            b: {"checked": t, "rows": rows}
            for b in BOARDS
            for t, rows in [cache.snapshot(b)]
            if t
        }

    @app.post("/api/research")
    async def query(request: Query):
        if not request.query.strip():
            raise HTTPException(422, "Empty query")
        async with slots:
            return await run_in_threadpool(research, request.query, cache.all(), model)

    @app.get("/api/agents/options")
    def agent_options():
        return {"configured": agent_policy is not None}

    @app.post("/api/agents/plan")
    async def choose_action(request: Observation):
        if agent_policy is None:
            raise HTTPException(503, "No local model configured")
        async with slots:
            decision = await run_in_threadpool(
                agent_policy.invoke, {"observation": request}, {"recursion_limit": 5}
            )
        if not decision.get("action"):
            raise HTTPException(503, "Use local rules")
        return {"action": decision["action"]}

    return app


if __name__ == "__main__":
    arg = argparse.ArgumentParser()
    arg.add_argument(
        "--db", type=Path, default=Path.home() / "SourceTrail-V8" / "sources.sqlite3"
    )
    arg.add_argument("--port", type=int, default=8736)
    arg.add_argument(
        "--watch-minutes",
        type=int,
        default=0,
        help="0 disables background fetching, minimum 15",
    )
    arg.add_argument(
        "--ollama",
        default="",
        help="Optional local Ollama model for ranking, Studio and agent decisions",
    )
    arg.add_argument("--no-browser", action="store_true")
    args = arg.parse_args()
    if not 1 <= args.port <= 65535:
        arg.error("Choose a port between 1 and 65535")
    if args.watch_minutes and args.watch_minutes < 15:
        arg.error("Choose 0 or at least 15 minutes")
    if not (ROOT / "dist/index.html").is_file():
        arg.error("Build with npm ci and npm run build first")
    host = application(args.db, args.watch_minutes, args.ollama)
    if not args.no_browser:
        threading.Timer(
            1.2, webbrowser.open, args=(f"http://127.0.0.1:{args.port}/",)
        ).start()
    uvicorn.run(host, host="127.0.0.1", port=args.port, access_log=False)
