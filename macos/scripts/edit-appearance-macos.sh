#!/bin/bash

set -euo pipefail
. "$(cd "$(dirname "$0")" && pwd -P)/common-macos.sh"

case "$#:${1:-}" in
  0:) ;;
  2:--validate-css) ;;
  *) fail "The appearance editor accepts only --validate-css <file>." ;;
esac
discover_codex_app >&2
require_macos_runtime >&2
if [ "$#" -eq 2 ]; then
  exec "$NODE" "$SCRIPT_DIR/validate-safe-css-file.mjs" "$2"
fi
PORT=9341
if [ -f "$STATE_PATH" ]; then
  PORT="$(state_field port)"
fi
case "$PORT" in
  ''|*[!0-9]*) fail "The appearance editor needs a verified active window." ;;
esac
[ "${#PORT}" -le 5 ] && [ "$PORT" -ge 1024 ] && [ "$PORT" -le 65535 ] \
  || fail "The appearance editor needs a verified active window."
verified_cdp_endpoint "$PORT" >&2 || fail "The appearance editor needs a verified active window."
exec "$NODE" "$INJECTOR" --edit-appearance --port "$PORT" --theme-dir "$THEME_DIR" --timeout-ms 30000
