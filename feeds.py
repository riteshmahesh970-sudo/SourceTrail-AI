"""Fetch an explicit allowlist of public boards. Preserve good data on failed refreshes."""

import asyncio
import hashlib
import json
import re
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from bs4 import BeautifulSoup
from pipeline import BOARDS, PROGRAMS, SEED

ROLE = re.compile(
    r"\b(interns?|internships?|trainee|apprentice|graduate|university|entry level|new grad|early talent|co-op|new college grad)\b",
    re.I,
)
GUIDES = {item["id"]: item for item in PROGRAMS}


def iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def normalize(board, body):
    company, host = BOARDS[board]
    jobs = body["jobs"]
    if (
        not isinstance(jobs, list)
        or not jobs
        or len(jobs) > 5000
        or body["meta"]["total"] != len(jobs)
    ):
        raise ValueError("Incomplete board")
    seen = set()
    out = []
    for r in jobs:
        title = r["title"].strip()
        key = r["id"]
        if not title or type(key) is not int or key in seen:
            raise ValueError("Unusable record")
        seen.add(key)
        if not ROLE.search(title) or re.search(
            "recruiter|intern program manager", title, re.I
        ):
            continue
        link = urlparse(r["absolute_url"])
        if (
            link.scheme != "https"
            or link.netloc != host
            or (
                host.endswith("greenhouse.io")
                and not link.path.startswith(f"/{board}/jobs/")
            )
        ):
            raise ValueError("Untrusted URL")
        place = [(r.get("location") or {}).get("name")]
        for meta in r.get("metadata") or []:
            if meta.get("name") == "Job Posting Location" and isinstance(
                meta.get("value"), list
            ):
                place.extend(meta["value"])
        place = (" · ".join(filter(None, place)) or "Check location")[:240]
        moment = datetime.fromisoformat(r["updated_at"])
        if not moment.tzinfo:
            raise ValueError("Missing time zone")
        updated = (
            moment.astimezone(timezone.utc)
            .isoformat(timespec="milliseconds")
            .replace("+00:00", "Z")
        )
        title = title[:200]
        out.append(
            dict(
                id=f"{board}-{key}",
                org=company,
                board=board,
                title=title,
                url=r["absolute_url"],
                place=place,
                kind="Internship"
                if re.search(r"\bintern", title, re.I)
                else "Early career",
                updated=updated,
                tags="",
                evidence=title + " · " + place,
                steps=[],
                summary="",
            )
        )
    return out


async def download(client, url):
    async with asyncio.timeout(18):
        async with client.stream("GET", url, follow_redirects=False) as response:
            response.raise_for_status()
            buf = bytearray()
            async for part in response.aiter_bytes(65536):
                if len(buf) + len(part) > 4200000:
                    raise ValueError("Document too large")
                buf.extend(part)
            if len(buf) < 24:
                raise ValueError("Incomplete response")
            return bytes(buf)


async def fetch_board(board, client):
    if board not in BOARDS:
        raise ValueError("Not in directory")
    data = await download(
        client, "https://boards-api.greenhouse.io/v1/boards/" + board + "/jobs"
    )
    return normalize(board, json.loads(data))


async def inspect_program(pid, client):
    item = GUIDES[pid]
    values = []
    for link in [item["url"], item.get("other")]:
        if not link:
            continue
        data = await download(client, link.split("#")[0])
        if ".pdf" in link.lower():
            if not data.startswith(b"%PDF-"):
                raise ValueError("Not a PDF")
        else:
            page = BeautifulSoup(data, "html.parser")
            for elem in page.find_all(["script", "style", "noscript", "nav", "footer"]):
                elem.decompose()
            text = " ".join(page.stripped_strings)
            if len(text) < 160 or re.search(
                "access denied|verify you are human|enable javascript and cookies",
                text,
                re.I,
            ):
                raise ValueError("Unavailable page")
            data = text.encode()
        values.append(hashlib.sha256(data).hexdigest())
    return hashlib.sha256("".join(values).encode()).hexdigest()


class Cache:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self.connect()) as db, db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS boards(name TEXT PRIMARY KEY,stamp TEXT NOT NULL,body TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS events(n INTEGER PRIMARY KEY,stamp TEXT,board TEXT,kind TEXT,item TEXT,title TEXT);
            """)

    def connect(self):
        return sqlite3.connect(self.path, timeout=8)

    def snapshot(self, board):
        with closing(self.connect()) as db:
            row = db.execute(
                "SELECT stamp,body FROM boards WHERE name=?", (board,)
            ).fetchone()
        return (
            (row[0], json.loads(row[1]))
            if row
            else (None, [r for r in SEED if r["board"] == board])
        )

    def all(self):
        return PROGRAMS + [item for key in BOARDS for item in self.snapshot(key)[1]]

    def replace(self, board, new):
        if board not in BOARDS:
            raise ValueError("Not in directory")
        stamp = iso()
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT body FROM boards WHERE name=?", (board,)
            ).fetchone()
            previous = (
                json.loads(row[0]) if row else [x for x in SEED if x["board"] == board]
            )
            a, b = ({x["id"]: x for x in items} for items in (previous, new))
            if len(b) != len(new) or any(x.get("board") != board for x in new):
                raise ValueError("Invalid identity")
            for key in sorted(a.keys() | b.keys()):
                if a.get(key) == b.get(key):
                    continue
                kind = (
                    "new" if key not in a else "absent" if key not in b else "updated"
                )
                db.execute(
                    "INSERT INTO events(stamp,board,kind,item,title) VALUES(?,?,?,?,?)",
                    (stamp, board, kind, key, (b.get(key) or a[key])["title"]),
                )
            db.execute(
                "INSERT OR REPLACE INTO boards VALUES(?,?,?)",
                (board, stamp, json.dumps(new)),
            )
            db.execute("DELETE FROM events WHERE n<=(SELECT MAX(n)-1000 FROM events)")
        return stamp

    def events(self):
        with closing(self.connect()) as db:
            db.row_factory = sqlite3.Row
            return [
                dict(row)
                for row in db.execute("SELECT * FROM events ORDER BY n DESC LIMIT 200")
            ]


class Monitor:
    def __init__(self, cache, client):
        self.cache, self.client = cache, client
        self.locks = {b: asyncio.Lock() for b in BOARDS}
        self.slots = asyncio.Semaphore(4)

    async def update(self, board):
        async with self.locks[board]:
            stamp, rows = self.cache.snapshot(board)
            if (
                stamp
                and 0
                <= (
                    datetime.now(timezone.utc) - datetime.fromisoformat(stamp)
                ).total_seconds()
                < 120
            ):
                return {"checked": stamp, "rows": rows}
            async with self.slots:
                rows = await fetch_board(board, self.client)
            stamp = self.cache.replace(board, rows)
            return {"checked": stamp, "rows": rows}

    async def run(self, minutes):
        while True:
            results = await asyncio.gather(
                *(self.update(key) for key in BOARDS), return_exceptions=True
            )
            failed = [k for k, r in zip(BOARDS, results) if isinstance(r, Exception)]
            print(
                iso(),
                "Boards checked",
                len(BOARDS) - len(failed),
                "unavailable",
                failed,
                flush=True,
            )
            await asyncio.sleep(60 * minutes)
