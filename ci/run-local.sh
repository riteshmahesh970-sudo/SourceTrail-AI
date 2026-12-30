#!/usr/bin/env bash
# Run the full release checks against a fresh copy of the current commit.
set -euo pipefail
cd "$(dirname "$0")"/..
test -z "$(git status --porcelain)" || { echo "Use a clean, committed checkout."; exit 1; }
: "${ANDROID_HOME:?Set ANDROID_HOME}"
: "${ST_OUTPUT:?Choose an empty directory outside this checkout}"
output=$(realpath -m "$ST_OUTPUT")
case "$output/" in "$PWD/"*) echo "Keep output outside this checkout."; exit 1;; esac
[[ ! -e "$output" ]] || { echo "Choose a new output directory."; exit 1; }
rev=$(git rev-parse HEAD)
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
git clone --quiet --no-local --no-checkout "$PWD" "$temp/repo"
(
  cd "$temp/repo"
  git checkout --quiet --detach "$rev"
  test "$(git rev-parse HEAD)" = "$rev"
  export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 LANGSMITH_TRACING=false
  bash ci/verify.sh
  bash ci/android.sh
  bash ci/deliver.sh
  test "$(cat dist/release/REVISION)" = "$rev"
  mkdir -p "$(dirname "$output")"
  mkdir "$output"
  cp -R dist/release/. "$output/"
  (cd "$output" && sha256sum --check SHA256SUMS)
)
