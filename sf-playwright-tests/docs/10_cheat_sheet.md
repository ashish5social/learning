# Quick Reference Cheat Sheet

Print this. Stick it on your monitor.

---

## Run Tests

```bash
# All tests
pytest

# One file
pytest tests/api/test_account_api.py

# One test
pytest tests/api/test_account_api.py::test_create_account_via_api

# By mark
pytest -m smoke
pytest -m "api and not slow"
pytest -m "not ui"

# By keyword in name
pytest -k "create"
pytest -k "create and not multiple"

# Parallel
pytest -n 4

# Stop on first fail
pytest -x

# Show slowest tests
pytest --durations=10

# Collect only (don't run)
pytest --collect-only

# Last failed only
pytest --lf
```

---

## pytest Fixtures

```python
@pytest.fixture                          # function scope (default)
@pytest.fixture(scope="module")          # once per file
@pytest.fixture(scope="session")         # once per pytest run
@pytest.fixture(scope="module", autouse=True)  # auto-used, no need to list it

# With teardown
@pytest.fixture
def resource():
    obj = setup()
    yield obj          # test runs here
    teardown(obj)      # always runs after test

# In conftest.py = auto-available to all tests below it (no import needed)
```

---

## Marks

```ini
# pytest.ini
markers =
    smoke: Quick sanity checks
    api: API-only
    ui: Browser-based
```

```python
@pytest.mark.smoke
@pytest.mark.api
def test_something(): ...

@pytest.mark.skip(reason="Bug SF-1234")
@pytest.mark.xfail(reason="Known flaky")
@pytest.mark.timeout(60)
```

---

## Parametrize

```python
@pytest.mark.parametrize("name,phone", [
    ("Acme",   "111"),
    ("Globex", "222"),
])
def test_create(api, name, phone):
    ...
```

---

## Playwright Locators

```python
page.get_by_role("button", name="Save", exact=True)
page.get_by_role("radio", name=re.compile(r"^Business", re.IGNORECASE)).first
page.get_by_label("Account Name")
page.get_by_text("Error message")
page.locator("input[name='Name']")
page.locator(".slds-has-error")
page.locator("[data-id='xyz']")
locator.first / .last / .nth(2) / .filter(has_text="x")
```

## Playwright Actions

```python
locator.click()
locator.fill("text")          # clear + type
locator.type("text")          # key-by-key
locator.press("Enter")
locator.check() / .uncheck()
locator.select_option("val")
locator.evaluate("el => el.click()")   # JS click (bypass overlay)
locator.scroll_into_view_if_needed()
```

## Playwright Waits

```python
locator.wait_for(state="visible")
locator.wait_for(state="hidden")
locator.wait_for(state="enabled")
page.wait_for_url("**/Account/**")
page.wait_for_load_state("networkidle")
page.wait_for_timeout(500)   # last resort
```

## Playwright Assertions (with retry)

```python
from playwright.sync_api import expect
expect(locator).to_be_visible()
expect(locator).to_have_text("expected")
expect(locator).to_have_value("val")
expect(locator).to_be_enabled()
expect(locator).to_be_hidden()
expect(page).to_have_url(re.compile("Account"))
expect(page).to_have_title(re.compile("Acme"))
```

---

## requests API Client

```python
# Session setup
session = requests.Session()
session.headers.update({"Authorization": f"Bearer {token}", "Content-Type": "application/json"})

# HTTP methods
r = session.get(url)
r = session.get(url, params={"q": soql})
r = session.post(url, json=payload)
r = session.patch(url, json={"Phone": "123"})
r = session.delete(url)

# Response
r.status_code          # int
r.ok                   # bool (200-299)
r.json()               # dict or list
r.text                 # raw string
r.elapsed.total_seconds()  # float

# Common assertions
assert r.status_code == 201, f"Expected 201:\n{r.text}"
assert r.json()["id"]
assert r.json()[0]["errorCode"] == "REQUIRED_FIELD_MISSING"
assert r.elapsed.total_seconds() < 3.0
```

---

## Salesforce REST Endpoints

```
Base: https://org.my.salesforce.com/services/data/v59.0

POST   /sobjects/Account                → 201 + {"id": "001..."}
GET    /sobjects/Account/{id}           → 200 + record fields
PATCH  /sobjects/Account/{id}           → 200
DELETE /sobjects/Account/{id}           → 204
GET    /query?q=SELECT+Id+FROM+Account  → 200 + {"records": [...]}
```

---

## Salesforce Error Codes

| Code | Meaning |
|------|---------|
| `REQUIRED_FIELD_MISSING` | Required field not provided |
| `STRING_TOO_LONG` | Value exceeds field length limit |
| `DUPLICATE_VALUE` | Unique field violated |
| `INVALID_CROSS_REFERENCE_KEY` | Referenced ID doesn't exist |
| `FIELD_CUSTOM_VALIDATION_EXCEPTION` | Validation rule failed |
| `INSUFFICIENT_ACCESS_ON_CROSS_REFERENCE_ENTITY` | No permission on related record |

---

## Test Data Pattern

```python
from datetime import datetime
def ts(): return datetime.now().strftime("%d%m%Y%H%M%S")

# Create
r = api.create_account({"Name": f"Test Account {ts()}", ...})
assert r.status_code == 201
account_id = r.json()["id"]

try:
    # Assert
    r = api.get_account(account_id)
    assert r.json()["Name"] == expected
finally:
    # Always delete
    api.delete_account(account_id)
```

---

## Project Structure

```
sf-playwright-tests/
├── api/sf_api_client.py     ← requests wrapper (HOW to call API)
├── pages/account_page.py    ← Playwright POM (HOW to operate UI)
├── tests/
│   ├── conftest.py          ← shared fixtures (browser, auth)
│   ├── test_account_creation.py   ← UI tests (WHAT to assert)
│   └── api/
│       ├── conftest.py      ← API-only fixtures
│       └── test_account_api.py    ← API tests (WHAT to assert)
├── config.py                ← reads config.properties
├── sf_auth.py               ← authentication (SOAP + OAuth)
└── pytest.ini               ← test runner configuration
```

---

## Layering Rules

```
Tests     → WHAT to assert (business rules)
Pages     → HOW to operate UI (locators + actions)
ApiClient → HOW to call API (HTTP methods + URL)
Config    → WHERE and as WHOM (URLs, credentials)
```

**Never** put:
- Locators in test functions → put in Page Objects
- HTTP calls in test functions → put in ApiClient
- Assertions in Page Objects → put in tests
- Credentials in code → put in config.properties (git-ignored)
