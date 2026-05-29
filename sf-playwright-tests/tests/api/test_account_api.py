"""
test_account_api.py — REST API mirror of test_account_creation.py

Each test here corresponds 1-to-1 with a UI test but uses the
Salesforce REST API (requests library) instead of Playwright + browser.

UI test flow                        API test flow
──────────────────────────────────  ───────────────────────────────────────────
Browser login via Playwright        sf_auth.get_access_token()
Navigate to Accounts list           (no navigation needed)
Click New, fill form, click Save    POST /services/data/v59.0/sobjects/Account
Read heading from page              GET  /services/data/v59.0/sobjects/Account/{id}
assert heading == name              assert response.json()["Name"] == name

Why API tests complement UI tests
──────────────────────────────────
  Speed:     ~2 s per test vs ~30 s for browser-based
  Stability: no DOM flakiness, Shadow DOM issues, or LWC animations
  Coverage:  validates server-side rules independently of the Lightning UI
  Cleanup:   each test deletes its own record (DELETE) — no stale data
"""
from __future__ import annotations

from datetime import datetime

import pytest
import sys
import os

# Ensure project root is on the path so 'api' package is importable
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from api.sf_api_client import SalesforceApiClient


def ts() -> str:
    """Timestamp — same DDMMYYYYHHmmss format as UI tests."""
    return datetime.now().strftime("%d%m%Y%H%M%S")


# ── Fixtures ──────────────────────────────────────────────────────────────────

@pytest.fixture(scope="module")
def api():
    """
    One API client per test module — authenticates once, reuses the session.

    pytest scope="module"  ≈  Java @BeforeClass
    requests.Session       ≈  RestAssured's given() with shared headers
    """
    return SalesforceApiClient()


@pytest.fixture(scope="module")
def business_record_type_id(api):
    """
    Query the 'Business' RecordType ID once for the whole module.
    Mirrors the UI test which selects 'Business' in the record-type popup.
    """
    r = api.query(
        "SELECT Id FROM RecordType "
        "WHERE SObjectType = 'Account' AND Name = 'Business' LIMIT 1"
    )
    assert r.status_code == 200, f"RecordType query failed: {r.text}"
    records = r.json().get("records", [])
    rt_id = records[0]["Id"] if records else None
    print(f"\n[AccountApiTest] Business RecordTypeId = {rt_id}")
    return rt_id


# ── Helper ────────────────────────────────────────────────────────────────────

def _payload(name: str, phone: str = "", website: str = "",
             rt_id: str | None = None) -> dict:
    p: dict = {"Name": name}
    if phone:   p["Phone"]        = phone
    if website: p["Website"]      = website
    if rt_id:   p["RecordTypeId"] = rt_id
    return p


# ── Test 1: Create account with all fields ────────────────────────────────────
# UI mirror: test_create_basic_account

def test_create_account_via_api(api, business_record_type_id):
    name = f"API Test Account {ts()}"

    # ── Create ──
    # requests: session.post(url, json=data)
    # RestAssured: given().body(data).post(url).then().statusCode(201)
    r = api.create_account(
        _payload(name, phone="9876543210",
                 website="https://api-test.com",
                 rt_id=business_record_type_id)
    )
    assert r.status_code == 201, f"Expected 201, got {r.status_code}:\n{r.text}"
    account_id = r.json()["id"]
    assert account_id, "Expected an Account ID in the response"
    print(f"\n[test_create_account_via_api] Created Account: name='{name}' id={account_id}")

    try:
        # ── Verify all fields were persisted ──
        r = api.get_account(account_id)
        assert r.status_code == 200
        body = r.json()
        assert body["Name"]    == name
        assert body["Phone"]   == "9876543210"
        assert body["Website"] == "https://api-test.com"
    finally:
        # ── Cleanup — always runs even if assertions fail ──
        api.delete_account(account_id)
        print(f"[test_create_account_via_api] Deleted Account id={account_id}")


# ── Test 2: Create account with name only ─────────────────────────────────────
# UI mirror: test_create_account_name_only

def test_create_account_name_only_via_api(api, business_record_type_id):
    name = f"API Minimal Account {ts()}"

    r = api.create_account(_payload(name, rt_id=business_record_type_id))
    assert r.status_code == 201, f"Expected 201, got {r.status_code}:\n{r.text}"
    account_id = r.json()["id"]
    print(f"\n[test_create_account_name_only_via_api] Created Account: name='{name}' id={account_id}")

    try:
        r = api.get_account(account_id)
        assert r.status_code == 200
        assert r.json()["Name"] == name
    finally:
        api.delete_account(account_id)
        print(f"[test_create_account_name_only_via_api] Deleted Account id={account_id}")


# ── Test 3: Data-driven — multiple accounts ───────────────────────────────────
# UI mirror: test_create_multiple_accounts
#
# @pytest.mark.parametrize works exactly the same for API tests as for UI tests —
# no separate mechanism needed, unlike Java's @DataProvider.

@pytest.mark.parametrize("base_name,phone,website", [
    ("API Acme Corporation",  "1111111111", "https://acme.com"),
    ("API Globex Industries", "2222222222", "https://globex.com"),
    ("API Initech Solutions", "3333333333", "https://initech.com"),
])
def test_create_multiple_accounts_via_api(api, business_record_type_id,
                                          base_name, phone, website):
    name = f"{base_name} {ts()}"

    r = api.create_account(
        _payload(name, phone=phone, website=website, rt_id=business_record_type_id)
    )
    assert r.status_code == 201, f"Expected 201, got {r.status_code}:\n{r.text}"
    account_id = r.json()["id"]
    print(f"\n[test_create_multiple_accounts_via_api] Created Account: name='{name}' id={account_id}")

    try:
        r = api.get_account(account_id)
        assert r.status_code == 200
        body = r.json()
        assert body["Name"]    == name
        assert body["Phone"]   == phone
        assert body["Website"] == website
    finally:
        api.delete_account(account_id)
        print(f"[test_create_multiple_accounts_via_api] Deleted Account id={account_id}")


# ── Test 4: Account Name is required ─────────────────────────────────────────
# UI mirror: test_account_name_is_required
#
# UI test: open form → click Save without a name → assert error message in DOM
# API test: POST with no Name → assert HTTP 400 + REQUIRED_FIELD_MISSING error code
#
# API advantage: the HTTP status code + JSON error body are unambiguous —
# no need to find an error message inside Shadow DOM.

def test_account_name_is_required_via_api(api):
    # Deliberately omit "Name" — Salesforce must reject with 400
    r = api.create_account({"Phone": "1234567890"})
    assert r.status_code == 400, f"Expected 400, got {r.status_code}:\n{r.text}"

    # Salesforce returns a list: [{"errorCode": "...", "message": "...", "fields": [...]}]
    errors = r.json()
    assert errors, "Expected an error list in the 400 response body"

    error_code = errors[0]["errorCode"]
    message     = errors[0]["message"]
    print(f"\n[AccountApiTest] Validation error — {error_code}: {message}")

    assert error_code == "REQUIRED_FIELD_MISSING", \
        f"Expected REQUIRED_FIELD_MISSING, got: {error_code}"
