package tests;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

import org.testng.Assert;
import org.testng.annotations.DataProvider;
import org.testng.annotations.Test;

import pages.AccountPage;
import utils.BaseTest;

/**
 * AccountCreationTest.java
 *
 * Contains all Account creation tests.
 * Extends BaseTest so the browser starts and login happens automatically.
 *
 * Python/Playwright equivalent: tests/test_account_creation.py
 *
 * How to run:
 *   mvn test                          → runs all tests
 *   mvn test -Dtest=AccountCreationTest  → runs only this class
 */
public class AccountCreationTest extends BaseTest {

    /** Returns a timestamp string in DDMMyyyyHHmmss format, e.g. "280520261435". */
    private static String ts() {
        return LocalDateTime.now().format(DateTimeFormatter.ofPattern("ddMMyyyyHHmmss"));
    }

    // -----------------------------------------------------------------------
    // Test 1: Create a basic account with all fields
    //
    // Playwright equivalent:
    //   def test_create_basic_account(self, sf_page):
    // -----------------------------------------------------------------------
    @Test(description = "Create an account with name, phone, and website")
    public void testCreateBasicAccount() {
        AccountPage acct = new AccountPage(driver, wait);

        String accountName = "Selenium Test Account " + ts();
        acct.createAccount(
            accountName,
            "9876543210",
            "https://selenium-test.com"
        );

        // Verify the account detail page heading shows the correct name
        String actualName = acct.getAccountHeadingText();
        Assert.assertEquals(
            actualName,
            accountName,
            "Account heading should match the name we saved"
        );
    }

    // -----------------------------------------------------------------------
    // Test 2: Create account with name only (phone and website are optional)
    // -----------------------------------------------------------------------
    @Test(description = "Create an account with only the required Account Name field")
    public void testCreateAccountNameOnly() {
        AccountPage acct = new AccountPage(driver, wait);

        String accountName = "Minimal Account " + ts();
        acct.createAccount(
            accountName,
            "",   // no phone
            ""    // no website
        );

        String actualName = acct.getAccountHeadingText();
        Assert.assertEquals(actualName, accountName);
    }

    // -----------------------------------------------------------------------
    // Test 3: Data-driven — create multiple accounts from a data table
    //
    // @DataProvider supplies rows of test data (like @pytest.mark.parametrize)
    // Each row = one test execution
    //
    // Playwright equivalent:
    //   @pytest.mark.parametrize("name,phone,website", [...])
    //   def test_create_multiple_accounts(self, page, name, phone, website):
    // -----------------------------------------------------------------------
    @DataProvider(name = "accountData")
    public Object[][] accountData() {
        return new Object[][] {
            // { Account Name (base),  Phone,        Website                  }
            { "Acme Corporation",   "1111111111",  "https://acme.com"       },
            { "Globex Industries",  "2222222222",  "https://globex.com"     },
            { "Initech Solutions",  "3333333333",  "https://initech.com"    },
        };
    }

    @Test(
        dataProvider  = "accountData",
        description   = "Create multiple accounts using data-driven approach"
    )
    public void testCreateMultipleAccounts(
            String accountName, String phone, String website) {

        AccountPage acct = new AccountPage(driver, wait);

        String uniqueName = accountName + " " + ts();
        acct.createAccount(uniqueName, phone, website);

        String actualName = acct.getAccountHeadingText();
        Assert.assertEquals(
            actualName, uniqueName,
            "Account heading should match: " + uniqueName
        );
    }

    // -----------------------------------------------------------------------
    // Test 4: Validation — saving without a name should show an error
    // -----------------------------------------------------------------------
    @Test(description = "Verify that Account Name is required — error shown if blank")
    public void testAccountNameIsRequired() {
        AccountPage acct = new AccountPage(driver, wait);

        // Navigate and open New modal, select record type, then proceed to form
        acct.goToAccountsList();
        acct.clickNew();
        acct.selectRecordTypeAndNext("Business");

        // Click Save WITHOUT filling the Account Name
        acct.clickSave();

        // Expect a validation error message
        // Playwright equivalent: expect(page.get_by_text("Complete this field")).to_be_visible()
        boolean errorVisible = driver.findElements(
            org.openqa.selenium.By.xpath(
                "//*[contains(text(),'Complete this field')]"
                + " | //*[contains(@class,'slds-has-error')]"
            )
        ).size() > 0;

        Assert.assertTrue(
            errorVisible,
            "Validation error should appear when Account Name is empty"
        );
    }

}
