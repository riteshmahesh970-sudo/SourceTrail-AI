#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"/..
export TZ="${ST_TEST_TZ:-Asia/Kolkata}"
py="${ST_PYTHON:-python}"
echo "Checking $(git rev-parse HEAD) in $TZ with $(node -v) and $("$py" --version)"
git diff --check
npm ci --no-audit --no-fund --prefer-offline
npm test
npm run test:daily
"$py" -m unittest discover -s tests -v
"$py" evaluate.py
git diff --exit-code
