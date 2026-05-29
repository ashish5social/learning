"""
test_account_creation.py — mirrors AccountCreationTest.java

Playwright vs Selenium advantages visible right in the test code:

1. @pytest.mark.parametrize vs @DataProvider + Object[][]:
   Parametrize is inline — no separate provider method, no casting.

2. expect(locator).to_be_visible() vs driver.findElements(...).size() > 0:
   Playwright assertions auto-retry until the condition is met or timeout,
   and produce a clear failure message showing what was expected vs found.

3. Fixture teardown is always guaranteed:
   Java needed @AfterClass(alwaysRun=true) so the browser closes on failure.
   Pytest fixture teardown always runs — no annotation required.

4. Less boilerplate per test:
   No 'new AccountPage(driver, wait)' — just AccountPage(sf_page).
   No explicit WebDriverWait passed around — Playwright handles it internally.
"""
from datetime import datetime

import pytest
from playwright.sync_api import expect

from pages.account_page import AccountPage


def ts() -> str:
    """DDMMYYYYHHmmss timestamp — mirrors Java's ts() helper."""
    return datetime.now().strftime("%d%m%Y%H%M%S")


class TestAccountCreation:

    # ── Test 1: create account with all fields ────────────────────────────────

    def test_create_basic_account(self, sf_page):
        acct = AccountPage(sf_page)
        name = f"Selenium Test Account {ts()}"
        acct.create_account(name, phone="9876543210", website="https://selenium-test.com")
        assert acct.get_account_heading() == name

    # ── Test 2: create account with name only ─────────────────────────────────

    def test_create_account_name_only(self, sf_page):
        acct = AccountPage(sf_page)
        name = f"Minimal Account {ts()}"
        acct.create_account(name)
        assert acct.get_account_heading() == name

    # ── Test 3: data-driven — multiple accounts ───────────────────────────────
    #
    # Java required a separate @DataProvider method returning Object[][]:
    #   @DataProvider(name="accountData")
    #   public Object[][] accountData() { return new Object[][] { ... }; }
    #
    # Playwright/pytest: inline with @pytest.mark.parametrize — no separate method,
    # no Object array, no type casting inside the test.

    @pytest.mark.parametrize("name,phone,website", [
        ("Acme Corporation",  "1111111111", "https://acme.com"),
        ("Globex Industries", "2222222222", "https://globex.com"),
        ("Initech Solutions", "3333333333", "https://initech.com"),
    ])
    def test_create_multiple_accounts(self, sf_page, name, phone, website):
        acct = AccountPage(sf_page)
        unique_name = f"{name} {ts()}"
        acct.create_account(unique_name, phone=phone, website=website)
        assert acct.get_account_heading() == unique_name

    # ── Test 4: validation — Account Name is required ─────────────────────────

    def test_account_name_is_required(self, sf_page):
        acct = AccountPage(sf_page)
        acct.go_to_accounts_list()
        acct.click_new()
        acct.select_record_type_and_next("Business")
        acct.click_save()

        # Java:
        #   boolean errorVisible = driver.findElements(By.xpath("...")).size() > 0;
        #   Assert.assertTrue(errorVisible, "Validation error should appear...");
        #
        # Playwright:
        #   expect() auto-retries until visible or timeout — no manual boolean + assert.
        #   Failure message automatically shows what was expected vs what was on screen.
        expect(
            sf_page.locator("text=Complete this field").or_(
                sf_page.locator(".slds-has-error")
            ).first
        ).to_be_visible()
