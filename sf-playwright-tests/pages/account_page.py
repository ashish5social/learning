"""
account_page.py — mirrors AccountPage.java (Page Object Model)

Side-by-side comparison of Playwright vs Selenium locator strategies is shown
inline in each method's docstring.
"""
from __future__ import annotations

import re

from playwright.sync_api import Page, expect

import config


class AccountPage:
    """
    All Salesforce Account actions in one place — same POM pattern as Java.

    Playwright vs Selenium — at a glance
    ─────────────────────────────────────
    Locators
      Java:  By.xpath("//div[contains(@class,'slds-page-header')]//a[@title='New']")
      Here:  page.get_by_title("New")

    Waiting
      Java:  wait.until(ExpectedConditions.elementToBeClickable(locator)).click()
      Here:  page.click(...)    ← auto-waits for clickability, no boilerplate

    Shadow DOM (record heading)
      Java:  XPath fails on LWC shadow roots → forced to use driver.getTitle() + regex
      Here:  page.locator("h1").inner_text()  ← Playwright pierces shadow DOM natively

    Assertions
      Java:  boolean found = driver.findElements(...).size() > 0; Assert.assertTrue(found)
      Here:  expect(locator).to_be_visible()  ← built-in retry, readable failure message
    """

    ACCOUNTS_URL = f"{config.BASE_URL}/lightning/o/Account/list"

    def __init__(self, page: Page) -> None:
        self.page = page

    # ── Navigation ────────────────────────────────────────────────────────────

    def go_to_accounts_list(self) -> None:
        self.page.goto(self.ACCOUNTS_URL)
        self.page.wait_for_url("**/Account/list**")

    # ── New Account modal ─────────────────────────────────────────────────────

    def click_new(self) -> None:
        """
        Java: wait.until(elementToBeClickable(By.xpath("//a[@title='New']..."))).click()
        Here: one line — Playwright auto-waits and get_by_title is unambiguous.
        """
        self.page.get_by_title("New").first.click()

    def select_record_type_and_next(self, record_type: str = "Business") -> None:
        """
        Java needed:
          • 3 XPath alternatives to match the radio across Salesforce markup versions
          • JS click to bypass fieldset interception (ElementClickInterceptedException)
          • Thread.sleep(800) workaround for Salesforce selection registration

        Playwright:
          • get_by_role("radio", name=...) finds by accessible label — markup-agnostic
          • No JS click needed — Playwright handles overlay interception automatically
          • wait_for_timeout(800) is still needed for Salesforce's own JS to register
        """
        name_field = self.page.locator("input[name='Name']")
        radio = self.page.get_by_role(
            "radio", name=re.compile(r"^" + re.escape(record_type), re.IGNORECASE)
        ).first

        # Wait up to 5 s for either the radio (popup present) or name field (popup skipped)
        try:
            self.page.wait_for_function(
                """() => document.querySelector('input[type="radio"]') ||
                         document.querySelector('input[name="Name"]')""",
                timeout=5_000,
            )
        except Exception:
            pass

        if name_field.is_visible():
            return  # single record type — Salesforce skipped the popup

        # SLDS visually hides the radio <input> and intercepts pointer events via fieldset.
        # Java used JavascriptExecutor.executeScript("arguments[0].click()") for the same reason.
        # evaluate("el => el.click()") is the Playwright equivalent — fires the native click
        # directly on the DOM element, bypassing overlay and visibility constraints.
        radio.evaluate("el => el.click()")
        self.page.wait_for_timeout(800)  # let Salesforce register the selection
        self.page.get_by_role("button", name="Next").click()

    def fill_account_name(self, name: str) -> None:
        """
        Java:  wait.until(visibilityOf(By.xpath("//input[@name='Name']"))).sendKeys(name)
        Here:  get_by_label finds the input via its <label> association — no XPath needed.
               Playwright auto-waits for visibility before filling.
        """
        self.page.locator("input[name='Name']").fill(name)

    def fill_phone(self, phone: str) -> None:
        if phone:
            self.page.locator("input[name='Phone']").fill(phone)

    def fill_website(self, website: str) -> None:
        if website:
            self.page.locator("input[name='Website']").fill(website)

    def click_save(self) -> None:
        self.page.get_by_role("button", name="Save", exact=True).click()

    def wait_for_save(self) -> None:
        """
        Java: wait.until(ExpectedConditions.or(visibilityOf(toast), urlContains(...)))
        Here: expect() with built-in retry — one readable line.
        """
        expect(self.page).to_have_url(re.compile(r"/lightning/r/Account/"), timeout=20_000)

    # ── Verification ──────────────────────────────────────────────────────────

    def get_account_heading(self) -> str:
        """
        Polls via page.evaluate() to read title and URL atomically in one JS call.
        Extracts the candidate name (text before the pipe) and skips transient Salesforce
        nav titles like "Lightning Experience | App" or "Salesforce | Home" that would
        otherwise pass an exact-match exclusion but reduce to a nav string after parsing.
        """
        import time
        _BAD = {"Salesforce", "Lightning Experience"}

        deadline = time.monotonic() + 20
        title = ""
        while time.monotonic() < deadline:
            state = self.page.evaluate(
                """() => ({ title: document.title, url: window.location.href })"""
            )
            t, url = state["title"], state["url"]
            if t and "/lightning/r/Account/" in url:
                # Extract the candidate (everything before the first pipe)
                candidate = re.sub(r"[\s ]+[|│｜].*$", "", t).strip()
                if candidate and candidate not in _BAD and not candidate.startswith("Loading"):
                    title = t
                    break
            self.page.wait_for_timeout(300)

        name = re.sub(r"[\s ]+[|│｜].*$", "", title).strip()
        return name or title.strip()
    # ── Composed action ───────────────────────────────────────────────────────

    def create_account(
        self,
        name: str,
        phone: str = "",
        website: str = "",
        record_type: str = "Business",
    ) -> None:
        self.go_to_accounts_list()
        self.click_new()
        self.select_record_type_and_next(record_type)
        self.fill_account_name(name)
        self.fill_phone(phone)
        self.fill_website(website)
        self.click_save()
        self.wait_for_save()
