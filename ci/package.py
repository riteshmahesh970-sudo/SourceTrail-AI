import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

d = Path("dist/release")
name = "SourceTrail-V9"
release = d / (name + ".zip")
files = (
    subprocess.check_output(["git", "ls-files", "-z"]).decode().rstrip("\0").split("\0")
)
assert not subprocess.check_output(["git", "status", "--porcelain"])
assert not [
    k
    for k in files
    if k.endswith(
        (
            ".gguf",
            ".keystore",
            ".p12",
            ".jks",
            ".idsig",
            ".db",
            ".sqlite",
            ".sqlite3",
            ".pyc",
        )
    )
    or k.startswith(".env")
]
with ZipFile(release, "w", compression=ZIP_DEFLATED, compresslevel=9) as z:
    for f in files + ["dist/index.html", "dist/autopilot.cjs", "dist/checkout.cjs"]:
        z.write(f, name + "/" + f)
    for ext in (".html", ".apk"):
        filename = name + ext
        shutil.copyfile(Path("dist") / filename, d / filename)
        z.write(d / filename, name + "/" + filename)
    with ZipFile("dist/example.zip") as demo:
        assert not demo.testzip()
        for f in demo.namelist():
            assert f.startswith("my-app/") and ".." not in f
            z.writestr(
                name + "/examples/North-Supply/" + f.split("/", 1)[-1], demo.read(f)
            )
for f in sorted(d.glob(name + ".*")):
    print(
        f.name,
        f.stat().st_size,
        "bytes",
        hashlib.sha256(f.read_bytes()).hexdigest(),
        flush=True,
    )
with TemporaryDirectory() as wd, ZipFile(release) as z:
    assert not z.testzip()
    print("Archive verified,", len(z.namelist()), "files")
    z.extractall(wd)
    root = Path(wd) / name
    for f in files:
        assert (root / f).read_bytes() == Path(f).read_bytes(), f
    for ext in (".apk", ".html"):
        assert (root / (name + ext)).read_bytes() == (d / (name + ext)).read_bytes()
    env = {**os.environ, "HOME": wd, "ST_DUFFEL_TOKEN": "duffel_test_local"}
    py = sys.executable
    subprocess.run(
        [
            str(py),
            "-c",
            """from server import application
from fastapi.testclient import TestClient
from pathlib import Path
with TestClient(application(Path('scratch.sqlite3'))) as c:
 r=c.get('/')
 assert r.status_code==200
 assert all(x in r.text for x in ['SourceTrail V9','Coding request','Review payment','Opportunities','name="st-runtime" content="desktop"'])
 assert '__ST_TOKEN__' not in r.text
 assert c.post('/api/studio/plan',json={'request':'test'}).status_code==403
 import re
 token=re.search('name="st-token" content="([^"]+)"',r.text).group(1)
 assert c.post('/api/checkout/options',json={},headers={'X-SourceTrail':token}).json()['flight']=='test'
 assert c.post('/api/checkout/history',json={},headers={'X-SourceTrail':token}).json()=={"rows":[]}
 print("Desktop, transaction store and permissions passed")
""",
        ],
        cwd=root,
        check=True,
        env=env,
        timeout=45,
    )
    subprocess.run(
        ["node", "dist/autopilot.cjs", "ISRO", "--once"],
        cwd=root,
        check=True,
        env=env,
        timeout=40,
    )
    assert json.loads((Path(wd) / "SourceTrail-V8/autopilot/review.json").read_text())[
        "report"
    ]
    subprocess.run(
        ["npm", "test"],
        cwd=root / "examples/North-Supply",
        check=True,
        env=env,
        timeout=40,
    )
    print(
        "Verified offline runner, sample server, desktop and all tracked sources in extracted ZIP"
    )
