#!/usr/bin/env bash
# ╔══════════════════════════════════════════════════════════════╗
# ║          Learning Repo — Start Test Dashboard                ║
# ╚══════════════════════════════════════════════════════════════╝
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TOOLS_DIR="$ROOT/.tools"
NODE_BIN="$TOOLS_DIR/node/bin"
DASHBOARD="$ROOT/test-dashboard"

# Add bundled Node to PATH if present
if [ -d "$NODE_BIN" ]; then
  export PATH="$NODE_BIN:$PATH"
fi

# Check dashboard is set up
if [ ! -d "$DASHBOARD/node_modules" ]; then
  echo "❌  Dashboard not set up. Run ./install.sh first."
  exit 1
fi

echo ""
echo "  🚀  Starting Test Dashboard…"
echo "  📡  URL: http://localhost:3333"
echo "  🛑  Press Ctrl+C to stop"
echo ""

cd "$DASHBOARD"
exec "$NODE_BIN/npm" run dev
