#!/usr/bin/env bash
# ╔══════════════════════════════════════════════════════════════╗
# ║          Learning Repo — Self-Contained Installer            ║
# ║  Supports: macOS (arm64/x86_64) and Linux (x86_64/arm64)    ║
# ╚══════════════════════════════════════════════════════════════╝
set -euo pipefail
IFS=$'\n\t'

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TOOLS_DIR="$ROOT/.tools"
PYTHON_PROJECT="$ROOT/sf-playwright-tests"
JAVA_PROJECT="$ROOT/sf-selenium-tests"
DASHBOARD="$ROOT/test-dashboard"

OS="$(uname -s)"    # Darwin | Linux
ARCH="$(uname -m)"  # arm64 | x86_64

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; CYAN='\033[0;36m'; NC='\033[0m'
info()    { echo -e "${CYAN}[install]${NC} $*"; }
success() { echo -e "${GREEN}[✓]${NC} $*"; }
warn()    { echo -e "${YELLOW}[!]${NC} $*"; }
error()   { echo -e "${RED}[✗]${NC} $*"; exit 1; }
section() { echo -e "\n${CYAN}══ $* ══${NC}"; }

mkdir -p "$TOOLS_DIR"

# ── 1. Node.js ────────────────────────────────────────────────────────────────
section "Node.js"

NODE_VERSION="20.14.0"
NODE_DIR="$TOOLS_DIR/node"

if [ -f "$NODE_DIR/bin/node" ]; then
  CURRENT_NODE="$("$NODE_DIR/bin/node" --version 2>/dev/null || echo v0)"
  success "Node.js already installed: $CURRENT_NODE"
else
  info "Downloading Node.js $NODE_VERSION…"

  if   [ "$OS" = "Darwin" ] && [ "$ARCH" = "arm64"  ]; then NODE_PLATFORM="darwin-arm64"
  elif [ "$OS" = "Darwin" ] && [ "$ARCH" = "x86_64" ]; then NODE_PLATFORM="darwin-x64"
  elif [ "$OS" = "Linux"  ] && [ "$ARCH" = "aarch64" ]; then NODE_PLATFORM="linux-arm64"
  elif [ "$OS" = "Linux"  ] && [ "$ARCH" = "x86_64"  ]; then NODE_PLATFORM="linux-x64"
  else error "Unsupported platform: $OS/$ARCH"; fi

  NODE_TAR="node-v${NODE_VERSION}-${NODE_PLATFORM}.tar.gz"
  NODE_URL="https://nodejs.org/dist/v${NODE_VERSION}/${NODE_TAR}"
  TMP="$(mktemp -d)"

  curl -fsSL "$NODE_URL" -o "$TMP/$NODE_TAR"
  mkdir -p "$NODE_DIR"
  tar -xzf "$TMP/$NODE_TAR" -C "$NODE_DIR" --strip-components=1
  rm -rf "$TMP"
  success "Node.js $NODE_VERSION installed at $NODE_DIR"
fi

export PATH="$NODE_DIR/bin:$PATH"
NPM="$NODE_DIR/bin/npm"
NPX="$NODE_DIR/bin/npx"

# ── 2. Python ────────────────────────────────────────────────────────────────
section "Python"

PYTHON3="$(command -v python3 2>/dev/null || true)"
if [ -z "$PYTHON3" ]; then
  if [ "$OS" = "Darwin" ] && command -v brew &>/dev/null; then
    info "Installing Python via Homebrew…"
    brew install python@3.12
    PYTHON3="$(command -v python3)"
  else
    error "Python 3 not found. Install it from https://www.python.org/downloads/ then re-run."
  fi
else
  success "Python: $(python3 --version)"
fi

# ── 3. Python venv + deps ────────────────────────────────────────────────────
section "Python venv & dependencies"

VENV="$PYTHON_PROJECT/venv"
if [ ! -d "$VENV" ]; then
  info "Creating virtual environment…"
  "$PYTHON3" -m venv "$VENV"
fi

PIP="$VENV/bin/pip"
PYTEST_BIN="$VENV/bin/pytest"

info "Installing Python dependencies…"
"$PIP" install --quiet --upgrade pip
"$PIP" install --quiet -r "$PYTHON_PROJECT/requirements.txt"
success "Python dependencies installed"

# pytest-json-report is required for the dashboard to parse results
"$PIP" install --quiet pytest-json-report
success "pytest-json-report installed"

info "Installing Playwright browsers…"
"$VENV/bin/playwright" install chromium 2>/dev/null || warn "Playwright browser install may need to be run manually: playwright install chromium"
success "Playwright ready"

# ── 4. Java (JDK 17) ────────────────────────────────────────────────────────
section "Java JDK 17"

JDK_DIR="$JAVA_PROJECT/jdk"

if [ -f "$JDK_DIR/bin/java" ]; then
  success "JDK already installed: $("$JDK_DIR/bin/java" -version 2>&1 | head -1)"
elif command -v java &>/dev/null && java -version 2>&1 | grep -q '17\|21\|11'; then
  success "System Java: $(java -version 2>&1 | head -1)"
  # Create a symlink so runner.ts can find it
  mkdir -p "$JDK_DIR/bin"
  ln -sf "$(command -v java)" "$JDK_DIR/bin/java" 2>/dev/null || true
else
  info "Downloading JDK 17 (Temurin)…"

  JDK_VERSION="17.0.11+9"
  JDK_VERSION_SHORT="17.0.11_9"

  if   [ "$OS" = "Darwin" ] && [ "$ARCH" = "arm64"  ]; then JDK_PLATFORM="mac/aarch64"; JDK_EXT="tar.gz"; STRIP=1
  elif [ "$OS" = "Darwin" ] && [ "$ARCH" = "x86_64" ]; then JDK_PLATFORM="mac/x64";     JDK_EXT="tar.gz"; STRIP=1
  elif [ "$OS" = "Linux"  ] && [ "$ARCH" = "aarch64" ]; then JDK_PLATFORM="linux/aarch64"; JDK_EXT="tar.gz"; STRIP=1
  elif [ "$OS" = "Linux"  ] && [ "$ARCH" = "x86_64"  ]; then JDK_PLATFORM="linux/x64";  JDK_EXT="tar.gz"; STRIP=1
  else error "Unsupported platform for JDK: $OS/$ARCH"; fi

  JDK_FILE="OpenJDK17U-jdk_${ARCH/x86_64/x64}_${OS/Darwin/mac}_hotspot_${JDK_VERSION_SHORT}.${JDK_EXT}"
  JDK_URL="https://github.com/adoptium/temurin17-binaries/releases/download/jdk-${JDK_VERSION/+/%2B}/${JDK_FILE}"
  TMP="$(mktemp -d)"

  curl -fsSL "$JDK_URL" -o "$TMP/jdk.$JDK_EXT"
  mkdir -p "$JDK_DIR"
  tar -xzf "$TMP/jdk.$JDK_EXT" -C "$JDK_DIR" --strip-components=1
  rm -rf "$TMP"

  # macOS wraps JDK contents inside Contents/Home
  if [ -d "$JDK_DIR/Contents/Home/bin" ]; then
    mv "$JDK_DIR/Contents/Home/"* "$JDK_DIR/" 2>/dev/null || true
    rm -rf "$JDK_DIR/Contents"
  fi

  success "JDK 17 installed at $JDK_DIR"
fi

export JAVA_HOME="$JDK_DIR"
export PATH="$JAVA_HOME/bin:$PATH"

# ── 5. Maven ─────────────────────────────────────────────────────────────────
section "Maven"

MVN_DIR="$JAVA_PROJECT/apache-maven-3.9.9"
MVN="$MVN_DIR/bin/mvn"

if [ -f "$MVN" ]; then
  success "Maven already present at $MVN"
else
  info "Downloading Apache Maven 3.9.9…"
  MVN_URL="https://archive.apache.org/dist/maven/maven-3/3.9.9/binaries/apache-maven-3.9.9-bin.tar.gz"
  TMP="$(mktemp -d)"
  curl -fsSL "$MVN_URL" -o "$TMP/maven.tar.gz"
  tar -xzf "$TMP/maven.tar.gz" -C "$JAVA_PROJECT"
  rm -rf "$TMP"
  chmod +x "$MVN"
  success "Maven 3.9.9 installed"
fi

# Pre-download Maven dependencies
info "Resolving Maven dependencies (this may take a minute on first run)…"
cd "$JAVA_PROJECT"
JAVA_HOME="$JDK_DIR" "$MVN" dependency:resolve -q 2>/dev/null && success "Maven dependencies resolved" || warn "Maven dependency resolution had warnings (may be OK)"
cd "$ROOT"

# ── 6. Dashboard (Next.js) ───────────────────────────────────────────────────
section "Test Dashboard (Next.js)"

cd "$DASHBOARD"

info "Installing Node.js dependencies…"
"$NPM" install --silent
success "Node.js dependencies installed"

info "Generating Prisma client…"
"$NPX" prisma generate
success "Prisma client generated"

info "Initialising database…"
"$NPX" prisma db push --skip-generate
success "Database initialised (data/dashboard.db)"

cd "$ROOT"

# ── Done ─────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║          ✅  Installation complete!              ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "  Start the dashboard:   ${CYAN}./start.sh${NC}"
echo -e "  Then open:             ${CYAN}http://localhost:3333${NC}"
echo ""
