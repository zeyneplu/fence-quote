#!/usr/bin/env bash
# Stop hook: block the turn from ending while the test suite is red.
# Exit 0 = allow stop. Exit 2 = block, stderr is shown to the agent.
set -u

input="$(cat 2>/dev/null || true)"
# Avoid an endless loop: if we already blocked once, let the stop through.
if printf '%s' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}" || exit 0

if [ ! -d node_modules ]; then
  if ! out="$(timeout 60 npm ci --no-audit --no-fund 2>&1)"; then
    printf '%s\n' "$out" >&2
    echo "Test gate: npm ci failed; cannot run tests."
    exit 2
  fi
fi

out="$(timeout 100 npm test --silent 2>&1)"
status=$?
if [ "$status" -ne 0 ]; then
  printf '%s\n' "$out" >&2
  if [ "$status" -eq 124 ]; then
    echo "Test gate: test suite timed out after 100s."
  else
    echo "Test gate: tests failed (exit $status). Fix them before stopping."
  fi
  exit 2
fi
exit 0
