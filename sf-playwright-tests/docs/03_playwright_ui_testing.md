# Playwright UI Testing — Deep Dive

Playwright is a browser automation library that controls Chromium, Firefox, and WebKit. It is the modern successor to Selenium for Python, with auto-waiting, strict mode, and a much better API.

---

## 1. Core Concepts

| Concept | Description |
|---------|-------------|
| `Playwright` | The top-level object — launches browsers |
| `Browser` | A browser instance (Chromium, Firefox, WebKit) |
| `BrowserContext` | An isolated browser session (like an incognito window) |
| `Page` | A single browser tab |
| `Locator` | A reference to one (or more) elements — lazy, auto-waiting |
| `ElementHandle` | A concrete DOM handle (avoid: locators are better) |

**Key insight:** A `Locator` does NOT immediately find the element in the DOM. It stores the query. When you call `.click()`, `.fill()`, `.text_content()` etc., Playwright **waits** for the element to appear, become stable, and be interactable. This is why most Playwright tests don't need explicit `sleep()` calls.

---

## 2. Launching Playwright (sync vs async)

```python
# Sync API (used in this project — simpler, works great with pytest)
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    page    = browser.new_page()
    page.goto("https://example.com")
    browser.close()

# Async API (for FastAPI, asyncio — more complex)
import asyncio
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page    = await browser.new_page()
        await page.goto("https://example.com")
        await browser.close()

asyncio.run(main())
```

**In this project:** `pytest-playwright` provides the `page` fixture automatically. You rarely call `sync_playwright()` yourself — the fixture handles it.

---

## 3. Locators — Finding Elements

### 3.1 Role-based locators (preferred)

```python
# Buttons
page.get_by_role("button", name="Save")
page.get_by_role("button", name="Save", exact=True)   # exact match only

# Links
page.get_by_role("link", name="New Account")

# Text fields (input associated with a label)
page.get_by_role("textbox", name="Account Name")

# Radio buttons
page.get_by_role("radio", name="Business")
page.get_by_role("radio", name=re.compile(r"^Business", re.IGNORECASE))

# Checkboxes
page.get_by_role("checkbox", name="Active")

# Headings
page.get_by_role("heading", name="Acme Corporation")

# Combobox (select/dropdown)
page.get_by_role("combobox", name="Industry")
```

Why role-based? It mirrors how users perceive the UI, not the implementation. A `<button>` and a `<div role="button">` are both found by `get_by_role("button")`.

### 3.2 Label-based

```python
page.get_by_label("Account Name")   # finds <input> associated with <label>Account Name</label>
```

**Caveat with Salesforce:** Column headers (`<th aria-label="Account Name">`) also match. Use `locator("input[name='Name']")` when this is ambiguous.

### 3.3 Text-based

```python
page.get_by_text("Complete this field")          # partial match
page.get_by_text("Complete this field", exact=True)  # exact
page.locator("text=Complete this field")         # same
```

### 3.4 CSS selectors

```python
page.locator("input[name='Name']")               # attribute selector
page.locator("input[name='Phone']")
page.locator(".slds-has-error")                  # class selector
page.locator("#recordId")                        # id selector
page.locator("button.slds-button")               # tag + class
page.locator("[data-id='account-name']")         # data attribute
```

### 3.5 XPath (last resort)

```python
page.locator("//button[text()='Save']")
page.locator("xpath=//input[@name='Name']")
```

XPath is fragile — avoid unless CSS/role locators don't work.

### 3.6 Chaining locators (narrow scope)

```python
# Find a Save button only inside the record-form (not in the header)
form = page.locator("div.record-form")
save = form.get_by_role("button", name="Save", exact=True)
save.click()
```

This prevents strict-mode violations when the same locator matches multiple elements.

---

## 4. Strict Mode

Playwright enforces **strict mode**: if a locator matches more than one element, it throws `Error: strict mode violation`. This is different from Selenium which silently uses the first match.

```python
# Suppose "Save" matches both "Save" and "Save & New":
page.get_by_role("button", name="Save").click()
# → Error: strict mode violation: "Save" resolved to 2 elements

# Fix options:
page.get_by_role("button", name="Save", exact=True).click()   # exact match
page.get_by_role("button", name="Save").first.click()         # explicitly first
page.get_by_role("button", name="Save").nth(0).click()        # by index
page.locator("button:has-text('Save')").last.click()          # last
```

---

## 5. Actions on Locators

```python
loc = page.locator("input[name='Name']")

loc.click()                     # click
loc.fill("Acme Corporation")    # clear + type
loc.type("Acme Corporation")    # type character by character (triggers keydown events)
loc.press("Tab")                # press a key
loc.press("Enter")
loc.clear()                     # clear field content

loc.check()                     # check a checkbox
loc.uncheck()                   # uncheck
loc.select_option("Australia")  # select from <select>

loc.hover()                     # move mouse over element
loc.focus()                     # focus without clicking
loc.scroll_into_view_if_needed()

# Get values
text    = loc.text_content()    # all text content (including hidden)
value   = loc.input_value()     # input field value
inner   = loc.inner_html()      # HTML inside the element
attrib  = loc.get_attribute("aria-label")
is_vis  = loc.is_visible()
is_dis  = loc.is_disabled()
is_chk  = loc.is_checked()
count   = loc.count()           # how many elements match
```

---

## 6. Waiting — The Most Important Concept

**Playwright's auto-wait:** Every action on a Locator waits for:
1. The element to be attached to the DOM
2. The element to be visible
3. The element to be stable (not animating)
4. The element to be enabled (not disabled)
5. The element to be editable (for fill/type)
6. The element to receive the event (not obscured)

This means `page.locator("button").click()` will wait up to the default timeout (30s) before failing. You almost never need explicit waits.

### 6.1 Explicit waits

```python
# Wait for element state
page.locator(".spinner").wait_for(state="hidden")       # wait until spinner disappears
page.locator(".success-toast").wait_for(state="visible")  # wait until toast appears
page.locator("button").wait_for(state="enabled")

# Wait for navigation
page.wait_for_url("**/Account/**")       # glob pattern
page.wait_for_url(re.compile(r"/Account/\w+/view"))  # regex

# Wait for load state
page.wait_for_load_state("networkidle")   # no network requests for 500ms
page.wait_for_load_state("domcontentloaded")
page.wait_for_load_state("load")

# Wait with timeout override
page.locator(".slow-element").wait_for(state="visible", timeout=60000)  # 60s
```

### 6.2 Page.evaluate — synchronous JS execution

```python
# Run JavaScript and return the result to Python
title = page.evaluate("document.title")
url   = page.evaluate("window.location.href")

# Return multiple values atomically
state = page.evaluate("() => ({ title: document.title, url: window.location.href })")
# state → {"title": "Acme | Salesforce", "url": "https://..."}

# Interact with a hidden element (bypass overlay)
page.locator("input[type='radio']").evaluate("el => el.click()")
```

### 6.3 wait_for_function — poll until JS condition

```python
# Wait until a JS condition is true
page.wait_for_function(
    "window.location.href.includes('/Account/')"
)

# With a timeout
page.wait_for_function(
    "document.title !== 'Lightning Experience'",
    timeout=20000
)
```

### 6.4 Python polling loop (used in get_account_heading)

When Playwright's built-in waits aren't enough (e.g., the Salesforce title flicker problem), poll manually:

```python
import time

def get_account_heading(page) -> str:
    _BAD = {"Salesforce", "Lightning Experience"}
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        state = page.evaluate(
            "() => ({ title: document.title, url: window.location.href })"
        )
        t, url = state["title"], state["url"]
        if t and "/lightning/r/Account/" in url:
            candidate = re.sub(r"[\s]+[|│].*$", "", t).strip()
            if candidate and candidate not in _BAD and not candidate.startswith("Loading"):
                return candidate
        page.wait_for_timeout(300)
    return ""
```

---

## 7. Assertions — `expect()`

pytest-playwright provides `expect()` for synchronous assertions with built-in retrying:

```python
from playwright.sync_api import expect

expect(page.locator("h1")).to_have_text("Acme Corporation")
expect(page.locator("h1")).to_contain_text("Acme")
expect(page.locator("button")).to_be_visible()
expect(page.locator("button")).to_be_enabled()
expect(page.locator("input")).to_be_disabled()
expect(page.locator("input")).to_have_value("9876543210")
expect(page.locator(".error")).to_be_hidden()
expect(page).to_have_title(re.compile("Acme"))
expect(page).to_have_url(re.compile("/Account/"))
```

`expect()` retries the assertion for up to 5 seconds (configurable) — it doesn't just check once and fail.

```python
# Configure timeout for one assertion
expect(page.locator("h1")).to_have_text("Acme", timeout=15000)
```

**When to use `expect()` vs `assert`:**
- Use `expect()` for DOM state (element visible, text matches, etc.) — it retries
- Use `assert` for Python-side values (strings, ints) — no retry needed

---

## 8. Shadow DOM — The Salesforce Challenge

Salesforce Lightning uses Web Components with Shadow DOM. Elements inside a shadow root are invisible to regular CSS selectors.

**Playwright automatically pierces Shadow DOM** — you don't need special handling for most cases. `page.locator("input[name='Name']")` works even if the input is inside a shadow root.

However, if you need to explicitly pierce:
```python
# >> pierces shadow DOM
page.locator("my-component >> input[name='Name']")

# evaluate can always access shadow DOM via JS
page.evaluate("""
    document.querySelector('my-component')
            .shadowRoot
            .querySelector('input[name="Name"]')
            .value
""")
```

For Salesforce SLDS radio buttons (hidden behind overlays):
```python
radio = page.get_by_role("radio", name=re.compile(r"^Business", re.IGNORECASE)).first
radio.evaluate("el => el.click()")   # bypass the overlay via JS click
```

---

## 9. Screenshots

```python
# Screenshot of the full page
page.screenshot(path="screenshots/full_page.png", full_page=True)

# Screenshot of a specific element
page.locator("h1").screenshot(path="screenshots/heading.png")

# In a test — take screenshot on failure (do in teardown)
@pytest.fixture
def sf_page(browser, frontdoor_url):
    context = browser.new_context()
    page    = context.new_page()
    page.goto(frontdoor_url)
    yield page
    # Teardown — runs after the test
    if request.node.rep_call.failed:           # if test failed
        page.screenshot(path=f"screenshots/{request.node.name}.png")
    context.close()
```

---

## 10. Network Interception

Playwright can intercept and mock network requests — very powerful for UI tests that should not hit a real API:

```python
# Abort all image requests (speed up tests)
page.route("**/*.{png,jpg,gif}", lambda route: route.abort())

# Mock an API response
def handle(route):
    route.fulfill(
        status=200,
        content_type="application/json",
        body='{"id": "001fake", "success": true}',
    )

page.route("**/sobjects/Account", handle)

# Record and replay (Playwright HAR)
page.route_from_har("tests/fixtures/account_create.har", not_found="abort")
```

---

## 11. Tracing — Record Everything for Debugging

```python
context = browser.new_context()
context.tracing.start(screenshots=True, snapshots=True, sources=True)

page = context.new_page()
# ... run your test ...

context.tracing.stop(path="trace.zip")
```

View the trace:
```bash
playwright show-trace trace.zip
```

The Playwright Trace Viewer shows every action, screenshot, network request, and DOM snapshot. It's invaluable for debugging flaky tests.

---

## 12. Multi-Tab and Popups

```python
# Wait for a new tab to open
with page.expect_popup() as popup_info:
    page.locator("a[target='_blank']").click()
popup = popup_info.value
popup.wait_for_load_state()
print(popup.title())

# Wait for a dialog (alert/confirm/prompt)
page.on("dialog", lambda dialog: dialog.accept())
page.locator("button#trigger-alert").click()
```

---

## 13. Keyboard and Mouse

```python
# Keyboard
page.keyboard.press("Tab")
page.keyboard.press("Escape")
page.keyboard.type("hello world")
page.keyboard.press("Control+a")   # Ctrl+A (Cmd+A on Mac → use Meta)

# Mouse
page.mouse.move(100, 200)
page.mouse.click(100, 200)
page.mouse.dblclick(100, 200)
page.mouse.drag(100, 200, 300, 400)

# Hover (with locator — preferred)
page.locator("nav").hover()
```

---

## 14. Page Object Pattern — Applied to Playwright

See `pages/account_page.py` in this project. Key principle:

```python
class AccountPage:
    def __init__(self, page):
        self.page = page

    # ALL locators defined as properties — easy to update when selectors change
    @property
    def name_input(self):
        return self.page.locator("input[name='Name']")

    @property
    def save_button(self):
        return self.page.get_by_role("button", name="Save", exact=True)

    # Actions — one business action = one method
    def fill_account_name(self, name: str):
        self.name_input.fill(name)

    def save(self):
        self.save_button.click()
```

---

## 15. Slow-Mo

For debugging or demo runs, slow down every action:

```python
browser = playwright.chromium.launch(
    headless=False,
    slow_mo=500   # 500ms pause between every action
)
```

In this project, `SLOW_MO_MS` from `config.properties` is used for manual pauses between logical steps (not every action). They serve a different purpose: giving Salesforce's LWC components time to re-render after navigation.

---

## Common Errors and Fixes

| Error | Cause | Fix |
|-------|-------|-----|
| `strict mode violation: resolved to 2 elements` | Locator matches multiple elements | Add `exact=True`, `.first`, or narrow the selector |
| `TimeoutError: waiting for locator...` | Element never appeared | Check selector; add `page.wait_for_load_state()` before action |
| `Element is outside of the viewport` | Can't click | `scroll_into_view_if_needed()` or `.evaluate("el => el.click()")` |
| `Element is not visible` | Hidden element | Use `.evaluate("el => el.click()")` for intentionally hidden inputs |
| `navigation` timeout | Page took too long | Increase `page.set_default_navigation_timeout(60000)` |

---

## Quick Reference

```python
# Locate
page.locator("css_selector")
page.get_by_role("button", name="Save", exact=True)
page.get_by_label("Account Name")
page.get_by_text("Error message")
page.get_by_placeholder("Search...")
locator.filter(has_text="Acme")  # narrow an existing locator

# Act
locator.click()
locator.fill("text")
locator.press("Enter")
locator.select_option("value")
locator.evaluate("el => el.click()")  # JS click (bypass overlay)

# Assert (with retry)
expect(locator).to_be_visible()
expect(locator).to_have_text("expected")
expect(locator).to_have_value("expected")
expect(page).to_have_url(re.compile("Account"))

# Wait
locator.wait_for(state="visible")
page.wait_for_url("**/Account/**")
page.wait_for_load_state("networkidle")
page.wait_for_timeout(500)   # use sparingly — prefer state waits

# Debug
page.screenshot(path="debug.png")
page.pause()                 # opens Playwright Inspector (only in headful mode)
```
