#!/usr/bin/env bash
# Build dist/bara-helper-<versi>.zip dan .crx
# Pakai: CHROME=/path/ke/chrome scripts/build.sh kunci.pem
set -euo pipefail
cd "$(dirname "$0")/.."

KEY="${1:?Path file kunci .pem wajib diisi}"
CHROME="${CHROME:-google-chrome}"
VERSION="$(node -p "require('./bara-helper/manifest.json').version")"
NAME="bara-helper-$VERSION"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p dist
cp -R bara-helper "$STAGE/bara-helper"
find "$STAGE" -name '.DS_Store' -delete
(cd "$STAGE/bara-helper" && zip -qrX "$STAGE/$NAME.zip" .)

"$CHROME" --headless=new --no-sandbox --no-first-run --use-mock-keychain \
  --user-data-dir="$STAGE/profile" \
  --pack-extension="$STAGE/bara-helper" --pack-extension-key="$KEY" &
PID=$!
for _ in $(seq 1 30); do [ -s "$STAGE/bara-helper.crx" ] && break; sleep 1; done
sleep 1
kill "$PID" 2>/dev/null || true
wait "$PID" 2>/dev/null || true

node -e 'process.exit(require("fs").readFileSync(process.argv[1]).subarray(0, 4).toString() === "Cr24" ? 0 : 1)' "$STAGE/bara-helper.crx" || { echo "Gagal membuat .crx" >&2; exit 1; }
cp "$STAGE/bara-helper.crx" "dist/$NAME.crx"
cp "$STAGE/$NAME.zip" "dist/$NAME.zip"
ls -l dist
