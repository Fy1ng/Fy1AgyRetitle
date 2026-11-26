#!/usr/bin/env sh
set -eu
SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
RUNTIME=""
for c in "$(command -v node 2>/dev/null || true)" \
         "$HOME/Library/Application Support/Antigravity/bin/agy-node" \
         "/Applications/Antigravity.app/Contents/Resources/app/bin/agy-node" \
         "${XDG_CONFIG_HOME:-$HOME/.config}/Antigravity/bin/agy-node"; do
  if [ -n "$c" ] && [ -x "$c" ]; then
    if "$c" -e "const [a,b]=process.versions.node.split('.').map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)" 2>/dev/null; then
      RUNTIME="$c"
      break
    fi
  fi
done
if [ -z "$RUNTIME" ]; then
  echo "Error: Node.js >= 22.13 not found. Install Node.js 22.13+ or launch Antigravity first." >&2
  exit 1
fi
exec "$RUNTIME" "$SCRIPT_DIR/scripts/install.mjs" "$@"
