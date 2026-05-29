# CLAUDE.md — Project Context & Continuation Guide

> This file is for Claude AI. When a new session starts, read this file first to understand
> the full project state, then continue from "NEXT TASKS" section.

---

## Who Is The User

- **Name:** Ashish Kumar Jha
- **GitHub:** ashish5social
- **Email:** ashish@ideahelix.com
- **Goal:** Build a complete, self-contained test automation learning repo + modern web dashboard + LLM assistant

---

## Repo Structure

```
/Users/ashishkumarjha/learning/        ← root (also at https://github.com/ashish5social/learning)
├── CLAUDE.md                          ← THIS FILE
├── install.sh                         ← Mac/Linux self-contained installer
├── install.bat                        ← Windows installer
├── start.sh                           ← starts the web dashboard (Mac/Linux)
├── start.bat                          ← starts the web dashboard (Windows)
├── .gitignore                         ← excludes config.properties, venv, node_modules, jdk, etc.
│
├── sf-playwright-tests/               ← Python test framework (Playwright + Requests)
│   ├── api/sf_api_client.py           ← requests.Session Salesforce REST client
│   ├── pages/account_page.py          ← Playwright Page Object
│   ├── pages/login_page.py
│   ├── tests/
│   │   ├── conftest.py                ← shared fixtures (browser, sf_page)
│   │   ├── test_account_creation.py   ← 6 UI tests (Playwright)
│   │   └── api/
│   │       └── test_account_api.py    ← 6 API tests (requests)
│   ├── sf_auth.py                     ← SOAP + OAuth auth (get_access_token, get_frontdoor_url)
│   ├── config.py                      ← reads config.properties
│   ├── pytest.ini                     ← addopts: -s --html=report.html --self-contained-html
│   ├── requirements.txt               ← includes pytest-json-report (needed by dashboard)
│   ├── config.properties              ← GIT-IGNORED — Salesforce credentials
│   └── docs/                          ← 10 learning markdown files (00_overview → 10_cheat_sheet)
│
├── sf-selenium-tests/                 ← Java test framework (Selenium + RestAssured)
│   ├── src/main/java/
│   │   ├── pages/AccountPage.java     ← Selenium POM with SLOW_MO_MS pauses
│   │   └── utils/
│   │       ├── Config.java            ← reads config.properties (all values from file)
│   │       ├── SalesforceAuth.java    ← SOAP + OAuth, getAccessToken() + getFrontdoorUrl()
│   │       └── BaseTest.java          ← WebDriver setup/teardown
│   ├── src/test/java/
│   │   ├── tests/AccountCreationTest.java   ← 6 UI tests (Selenium + TestNG)
│   │   └── api/
│   │       ├── SalesforceApiClient.java     ← RestAssured wrapper
│   │       └── AccountApiTest.java          ← 6 API tests (RestAssured)
│   ├── src/test/resources/
│   │   ├── testng.xml                 ← includes both UI + API test groups
│   │   └── config.properties          ← GIT-IGNORED — Salesforce credentials
│   ├── pom.xml                        ← RestAssured 5.4.0, Jackson 2.15.3
│   └── apache-maven-3.9.9/            ← bundled Maven (already downloaded)
│
└── test-dashboard/                    ← Next.js 14 web dashboard (NEW — Phase 1 complete)
    ├── package.json
    ├── next.config.js
    ├── tsconfig.json
    ├── tailwind.config.ts
    ├── postcss.config.js
    ├── prisma/schema.prisma           ← SQLite: TestRun + TestResult models
    ├── data/
    │   ├── dashboard.db               ← SQLite database (git-ignored)
    │   └── runs/                      ← per-run artifacts (logs, json reports)
    └── src/
        ├── app/
        │   ├── globals.css            ← dark theme, JetBrains Mono, markdown styles
        │   ├── layout.tsx             ← root layout with Sidebar
        │   ├── page.tsx               ← Dashboard home (stats, recent runs, quick launch)
        │   ├── run/page.tsx           ← Test runner (framework/type selector, live SSE log)
        │   ├── runs/page.tsx          ← Run history table
        │   ├── runs/[id]/page.tsx     ← Run detail (results, logs, screenshots tabs)
        │   ├── docs/page.tsx          ← Markdown doc reader
        │   └── api/
        │       ├── runs/route.ts              ← GET all runs, POST start new run
        │       ├── runs/[id]/route.ts         ← GET single run details
        │       ├── stream/[id]/route.ts       ← SSE live log stream
        │       ├── tests/route.ts             ← List available tests (Python: pytest --collect, Java: parse src)
        │       ├── docs/route.ts              ← List/read .md files from entire learning folder
        │       └── artifacts/[id]/route.ts    ← Serve screenshots + log files
        ├── components/
        │   └── Sidebar.tsx            ← Left nav: Dashboard, Run Tests, History, Docs
        └── lib/
            ├── db.ts                  ← Prisma singleton
            ├── paths.ts               ← All paths: PYTHON_PROJECT, JAVA_PROJECT, getPytestBin(), getMvnBin()
            ├── runner.ts              ← Spawns pytest/mvn, streams output via EventEmitter, parses results
            └── utils.ts               ← cn(), formatDuration(), statusColor(), statusBg(), statusIcon()
```

---

## Technology Stack

### Python test framework
- **pytest** — test runner
- **Playwright (sync)** — browser automation
- **requests** — API testing
- **pytest-html** — HTML reports
- **pytest-json-report** — JSON results (consumed by dashboard)
- **Config:** `config.properties` (git-ignored) → `config.py` → all modules

### Java test framework
- **TestNG** — test runner
- **Selenium 4** — browser automation
- **RestAssured 5.4.0** — API testing
- **Maven 3.9.9** — build (bundled at `sf-selenium-tests/apache-maven-3.9.9/`)
- **JDK 17** — (system or downloaded to `sf-selenium-tests/jdk/` by installer)
- **Config:** `config.properties` (git-ignored) → `Config.java` → all classes

### Test Dashboard
- **Next.js 14** (App Router, TypeScript)
- **Tailwind CSS** — dark theme (#0d0d14 base)
- **Prisma + SQLite** — database at `test-dashboard/data/dashboard.db`
- **SSE (Server-Sent Events)** — real-time log streaming
- **ansi-to-html** — ANSI color codes → HTML in terminal output
- **react-markdown + rehype-highlight** — markdown rendering
- **lucide-react** — icons

---

## What Is Complete (As Of This Session)

### ✅ Python test framework — fully working
- 6 UI tests (Playwright): `test_create_basic_account`, `test_create_account_name_only`, `test_create_multiple_accounts`, `test_account_name_is_required`, + 2 more
- 6 API tests (requests): same coverage via REST API
- Auth: SOAP (primary) + OAuth CC (fallback)
- All tests pass. Runtime: UI ~30s, API ~8s
- stdout capture fixed: `pytest.ini` has `-s` in addopts
- Title flicker bug fixed (Salesforce "Lightning Experience | App" intermediate title)
- Radio button SLDS overlay fixed via `.evaluate("el => el.click()")`

### ✅ Java test framework — fully working
- 6 UI tests (Selenium + TestNG) in `AccountCreationTest.java`
- 6 API tests (RestAssured) in `AccountApiTest.java`
- `SLOW_MO_MS=600` pauses between actions (configurable in config.properties)
- All configs in config.properties (no hardcoded values)
- surefire `redirectTestOutputToFile=false` so System.out.println shows in terminal
- Account ID logged on create/delete in all API tests
- All 6 tests pass

### ✅ test-dashboard — Phase 1 complete, builds and runs
- Dashboard home with pass/fail stats and recent runs
- Run Tests page: choose Python/Java, API/UI/All, optional filter, live terminal streaming
- Run History: full table with status badges
- Run Detail: per-test results with expandable errors, log stream tab, screenshots tab
- Docs reader: all .md files in the learning repo tree, searchable, syntax highlighted
- SQLite stores all run history permanently
- SSE streams live stdout/stderr from pytest/mvn subprocess
- Parses pytest JSON report + surefire XML for structured results

### ✅ Documentation (in sf-playwright-tests/docs/)
10 comprehensive markdown files:
- 00_framework_overview.md
- 01_python_for_automation.md
- 02_pytest_deep_dive.md
- 03_playwright_ui_testing.md
- 04_api_testing_with_requests.md
- 05_page_object_model.md
- 06_test_data_management.md
- 07_reporting_and_ci.md
- 08_advanced_patterns.md
- 09_exercises.md
- 10_cheat_sheet.md

### ✅ Self-contained installer
- `install.sh` (Mac/Linux): downloads Node 20, uses system Python, creates venv, installs playwright browsers, downloads JDK 17 (Temurin) if needed, downloads Maven 3.9.9 if needed, sets up dashboard
- `install.bat` (Windows): same for Windows
- `start.sh` / `start.bat`: starts the dashboard on port 3333
- `learning/.gitignore`: excludes config.properties, venv, node_modules, jdk, .tools/, data/

---

## How To Start The Dashboard

```bash
cd /Users/ashishkumarjha/learning
./start.sh
# Open http://localhost:3333
```

If starting fresh after clone:
```bash
./install.sh   # one-time setup
./start.sh
```

---

## Salesforce Org Details

- **Base URL:** `https://ideahelix2.my.salesforce.com`
- **Username:** `release-h5hd@force.com`
- **API version:** v59.0
- **config.properties** location: both projects have their own (git-ignored)

---

## NEXT TASKS (In Priority Order)

### Phase 2 — Rich Reporting (do this next)
The dashboard already shows basic results. These features are missing:

1. **Video recording integration**
   - Playwright supports `--video=on` flag and saves `.webm` files to `test-results/` dir
   - Need to: (a) add `--video=on` to pytest run command in `runner.ts`, (b) copy video to `data/runs/{id}/`, (c) add video player to run detail page (`<video>` tag)
   - File: `src/lib/runner.ts` → `buildCommand()` for python, add `--video=on`
   - File: `src/app/runs/[id]/page.tsx` → add "Video" tab

2. **API Request/Response Log Viewer**
   - Currently API tests just print to stdout
   - Need a pytest plugin/fixture that captures HTTP request+response and writes structured JSON
   - Create: `sf-playwright-tests/tests/api_logger.py` — a requests hook that logs to JSON
   - Wire into `sf_api_client.py` — add a response hook to the session
   - Display: formatted JSON cards in the run detail page (collapsible, colored by status)

3. **Screenshot comparison / gallery improvements**
   - Currently screenshots path is hardcoded to `sf-playwright-tests/screenshots/`
   - Need to COPY screenshots to `data/runs/{id}/screenshots/` at end of run
   - Then serve from there (not the project dir)
   - Add screenshot API route: `GET /api/artifacts/{id}?type=screenshot&name=xxx`

4. **Pass/Fail trend chart on dashboard**
   - recharts is already installed
   - Add a `LineChart` or `BarChart` on the dashboard home page showing last 20 runs
   - Data: from Prisma query grouped by date

### Phase 3 — learnLLM/ folder
Create `/Users/ashishkumarjha/learning/learnLLM/` with:

1. **Ollama + DeepSeek setup**
   - Model: `deepseek-r1:1.5b` (fits in <4GB RAM) or `deepseek-r1:7b` (needs ~8GB)
   - Actually better: `deepseek-r1:1.5b` for low RAM
   - Installer: `install.sh` already has a hook point — add Ollama check + model pull

2. **RAG on the learning folder**
   - Vector store: ChromaDB (pure Python, no server needed)
   - Embeddings: `nomic-embed-text` via Ollama (free, local)
   - Indexer: `learnLLM/indexer.py` — walks learning folder, chunks .md + .py + .java files, stores embeddings
   - Query: `learnLLM/rag.py` — retrieves relevant chunks, passes to DeepSeek

3. **Chat web UI**
   - New page in the dashboard: `/chat`
   - Add to sidebar navigation
   - Simple chat interface: user types question, RAG retrieves context, DeepSeek answers
   - The RAG can answer: "how many API tests in Python?", "show me the account page locator"
   - Backend: `POST /api/chat` → Python subprocess calls `learnLLM/rag.py`

4. **Sample queries to support:**
   - "How many API tests are written in the Python framework?"
   - "What is the Page Object for Account creation?"
   - "Explain the title flicker fix"
   - "What does the sf_auth.py do?"

### Phase 4 — MCP Server
Create `/Users/ashishkumarjha/learning/learnLLM/mcp_server.py`:

1. **What it is:** An MCP (Model Context Protocol) server that Claude can connect to
2. **Tools to expose:**
   - `query_docs(question)` — RAG query against the learning folder
   - `list_tests(framework, type)` — list available tests
   - `get_run_history()` — query dashboard SQLite for recent results
   - `run_tests(framework, type, filter)` — trigger a test run
3. **How Claude connects:** User adds MCP server config to Claude Desktop
4. **Implementation:** Use the `mcp` Python package (anthropic's SDK)

---

## Key Design Decisions (Don't Change These)

1. **Zero external dependencies** — everything is downloaded by install.sh. No Docker, no Homebrew required for the core path.
2. **SQLite only** — no Postgres, no MongoDB. File-based DB lives in `test-dashboard/data/dashboard.db`.
3. **Git-ignored credentials** — `config.properties` is ALWAYS git-ignored. Never commit it.
4. **Bundled Maven** — at `sf-selenium-tests/apache-maven-3.9.9/bin/mvn`
5. **Python venv** — always at `sf-playwright-tests/venv/`
6. **Dashboard port** — 3333 (not 3000 to avoid conflict with other dev servers)
7. **SSE for streaming** — not WebSocket, SSE is simpler for one-way server→client streaming

---

## Known Issues / TODOs

- `install.sh` JDK download URL needs testing on Linux — the filename pattern for arm64 may vary
- The `ansi-to-html` types package was removed from package.json (doesn't exist on npm). The library itself works fine without types.
- Screenshots are currently served from the live `sf-playwright-tests/screenshots/` dir, not copied per-run. Phase 2 should fix this.
- Maven `dependency:resolve` in install.sh may print warnings — that's OK, tests still run.
- The dashboard `/run` page uses `useSearchParams()` wrapped in Suspense (required by Next.js 14 App Router).

---

## How To Run Tests Manually (Without Dashboard)

### Python API tests
```bash
cd /Users/ashishkumarjha/learning/sf-playwright-tests
source venv/bin/activate
pytest tests/api/ -v
pytest tests/api/test_account_api.py::test_create_account_via_api -v
```

### Python UI tests
```bash
pytest tests/test_account_creation.py -v
```

### Java API tests
```bash
cd /Users/ashishkumarjha/learning/sf-selenium-tests
./apache-maven-3.9.9/bin/mvn test -Dtest=AccountApiTest
```

### Java UI tests
```bash
./apache-maven-3.9.9/bin/mvn test -Dtest=AccountCreationTest
```

### All tests via dashboard
```bash
cd /Users/ashishkumarjha/learning
./start.sh
# Go to http://localhost:3333/run → choose framework + type → click Run
```

---

## Git Status

- Repo: `https://github.com/ashish5social/learning` (PRIVATE)
- The repo was pushed successfully via PAT token
- PAT was embedded in remote URL format: `https://ashish5social:TOKEN@github.com/...`
- After session: run `git add . && git commit -m "..." && git push` to sync changes

---

## Files That Must NEVER Be Committed

- `sf-playwright-tests/config.properties`
- `sf-selenium-tests/src/test/resources/config.properties`
- `test-dashboard/data/dashboard.db`
- `test-dashboard/data/runs/`
- `.tools/` (downloaded node binaries)
- `sf-playwright-tests/venv/`
- `sf-selenium-tests/jdk/`

All of these are in `.gitignore`. Double-check before any `git push`.
