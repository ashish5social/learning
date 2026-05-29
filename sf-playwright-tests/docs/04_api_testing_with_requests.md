# API Testing with Python Requests — Deep Dive

API testing validates your application's server-side behaviour independently of the UI. It is faster, more stable, and can cover edge cases that are impractical to test through a browser.

---

## 1. HTTP Fundamentals (The Foundation)

Before writing API tests, you must understand what you are testing.

### 1.1 HTTP Methods

| Method | Purpose | Salesforce Example |
|--------|---------|-------------------|
| `GET` | Read a resource | `GET /sobjects/Account/{id}` |
| `POST` | Create a resource | `POST /sobjects/Account` |
| `PATCH` | Update a resource (partial) | `PATCH /sobjects/Account/{id}` |
| `PUT` | Replace a resource (full) | (rare in Salesforce) |
| `DELETE` | Delete a resource | `DELETE /sobjects/Account/{id}` |

### 1.2 HTTP Status Codes You Must Know

| Code | Meaning | When Salesforce Returns It |
|------|---------|--------------------------|
| 200 | OK | Successful GET, SOQL query |
| 201 | Created | Successful POST (record created) |
| 204 | No Content | Successful DELETE (no body) |
| 400 | Bad Request | Missing required field, invalid data |
| 401 | Unauthorised | Missing/invalid Bearer token |
| 403 | Forbidden | Authenticated but no permission |
| 404 | Not Found | Record doesn't exist |
| 409 | Conflict | Duplicate record |
| 500 | Internal Server Error | Bug in Salesforce (rare) |

### 1.3 Headers

```
Authorization: Bearer 00DdN00000GQPHh!AQEA...   ← session token
Content-Type: application/json                   ← body is JSON
Accept: application/json                         ← want JSON back
```

### 1.4 Request/Response anatomy

```
POST /services/data/v59.0/sobjects/Account HTTP/1.1
Host: myorg.my.salesforce.com
Authorization: Bearer abc123
Content-Type: application/json

{"Name": "Acme", "Phone": "1234567890"}
```

```
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "001dN00000tyiswQAA", "success": true, "errors": []}
```

---

## 2. The `requests` Library

### 2.1 Installation and import

```bash
pip install requests
```

```python
import requests
```

### 2.2 Simple one-off requests

```python
import requests

# GET
r = requests.get("https://api.github.com/repos/microsoft/playwright")
print(r.status_code)    # 200
print(r.json()["name"]) # "playwright"

# POST
r = requests.post(
    "https://api.example.com/users",
    json={"name": "Alice", "email": "alice@example.com"},
    headers={"Authorization": "Bearer token123"},
)
print(r.status_code)  # 201
```

### 2.3 `requests.Session` — the right approach for test suites

A `Session` maintains cookies, headers, and TCP connections across multiple requests. Never use one-off `requests.get()` in a test suite.

```python
import requests

session = requests.Session()

# Set headers once — all requests in this session include them
session.headers.update({
    "Authorization": "Bearer abc123",
    "Content-Type":  "application/json",
    "Accept":        "application/json",
})

# All calls share the session
r1 = session.get("https://myorg.my.salesforce.com/services/data/v59.0/sobjects/Account/001xyz")
r2 = session.post("https://myorg.my.salesforce.com/services/data/v59.0/sobjects/Account",
                  json={"Name": "Test"})
r3 = session.delete("https://myorg.my.salesforce.com/services/data/v59.0/sobjects/Account/001xyz")
```

In `sf_api_client.py`:
```python
class SalesforceApiClient:
    def __init__(self):
        token = sf_auth.get_access_token()
        self.session = requests.Session()
        self.session.headers.update({
            "Authorization": f"Bearer {token}",
            "Content-Type":  "application/json",
            "Accept":        "application/json",
        })
        self.base_url = config.BASE_URL + f"/services/data/v59.0"
```

---

## 3. The Response Object

Every `session.get()`, `session.post()` etc. returns a `Response` object.

```python
r = session.post(url, json=payload)

r.status_code           # int: 201
r.ok                    # bool: True if 200-299
r.text                  # str: raw response body
r.content               # bytes: raw response body
r.json()                # dict or list: parsed JSON body
r.headers               # dict-like: response headers
r.headers["Content-Type"]  # "application/json; charset=UTF-8"
r.url                   # str: the actual URL that was requested (after redirects)
r.elapsed               # timedelta: how long the request took
r.elapsed.total_seconds()  # float: 0.347
```

---

## 4. Asserting HTTP Responses

```python
# Status code
assert r.status_code == 201, f"Expected 201, got {r.status_code}:\n{r.text}"
assert r.status_code == 204

# Boolean
assert r.ok, f"Request failed: {r.status_code}\n{r.text}"

# Response body (JSON)
body = r.json()
assert body["success"] is True
assert body["id"].startswith("001")

# Check key exists
assert "id" in body, f"Expected 'id' in response: {body}"

# Error body (list of dicts)
errors = r.json()
assert errors, "Expected error list in body"
assert errors[0]["errorCode"] == "REQUIRED_FIELD_MISSING"
assert "Name" in errors[0]["fields"]

# Response time (performance assertion)
assert r.elapsed.total_seconds() < 3.0, f"API too slow: {r.elapsed}"
```

---

## 5. CRUD Operations Pattern

This is the standard pattern for every API test:

```python
def test_full_lifecycle(api):
    # 1. CREATE
    r = api.create_account({"Name": "Test Account"})
    assert r.status_code == 201
    account_id = r.json()["id"]
    print(f"Created: {account_id}")

    try:
        # 2. READ
        r = api.get_account(account_id)
        assert r.status_code == 200
        assert r.json()["Name"] == "Test Account"

        # 3. UPDATE (if you add this method)
        r = api.update_account(account_id, {"Phone": "9999999999"})
        assert r.status_code == 200

        # 4. READ AGAIN to verify update
        r = api.get_account(account_id)
        assert r.json()["Phone"] == "9999999999"

    finally:
        # 5. DELETE (always)
        r = api.delete_account(account_id)
        assert r.status_code == 204
        print(f"Deleted: {account_id}")
```

---

## 6. SOQL Queries

SOQL (Salesforce Object Query Language) is SQL for Salesforce. The REST API exposes it via `/query?q=`:

```python
def query(self, soql: str) -> requests.Response:
    return self.session.get(
        f"{self.base_url}/query",
        params={"q": soql},
    )

# Usage
r = api.query("SELECT Id, Name, Phone FROM Account WHERE Name LIKE 'API Test%' LIMIT 10")
assert r.status_code == 200
body = r.json()
# body → {"totalSize": 2, "done": True, "records": [{"Id": "001...", "Name": "...", ...}]}

records = body["records"]
for rec in records:
    print(rec["Id"], rec["Name"])
```

Common SOQL patterns:
```sql
-- Find by name (exact)
SELECT Id FROM Account WHERE Name = 'Acme Corp'

-- Find by name (contains)
SELECT Id FROM Account WHERE Name LIKE '%Acme%'

-- Find recently modified
SELECT Id, Name FROM Account WHERE LastModifiedDate = TODAY

-- Count
SELECT COUNT() FROM Account WHERE RecordType.Name = 'Business'

-- Related object (JOIN equivalent)
SELECT Id, Name, Account.Name FROM Contact WHERE Account.Name = 'Acme'

-- Limit + Order
SELECT Id, Name FROM Account ORDER BY CreatedDate DESC LIMIT 5
```

---

## 7. Error Handling

### 7.1 Always check the status code

```python
r = api.create_account(payload)
if r.status_code != 201:
    print(f"Create failed: {r.status_code}")
    print(r.json())   # Salesforce returns detailed error info
```

### 7.2 Salesforce error response format

```json
[
    {
        "errorCode": "REQUIRED_FIELD_MISSING",
        "message": "Required fields are missing: [Name]",
        "fields": ["Name"]
    }
]
```

```python
def assert_salesforce_error(r: requests.Response, expected_error_code: str):
    assert r.status_code == 400
    errors = r.json()
    assert errors, "Expected errors list"
    codes = [e["errorCode"] for e in errors]
    assert expected_error_code in codes, f"Expected {expected_error_code}, got {codes}"
```

### 7.3 Raise for status

```python
r = session.get(url)
r.raise_for_status()   # raises requests.HTTPError if status >= 400
```

### 7.4 Connection errors

```python
try:
    r = session.get(url, timeout=30)
    r.raise_for_status()
except requests.ConnectionError as e:
    print(f"Network error: {e}")
except requests.Timeout:
    print("Request timed out")
except requests.HTTPError as e:
    print(f"HTTP error {e.response.status_code}: {e.response.text}")
```

---

## 8. Query Parameters

```python
# Append ?fields=Name,Phone to GET request
r = session.get(
    f"{base_url}/sobjects/Account/{account_id}",
    params={"fields": "Name,Phone,Website"},
)
# Sends: GET /sobjects/Account/001...?fields=Name%2CPhone%2CWebsite

# Multiple params
r = session.get(url, params={"q": soql, "batchSize": 200})
```

---

## 9. Request Body Formats

```python
# JSON (most Salesforce endpoints)
session.post(url, json={"Name": "Acme"})
# Automatically: Content-Type: application/json + JSON-encodes the dict

# Form data (OAuth token endpoint)
session.post(url, data={
    "grant_type":    "client_credentials",
    "client_id":     "xyz",
    "client_secret": "abc",
})
# Automatically: Content-Type: application/x-www-form-urlencoded

# Raw string body
session.post(url, data="<?xml ...?>", headers={"Content-Type": "text/xml"})

# File upload (multipart)
with open("file.csv", "rb") as f:
    session.post(url, files={"file": f})
```

---

## 10. Authentication Methods

### 10.1 Bearer token (used in this project)

```python
session.headers.update({"Authorization": f"Bearer {token}"})
```

### 10.2 Basic auth

```python
session.auth = ("username", "password")
# or per request:
session.get(url, auth=("username", "password"))
```

### 10.3 OAuth 2.0 flows

**Client Credentials (server-to-server, no user):**
```python
r = requests.post(
    "https://myorg.my.salesforce.com/services/oauth2/token",
    data={
        "grant_type":    "client_credentials",
        "client_id":     CLIENT_ID,
        "client_secret": CLIENT_SECRET,
    },
)
token = r.json()["access_token"]
```

**Username-Password (via SOAP, used in this project):**
```python
r = requests.post(
    "https://myorg.my.salesforce.com/services/Soap/u/59.0",
    data=soap_body.encode(),
    headers={"Content-Type": "text/xml; charset=UTF-8", "SOAPAction": "login"},
)
# Extract <sessionId> from XML response
```

---

## 11. Extending SalesforceApiClient — How to Add More Methods

```python
class SalesforceApiClient:
    # ... existing init and methods ...

    # Update (PATCH)
    def update_account(self, account_id: str, fields: dict) -> requests.Response:
        return self.session.patch(
            f"{self.base_url}/sobjects/Account/{account_id}",
            json=fields,
        )

    # List accounts (with query)
    def find_accounts_by_name(self, name: str) -> requests.Response:
        return self.query(
            f"SELECT Id, Name, Phone, Website FROM Account "
            f"WHERE Name = '{name}' LIMIT 10"
        )

    # Upsert by external ID
    def upsert_account(self, external_id_field: str,
                       external_id: str, fields: dict) -> requests.Response:
        return self.session.patch(
            f"{self.base_url}/sobjects/Account/{external_id_field}/{external_id}",
            json=fields,
        )

    # Generic sObject method (reusable for Contact, Opportunity, etc.)
    def create_record(self, sobject: str, fields: dict) -> requests.Response:
        return self.session.post(
            f"{self.base_url}/sobjects/{sobject}",
            json=fields,
        )

    def get_record(self, sobject: str, record_id: str) -> requests.Response:
        return self.session.get(
            f"{self.base_url}/sobjects/{sobject}/{record_id}",
        )

    def delete_record(self, sobject: str, record_id: str) -> requests.Response:
        return self.session.delete(
            f"{self.base_url}/sobjects/{sobject}/{record_id}",
        )
```

---

## 12. Composite API — Batch Multiple Calls

Salesforce supports batch operations. Instead of 5 separate HTTP calls, send 1:

```python
def composite_request(self, requests_list: list) -> requests.Response:
    return self.session.post(
        f"{self.base_url}/composite",
        json={"compositeRequest": requests_list},
    )

# Example: create Account + Contact in one call
payload = {
    "compositeRequest": [
        {
            "method":      "POST",
            "url":         "/services/data/v59.0/sobjects/Account",
            "referenceId": "newAccount",
            "body":        {"Name": "Acme Corp"},
        },
        {
            "method":      "POST",
            "url":         "/services/data/v59.0/sobjects/Contact",
            "referenceId": "newContact",
            "body": {
                "FirstName": "Alice",
                "LastName":  "Smith",
                "AccountId": "@{newAccount.id}",   # reference Account from above!
            },
        },
    ]
}
r = api.composite_request(payload["compositeRequest"])
results = r.json()["compositeResponse"]
account_id = results[0]["body"]["id"]
contact_id = results[1]["body"]["id"]
```

---

## 13. Response Time Assertions

```python
def test_api_performance(api):
    r = api.get_account("001dN...")
    assert r.elapsed.total_seconds() < 2.0, (
        f"Account GET took {r.elapsed.total_seconds():.2f}s — SLA is 2s"
    )
```

---

## 14. API Test Structure — Best Practices

```python
class TestAccountValidation:
    """
    Group related tests in a class for organisation.
    All share the module-level api fixture.
    """

    def test_name_is_required(self, api):
        r = api.create_account({"Phone": "123"})
        assert r.status_code == 400
        assert r.json()[0]["errorCode"] == "REQUIRED_FIELD_MISSING"

    def test_name_too_long(self, api):
        r = api.create_account({"Name": "A" * 256})
        assert r.status_code == 400
        assert r.json()[0]["errorCode"] == "STRING_TOO_LONG"

    def test_duplicate_name(self, api):
        name = f"Dup Test {ts()}"
        r1 = api.create_account({"Name": name})
        assert r1.status_code == 201
        id1 = r1.json()["id"]

        try:
            r2 = api.create_account({"Name": name})
            # Depending on org config: may be 201 or 400 (duplicate rules)
            if r2.status_code == 201:
                api.delete_account(r2.json()["id"])
        finally:
            api.delete_account(id1)
```

---

## 15. Quick Reference

```python
# GET
r = session.get(url)
r = session.get(url, params={"q": soql})

# POST
r = session.post(url, json=payload)

# PATCH
r = session.patch(url, json={"Phone": "new_value"})

# DELETE
r = session.delete(url)

# Common assertions
assert r.status_code == 200
assert r.status_code == 201
assert r.status_code == 204
assert r.ok
assert r.json()["id"]
assert r.json()[0]["errorCode"] == "REQUIRED_FIELD_MISSING"
assert r.elapsed.total_seconds() < 3.0

# Salesforce REST base URL
base = "https://myorg.my.salesforce.com/services/data/v59.0"
# Account endpoints
f"{base}/sobjects/Account"               # POST → create
f"{base}/sobjects/Account/{id}"          # GET, PATCH, DELETE
f"{base}/query?q=SELECT..."             # SOQL
```
