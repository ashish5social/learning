# Python for Test Automation — What You Must Know

This document covers the Python features that appear constantly in test automation code. Skip things you already know; focus on the sections that feel unfamiliar.

---

## 1. f-Strings (Formatted String Literals)

Used everywhere for building test names, log messages, and assertions.

```python
name = "Acme Corp"
ts   = "29052026143022"

# Basic interpolation
message = f"Created account: {name}"

# Expression inside {}
message = f"Created {name!r} at {ts[:8]}"   # !r adds quotes around name

# Multi-line
url = (
    f"https://myorg.my.salesforce.com"
    f"/services/data/v59.0"
    f"/sobjects/Account/{account_id}"
)
```

---

## 2. Type Hints

You will see these in modern Python code. They are not enforced at runtime — they are documentation that your editor can check.

```python
def create_account(name: str, phone: str = "") -> dict:
    ...

def get_account_id(response: requests.Response) -> str | None:
    # str | None means: returns a string OR None
    ...

from typing import Optional
def old_style(name: Optional[str] = None) -> None:
    # Optional[str] is the old way to write str | None
    ...
```

In `sf_api_client.py`:
```python
def _payload(name: str, phone: str = "", website: str = "",
             rt_id: str | None = None) -> dict:
```
- `str | None` → either a string or None
- `dict` → a Python dictionary (no type parameter needed here)

---

## 3. Dictionaries

Salesforce API payloads are dictionaries. Know these patterns cold.

```python
# Create
payload = {"Name": "Acme", "Phone": "1234567890"}

# Add a key conditionally (pattern used in _payload())
if phone:
    payload["Phone"] = phone

# Spread / merge two dicts (Python 3.9+)
base    = {"Name": "Acme"}
extras  = {"Phone": "123", "Website": "https://acme.com"}
merged  = {**base, **extras}  # {"Name": "Acme", "Phone": "123", "Website": "..."}

# Access with default
error_code = response.json().get("errorCode", "UNKNOWN")

# Dict comprehension
fields = {k: v for k, v in raw.items() if v is not None}
```

---

## 4. try / finally — The Cleanup Pattern

Every API test uses this. `finally` runs **even if the assertion fails**, so you never leave orphan records.

```python
account_id = api.create_account(payload).json()["id"]

try:
    r = api.get_account(account_id)
    assert r.json()["Name"] == expected_name   # ← if this throws, finally still runs
finally:
    api.delete_account(account_id)             # ← always runs
```

Compare with `try / except / else / finally`:

```python
try:
    result = risky_operation()
except ValueError as e:
    print(f"Value problem: {e}")    # only if ValueError raised
except Exception as e:
    raise                           # re-raise anything else
else:
    print("Success:", result)       # only if NO exception
finally:
    cleanup()                       # ALWAYS
```

---

## 5. List and Dict from JSON

`response.json()` returns native Python objects — lists and dicts, never strings.

```python
# Salesforce 400 response body: [{"errorCode": "...", "message": "...", "fields": [...]}]
errors = response.json()          # → list of dicts
first  = errors[0]                # → {"errorCode": "...", ...}
code   = first["errorCode"]       # → "REQUIRED_FIELD_MISSING"

# Salesforce query response: {"totalSize": 1, "records": [{"Id": "012..."}]}
body    = response.json()
records = body["records"]         # → list
rt_id   = records[0]["Id"]        # → "012dN..."

# Safe access with .get()
rt_id   = records[0].get("Id")    # → None if key missing, no KeyError
```

---

## 6. Comprehensions (List / Dict / Generator)

```python
# Filter list
ids = [r["Id"] for r in records if r["Id"].startswith("001")]

# Build dict from list of tuples
headers = {k: v for k, v in [("Authorization", "Bearer xyz"), ("Accept", "application/json")]}

# Generator expression (lazy — does not build a list in memory)
names = (r["Name"] for r in records)
first_match = next((n for n in names if n.startswith("API")), None)
```

---

## 7. `*args` and `**kwargs` — Argument Unpacking

You will see this in fixture definitions and helper functions.

```python
# **kwargs unpacks a dict as keyword arguments
def create(**fields):
    return api.create_account(fields)

create(Name="Acme", Phone="123")   # same as create({"Name":"Acme","Phone":"123"})

# *args unpacks a list/tuple as positional arguments
def sum_all(*numbers):
    return sum(numbers)

sum_all(1, 2, 3)   # → 6
```

In `pytest.mark.parametrize`, each row is unpacked into test arguments automatically.

---

## 8. `with` Statement — Context Managers

Playwright uses context managers extensively.

```python
# Playwright browser lifecycle
with sync_playwright() as p:
    browser = p.chromium.launch()
    page    = browser.new_page()
    page.goto("https://example.com")
    browser.close()
# browser.close() is called automatically even if goto() throws

# File I/O
with open("config.properties") as f:
    content = f.read()
# file is closed automatically

# You can write your own:
from contextlib import contextmanager

@contextmanager
def temp_account(api, payload):
    r = api.create_account(payload)
    account_id = r.json()["id"]
    try:
        yield account_id          # pauses here; test code runs
    finally:
        api.delete_account(account_id)

# Usage:
with temp_account(api, {"Name": "Test"}) as aid:
    assert api.get_account(aid).json()["Name"] == "Test"
# deleted automatically
```

---

## 9. Decorators

Decorators modify or wrap functions. pytest uses them heavily.

```python
# @pytest.fixture — marks a function as a fixture
@pytest.fixture
def api():
    return SalesforceApiClient()

# @pytest.mark.parametrize — runs the test multiple times
@pytest.mark.parametrize("name,phone", [
    ("Acme", "111"),
    ("Globex", "222"),
])
def test_something(name, phone):
    ...

# Writing your own decorator
import functools
import time

def timer(func):
    @functools.wraps(func)     # preserves func name/docstring
    def wrapper(*args, **kwargs):
        start  = time.monotonic()
        result = func(*args, **kwargs)
        print(f"{func.__name__} took {time.monotonic()-start:.2f}s")
        return result
    return wrapper

@timer
def slow_test():
    time.sleep(1)
```

---

## 10. `re` Module — Regular Expressions

Used in `account_page.py` to strip the Salesforce page title.

```python
import re

# Strip everything from | onwards (including the pipe itself)
title = "Acme Corporation | Salesforce"
name  = re.sub(r"[\s ]+[|│｜].*$", "", title).strip()
# name → "Acme Corporation"

# Search for a pattern
m = re.search(r"<sessionId>([^<]+)</sessionId>", xml_body)
if m:
    session_id = m.group(1)   # captured group

# Match at start of string
if re.match(r"^Business", label, re.IGNORECASE):
    ...

# Compile for reuse (faster in loops)
BAD_TITLE = re.compile(r"^(Salesforce|Lightning Experience|Loading)")
if BAD_TITLE.match(candidate):
    continue
```

---

## 11. `datetime` — Timestamps for Unique Test Data

```python
from datetime import datetime

def ts() -> str:
    return datetime.now().strftime("%d%m%Y%H%M%S")   # "29052026143022"

# Parse back if you need to compare
dt = datetime.strptime("29052026143022", "%d%m%Y%H%M%S")

# Common format codes:
# %Y  → 4-digit year (2026)
# %m  → month 01-12
# %d  → day 01-31
# %H  → hour 00-23
# %M  → minute 00-59
# %S  → second 00-59
```

---

## 12. `sys.path` — Making Modules Importable

In `test_account_api.py`:
```python
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
```

This adds the project root to the Python module search path so `from api.sf_api_client import SalesforceApiClient` works regardless of where you run pytest from.

**Better modern approach:** Add `conftest.py` at project root (an empty file is enough). pytest automatically adds its directory to `sys.path`. This is why `tests/conftest.py` exists.

---

## 13. `__init__.py` — Making Directories into Packages

An empty `__init__.py` in a folder tells Python "this folder is a package" so you can import from it:

```
api/
├── __init__.py          ← empty, required
└── sf_api_client.py
```

Without `__init__.py`: `from api.sf_api_client import SalesforceApiClient` fails with `ModuleNotFoundError`.

---

## 14. Assertions — Python's `assert` vs pytest's `assert`

Python's built-in `assert`:
```python
assert condition, "message shown if it fails"
assert account_id, "Expected non-empty account ID"
assert r.status_code == 201, f"Expected 201, got {r.status_code}:\n{r.text}"
```

pytest rewrites `assert` statements to show detailed diffs:
```
AssertionError: Expected 201, got 400:
[{"errorCode": "REQUIRED_FIELD_MISSING", ...}]
```

Never use `assertEqual`, `assertTrue` etc. in pytest (those are unittest-style). Just use plain `assert`. pytest makes the output excellent.

---

## Quick Reference Cheat Sheet

| Pattern | Code |
|---------|------|
| Timestamp | `datetime.now().strftime("%d%m%Y%H%M%S")` |
| Unique name | `f"Test Account {ts()}"` |
| Build payload | `{"Name": name, "Phone": phone}` |
| Add conditionally | `if phone: p["Phone"] = phone` |
| Read JSON key | `response.json()["id"]` |
| Safe JSON key | `response.json().get("id")` |
| Strip title | `re.sub(r"[|│].*$", "", title).strip()` |
| Always cleanup | `try: ... finally: api.delete(id)` |
| Filter list | `[x for x in items if x["active"]]` |

---

## Practice Exercise

Open a Python REPL (`python3`) and try:

```python
import re
from datetime import datetime

# 1. Build a unique account name
ts = datetime.now().strftime("%d%m%Y%H%M%S")
name = f"Practice Account {ts}"
print(name)

# 2. Build a payload with conditional fields
def payload(name, phone=None, website=None):
    p = {"Name": name}
    if phone:   p["Phone"]   = phone
    if website: p["Website"] = website
    return p

print(payload("Acme"))
print(payload("Acme", phone="123"))
print(payload("Acme", phone="123", website="https://acme.com"))

# 3. Strip a Salesforce title
titles = [
    "Acme Corporation | Salesforce",
    "Lightning Experience | Sales",
    "Loading...",
]
for t in titles:
    candidate = re.sub(r"[\s]+[|│].*$", "", t).strip()
    print(repr(candidate))
```
