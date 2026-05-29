# Reporting, CI/CD, and Running at Scale

A test suite that only runs on one developer's laptop is not a safety net — it is a toy. This document covers making your tests run in CI/CD, generate useful reports, and scale to a full suite.

---

## 1. Reports Already Built In

Your `pytest.ini`:
```ini
addopts = -s --html=report.html --self-contained-html
```

This generates `report.html` in the project root after every run. Open it with:
```bash
open report.html         # macOS
start report.html        # Windows
xdg-open report.html     # Linux
```

The report includes:
- Test results (PASSED / FAILED / SKIPPED / ERROR)
- Duration of each test
- Failure details (assertion message, traceback)
- Environment info (Python version, platform)

---

## 2. Adding Screenshots to the HTML Report

When a UI test fails, a screenshot makes debugging 10× easier.

```python
# tests/conftest.py

import pytest
from pathlib import Path

@pytest.hookimpl(tryfirst=True, hookwrapper=True)
def pytest_runtest_makereport(item, call):
    """Hook: captures a screenshot on UI test failure."""
    outcome = yield
    report  = outcome.get_result()

    if report.when == "call" and report.failed:
        # Only for tests that have a `page` fixture (UI tests)
        page = item.funcargs.get("sf_page") or item.funcargs.get("page")
        if page:
            screenshots_dir = Path("screenshots")
            screenshots_dir.mkdir(exist_ok=True)
            safe_name = item.nodeid.replace("/", "_").replace("::", "_").replace(" ", "_")
            screenshot_path = screenshots_dir / f"{safe_name}.png"
            try:
                page.screenshot(path=str(screenshot_path), full_page=True)
                # Attach to HTML report
                if hasattr(report, "extra"):
                    from pytest_html import extras
                    report.extra = [extras.image(str(screenshot_path))]
            except Exception as e:
                print(f"Screenshot failed: {e}")
```

---

## 3. Allure Reports (Professional-Grade)

Allure is an advanced reporting framework with a beautiful web UI, step-by-step test traces, and history tracking.

### 3.1 Install

```bash
pip install allure-pytest

# Install Allure CLI (macOS)
brew install allure
```

### 3.2 Annotate tests

```python
import allure

@allure.epic("CRM")
@allure.feature("Account Management")
@allure.story("Create Account")
@allure.severity(allure.severity_level.CRITICAL)
def test_create_account_via_api(api, business_record_type_id):
    with allure.step("Build account payload"):
        payload = {"Name": f"API Test {ts()}", "RecordTypeId": business_record_type_id}

    with allure.step("Send POST /sobjects/Account"):
        r = api.create_account(payload)

    with allure.step("Assert 201 Created"):
        assert r.status_code == 201, f"Expected 201, got {r.status_code}:\n{r.text}"
        account_id = r.json()["id"]
        allure.attach(str(r.json()), name="Response", attachment_type=allure.attachment_type.JSON)

    try:
        with allure.step("Verify account fields"):
            r = api.get_account(account_id)
            assert r.json()["Name"] == payload["Name"]
    finally:
        with allure.step("Delete account (cleanup)"):
            api.delete_account(account_id)
```

### 3.3 Run and view

```bash
# Run with Allure output
pytest --alluredir=allure-results

# Generate and serve the report
allure serve allure-results
```

The Allure dashboard shows:
- Pass/fail counts and trend over time
- Test duration breakdown
- Failures grouped by feature
- Attached screenshots, response bodies, logs

---

## 4. Logging — Better Than Print

`print()` is fine for development. For production test suites, use the `logging` module:

```python
# conftest.py or any module

import logging

# Set up once
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s — %(message)s",
)
logger = logging.getLogger(__name__)

# Usage in tests or fixtures
def test_create_account(api):
    logger.info("Creating account for test")
    r = api.create_account({"Name": f"Test {ts()}"})
    assert r.status_code == 201
    account_id = r.json()["id"]
    logger.info(f"Created account id={account_id}")
    ...
```

Configure in `pytest.ini`:
```ini
[pytest]
log_cli = true
log_cli_level = INFO
log_cli_format = %(asctime)s %(levelname)s %(name)s — %(message)s
log_cli_date_format = %H:%M:%S
```

With `log_cli = true`, logs appear in the terminal during the run (even without `-s`). They are also captured in the HTML report.

---

## 5. Running a Subset of Tests

```bash
# By file
pytest tests/api/test_account_api.py

# By function
pytest tests/api/test_account_api.py::test_create_account_via_api

# By mark
pytest -m smoke
pytest -m "api and not slow"
pytest -m "not ui"

# By keyword in test name
pytest -k "create"         # all tests with "create" in name
pytest -k "create and api" # with both words
pytest -k "not required"   # exclude "required"

# First N failures then stop
pytest --maxfail=3

# Run last-failed tests only
pytest --lf             # last-failed
pytest --ff             # failed first, then the rest
```

---

## 6. Parallel Test Execution

```bash
pip install pytest-xdist

pytest -n 4          # 4 workers
pytest -n auto       # one worker per CPU core
```

**Important constraints for parallel runs:**
- Tests must NOT share state (no global variables, shared records)
- API tests are naturally independent → perfect for parallel
- UI tests need independent browser instances (fixture `scope="function"`)
- Each worker gets its own copy of fixtures (they are NOT shared)

**Parallel + marks:**
```bash
pytest -n 4 -m api          # run API tests in parallel
pytest -n 1 -m ui           # UI tests: parallel can cause issues (one at a time)
```

---

## 7. GitHub Actions — CI/CD Example

Create `.github/workflows/tests.yml`:

```yaml
name: Salesforce Tests

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]
  schedule:
    - cron: "0 2 * * *"   # Run nightly at 2am UTC

jobs:
  api-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: "3.12"

      - name: Install dependencies
        run: pip install -r requirements.txt

      - name: Install Playwright browsers
        run: playwright install chromium

      - name: Create config.properties
        run: |
          cat > config.properties << EOF
          sf.base.url=${{ secrets.SF_BASE_URL }}
          sf.username=${{ secrets.SF_USERNAME }}
          sf.password=${{ secrets.SF_PASSWORD }}
          sf.client.id=${{ secrets.SF_CLIENT_ID }}
          sf.client.secret=${{ secrets.SF_CLIENT_SECRET }}
          EOF

      - name: Run API tests
        run: pytest tests/api/ -v -m api --html=api-report.html --self-contained-html

      - name: Upload report
        uses: actions/upload-artifact@v4
        if: always()    # upload even if tests fail
        with:
          name: api-test-report
          path: api-report.html

  ui-tests:
    runs-on: ubuntu-latest
    steps:
      # ... same setup ...

      - name: Run UI tests (headless)
        run: pytest tests/test_account_creation.py -v --html=ui-report.html --self-contained-html
        env:
          SF_HEADLESS: "true"

      - name: Upload screenshots on failure
        uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: failure-screenshots
          path: screenshots/
```

**GitHub Secrets** (never put credentials in the YAML file):
```
Settings → Secrets and variables → Actions → New repository secret
SF_BASE_URL     = https://ideahelix2.my.salesforce.com
SF_USERNAME     = release-h5hd@force.com
SF_PASSWORD     = Test@123
SF_CLIENT_ID    = 3MVG9G...
SF_CLIENT_SECRET = 8CCEFACD...
```

---

## 8. Environment-Based Configuration

Support multiple environments (dev, uat, prod) from the command line:

```python
# config.py — updated to support multiple environments

import os
import configparser

_env    = os.environ.get("SF_ENV", "default")
_props  = configparser.ConfigParser()
_props.read(f"config.{_env}.properties")   # config.default.properties, config.uat.properties

BASE_URL      = _props["salesforce"]["base_url"]
USERNAME      = _props["salesforce"]["username"]
PASSWORD      = _props["salesforce"]["password"]
```

```
# config.default.properties  → dev sandbox
# config.uat.properties      → UAT sandbox
# config.prod.properties     → production (in .gitignore)
```

Run against UAT:
```bash
SF_ENV=uat pytest tests/api/
```

---

## 9. Retrying Flaky Tests

Salesforce can be slow sometimes, causing timing-related failures. Retry on failure:

```bash
pip install pytest-rerunfailures
```

```ini
# pytest.ini
addopts = -s --html=report.html --self-contained-html --reruns 2 --reruns-delay 5
```

Or per test:
```python
@pytest.mark.flaky(reruns=3, reruns_delay=2)
def test_account_heading(sf_page):
    ...
```

---

## 10. Test Duration and Slow Test Detection

```bash
# Show slowest 10 tests
pytest --durations=10

# Fail if any test takes > 60 seconds
pip install pytest-timeout
```

```ini
# pytest.ini
addopts = --timeout=60
```

Or per test:
```python
@pytest.mark.timeout(120)   # this specific test gets 120s
def test_long_running(api):
    ...
```

---

## 11. Coverage (Optional — for Python code coverage)

```bash
pip install pytest-cov

pytest --cov=api --cov=pages --cov-report=html:coverage-report
```

This measures which lines in `api/` and `pages/` are exercised by your tests. Open `coverage-report/index.html` to see a line-by-line view.

For test automation frameworks, coverage is less critical than for application code — but it can reveal dead code in your helper functions.

---

## 12. Useful Commands Summary

```bash
# Run all tests with report
pytest

# Run only API tests, verbose
pytest tests/api/ -v

# Run one test
pytest tests/api/test_account_api.py::test_create_account_via_api -v

# Run by mark
pytest -m smoke -v

# Run with keyword
pytest -k "create" -v

# Stop on first failure
pytest -x

# Show slow tests
pytest --durations=10

# Parallel (4 workers)
pytest -n 4

# Dry run (collect but don't run)
pytest --collect-only

# Generate Allure results
pytest --alluredir=allure-results

# Serve Allure report
allure serve allure-results

# Last-failed only
pytest --lf
```

---

## 13. What "Good" CI Looks Like

```
On every pull request:
  └── Run smoke tests (API) — 2 minutes → block merge if fails

On every merge to main:
  └── Run full API suite — 5 minutes
  └── Run smoke UI tests — 10 minutes

Nightly:
  └── Run full UI + API regression — 45 minutes
  └── Publish Allure report to GitHub Pages
  └── Slack/email notification on failure
```

This is the model for a mature test automation programme:
- Fast feedback loop for developers (smoke on PR)
- Full coverage nightly (regression)
- Visible reporting (Allure, HTML)
- Failure notifications that reach the right people
