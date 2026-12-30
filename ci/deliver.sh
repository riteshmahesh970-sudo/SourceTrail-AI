#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"/..
export TZ="${ST_TEST_TZ:-Asia/Kolkata}"
py="${ST_PYTHON:-python}"
node --import tsx ci/bundle.mjs
"$py" ci/package.py
node ci/smoke.mjs
git rev-parse HEAD > dist/release/REVISION
(cd dist/release && sha256sum REVISION SourceTrail-V9.{apk,zip,html} worker.js > SHA256SUMS && sha256sum --check SHA256SUMS)
echo "Delivery checks passed for $(git rev-parse HEAD) in $TZ"
