#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
API_PORT="${API_PORT:-8787}"
WEB_PORT="${WEB_PORT:-3000}"
PASS=0
FAIL=0

port_free() {
  ! (echo > "/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

need_free() {
  if ! port_free "$1"; then
    echo "port $1 is busy, stop whatever serves it or set ${2} to a free port"
    exit 1
  fi
}

check() {
  local label="$1"
  shift
  if "$@" >/tmp/entryio-ci.log 2>&1; then
    PASS=$((PASS + 1))
    echo "ok: ${label}"
  else
    FAIL=$((FAIL + 1))
    echo "FAIL: ${label}"
    tail -20 /tmp/entryio-ci.log
  fi
}

need_free "$API_PORT" API_PORT
need_free "$WEB_PORT" WEB_PORT

cd "$ROOT"
check "install" bun install
check "unit" bun --filter './packages/contracts' test
check "typecheck" bun run typecheck
check "lint" bash -c "cd web && bun run lint"
check "build-packages" bun run build
check "build-web" envi run -- bash -c "cd web && bun run build"
check "api-dry-run" bunx wrangler deploy -c api/wrangler.toml --dry-run

for f in httptests/*.http; do cp "$f" "$f.orig"; done
sed -i '' "s|localhost:8787|localhost:${API_PORT}|g" httptests/*.http
sed -i '' "s|localhost:3000|localhost:${WEB_PORT}|g" httptests/*.http

(cd api && exec envi workers dev -- --port "$API_PORT" >/tmp/entryio-api.log 2>&1 & echo $! > /tmp/entryio-api.pid)
(cd web && exec bun run start -- -p "$WEB_PORT" >/tmp/entryio-web.log 2>&1 & echo $! > /tmp/entryio-web.pid)

cleanup() {
  kill "$(cat /tmp/entryio-api.pid)" 2>/dev/null || true
  kill "$(cat /tmp/entryio-web.pid)" 2>/dev/null || true
  for f in httptests/*.http.orig; do mv "$f" "${f%.orig}"; done
}
trap cleanup EXIT

for i in $(seq 1 60); do
  if curl -s -o /dev/null --max-time 1 "http://localhost:${API_PORT}/doc"; then
    break
  fi
  sleep 1
done
for i in $(seq 1 60); do
  if curl -s -o /dev/null --max-time 1 "http://localhost:${WEB_PORT}/"; then
    break
  fi
  sleep 1
done

check "api-smoke" bunx httpyac send httptests/api-smoke.http --all -o none
check "frontend" bunx httpyac send httptests/frontend.http --all -o none

echo "pass=${PASS} fail=${FAIL}"
[ "$FAIL" -eq 0 ]
