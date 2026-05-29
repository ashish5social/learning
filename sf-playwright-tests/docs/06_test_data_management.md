# Test Data Management

Test data is the most underestimated challenge in automation. Poor data management causes test interference, flaky tests, and stale records that pollute your org.

---

## 1. The Core Problem

Tests need data to run. That data can come from:
1. **The test itself** — create it before, delete it after ← **best practice**
2. **Pre-seeded data** — records that already exist in the org ← fragile
3. **A shared dataset** — all tests use the same records ← dangerous

**Why pre-seeded data is fragile:**
- Someone manually deletes "Test Account Acme" and 10 tests break
- Tests run in parallel and both try to update the same record
- The record's state from a previous test run affects the next run

**Why shared datasets are dangerous:**
- Test A creates a Contact, Test B deletes it — they interfere
- You can never run tests in parallel

**The correct approach: every test owns its data.**

---

## 2. The Create-Assert-Delete Pattern

```python
def test_update_account_phone(api, business_record_type_id):
    name = f"Phone Test Account {ts()}"

    # 1. CREATE — own the data
    r = api.create_account({
        "Name": name,
        "Phone": "1111111111",
        "RecordTypeId": business_record_type_id,
    })
    assert r.status_code == 201
    account_id = r.json()["id"]

    try:
        # 2. ACT + ASSERT — test one thing
        r = api.update_account(account_id, {"Phone": "9999999999"})
        assert r.status_code == 200

        r = api.get_account(account_id)
        assert r.json()["Phone"] == "9999999999"

    finally:
        # 3. DELETE — always clean up
        api.delete_account(account_id)
```

The `try/finally` guarantees cleanup even if step 2 throws an exception.

---

## 3. Fixtures as Data Providers

For tests that all need a pre-existing account, use a fixture:

```python
# conftest.py or tests/api/conftest.py

@pytest.fixture
def existing_account(api, business_record_type_id):
    """
    Provides a freshly created Account for each test.
    Deleted automatically after the test completes.
    """
    from datetime import datetime
    name = f"Fixture Account {datetime.now().strftime('%d%m%Y%H%M%S')}"
    r = api.create_account({
        "Name": name,
        "Phone": "5555555555",
        "RecordTypeId": business_record_type_id,
    })
    assert r.status_code == 201, f"Fixture setup failed: {r.text}"
    account_id = r.json()["id"]
    print(f"\n[fixture] Created Account: name='{name}' id={account_id}")

    yield {"id": account_id, "name": name}   # ← test receives this dict

    # Teardown (runs after test, even if it fails)
    api.delete_account(account_id)
    print(f"[fixture] Deleted Account id={account_id}")


# Usage
def test_update_phone(api, existing_account):
    r = api.update_account(existing_account["id"], {"Phone": "1234567890"})
    assert r.status_code == 200

def test_get_account(api, existing_account):
    r = api.get_account(existing_account["id"])
    assert r.json()["Name"] == existing_account["name"]
```

---

## 4. Unique Names — Avoiding Collisions

Always make test data names unique. Several strategies:

### 4.1 Timestamp (current approach)

```python
from datetime import datetime

def ts() -> str:
    return datetime.now().strftime("%d%m%Y%H%M%S")

name = f"API Test Account {ts()}"
# → "API Test Account 29052026143022"
```

**Pros:** Simple, human-readable  
**Cons:** Two tests starting in the same second get the same name (rare but possible)

### 4.2 UUID (guaranteed unique)

```python
import uuid

name = f"API Test Account {uuid.uuid4().hex[:8]}"
# → "API Test Account a3f2c1b9"
```

**Pros:** Guaranteed unique  
**Cons:** Not meaningful — hard to understand from reports

### 4.3 Combined (best of both)

```python
import uuid
from datetime import datetime

def unique_name(prefix: str) -> str:
    ts  = datetime.now().strftime("%d%m%Y%H%M%S")
    uid = uuid.uuid4().hex[:6]
    return f"{prefix} {ts}-{uid}"

name = unique_name("API Test Account")
# → "API Test Account 29052026143022-a3f2c1"
```

---

## 5. Data Builders (Factory Pattern)

Instead of building payloads inline in every test, use a builder:

```python
# tests/builders.py (or tests/factories.py)

from datetime import datetime
import uuid

def ts() -> str:
    return datetime.now().strftime("%d%m%Y%H%M%S")

class AccountBuilder:
    """
    Fluent builder for Account payloads.
    Start from a sensible default, override only what you need.
    """

    def __init__(self, rt_id: str | None = None):
        self._data = {
            "Name": f"Test Account {ts()}-{uuid.uuid4().hex[:6]}",
        }
        if rt_id:
            self._data["RecordTypeId"] = rt_id

    def with_name(self, name: str) -> "AccountBuilder":
        self._data["Name"] = name
        return self

    def with_phone(self, phone: str) -> "AccountBuilder":
        self._data["Phone"] = phone
        return self

    def with_website(self, website: str) -> "AccountBuilder":
        self._data["Website"] = website
        return self

    def with_industry(self, industry: str) -> "AccountBuilder":
        self._data["Industry"] = industry
        return self

    def build(self) -> dict:
        return dict(self._data)


# Usage in tests:
def test_create_full_account(api, business_record_type_id):
    payload = (
        AccountBuilder(rt_id=business_record_type_id)
        .with_name(f"Full Account {ts()}")
        .with_phone("9876543210")
        .with_website("https://test.com")
        .with_industry("Technology")
        .build()
    )
    r = api.create_account(payload)
    assert r.status_code == 201

def test_name_only(api, business_record_type_id):
    payload = AccountBuilder(rt_id=business_record_type_id).build()
    r = api.create_account(payload)
    assert r.status_code == 201
```

The builder gives you:
- Sensible defaults — tests only override what matters for them
- Fluent API — easy to read
- Single place to update the default structure

---

## 6. Data-Driven Tests with parametrize

```python
import pytest
from datetime import datetime

def ts():
    return datetime.now().strftime("%d%m%Y%H%M%S")

@pytest.mark.parametrize("base_name,phone,website,expected_status", [
    # Happy path
    ("Acme Corp",    "1111111111", "https://acme.com",    201),
    ("Globex",       "2222222222", "https://globex.com",  201),
    # Edge cases: name at boundaries
    ("A",            "",           "",                    201),   # min length
    ("A" * 255,      "",           "",                    201),   # max length
    # Error cases
    ("",             "1234567890", "",                    400),   # empty name → 400
])
def test_account_creation(api, base_name, phone, website, expected_status):
    payload = {"Name": f"{base_name} {ts()}" if base_name else ""}
    if phone:   payload["Phone"]   = phone
    if website: payload["Website"] = website

    r = api.create_account(payload)
    assert r.status_code == expected_status

    if expected_status == 201:
        account_id = r.json()["id"]
        try:
            assert r.json()["id"]
        finally:
            api.delete_account(account_id)
```

---

## 7. Loading Test Data from Files

For large datasets, read from CSV or JSON:

```python
import csv
import json
import pytest

def load_csv_data(filepath: str) -> list[tuple]:
    with open(filepath, newline="") as f:
        reader = csv.DictReader(f)
        return [(row["name"], row["phone"], row["website"]) for row in reader]

# tests/data/accounts.csv
# name,phone,website
# Acme Corp,1111111111,https://acme.com
# Globex,2222222222,https://globex.com

@pytest.mark.parametrize("name,phone,website", load_csv_data("tests/data/accounts.csv"))
def test_bulk_create(api, name, phone, website):
    r = api.create_account({"Name": f"{name} {ts()}", "Phone": phone, "Website": website})
    assert r.status_code == 201
    api.delete_account(r.json()["id"])
```

---

## 8. Cleanup Strategies

### 8.1 Per-test cleanup (preferred)

```python
# try/finally in each test, or yield fixture
```

### 8.2 Session-level cleanup (for orphaned data)

```python
# conftest.py
import pytest

@pytest.fixture(scope="session", autouse=True)
def cleanup_test_data(api):
    """
    Delete any leftover test records from previous failed runs.
    Runs once before any test, then yields (tests run), then runs cleanup.
    autouse=True means it applies to all tests without being listed.
    """
    # Pre-run: clean up any orphans from previous run
    r = api.query(
        "SELECT Id FROM Account WHERE Name LIKE 'API Test%' "
        "AND CreatedDate < YESTERDAY"
    )
    for record in r.json().get("records", []):
        api.delete_account(record["Id"])

    yield   # ← tests run here

    # Post-run: clean up anything this run left behind
    r = api.query("SELECT Id FROM Account WHERE Name LIKE 'API Test%'")
    for record in r.json().get("records", []):
        api.delete_account(record["Id"])
```

### 8.3 Tag-based cleanup

Prefix all test records and query by prefix:
```python
TEST_PREFIX = "AUTOTEST_"

name = f"{TEST_PREFIX}Account {ts()}"

# Cleanup by prefix
r = api.query(f"SELECT Id FROM Account WHERE Name LIKE '{TEST_PREFIX}%'")
```

---

## 9. Test Data in Different Environments

```
config.properties
│
├── sf.base.url=https://dev.my.salesforce.com     ← dev sandbox
├── sf.base.url=https://uat.my.salesforce.com     ← UAT sandbox
└── sf.base.url=https://prod.my.salesforce.com    ← production (CAREFUL!)
```

**Never run destructive tests (create/delete) against production.** Use marks to prevent this:

```python
@pytest.mark.destructive
def test_delete_account(api):
    ...
```

```ini
# pytest.ini for production run
[pytest]
addopts = -m "not destructive"
```

---

## 10. Handling Dependent Data

Some records need other records to exist first (e.g., Contact needs Account):

```python
@pytest.fixture
def account_with_contact(api, business_record_type_id):
    """Creates an Account and a Contact linked to it."""
    # Create Account
    r = api.create_account({
        "Name": f"Parent Account {ts()}",
        "RecordTypeId": business_record_type_id,
    })
    account_id = r.json()["id"]

    # Create Contact linked to Account
    r = api.create_record("Contact", {
        "FirstName": "Test",
        "LastName":  f"Contact {ts()}",
        "AccountId": account_id,
    })
    contact_id = r.json()["id"]

    yield {"account_id": account_id, "contact_id": contact_id}

    # Cleanup: delete in reverse order (Contact before Account)
    api.delete_record("Contact", contact_id)
    api.delete_account(account_id)
```

---

## Summary

| Strategy | Use When |
|----------|---------|
| `try/finally` in test | Simple test, one record |
| `yield` fixture | Multiple tests need same type of record |
| `autouse` session fixture | Cleaning up orphans from previous runs |
| Unique names (ts + uuid) | Preventing name collision between parallel runs |
| Factory/Builder pattern | Complex payloads with many variations |
| parametrize + CSV | Large datasets, many similar test cases |
| Mark `destructive` | Prevent data modification in production |
