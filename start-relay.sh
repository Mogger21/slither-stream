#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ -z "${TWITCH_CHANNEL:-}" ] && [ -t 0 ]; then
  read -r -p "Twitch channel for direct chat (leave blank to skip): " TWITCH_CHANNEL || true
  export TWITCH_CHANNEL
fi

if [ -n "${FREEBUFF_BUN:-}" ] && [ -f "$FREEBUFF_BUN" ]; then
  exec "$FREEBUFF_BUN" relay.mjs
fi
if command -v bun >/dev/null 2>&1; then
  exec bun relay.mjs
fi
if command -v node >/dev/null 2>&1; then
  exec node relay.mjs
fi

echo "Could not find Bun or Node.js. Install Bun from https://bun.sh or Node.js 18+ and try again." >&2
exit 1
