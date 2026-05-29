# pytest — Deep Dive

pytest is the engine that discovers, runs, and reports your tests. Understanding it deeply lets you write less boilerplate, share setup code cleanly, and scale to hundreds of tests without chaos.

---

## 1. How pytest Discovers Tests

pytest walks the directory tree and collects:
- Files matching `test_*.py` or `*_test.py`
- Functions starting with `test_`
- Methods starting with `test_` inside classes starting with `Test`

```
tests/
├── conftest.py               ← fixtures visible to ALL tests in this folder and below
├── test_account_creation.py  ← collected: functions named test_*
└── api/
    ├── conftest.py           ← fixtures visible only to tests/api/**
    └── test_account_api.py   ← collected
```

Run from the project root:
```bash
pytest                        # run everything in testpaths from pytest.ini
pytest tests/                 # explicit folder
pytest tests/api/             # sub-folder only
pytest tests/api/test_account_api.py                    # one file
pytest tests/api/test_account_api.py::test_create_...  # one function
pytest tests/api/test_account_api.py::test_create_multiple...[API Acme] # one parametrize row
```

---

## 2. pytest.ini — Controlling pytest Behaviour

```ini
[pytest]
addopts = -s --html=report.html --self-contained-html
testpaths = tests
```

| Key | Meaning |
|-----|---------|
| `addopts` | Flags added automatically to every run |
| `-s` | Do not capture stdout (print() shows in terminal) |
| `-v` | Verbose: show each test name |
| `--html=report.html` | Generate an HTML report |
| `--self-contained-html` | Embed CSS/JS in the HTML (one file, easy to share) |
| `testpaths` | Where to look for tests |

Other useful `addopts` you might add later:
```ini
addopts = -s -v --tb=short --html=report.html --self-contained-html
```

| Flag | Effect |
|------|--------|
| `--tb=short` | Short traceback (less noise in failures) |
| `--tb=long` | Full traceback |
| `--tb=no` | No traceback (just pass/fail counts) |
| `-x` | Stop after first failure |
| `--maxfail=3` | Stop after 3 failures |
| `-q` | Quiet (minimal output) |

---

## 3. Fixtures — The Core of pytest

A **fixture** is a function that provides a value (or setup/teardown) to tests. Tests declare their dependencies by parameter name — pytest injects them automatically.

### 3.1 Basic fixture

```python
# conftest.py or test file

import pytest
from api.sf_api_client import SalesforceApiClient

@pytest.fixture
def api():
    return SalesforceApiClient()   # called fresh for every test that needs it

def test_something(api):           # pytest injects the SalesforceApiClient
    r = api.get_account("001xyz")
    assert r.status_code == 200
```

### 3.2 Fixture scope — how often it is created

```python
@pytest.fixture(scope="function")  # default — new instance per test
@pytest.fixture(scope="class")     # once per test class
@pytest.fixture(scope="module")    # once per file (test_account_api.py)
@pytest.fixture(scope="session")   # once per entire pytest run
```

**Use scope="module" for expensive setup** (auth, DB connections):
```python
@pytest.fixture(scope="module")
def api():
    """One SalesforceApiClient per test module — authenticates once."""
    return SalesforceApiClient()
```

**Rule of thumb:**
- API client → `scope="module"` or `scope="session"` (auth is slow)
- Database connection → `scope="session"`
- A single test's created record → `scope="function"` (teardown deletes it)

### 3.3 Fixtures with teardown (yield)

Replace `return` with `yield` to add teardown code:

```python
@pytest.fixture
def new_account(api, business_record_type_id):
    """Creates an account before the test, deletes it after."""
    r = api.create_account({
        "Name": f"Fixture Account {ts()}",
        "RecordTypeId": business_record_type_id
    })
    account_id = r.json()["id"]
    yield account_id           # ← test receives the ID here
    # --- TEARDOWN (always runs) ---
    api.delete_account(account_id)

def test_update_account(api, new_account):
    # new_account is already created; will be deleted after this test
    account_id = new_account
    r = api.update_account(account_id, {"Phone": "9999999999"})
    assert r.status_code == 200
```

This is the **correct pattern for test isolation**: every test gets a clean, freshly-created record and the fixture guarantees cleanup even if the test fails.

### 3.4 Fixtures can depend on other fixtures

```python
@pytest.fixture(scope="module")
def api():
    return SalesforceApiClient()

@pytest.fixture(scope="module")
def business_record_type_id(api):    # ← uses api fixture
    r = api.query("SELECT Id FROM RecordType WHERE Name = 'Business' LIMIT 1")
    return r.json()["records"][0]["Id"]

@pytest.fixture
def new_account(api, business_record_type_id):   # ← uses both
    ...
```

pytest resolves the dependency graph automatically — you never call fixtures yourself.

### 3.5 conftest.py — sharing fixtures across files

Fixtures defined in `conftest.py` are automatically available to all tests in the same directory **and all subdirectories**. No imports needed.

```
tests/
├── conftest.py          ← fixtures here are available in ALL test files
│   # defines: browser, sf_page, authenticated_page
└── api/
    ├── conftest.py      ← fixtures here only available to tests/api/**
    └── test_account_api.py
```

**Best practice:** Put fixtures in `conftest.py` at the right level:
- Playwright browser/page setup → `tests/conftest.py` (UI tests need it)
- API client → `tests/api/conftest.py` (only API tests need it)
- Salesforce auth → `tests/conftest.py` (both need it)

### 3.6 Parametrising fixtures (advanced)

```python
@pytest.fixture(params=["chrome", "firefox"])
def browser_type(playwright, request):
    browser = getattr(playwright, request.param).launch()
    yield browser
    browser.close()

# Every test using browser_type runs TWICE — once per browser
def test_login(browser_type):
    ...
```

---

## 4. `@pytest.mark.parametrize` — Data-Driven Tests

```python
@pytest.mark.parametrize("base_name,phone,website", [
    ("Acme Corporation",  "1111111111", "https://acme.com"),
    ("Globex Industries", "2222222222", "https://globex.com"),
    ("Initech Solutions", "3333333333", "https://initech.com"),
])
def test_create_multiple_accounts(api, base_name, phone, website):
    name = f"{base_name} {ts()}"
    r = api.create_account({"Name": name, "Phone": phone, "Website": website})
    assert r.status_code == 201
```

This runs the test **3 times** with different data. In the output:
```
test_create_multiple_accounts[Acme Corporation-1111111111-https://acme.com] PASSED
test_create_multiple_accounts[Globex Industries-...] PASSED
test_create_multiple_accounts[Initech Solutions-...] PASSED
```

**Stacking parametrize** — generates the Cartesian product:
```python
@pytest.mark.parametrize("phone",   ["1111111111", "2222222222"])
@pytest.mark.parametrize("browser", ["chrome", "firefox"])
def test_create(browser, phone):
    ...
# Runs 4 times: chrome×phone1, chrome×phone2, firefox×phone1, firefox×phone2
```

---

## 5. Marks — Tagging and Categorising Tests

```python
# Declare custom marks in pytest.ini to avoid warnings
[pytest]
markers =
    smoke: Quick sanity checks — run on every commit
    regression: Full regression suite — run nightly
    api: API-only tests
    ui: Browser-based tests
    slow: Tests that take > 30 seconds
```

Apply marks to tests:
```python
@pytest.mark.smoke
@pytest.mark.api
def test_create_account_via_api(api, business_record_type_id):
    ...

@pytest.mark.regression
@pytest.mark.ui
def test_create_basic_account(sf_page):
    ...
```

Run by mark:
```bash
pytest -m smoke                    # only smoke tests
pytest -m "api and not slow"       # api tests that are not slow
pytest -m "smoke or regression"    # either tag
pytest -m "not ui"                 # skip all UI tests
```

**Built-in marks:**
```python
@pytest.mark.skip(reason="Bug SF-1234 — radio button broken")
@pytest.mark.skipif(sys.platform == "win32", reason="Windows not supported")
@pytest.mark.xfail(reason="Known flaky — SF-5678")    # expected to fail
@pytest.mark.timeout(60)                               # fail if > 60s (needs pytest-timeout)
```

---

## 6. `request` — The Special Meta-Fixture

Every fixture can accept `request` as a parameter to access context:

```python
@pytest.fixture
def api(request):
    client = SalesforceApiClient()
    # request.node.name → name of the test currently running
    print(f"\nSetting up for: {request.node.name}")
    # request.param → value passed via params=[...]
    # request.config → access to pytest config/ini settings
    return client
```

Useful in `addfinalizer` pattern (alternative to yield):
```python
@pytest.fixture
def new_account(api, request):
    r = api.create_account({"Name": "Test"})
    account_id = r.json()["id"]
    request.addfinalizer(lambda: api.delete_account(account_id))
    return account_id
```

---

## 7. Assertions — pytest's `assert` Rewriting

pytest rewrites `assert` statements to show rich diffs. Never use `unittest` assertions in pytest.

```python
# ✅ pytest style
assert r.status_code == 201
assert r.json()["Name"] == expected_name, f"Name mismatch: {r.json()}"
assert account_id, "Expected non-empty account ID"
assert "REQUIRED_FIELD_MISSING" in [e["errorCode"] for e in r.json()]

# ❌ unittest style (works but gives worse output)
self.assertEqual(r.status_code, 201)
self.assertIsNotNone(account_id)
```

**Checking a list/dict contains something:**
```python
errors = r.json()
assert any(e["errorCode"] == "REQUIRED_FIELD_MISSING" for e in errors)
```

---

## 8. Capturing Output

`-s` flag disables capture (already in your `pytest.ini addopts`).

You can also check what a test printed:
```python
def test_something(capsys):
    print("Hello")
    captured = capsys.readouterr()
    assert "Hello" in captured.out
```

---

## 9. tmp_path and tmp_path_factory — Temporary Files

```python
def test_writes_report(tmp_path):
    report = tmp_path / "report.json"
    report.write_text('{"status": "ok"}')
    assert report.exists()
    assert report.read_text() == '{"status": "ok"}'
```

`tmp_path` is a `pathlib.Path` object pointing to a unique temporary directory that pytest creates and cleans up for each test.

---

## 10. Running Tests in Parallel

Install `pytest-xdist`:
```bash
pip install pytest-xdist
```

```bash
pytest -n 4              # run tests across 4 workers in parallel
pytest -n auto           # use as many workers as CPUs
```

**Important:** Tests must be independent for parallelism to work safely. API tests usually are. UI tests need separate browser instances (the `browser` fixture must be `scope="function"`).

---

## 11. Plugins Worth Knowing

| Plugin | Install | What it does |
|--------|---------|-------------|
| `pytest-html` | Already installed | HTML report with screenshots |
| `pytest-playwright` | Already installed | Playwright fixtures (browser, page, context) |
| `pytest-xdist` | `pip install pytest-xdist` | Parallel test execution |
| `pytest-timeout` | `pip install pytest-timeout` | Fail tests that take too long |
| `pytest-rerunfailures` | `pip install pytest-rerunfailures` | Auto-retry flaky tests |
| `allure-pytest` | `pip install allure-pytest` | Rich Allure reports |
| `pytest-cov` | `pip install pytest-cov` | Code coverage |

---

## 12. A Full conftest.py for This Project

```python
# tests/conftest.py

import pytest
import config
import sf_auth
from playwright.sync_api import sync_playwright

# ── Authentication ─────────────────────────────────────────────────────────────

@pytest.fixture(scope="session")
def frontdoor_url():
    """Shared across all UI tests — authenticates once per session."""
    return sf_auth.get_frontdoor_url()

# ── Browser / Playwright ───────────────────────────────────────────────────────

@pytest.fixture(scope="session")
def playwright_instance():
    with sync_playwright() as p:
        yield p

@pytest.fixture(scope="session")
def browser(playwright_instance):
    b = playwright_instance.chromium.launch(headless=config.HEADLESS)
    yield b
    b.close()

@pytest.fixture
def sf_page(browser, frontdoor_url):
    """Fresh page logged into Salesforce for each UI test."""
    context = browser.new_context()
    page    = context.new_page()
    page.goto(frontdoor_url)
    yield page
    context.close()
```

---

## 13. Test Output Interpretation

```
collected 9 items

tests/test_account_creation.py::test_create_basic_account PASSED     [ 11%]
tests/test_account_creation.py::test_create_account_name_only PASSED [ 22%]
tests/api/test_account_api.py::test_create_account_via_api PASSED    [ 33%]
tests/api/test_account_api.py::test_create_account_name_only_via_api FAILED

FAILURES ──────────────────────────────────────────────────────────────────────
test_create_account_name_only_via_api
  AssertionError: Expected 201, got 400:
  [{"errorCode": "DUPLICATE_VALUE", "message": "..."}]
  
short test summary info
FAILED tests/api/test_account_api.py::test_create_account_name_only_via_api
1 failed, 8 passed in 41.3s
```

Reading the output:
- `PASSED` / `FAILED` / `ERROR` (error in fixture, not the test itself) / `SKIPPED`
- `[ 33%]` → progress through the collected items
- Failure section shows the failing assertion and the actual value
- Last line: summary counts + total time

---

## Summary

| Concept | Key point |
|---------|-----------|
| Fixture | `@pytest.fixture` — injected by parameter name |
| Scope | `session > module > class > function` (controls how often it's created) |
| Teardown | Use `yield` in fixtures; code after yield is teardown |
| `conftest.py` | Shared fixtures, no imports needed |
| Parametrize | `@pytest.mark.parametrize` — run one test with N data rows |
| Marks | `@pytest.mark.smoke` — tag and filter tests |
| `-s` | Show print() output |
| `-v` | Show each test name |
| `-m smoke` | Run only tagged tests |
| `-x` | Stop on first failure |
