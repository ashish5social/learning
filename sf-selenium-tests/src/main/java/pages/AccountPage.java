package pages;

import org.openqa.selenium.By;
import org.openqa.selenium.TimeoutException;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;

import utils.Config;

/**
 * AccountPage.java  — Page Object Model (POM)
 *
 * All actions related to the Account page live here.
 * Test classes call methods like createAccount(), verifyAccountSaved()
 * without worrying about XPaths or waiting logic.
 *
 * Python/Playwright equivalent: pages/account_page.py
 *
 * Why POM matters:
 *   If Salesforce changes a field's XPath, you fix it in ONE place here,
 *   not in every test file.
 */
public class AccountPage {

    private final WebDriver driver;
    private final WebDriverWait wait;

    // Salesforce Accounts list view URL
    private static final String ACCOUNTS_URL =
        Config.BASE_URL + "/lightning/o/Account/list";

    // -----------------------------------------------------------------------
    // Locators (XPaths / CSS selectors for elements on the page)
    //
    // Playwright equivalent:
    //   page.get_by_role("button", name="New")
    //   page.get_by_label("Account Name")
    //
    // Selenium must use XPath / CSS — more brittle than Playwright's locators
    // -----------------------------------------------------------------------

    // "New" button on the Accounts list page
    private final By newButton =
        By.xpath("//div[contains(@class,'slds-page-header')]//a[@title='New']"
                 + " | //a[contains(@class,'slds-button') and text()='New']");

    // Account Name input field inside the New Account modal
    private final By accountNameField =
        By.xpath("//input[@name='Name']");

    // Phone field
    private final By phoneField =
        By.xpath("//input[@name='Phone']");

    // Website field
    private final By websiteField =
        By.xpath("//input[@name='Website']");

    // Industry picklist
    private final By industryDropdown =
        By.xpath("//button[@name='Industry']");

    // "Next" button on the record type selector popup.
    // normalize-space(.) matches the full text content including nested <span> children.
    private final By recordTypeNextButton =
        By.xpath("//button[normalize-space(.)='Next'] | //button[@title='Next'] | //button[@data-id='Next']");

    // Save button inside the modal
    private final By saveButton =
        By.xpath("//button[@name='SaveEdit']");

    // Success toast message that appears after saving
    private final By successToast =
        By.xpath("//*[contains(@class,'slds-theme_success')]"
                 + " | //*[contains(text(),'was saved')]");

    // Account name heading on the record detail page (after save).
    // Salesforce Lightning uses several patterns across API versions:
    //   Aura:  <h1 class="slds-page-header__title" title="Account Name">
    //   LWC:   <div class="slds-page-header__title"><span>Account Name</span></div>
    // The account name is in a <span> inside <h1> at the top of the detail page.
    // Using @title attribute which Salesforce always populates with the record name.

    // -----------------------------------------------------------------------
    // Constructor
    // -----------------------------------------------------------------------

    public AccountPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait   = wait;
    }

    /**
     * Brief pause between UI actions — mirrors Playwright's slow_mo option.
     * Gives Salesforce LWC time to finish animations and re-renders before
     * the next action fires.  Duration is controlled by Config.SLOW_MO_MS
     * so it can be tuned or disabled in one place without touching test files.
     */
    private void pause() {
        if (Config.SLOW_MO_MS <= 0) return;
        try { Thread.sleep(Config.SLOW_MO_MS); } catch (InterruptedException ignored) {}
    }

    // -----------------------------------------------------------------------
    // Page actions
    // -----------------------------------------------------------------------

    /**
     * Navigate to the Accounts list view.
     * Playwright equivalent: page.goto(".../lightning/o/Account/list")
     */
    public void goToAccountsList() {
        driver.get(ACCOUNTS_URL);
        wait.until(ExpectedConditions.urlContains("/Account/list"));
        pause();
    }

    /**
     * Click the "New" button to open the New Account modal.
     */
    public void clickNew() {
        WebElement btn = wait.until(
            ExpectedConditions.elementToBeClickable(newButton)
        );
        btn.click();
        pause(); // let the New Account modal animate in
    }

    /**
     * On the record type selector popup, click the radio button for the given
     * record type label (e.g. "Billing") and then click Next.
     *
     * Salesforce shows this popup when multiple record types exist for the object.
     * Must be called after clickNew() and before filling any form fields.
     */
    public void selectRecordTypeAndNext(String recordTypeLabel) {
        // Try multiple XPath patterns across Salesforce markup versions
        By recordTypeOption = By.xpath(
            "//span[contains(@class,'slds-radio__label')]//span[text()='" + recordTypeLabel + "']"
            + " | //label[normalize-space()='" + recordTypeLabel + "']"
            + " | //span[normalize-space()='" + recordTypeLabel + "'"
            +      " and ancestor::*[contains(@class,'radio')]]"
        );

        // Wait up to 5 s for EITHER the record type option OR the account name field.
        // If the account name field appears first, the org has only one record type
        // and Salesforce skipped the popup — nothing to do here.
        WebDriverWait shortWait = new WebDriverWait(driver, Duration.ofSeconds(5));
        try {
            shortWait.until(ExpectedConditions.or(
                ExpectedConditions.elementToBeClickable(recordTypeOption),
                ExpectedConditions.visibilityOfElementLocated(accountNameField)
            ));
        } catch (TimeoutException ignored) {
            // neither appeared yet — fall through and let the next wait handle it
        }

        if (!driver.findElements(accountNameField).isEmpty()
                && driver.findElement(accountNameField).isDisplayed()) {
            return; // no record type popup — skip
        }

        // Click the option even if it is already pre-selected — safe to re-click a radio button
        WebElement option = wait.until(ExpectedConditions.elementToBeClickable(recordTypeOption));
        ((org.openqa.selenium.JavascriptExecutor) driver)
            .executeScript("arguments[0].click();", option);

        // Brief pause so Salesforce registers the selection before Next is clicked
        try { Thread.sleep(800); } catch (InterruptedException ignored) {}

        WebElement nextBtn = wait.until(
            ExpectedConditions.elementToBeClickable(recordTypeNextButton)
        );
        nextBtn.click();
        pause(); // let the account form slide in after record type selection
    }

    /**
     * Fill in the Account Name field.
     */
    public void fillAccountName(String name) {
        WebElement field = wait.until(
            ExpectedConditions.visibilityOfElementLocated(accountNameField)
        );
        field.clear();
        field.sendKeys(name);
        pause();
    }

    /**
     * Fill in the Phone field (optional).
     */
    public void fillPhone(String phone) {
        if (phone == null || phone.isEmpty()) return;
        WebElement field = wait.until(
            ExpectedConditions.visibilityOfElementLocated(phoneField)
        );
        field.clear();
        field.sendKeys(phone);
        pause();
    }

    /**
     * Fill in the Website field (optional).
     */
    public void fillWebsite(String website) {
        if (website == null || website.isEmpty()) return;
        WebElement field = wait.until(
            ExpectedConditions.visibilityOfElementLocated(websiteField)
        );
        field.clear();
        field.sendKeys(website);
        pause();
    }

    /**
     * Click the Save button.
     */
    public void clickSave() {
        WebElement btn = wait.until(
            ExpectedConditions.elementToBeClickable(saveButton)
        );
        btn.click();
        pause(); // let Salesforce begin the save round-trip
    }

    /**
     * Wait for the account to be saved — either the success toast appears
     * or Salesforce redirects straight to the account detail page.
     * The toast can disappear before Selenium finds it, so checking the
     * URL redirect is the more reliable indicator.
     */
    public void waitForSuccessToast() {
        // "/lightning/r/Account/<id>/view" is the detail page URL — specific enough
        // to distinguish from the list page ("/lightning/o/Account/list") which we
        // were already on before saving.
        wait.until(ExpectedConditions.or(
            ExpectedConditions.visibilityOfElementLocated(successToast),
            ExpectedConditions.urlContains("/lightning/r/Account/")
        ));
    }

    /**
     * Get the account name shown in the heading on the detail page.
     * Used to verify the correct account was created.
     */
    public String getAccountHeadingText() {
        // Salesforce LWC renders the record name inside Shadow DOM, which is
        // invisible to XPath and document.querySelectorAll. The browser tab title
        // always contains the record name in "Account Name | Object | App" format.
        //
        // Root cause of "Lightning Experience" flicker:
        //   The SPA sets the title to "Lightning Experience | App" while the LWC
        //   shell loads, then transitions to "Account Name | Account | App".
        //   A boolean wait fires the moment any valid title appears, but the
        //   subsequent driver.getTitle() call may read the title one frame later
        //   when Salesforce has already reset it back.
        //
        // Fix: WebDriverWait.until(Function<WebDriver, T>) returns T directly.
        //   Returning the title String (not a boolean) from inside the lambda
        //   captures the value atomically at the exact polling instant — no
        //   separate getTitle() call, no race window.
        //
        // We also extract the candidate (text before the first pipe) and reject
        // titles like "Lightning Experience | App" which pass exact-match exclusion
        // but produce "Lightning Experience" after pipe-stripping.
        String title = wait.until(d -> {
            String t = d.getTitle();
            if (t == null || t.isEmpty()) return null;
            if (!d.getCurrentUrl().contains("/lightning/r/Account/")) return null;
            // Extract candidate — everything before the first pipe/separator
            String candidate = t.replaceAll("[\\s\\u00A0]+[|\\u2502\\uFF5C].*$", "").trim();
            if (candidate.isEmpty())                      return null;
            if (candidate.equals("Salesforce"))           return null;
            if (candidate.equals("Lightning Experience")) return null;
            if (candidate.startsWith("Loading"))          return null;
            return t;  // non-null String → wait resolves and returns this value
        });

        String name = title.replaceAll("[\\s\\u00A0]+[|\\u2502\\uFF5C].*$", "").trim();
        return name.isEmpty() ? title.trim() : name;
    }


    // -----------------------------------------------------------------------
    // Composed action: create a full account in one call
    //
    // Python/Playwright equivalent:
    //   def create_account(self, name, phone="", website=""):
    //       ...
    // -----------------------------------------------------------------------

    /**
     * Complete end-to-end account creation.
     *
     * Usage:
     *   AccountPage acct = new AccountPage(driver, wait);
     *   acct.createAccount("Acme Corp", "9876543210", "https://acme.com");
     */
    public void createAccount(String name, String phone, String website) {
        goToAccountsList();
        clickNew();
        selectRecordTypeAndNext("Business");
        fillAccountName(name);
        fillPhone(phone);
        fillWebsite(website);
        clickSave();
        waitForSuccessToast();
    }
}
