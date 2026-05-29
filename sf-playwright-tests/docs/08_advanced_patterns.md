# Advanced Patterns for a Test Architect

This document covers patterns you apply when the basic suite is working and you want to make it more robust, maintainable, and scalable.

---

## 1. Test Isolation — The Prime Directive

Every test must be able to run:
- **Alone**: `pytest tests/api/test_account_api.py::test_create_account_via_api`
- **In any order**: no test should depend on another having run first
- **In parallel**: no shared mutable state

**Violations to watch for:**

```python
# ❌ Test depends on previous test's side-effect
class TestAccountWorkflow:
    account_id = None   # ← shared state = DISASTER

    def test_create(self, api):
        r = api.create_account({"Name": "Acme"})
        TestAccountWorkflow.account_id = r.json()["id"]   # stored in class

    def test_update(self, api):
        # fails if test_create didn't run first!
        r = api.update_account(TestAccountWorkflow.account_id, {"Phone": "123"})

# ✅ Each test creates its own data
def test_create_then_update(api):
    r = api.create_account({"Name": "Acme"})
    account_id = r.json()["id"]
    try:
        r = api.update_account(account_id, {"Phone": "123"})
        assert r.status_code == 200
    finally:
        api.delete_account(account_id)
```

---

## 2. Custom pytest Marks and Filtering Strategy

```ini
# pytest.ini
[pytest]
markers =
    smoke:       Minimal happy-path tests; run on every commit
    regression:  Full suite; run nightly
    api:         API-only (no browser)
    ui:          Browser-based tests
    slow:        Takes > 30 seconds
    destructive: Creates or deletes data (exclude from read-only orgs)
    wip:         Work-in-progress; skip in CI
```

```python
# Apply multiple marks
@pytest.mark.smoke
@pytest.mark.api
def test_create_account_via_api(api, business_record_type_id):
    ...

@pytest.mark.regression
@pytest.mark.ui
@pytest.mark.slow
def test_create_multiple_accounts(sf_page):
    ...
```

CI pipeline commands:
```bash
# On every commit (fast feedback)
pytest -m "smoke"

# Nightly
pytest -m "regression and not wip"

# Skip browser tests in headless-unfriendly environments
pytest -m "not ui"
```

---

## 3. Custom Assertions Library

Putting complex assertions in one place makes tests readable and the assertions reusable:

```python
# tests/assertions.py

import requests

class SalesforceAssertions:

    @staticmethod
    def assert_created(r: requests.Response, context: str = "") -> str:
        """Assert 201 and return the new record ID."""
        assert r.status_code == 201, (
            f"Expected 201 Created {context}\n"
            f"Got {r.status_code}:\n{r.text}"
        )
        body = r.json()
        assert body.get("success") is True, f"success=False: {body}"
        assert body.get("id"), f"No id in response: {body}"
        return body["id"]

    @staticmethod
    def assert_ok(r: requests.Response, context: str = "") -> dict:
        """Assert 200 and return the JSON body."""
        assert r.status_code == 200, (
            f"Expected 200 OK {context}\nGot {r.status_code}:\n{r.text}"
        )
        return r.json()

    @staticmethod
    def assert_deleted(r: requests.Response, context: str = "") -> None:
        assert r.status_code == 204, (
            f"Expected 204 No Content {context}\nGot {r.status_code}:\n{r.text}"
        )

    @staticmethod
    def assert_salesforce_error(r: requests.Response, expected_code: str) -> None:
        assert r.status_code == 400, (
            f"Expected 400, got {r.status_code}:\n{r.text}"
        )
        errors = r.json()
        assert errors, "Expected error list in body"
        codes  = [e["errorCode"] for e in errors]
        assert expected_code in codes, (
            f"Expected error code {expected_code!r}, got {codes}"
        )

    @staticmethod
    def assert_field_equals(r: requests.Response, field: str, value) -> None:
        body = r.json()
        assert body.get(field) == value, (
            f"Expected {field}={value!r}, got {body.get(field)!r}\n"
            f"Full body: {body}"
        )

    @staticmethod
    def assert_performance(r: requests.Response, max_seconds: float = 3.0) -> None:
        elapsed = r.elapsed.total_seconds()
        assert elapsed < max_seconds, (
            f"Response too slow: {elapsed:.2f}s (SLA: {max_seconds}s)"
        )


# Usage in tests:
from tests.assertions import SalesforceAssertions as sf

def test_create_account(api, business_record_type_id):
    payload = {"Name": f"Acme {ts()}", "RecordTypeId": business_record_type_id}
    r = api.create_account(payload)

    account_id = sf.assert_created(r, context=f"creating {payload['Name']}")
    print(f"Created: {account_id}")

    try:
        r = api.get_account(account_id)
        sf.assert_ok(r)
        sf.assert_field_equals(r, "Name", payload["Name"])
        sf.assert_performance(r, max_seconds=2.0)
    finally:
        r = api.delete_account(account_id)
        sf.assert_deleted(r)
```

---

## 4. Context Manager for Temporary Records

```python
# tests/helpers.py
from contextlib import contextmanager
from datetime import datetime

def ts():
    return datetime.now().strftime("%d%m%Y%H%M%S")

@contextmanager
def temp_account(api, name_prefix="Temp Account", rt_id=None, **extra_fields):
    """
    Context manager: creates an account, yields its ID, then deletes it.

    Usage:
        with temp_account(api, "Test", rt_id=rtid, Phone="123") as account_id:
            assert api.get_account(account_id).json()["Phone"] == "123"
    """
    payload = {"Name": f"{name_prefix} {ts()}"}
    if rt_id:
        payload["RecordTypeId"] = rt_id
    payload.update(extra_fields)

    r = api.create_account(payload)
    assert r.status_code == 201, f"Setup failed: {r.text}"
    account_id = r.json()["id"]
    print(f"\n[temp_account] Created: {account_id}")

    try:
        yield account_id
    finally:
        api.delete_account(account_id)
        print(f"[temp_account] Deleted: {account_id}")


# Usage:
def test_update_phone(api, business_record_type_id):
    with temp_account(api, rt_id=business_record_type_id) as acc_id:
        r = api.update_account(acc_id, {"Phone": "9999999999"})
        assert r.status_code == 200
```

---

## 5. Retry Logic for Flaky Operations

Sometimes Salesforce's async processes (e.g., workflow rules, triggers) mean a field isn't updated immediately. Poll until stable:

```python
import time
import requests

def wait_until(
    func,
    condition,
    timeout: float = 30.0,
    interval: float = 1.0,
    description: str = "",
):
    """
    Calls func() repeatedly until condition(result) is True or timeout.

    Example:
        wait_until(
            func=lambda: api.get_account(account_id).json(),
            condition=lambda body: body["Status__c"] == "Active",
            timeout=30,
            description="Account becomes Active",
        )
    """
    deadline = time.monotonic() + timeout
    last_result = None
    while time.monotonic() < deadline:
        last_result = func()
        if condition(last_result):
            return last_result
        time.sleep(interval)
    raise TimeoutError(
        f"Condition not met within {timeout}s"
        + (f" ({description})" if description else "")
        + f"\nLast result: {last_result}"
    )


# Usage:
def test_account_becomes_active(api, account_id):
    # After some process runs, the account status should change
    body = wait_until(
        func=lambda: api.get_account(account_id).json(),
        condition=lambda b: b.get("Status__c") == "Active",
        timeout=30,
        description="Account Status becomes Active",
    )
    assert body["Status__c"] == "Active"
```

---

## 6. Soft Assertions — Collect All Failures

With normal `assert`, the test stops at the first failure. Sometimes you want to report all failures:

```python
pip install pytest-check
```

```python
import pytest_check as check

def test_account_fields(api, business_record_type_id):
    r = api.create_account({
        "Name":        f"Field Test {ts()}",
        "Phone":       "9876543210",
        "Website":     "https://test.com",
        "RecordTypeId": business_record_type_id,
    })
    account_id = r.json()["id"]

    try:
        body = api.get_account(account_id).json()

        # All of these are checked; test reports ALL failures at the end
        check.equal(body["Name"],    f"Field Test {ts()}")
        check.equal(body["Phone"],   "9876543210")
        check.equal(body["Website"], "https://test.com")
        check.is_not_none(body["Id"])
        check.is_true(body["IsActive__c"], "Account should be active")
    finally:
        api.delete_account(account_id)
```

---

## 7. Tagging and Filtering by Salesforce Feature

Tag tests by the Salesforce feature they cover for precise filtering:

```ini
# pytest.ini
markers =
    feature_accounts:    Account object tests
    feature_contacts:    Contact object tests
    feature_opps:        Opportunity tests
    feature_validation:  Validation rule tests
    feature_workflow:    Workflow and process automation tests
```

```bash
# Run only account feature tests
pytest -m "feature_accounts"

# Run validation tests in API suite
pytest -m "feature_validation and api"
```

---

## 8. Configuration Validation on Startup

Fail fast if required config is missing:

```python
# config.py

import configparser
import os

_props = configparser.ConfigParser()
_props.read("config.properties")

def _get(key: str, default: str | None = None) -> str:
    """Get a config value, raising a clear error if missing and no default."""
    try:
        return _props["salesforce"][key]
    except KeyError:
        if default is not None:
            return default
        raise RuntimeError(
            f"Missing required config: salesforce.{key}\n"
            f"Add it to config.properties"
        )

BASE_URL      = _get("base_url")
USERNAME      = _get("username")
PASSWORD      = _get("password")
CLIENT_ID     = _get("client_id",     default="")
CLIENT_SECRET = _get("client_secret", default="")

# Validate on import (not silently use None)
assert BASE_URL,  "sf.base.url must be set in config.properties"
assert USERNAME,  "sf.username must be set in config.properties"
assert PASSWORD,  "sf.password must be set in config.properties"
```

---

## 9. API Test Coverage Checklist

For any Salesforce object (Account, Contact, etc.), a complete API test suite should cover:

```
✅ CRUD
   □ Create with all required fields → 201
   □ Create with all optional fields → 201
   □ Create with only required fields → 201
   □ Read by ID → 200, correct fields
   □ Update → 200
   □ Delete → 204

✅ Validation
   □ Missing required field → 400 + REQUIRED_FIELD_MISSING
   □ Value too long → 400 + STRING_TOO_LONG
   □ Invalid value (e.g., bad email format) → 400
   □ Duplicate detection (if rule configured) → 400 + DUPLICATES_DETECTED

✅ Relationships
   □ Create child with valid parent ID → 201
   □ Create child with invalid parent ID → 400 + INVALID_CROSS_REFERENCE_KEY

✅ Permissions
   □ Unauthorised request → 401
   □ Insufficient permissions → 403

✅ Edge Cases
   □ Name at max length (255 chars for most text fields)
   □ Name with special characters (apostrophe, ampersand)
   □ Unicode characters in Name

✅ Performance
   □ GET by ID < 2s
   □ POST (create) < 3s
   □ SOQL query < 5s
```

---

## 10. UI Test Coverage Checklist

For each user journey through the Salesforce UI:

```
✅ Happy Path
   □ Create record with all fields → saved, heading correct
   □ Create record with required fields only → saved
   □ Edit record → changes persisted

✅ Validation
   □ Submit with required field empty → error message shown
   □ Error message text correct
   □ Field highlighted in red

✅ Navigation
   □ After save → redirected to record page
   □ Back button → correct destination
   □ Cancel → no record created

✅ Data Display
   □ All entered fields displayed on record page
   □ Related lists populated correctly

✅ Multi-Step Flows
   □ Record type modal → correct record type selected
   □ Next button → form shown
   □ Form fields present and interactive
```

---

## 11. When to Write UI vs API Tests

```
Write an API test when:
  ✓ Testing a business rule or validation
  ✓ Testing error conditions (HTTP 400, 401, 403)
  ✓ Testing CRUD operations
  ✓ Testing data relationships
  ✓ You need to run it on every commit (speed matters)

Write a UI test when:
  ✓ Testing that the Lightning form renders correctly
  ✓ Testing that validation errors appear visibly to users
  ✓ Testing a multi-step wizard (record type → form → save)
  ✓ Testing that related data appears in list views
  ✓ You need to prove the end-to-end user journey works

Write BOTH when:
  ✓ The feature is critical to the business (belt + suspenders)
  ✓ Previous failures have occurred at different layers
```

---

## 12. Test Naming Convention

Consistent naming makes reports readable and filtering easy:

```python
# Pattern: test_{object}_{action}_{condition}

# API tests
def test_account_create_with_all_fields(api): ...
def test_account_create_name_only(api): ...
def test_account_create_missing_name_returns_400(api): ...
def test_account_update_phone(api): ...
def test_account_delete(api): ...

# UI tests
def test_account_form_saves_with_all_fields(sf_page): ...
def test_account_form_shows_error_when_name_empty(sf_page): ...
def test_account_list_shows_new_record(sf_page): ...
```

---

## 13. Architect-Level Decisions

These are the decisions a test architect makes — they affect the whole team:

| Decision | Options | Recommendation |
|----------|---------|----------------|
| Where do locators live? | Tests / POM properties / centralised | POM `@property` |
| Fixture scope for auth? | function / module / session | `session` (expensive) |
| Test data cleanup? | Per-test / session autouse / manual | Per-test `try/finally` |
| Parallelism? | None / pytest-xdist | xdist for API; serial for UI |
| Error screenshots? | Manual / hook / always | Hook on failure |
| Reporting? | HTML / Allure / both | Both (HTML quick, Allure rich) |
| CI trigger? | Every commit / nightly / manual | Smoke on commit, full nightly |
| Slow test SLA? | None / pytest-timeout | `--timeout=120` as default |
| Flaky test handling? | Ignore / retry / fix | Fix root cause; retry as last resort |
| Test data naming? | Timestamp / UUID / combined | Combined |
