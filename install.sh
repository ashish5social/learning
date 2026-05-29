#!/bin/bash
# Learning Repo -- Self-Contained Installer
# Works on macOS (bash 3.2+) and Linux
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
TOOLS_DIR="$ROOT/.tools"
PYTHON_PROJECT="$ROOT/sf-playwright-tests"
JAVA_PROJECT="$ROOT/sf-selenium-tests"
DASHBOARD="$ROOT/test-dashboard"

OS="$(uname -s)"
ARCH="$(uname -m)"

log()  { echo "[install] $*"; }
ok()   { echo "[OK] $*"; }
warn() { echo "[WARN] $*"; }
die()  { echo "[ERROR] $*"; exit 1; }
sep()  { echo ""; echo "==> $*"; }

mkdir -p "$TOOLS_DIR"

# ============================================================
# 1. Node.js
# ============================================================
sep "Node.js"

NODE_VERSION="20.14.0"
TOOLS_NODE="$TOOLS_DIR/node"

# Check system node first
SYSTEM_NODE="$(command -v node 2>/dev/null || true)"
if [ -n "$SYSTEM_NODE" ]; then
    NODE_VER="$("$SYSTEM_NODE" --version 2>/dev/null || echo unknown)"
    ok "Using system Node.js $NODE_VER at $SYSTEM_NODE"
    NPM="$(command -v npm)"
    NPX="$(command -v npx)"
elif [ -f "$TOOLS_NODE/bin/node" ]; then
    ok "Using bundled Node.js"
    export PATH="$TOOLS_NODE/bin:$PATH"
    NPM="$TOOLS_NODE/bin/npm"
    NPX="$TOOLS_NODE/bin/npx"
else
    log "Downloading Node.js $NODE_VERSION..."

    if   [ "$OS" = "Darwin" ] && [ "$ARCH" = "arm64"   ]; then NODE_PLAT="darwin-arm64"
    elif [ "$OS" = "Darwin" ] && [ "$ARCH" = "x86_64"  ]; then NODE_PLAT="darwin-x64"
    elif [ "$OS" = "Linux"  ] && [ "$ARCH" = "aarch64" ]; then NODE_PLAT="linux-arm64"
    elif [ "$OS" = "Linux"  ] && [ "$ARCH" = "x86_64"  ]; then NODE_PLAT="linux-x64"
    else die "Unsupported platform: $OS/$ARCH"; fi

    NODE_TAR="node-v${NODE_VERSION}-${NODE_PLAT}.tar.gz"
    NODE_URL="https://nodejs.org/dist/v${NODE_VERSION}/${NODE_TAR}"
    TMP_DIR="$(mktemp -d)"

    curl -fsSL "$NODE_URL" -o "$TMP_DIR/$NODE_TAR"
    mkdir -p "$TOOLS_NODE"
    tar -xzf "$TMP_DIR/$NODE_TAR" -C "$TOOLS_NODE" --strip-components=1
    rm -rf "$TMP_DIR"
    export PATH="$TOOLS_NODE/bin:$PATH"
    NPM="$TOOLS_NODE/bin/npm"
    NPX="$TOOLS_NODE/bin/npx"
    ok "Node.js $NODE_VERSION installed"
fi

# ============================================================
# 2. Python
# ============================================================
sep "Python"

PYTHON3="$(command -v python3 2>/dev/null || true)"
if [ -z "$PYTHON3" ]; then
    if [ "$OS" = "Darwin" ] && command -v brew >/dev/null 2>&1; then
        log "Installing Python via Homebrew..."
        brew install python@3.12
        PYTHON3="$(command -v python3)"
    else
        die "Python 3 not found. Install from https://python.org then re-run."
    fi
fi
ok "Python: $("$PYTHON3" --version)"

# ============================================================
# 3. Python venv + dependencies
# ============================================================
sep "Python venv and dependencies"

VENV="$PYTHON_PROJECT/venv"

if [ ! -d "$VENV" ]; then
    log "Creating virtual environment..."
    "$PYTHON3" -m venv "$VENV"
fi

PIP="$VENV/bin/pip"

log "Installing Python dependencies..."
"$PIP" install --quiet --upgrade pip
"$PIP" install --quiet -r "$PYTHON_PROJECT/requirements.txt"
"$PIP" install --quiet pytest-json-report
ok "Python dependencies installed"

log "Installing Playwright browsers..."
if "$VENV/bin/playwright" install chromium 2>/dev/null; then
    ok "Playwright chromium installed"
else
    warn "Playwright browser install failed -- run manually: cd sf-playwright-tests && source venv/bin/activate && playwright install chromium"
fi

# ============================================================
# 4. Java (JDK 17)
# ============================================================
sep "Java JDK 17"

JDK_DIR="$JAVA_PROJECT/jdk"

if [ -f "$JDK_DIR/bin/java" ]; then
    ok "JDK already at $JDK_DIR"
    JAVA_HOME="$JDK_DIR"
elif command -v java >/dev/null 2>&1; then
    JAVA_VER="$(java -version 2>&1 | head -1)"
    ok "Using system Java: $JAVA_VER"
    JAVA_HOME="$(java -XshowSettings:all -version 2>&1 | grep 'java.home' | awk '{print $3}' || true)"
    if [ -z "$JAVA_HOME" ]; then
        JAVA_HOME="$(dirname "$(dirname "$(command -v java)")")"
    fi
else
    log "Downloading JDK 17 (Temurin)..."

    JDK_VER_FULL="17.0.11_9"
    JDK_VER_TAG="17.0.11%2B9"

    if   [ "$OS" = "Darwin" ] && [ "$ARCH" = "arm64"   ]; then JDK_ARCH="aarch64"; JDK_OS="mac"
    elif [ "$OS" = "Darwin" ] && [ "$ARCH" = "x86_64"  ]; then JDK_ARCH="x64";     JDK_OS="mac"
    elif [ "$OS" = "Linux"  ] && [ "$ARCH" = "aarch64" ]; then JDK_ARCH="aarch64"; JDK_OS="linux"
    elif [ "$OS" = "Linux"  ] && [ "$ARCH" = "x86_64"  ]; then JDK_ARCH="x64";     JDK_OS="linux"
    else die "Unsupported platform for JDK: $OS/$ARCH"; fi

    JDK_FILE="OpenJDK17U-jdk_${JDK_ARCH}_${JDK_OS}_hotspot_${JDK_VER_FULL}.tar.gz"
    JDK_URL="https://github.com/adoptium/temurin17-binaries/releases/download/jdk-${JDK_VER_TAG}/${JDK_FILE}"
    TMP_DIR="$(mktemp -d)"

    log "Downloading from: $JDK_URL"
    curl -fsSL -L "$JDK_URL" -o "$TMP_DIR/jdk.tar.gz"
    mkdir -p "$JDK_DIR"
    tar -xzf "$TMP_DIR/jdk.tar.gz" -C "$JDK_DIR" --strip-components=1
    rm -rf "$TMP_DIR"

    # macOS wraps contents in Contents/Home
    if [ -d "$JDK_DIR/Contents/Home/bin" ]; then
        cp -r "$JDK_DIR/Contents/Home/." "$JDK_DIR/"
        rm -rf "$JDK_DIR/Contents"
    fi

    JAVA_HOME="$JDK_DIR"
    ok "JDK 17 installed at $JDK_DIR"
fi

export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"

# ============================================================
# 5. Maven
# ============================================================
sep "Maven"

MVN_DIR="$JAVA_PROJECT/apache-maven-3.9.9"
MVN="$MVN_DIR/bin/mvn"

if [ -f "$MVN" ]; then
    ok "Maven already present"
else
    log "Downloading Apache Maven 3.9.9..."
    MVN_URL="https://archive.apache.org/dist/maven/maven-3/3.9.9/binaries/apache-maven-3.9.9-bin.tar.gz"
    TMP_DIR="$(mktemp -d)"
    curl -fsSL "$MVN_URL" -o "$TMP_DIR/maven.tar.gz"
    tar -xzf "$TMP_DIR/maven.tar.gz" -C "$JAVA_PROJECT"
    rm -rf "$TMP_DIR"
    chmod +x "$MVN"
    ok "Maven 3.9.9 installed"
fi

log "Resolving Maven dependencies (first run may take a minute)..."
cd "$JAVA_PROJECT"
if JAVA_HOME="$JAVA_HOME" "$MVN" dependency:resolve -q 2>/dev/null; then
    ok "Maven dependencies resolved"
else
    warn "Maven dependency resolution had warnings -- tests may still work"
fi
cd "$ROOT"

# ============================================================
# 6. Test Dashboard (Next.js)
# ============================================================
sep "Test Dashboard"

cd "$DASHBOARD"

log "Installing Node.js dependencies..."
"$NPM" install --silent
ok "Node.js dependencies installed"

log "Generating Prisma client..."
"$NPX" prisma generate
ok "Prisma client generated"

log "Initialising SQLite database..."
"$NPX" prisma db push --skip-generate
ok "Database ready"

cd "$ROOT"

# ============================================================
# Done
# ============================================================
echo ""
echo "=================================================="
echo "  Installation complete!"
echo "=================================================="
echo ""
echo "  Start the dashboard:   ./start.sh"
echo "  Then open:             http://localhost:3333"
echo ""
