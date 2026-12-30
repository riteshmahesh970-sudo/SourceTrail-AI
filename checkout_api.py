"""Launch the bounded checkout service only on request. Secrets stay server-side."""

import asyncio
import json
import os
import shutil
from fastapi import Request
from fastapi.responses import JSONResponse


def register_checkout(app, root, db):
    slots = asyncio.Semaphore(3)
    script = root / "dist" / "checkout.cjs"
    journal = db.with_name(db.name + ".checkout.sqlite3")

    @app.post("/api/checkout/{action}")
    async def route(action: str, request: Request):
        if action not in {
            "options",
            "search",
            "prepare",
            "confirm",
            "status",
            "history",
        }:
            return JSONResponse({"error": "Unknown action"}, 404)
        disabled = {"flight": None, "payout": None, "accounts": []}
        if action == "options" and not (
            os.getenv("ST_DUFFEL_TOKEN") or os.getenv("ST_RZP_KEY_ID")
        ):
            return disabled
        node = shutil.which("node")
        if not node or not script.is_file():
            return JSONResponse(
                {"error": "Install Node.js 24 and rebuild checkout first."}, 503
            )
        raw = await request.body()
        try:
            body = json.loads(raw)
            if not isinstance(body, dict):
                raise ValueError()
        except (ValueError, TypeError):
            return JSONResponse({"error": "Invalid request"}, 400)
        async with slots:
            env = {
                k: v
                for k, v in os.environ.items()
                if k.startswith(("ST_DUFFEL_", "ST_RZP_"))
                or k
                in {"ST_LIVE_CHECKOUT", "PATH", "SystemRoot", "WINDIR", "LANG", "TZ"}
            }
            try:
                proc = await asyncio.create_subprocess_exec(
                    node,
                    str(script),
                    str(journal.absolute()),
                    cwd=root,
                    env=env,
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.DEVNULL,
                )
                try:
                    out, _ = await asyncio.wait_for(
                        proc.communicate(
                            json.dumps({"op": action, "body": body}).encode()
                        ),
                        100,
                    )
                finally:
                    if proc.returncode is None:
                        proc.kill()
                        await proc.wait()
                result = json.loads(out)
                return JSONResponse(result["data"], result["status"])
            except (OSError, ValueError, KeyError, TimeoutError):
                return JSONResponse(
                    {"error": "Check activity before retrying. Checkout unavailable."},
                    502,
                )
