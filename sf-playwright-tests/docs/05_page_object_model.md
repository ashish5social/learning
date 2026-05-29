# Page Object Model (POM) — Design Pattern Deep Dive

The Page Object Model is the most important design pattern in UI test automation. It is the difference between a test suite that falls apart when the UI changes and one that requires only a one-line fix.

---

## 1. The Problem POM Solves

Without POM, tests look like this:

```python
def test_create_account_1(page):
    page.goto("https://myorg.my.salesforce.com/lightning/o/Account/list")
    page.get_by_role("button", name="New").click()
    page.wait_for_timeout(1000)
    page.get_by_role("radio", name=re.compile(r"^Business")).first.evaluate("el => el.click()")
    page.get_by_role("button", name="Next").click()
    page.locator("input[name='Name']").fill("Acme")
    page.locator("input[name='Phone']").fill("1234567890")
    page.get_by_role("button", name="Save", exact=True).click()
    # ... assert ...

def test_create_account_2(page):
    # EXACT SAME NAVIGATION AND FORM FILLING DUPLICATED
    page.goto("https://myorg.my.salesforce.com/lightning/o/Account/list")
    page.get_by_role("button", name="New").click()
    # ...
```

**Problems:**
- Duplication: same selectors in 10 test files
- When Salesforce changes a selector, you fix it in 10 places
- Tests mix "how to operate the UI" with "what to assert"
- Tests are hard to read — you can't tell what they're testing at a glance

---

## 2. What POM Looks Like

```python
# pages/account_page.py — ONLY knows HOW to operate the UI
class AccountPage:
    def __init__(self, page):
        self.page = page

    def go_to_accounts_list(self):
        self.page.goto(".../lightning/o/Account/list")

    def click_new(self):
        self.page.get_by_role("button", name="New").click()

    def fill_account_name(self, name: str):
        self.page.locator("input[name='Name']").fill(name)

    def click_save(self):
        self.page.get_by_role("button", name="Save", exact=True).click()

    def get_account_heading(self) -> str:
        # ... poll for stable title ...
        return title

# tests/test_account_creation.py — ONLY knows WHAT to assert
def test_create_account(sf_page):
    account = AccountPage(sf_page)
    account.go_to_accounts_list()
    account.click_new()
    account.select_record_type_and_next("Business")
    account.fill_account_name("Acme Corp")
    account.click_save()
    assert account.get_account_heading() == "Acme Corp"
```

Now when Salesforce changes "Save" to "Save Record", you fix it **once** in `account_page.py` and all tests that call `click_save()` are fixed automatically.

---

## 3. Anatomy of a Good Page Object

```python
import re
import time
from playwright.sync_api import Page, expect

class AccountPage:
    """
    Page Object for Salesforce Account pages.

    Covers:
    - Account list view
    - New Account modal (record type selection + form)
    - Account detail/record page
    """

    def __init__(self, page: Page) -> None:
        self.page = page

    # ══════════════════════════════════════════
    # LOCATORS — define here, use in methods
    # Change a selector once → all methods updated
    # ══════════════════════════════════════════

    @property
    def new_button(self):
        return self.page.get_by_role("button", name="New")

    @property
    def name_input(self):
        return self.page.locator("input[name='Name']")

    @property
    def phone_input(self):
        return self.page.locator("input[name='Phone']")

    @property
    def website_input(self):
        return self.page.locator("input[name='Website']")

    @property
    def save_button(self):
        return self.page.get_by_role("button", name="Save", exact=True)

    @property
    def next_button(self):
        return self.page.get_by_role("button", name="Next")

    # ══════════════════════════════════════════
    # ACTIONS — one business action = one method
    # ══════════════════════════════════════════

    def go_to_accounts_list(self) -> None:
        self.page.goto(f"{config.BASE_URL}/lightning/o/Account/list")
        self.page.wait_for_timeout(config.SLOW_MO_MS)

    def click_new(self) -> None:
        self.new_button.click()
        self.page.wait_for_timeout(config.SLOW_MO_MS)

    def select_record_type_and_next(self, record_type: str = "Business") -> None:
        radio = self.page.get_by_role(
            "radio", name=re.compile(rf"^{re.escape(record_type)}", re.IGNORECASE)
        ).first
        radio.evaluate("el => el.click()")
        self.next_button.click()
        self.page.wait_for_timeout(config.SLOW_MO_MS)

    def fill_account_name(self, name: str) -> None:
        self.name_input.fill(name)
        self.page.wait_for_timeout(config.SLOW_MO_MS)

    def fill_phone(self, phone: str) -> None:
        self.phone_input.fill(phone)

    def fill_website(self, website: str) -> None:
        self.website_input.fill(website)

    def click_save(self) -> None:
        self.save_button.click()
        self.page.wait_for_timeout(config.SLOW_MO_MS)

    # ══════════════════════════════════════════
    # QUERIES — read state from the page
    # ══════════════════════════════════════════

    def get_account_heading(self) -> str:
        _BAD = {"Salesforce", "Lightning Experience"}
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            state = self.page.evaluate(
                "() => ({ title: document.title, url: window.location.href })"
            )
            t, url = state["title"], state["url"]
            if t and "/lightning/r/Account/" in url:
                candidate = re.sub(r"[\s ]+[|│｜].*$", "", t).strip()
                if candidate and candidate not in _BAD and not candidate.startswith("Loading"):
                    return candidate
            self.page.wait_for_timeout(300)
        return ""

    # ══════════════════════════════════════════
    # COMPOSED WORKFLOWS — chain multiple actions
    # ══════════════════════════════════════════

    def create_account(
        self,
        name: str,
        phone: str = "",
        website: str = "",
        record_type: str = "Business",
    ) -> str:
        """
        Full account creation workflow.
        Returns the page heading after save.
        """
        self.go_to_accounts_list()
        self.click_new()
        self.select_record_type_and_next(record_type)
        self.fill_account_name(name)
        if phone:   self.fill_phone(phone)
        if website: self.fill_website(website)
        self.click_save()
        return self.get_account_heading()
```

---

## 4. Three-Layer Architecture

```
Tests        → WHAT to test (business rules, assertions)
Pages        → HOW to operate the UI (actions, locators)
Config/Auth  → WHERE and as WHOM (URLs, credentials, tokens)
```

```python
# Layer 3: Test — WHAT
def test_create_account(sf_page):
    account = AccountPage(sf_page)
    heading = account.create_account("Acme Corp", phone="1234567890")
    assert heading == "Acme Corp"

# Layer 2: Page — HOW  (account_page.py)
def create_account(self, name, phone="", ...):
    self.go_to_accounts_list()
    self.click_new()
    ...

# Layer 1: Config — WHERE (config.py / config.properties)
BASE_URL = "https://myorg.my.salesforce.com"
```

---

## 5. When to Create a New Page Object

Create a separate Page Object for each **conceptually different page or component**:

| Page Object | Covers |
|------------|--------|
| `LoginPage` | Login form, MFA, frontdoor redirect |
| `AccountPage` | Account list, New Account form, Account detail |
| `ContactPage` | Contact list, New Contact form, Contact detail |
| `OpportunityPage` | Opportunity list, stages, close date |
| `NavigationBar` | App launcher, navigation links, search |
| `NewRecordModal` | Generic record-type selection + Next button |

**Signs you need to split a Page Object:**
- It's over 200 lines
- It has methods for completely unrelated parts of the app
- Two different tests use completely different subsets of its methods

---

## 6. Component Objects

For reusable UI components (like the record-type modal, the toast message, or the global search bar), extract a separate "Component Object":

```python
class ToastComponent:
    """The Salesforce success/error toast notification."""

    def __init__(self, page: Page) -> None:
        self.page = page

    @property
    def container(self):
        return self.page.locator(".slds-notify_container")

    @property
    def title(self):
        return self.page.locator(".slds-notify__title")

    def wait_for_success(self, timeout: int = 10000) -> str:
        self.container.wait_for(state="visible", timeout=timeout)
        return self.title.text_content()

    def wait_for_error(self, timeout: int = 10000) -> str:
        self.page.locator(".slds-notify--error").wait_for(state="visible", timeout=timeout)
        return self.title.text_content()

    def dismiss(self) -> None:
        self.page.locator(".slds-notify__close").click()


class RecordTypeModal:
    """The 'Select a Record Type' modal that appears when clicking New."""

    def __init__(self, page: Page) -> None:
        self.page = page

    def select(self, record_type: str) -> None:
        radio = self.page.get_by_role(
            "radio",
            name=re.compile(rf"^{re.escape(record_type)}", re.IGNORECASE),
        ).first
        radio.evaluate("el => el.click()")

    def click_next(self) -> None:
        self.page.get_by_role("button", name="Next").click()


# Usage in AccountPage
class AccountPage:
    def __init__(self, page):
        self.page  = page
        self.toast = ToastComponent(page)
        self.modal = RecordTypeModal(page)

    def click_new(self):
        self.page.get_by_role("button", name="New").click()

    def select_record_type_and_next(self, record_type="Business"):
        self.modal.select(record_type)
        self.modal.click_next()

    def click_save(self):
        self.page.get_by_role("button", name="Save", exact=True).click()
        # Check for error toast
        # self.toast.wait_for_success()  ← you could add this
```

---

## 7. Fixtures + Page Objects

Wire your Page Objects into fixtures so tests are clean:

```python
# conftest.py
import pytest
from pages.account_page import AccountPage

@pytest.fixture
def account_page(sf_page):
    return AccountPage(sf_page)

# test_account_creation.py
def test_create_account(account_page):
    heading = account_page.create_account("Acme Corp", phone="1234567890")
    assert heading == "Acme Corp"
```

The test no longer constructs the Page Object — the fixture handles it.

---

## 8. Base Page — Shared Behaviour

When you have many Page Objects, put shared behaviour in a `BasePage`:

```python
# pages/base_page.py
import time
import re
import config
from playwright.sync_api import Page

class BasePage:
    def __init__(self, page: Page) -> None:
        self.page = page

    def pause(self) -> None:
        """Pause for SLOW_MO_MS milliseconds between actions."""
        self.page.wait_for_timeout(config.SLOW_MO_MS)

    def wait_for_url(self, pattern: str) -> None:
        self.page.wait_for_url(pattern)

    def current_url(self) -> str:
        return self.page.url

    def take_screenshot(self, name: str) -> None:
        self.page.screenshot(path=f"screenshots/{name}.png")

    def get_stable_title(self, url_fragment: str, bad_titles: set) -> str:
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            state = self.page.evaluate(
                "() => ({ title: document.title, url: window.location.href })"
            )
            t, url = state["title"], state["url"]
            if t and url_fragment in url:
                candidate = re.sub(r"[\s ]+[|│｜].*$", "", t).strip()
                if candidate and candidate not in bad_titles and not candidate.startswith("Loading"):
                    return candidate
            self.page.wait_for_timeout(300)
        return ""


# pages/account_page.py
from pages.base_page import BasePage

class AccountPage(BasePage):
    def get_account_heading(self) -> str:
        return self.get_stable_title(
            url_fragment="/lightning/r/Account/",
            bad_titles={"Salesforce", "Lightning Experience"},
        )
```

---

## 9. Anti-Patterns to Avoid

```python
# ❌ Selector leak — test knows about selectors
def test_bad(sf_page):
    sf_page.locator("input[name='Name']").fill("Acme")  # ← selector in test!

# ✅ Selector encapsulated in Page Object
def test_good(account_page):
    account_page.fill_account_name("Acme")

# ❌ Assertion in Page Object
class BadPage:
    def fill_name_and_assert(self, name):
        self.name_input.fill(name)
        assert self.name_input.input_value() == name  # ← assertion in POM!

# ✅ Actions in POM, assertions in test
class GoodPage:
    def fill_name(self, name):
        self.name_input.fill(name)

def test_name(account_page):
    account_page.fill_name("Acme")
    assert account_page.name_input.input_value() == "Acme"

# ❌ Sleep instead of waiting
def click_new(self):
    self.new_button.click()
    time.sleep(3)   # ← arbitrary sleep is a lie

# ✅ Explicit state wait
def click_new(self):
    self.new_button.click()
    self.page.locator(".modal").wait_for(state="visible")   # wait for what you need
```

---

## 10. POM for API Tests — the ApiClient Pattern

POM is not just for UI. Apply the same principle to API clients:

```python
# api/sf_api_client.py — knows HOW to call the API
class SalesforceApiClient:
    def create_account(self, fields): ...
    def get_account(self, id): ...
    def delete_account(self, id): ...

# tests/api/test_account_api.py — knows WHAT to assert
def test_create_account(api):
    r = api.create_account({"Name": "Acme"})
    assert r.status_code == 201            # test-level assertion
    assert r.json()["id"]                  # test-level assertion
```

When Salesforce changes the API version from `v59.0` to `v60.0`, you update it once in `sf_api_client.py`, not in every test.

---

## Summary

| Principle | In Practice |
|-----------|-------------|
| One POM class per page/component | `AccountPage`, `ContactPage`, `LoginPage` |
| Locators are properties | `@property def name_input(self): return self.page.locator(...)` |
| Actions are methods | `def fill_account_name(self, name)` |
| No assertions in POM | POM acts; tests assert |
| Composed workflows as methods | `def create_account(self, name, phone)` |
| BasePage for shared code | `pause()`, `get_stable_title()`, `take_screenshot()` |
| Wire via fixtures | `@pytest.fixture def account_page(sf_page): return AccountPage(sf_page)` |
