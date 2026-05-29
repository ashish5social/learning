"""
conftest.py — mirrors BaseTest.java

Java's @BeforeClass/@AfterClass becomes a pytest class-scoped fixture.

Key differences from Java:
  - Browser ALWAYS closes after the fixture (Python's context manager guarantees it).
    Java needed @AfterClass(alwaysRun=true) to get the same guarantee.
  - No explicit WebDriverWait — Playwright auto-waits internally.
  - Login detection and frontdoor bypass are the same two-step logic as Java.
"""
import pytest
from playwright.sync_api import Page, sync_playwright

import config
import sf_auth


@pytest.fixture(scope="class")
def sf_page():
    """
    One browser session per test class — equivalent to Java's BaseTest setUp/tearDown.

    Using sync_playwright() as a context manager means the browser is ALWAYS
    closed when the fixture tears down, even if a test or @BeforeClass equivalent
    raises an exception.  Java needed @AfterClass(alwaysRun=true) for this.
    """
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=config.HEADLESS, slow_mo=50)
        context = browser.new_context()
        page = context.new_page()
        _login(page)
        yield page
        # browser.close() is implicit — sync_playwright().__exit__ handles it


# ── Login helpers ─────────────────────────────────────────────────────────────

def _login(page: Page) -> None:
    """
    Mirrors BaseTest.login():
      1. Standard form login.
      2. Detect email-verification page.
      3. If verification shown, bypass via frontdoor URL (OAuth/SOAP token).
    """
    # Step 1: standard login form
    page.goto(config.BASE_URL)
    page.locator("#username").fill(config.USERNAME)
    page.locator("input[name='pw']").fill(config.PASSWORD)
    page.locator("#Login").click()

    # Wait for the post-login redirect to settle.
    # Playwright: one wait_for_function call.
    # Java: wait.until(ExpectedConditions.or(urlContains(...), urlContains(...), ...))
    page.wait_for_function(
        """() => {
            const url = window.location.href;
            return url.includes('lightning/page/home') ||
                   url.includes('verify') ||
                   url.includes('identity') ||
                   url.includes('challenge');
        }""",
        timeout=config.WAIT_TIMEOUT,
    )

    # Step 2: frontdoor bypass if verification page detected
    if _needs_frontdoor_bypass(page):
        page.goto(sf_auth.get_frontdoor_url())
        page.wait_for_url("**/lightning/page/home**", timeout=config.WAIT_TIMEOUT)


def _needs_frontdoor_bypass(page: Page) -> bool:
    """Mirrors auth.py::needs_frontdoor_bypass() and BaseTest.needsFrontdoorBypass()"""
    url = page.url.lower()
    if any(s in url for s in ("verify", "identity", "challenge")):
        return True
    try:
        return page.locator(
            "button[value='Verify'], input[value='Verify']"
        ).is_visible(timeout=2_000)
    except Exception:
        return False
