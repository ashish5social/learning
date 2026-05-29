#!/bin/bash
# Learning Repo -- Start Test Dashboard
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
DASHBOARD="$ROOT/test-dashboard"

# Find npm: prefer system npm, fall back to bundled
if command -v npm >/dev/null 2>&1; then
    NPM="$(command -v npm)"
elif [ -f "$ROOT/.tools/node/bin/npm" ]; then
    NPM="$ROOT/.tools/node/bin/npm"
    export PATH="$ROOT/.tools/node/bin:$PATH"
else
    echo "[ERROR] npm not found. Run ./install.sh first."
    exit 1
fi

if [ ! -d "$DASHBOARD/node_modules" ]; then
    echo "[ERROR] Dashboard not set up. Run ./install.sh first."
    exit 1
fi

echo ""
echo "  Starting Test Dashboard..."
echo "  URL: http://localhost:3333"
echo "  Press Ctrl+C to stop"
echo ""

cd "$DASHBOARD"
exec "$NPM" run dev
