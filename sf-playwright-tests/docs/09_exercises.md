# Hands-On Exercises

Work through these exercises in order. Each one builds on the framework you already have. By the end you will have touched every layer: API client, Page Object, fixtures, marks, and CI.

Do not copy-paste — type the code yourself. The muscle memory matters.

---

## Level 1 — API Test Exercises

### Exercise 1.1 — Update Account (PATCH)

**Goal:** Add an `update_account` method to `SalesforceApiClient` and write a test that:
1. Creates an account
2. Updates its phone number via PATCH
3. GETs the account and asserts the phone changed
4. Deletes the account

**Where to edit:**
- `api/sf_api_client.py` → add `update_account(self, account_id, fields)`
- `tests/api/test_account_api.py` → add `test_update_account_phone_via_api`

**Hint — the PATCH method:**
```python
def update_account(self, account_id: str, fields: dict) -> requests.Response:
    return self.session.patch(
        f"{self.base_url}/sobjects/Account/{account_id}",
        json=fields,
    )
```

**Expected assertions:**
```python
assert r.status_code == 200   # PATCH returns 200 (not 204 — Salesforce is inconsistent)
# After GET:
assert body["Phone"] == "0000000000"
```

---

### Exercise 1.2 — SOQL Query Test

**Goal:** Write a test that:
1. Creates two accounts with names starting with `"SOQL Exercise"`
2. Queries them using SOQL: `SELECT Id, Name FROM Account WHERE Name LIKE 'SOQL Exercise%'`
3. Asserts both accounts appear in the results
4. Deletes both accounts in the finally block

**Hint:**
```python
records = r.json()["records"]
names = [rec["Name"] for rec in records]
assert any("SOQL Exercise" in n for n in names)
```

---

### Exercise 1.3 — Validation Parametrize

**Goal:** Write a parametrized test covering 3 different validation errors:
1. Missing Name → `REQUIRED_FIELD_MISSING`
2. Name too long (256 chars) → `STRING_TOO_LONG`
3. Invalid phone format (if your org has a validation rule) → `FIELD_CUSTOM_VALIDATION_EXCEPTION`

Use `@pytest.mark.parametrize`:
```python
@pytest.mark.parametrize("payload,expected_error_code", [
    ({"Phone": "123"},               "REQUIRED_FIELD_MISSING"),
    ({"Name": "A" * 256},            "STRING_TOO_LONG"),
    # add more
])
def test_validation_errors(api, payload, expected_error_code):
    ...
```

---

### Exercise 1.4 — Response Time Assertion

**Goal:** Add a performance assertion to `test_create_account_via_api`. The create (POST) must complete in under 5 seconds and the read (GET) in under 3 seconds.

**Hint:**
```python
assert r.elapsed.total_seconds() < 5.0, f"POST too slow: {r.elapsed.total_seconds():.2f}s"
```

---

### Exercise 1.5 — Contact API Tests (new object)

**Goal:** Add a `create_contact`, `get_contact`, `delete_contact` methods to `SalesforceApiClient`. Write a test that:
1. Creates an account
2. Creates a contact linked to that account (using `AccountId`)
3. GETs the contact and asserts `AccountId` is set correctly
4. Deletes the contact
5. Deletes the account

**Salesforce Contact required fields:** `LastName`  
**Salesforce Contact fields:** `FirstName`, `LastName`, `AccountId`, `Email`, `Phone`

---

## Level 2 — Page Object Exercises

### Exercise 2.1 — Extend AccountPage with a Validation Method

**Goal:** Add a method `get_error_message() -> str` to `AccountPage` that returns the text of the validation error shown when you try to save without a name.

```python
def get_error_message(self) -> str:
    # The error appears in .slds-has-error or as "Complete this field"
    # Return the error text
    ...
```

Then update `test_account_name_is_required` to use this method instead of the raw locator.

---

### Exercise 2.2 — NavigationBar Component Object

**Goal:** Create `pages/navigation.py` with a `NavigationBar` class that has:
- `go_to_accounts()` — clicks the Accounts link in the nav
- `open_app_launcher()` — clicks the app launcher icon
- `search_global(query: str)` — uses the global search box

Add this to your `conftest.py` as a fixture and use it in one UI test instead of `page.goto(url)`.

---

### Exercise 2.3 — BasePage

**Goal:** Create `pages/base_page.py` with a `BasePage` class:

```python
class BasePage:
    def __init__(self, page): self.page = page
    def pause(self): self.page.wait_for_timeout(config.SLOW_MO_MS)
    def take_screenshot(self, name): ...
    def get_stable_title(self, url_fragment, bad_titles): ...
```

Make `AccountPage` inherit from `BasePage`. Remove the duplicated code from `AccountPage`.

---

### Exercise 2.4 — Screenshot on Failure

**Goal:** Add the `pytest_runtest_makereport` hook to `tests/conftest.py` so that when a UI test fails, a screenshot is saved to `screenshots/` with the test name.

Run a UI test, intentionally break an assertion, confirm the screenshot appears.

---

## Level 3 — pytest Fixtures and Configuration

### Exercise 3.1 — Module-Level API Fixtures

**Goal:** Create `tests/api/conftest.py` that defines:
```python
@pytest.fixture(scope="module")
def api(): ...

@pytest.fixture(scope="module")
def business_record_type_id(api): ...
```

Remove these fixtures from `test_account_api.py` (they should only be in `conftest.py`). Verify tests still pass.

---

### Exercise 3.2 — `existing_account` Fixture

**Goal:** Create a reusable `existing_account` fixture in `tests/api/conftest.py`:

```python
@pytest.fixture
def existing_account(api, business_record_type_id):
    """Provides a fresh account; deletes it after the test."""
    # Create, yield {"id": ..., "name": ...}, then delete
```

Write two tests that both use `existing_account` — one to test GET, one to test UPDATE.

---

### Exercise 3.3 — Custom Marks

**Goal:**
1. Add these marks to `pytest.ini`:
   ```ini
   markers =
       smoke: Quick sanity check
       api: API tests only
       ui: Browser tests only
   ```
2. Apply `@pytest.mark.smoke` and `@pytest.mark.api` to `test_create_account_via_api`
3. Apply `@pytest.mark.smoke` and `@pytest.mark.ui` to `test_create_basic_account`
4. Run: `pytest -m smoke` → both should run
5. Run: `pytest -m "api"` → only API test runs
6. Run: `pytest -m "not ui"` → UI tests skipped

---

### Exercise 3.4 — Session-Level Cleanup

**Goal:** Add an `autouse=True` session fixture to `tests/api/conftest.py` that deletes all accounts whose name starts with `"API Test"` after the session ends.

```python
@pytest.fixture(scope="session", autouse=True)
def session_cleanup(api):
    yield   # tests run
    r = api.query("SELECT Id FROM Account WHERE Name LIKE 'API Test%'")
    for rec in r.json().get("records", []):
        api.delete_account(rec["Id"])
    print(f"\nCleaned up {len(r.json()['records'])} orphan accounts")
```

---

## Level 4 — Advanced

### Exercise 4.1 — AccountBuilder

**Goal:** Create `tests/builders.py` with an `AccountBuilder` class (see doc 06 for the pattern). Use it in at least three existing tests.

---

### Exercise 4.2 — wait_until Helper

**Goal:** Implement `wait_until(func, condition, timeout, description)` from doc 08. Write a test that uses it to wait for an account's `Description` field to be populated by a Salesforce flow (or just wait for the phone to be set in a GET response — simulate by updating it after the first GET).

---

### Exercise 4.3 — Contact + Account Combined Fixture

**Goal:** Create a `contact_with_account` fixture that creates both an Account and a Contact linked to it, yields `{"account_id": ..., "contact_id": ...}`, and deletes both (Contact first) in teardown.

---

### Exercise 4.4 — Data-Driven from CSV

**Goal:**
1. Create `tests/data/accounts.csv` with 5 rows of test data (name, phone, website)
2. Load the CSV in a `@pytest.mark.parametrize` decorator
3. Write `test_create_accounts_from_csv` that creates and immediately deletes each account

---

### Exercise 4.5 — Full API Coverage Checklist

Pick one Salesforce object other than Account (e.g., Contact or Opportunity). Implement the full coverage from the checklist in doc 08:
- CRUD happy path
- Validation (missing required, too long)
- Relationship validation (invalid parent ID)
- Performance assertions

---

## Self-Assessment Checklist

After completing all exercises, you should be able to answer YES to:

```
API Testing
□ Can I write a test for any REST HTTP method (GET/POST/PATCH/DELETE)?
□ Can I assert status codes, response body fields, and error codes?
□ Can I handle test data isolation with try/finally?
□ Can I write parametrized tests with multiple data rows?
□ Can I add performance assertions to API tests?

Page Objects
□ Can I write a Page Object with locator properties and action methods?
□ Can I create Component Objects for reusable UI elements?
□ Do I put locators in POM and assertions in tests?

pytest
□ Can I write fixtures at function, module, and session scope?
□ Can I use conftest.py to share fixtures across files?
□ Can I add and filter by custom marks?
□ Can I add screenshot-on-failure logic via hooks?

Architecture
□ Do I know when to write a UI test vs an API test?
□ Can I design a clean 3-layer structure (test/page/config)?
□ Can I explain why test isolation matters?
□ Can I set up CI with GitHub Actions?
□ Can I generate and read an Allure or HTML report?
```
