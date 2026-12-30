#!/usr/bin/env bash
# Two isolated runs, one commit. Only stage a release if the runnable code matches.
set -euo pipefail
cd "$(dirname "$0")"/..
: "${ST_RUNS:?Choose a new directory for this verification outside the checkout}"
root=$(realpath -m "$ST_RUNS")
case "$root/" in "$PWD/"*) echo 'Keep outputs outside the checkout.'; exit 1;; esac
mkdir "$root"
rev=$(git rev-parse HEAD)
for pair in 'UTC utc' 'Asia/Kolkata ist'; do
  read -r zone id <<< "$pair"
  echo "Starting $zone"
  ST_TEST_TZ="$zone" ST_OUTPUT="$root/$id" bash ci/run-local.sh 2>&1 | tee "$root/$id.log"
  (cd "$root/$id" && sha256sum --check SHA256SUMS)
  test "$(cat "$root/$id/REVISION")" = "$rev"
done
test "$(git rev-parse HEAD)" = "$rev"
cmp "$root/utc/SourceTrail-V9.html" "$root/ist/SourceTrail-V9.html"
# Preview signatures differ because each job makes a temporary signing key.
"${ST_PYTHON:-python}" - "$root" <<'PY'
from pathlib import Path
import sys
from zipfile import ZipFile
root = Path(sys.argv[1])
with ZipFile(root/"utc"/"SourceTrail-V9.apk") as a, ZipFile(root/"ist"/"SourceTrail-V9.apk") as b:
    expected = {"classes.dex", "AndroidManifest.xml", "assets/index.html", "resources.arsc"}
    if set(a.namelist()) != set(b.namelist()) or not expected.issubset(a.namelist()):
        raise SystemExit("APK contents differ or are incomplete")
    # apksigner also embeds the one-time certificate in this JAR signature.
    # Both packages have already passed apksigner verify. Compare the signed
    # manifest, digests, code and resources, excluding only that certificate.
    for name in a.namelist():
        if name == "META-INF/PREVIEW.RSA":
            continue
        if a.read(name) != b.read(name):
            raise SystemExit(f"Different APK content in {name}")
print("All APK payloads and standalone HTML matched across both clean builds.")
PY
mkdir "$root/verified"
cp -R "$root/ist/." "$root/verified/"
(cd "$root/verified" && sha256sum --check SHA256SUMS)
echo "Verified release $rev"
