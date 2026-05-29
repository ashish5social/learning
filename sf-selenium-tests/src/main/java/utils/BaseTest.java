package utils;

import io.github.bonigarcia.wdm.WebDriverManager;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.chrome.ChromeOptions;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;

import java.time.Duration;
import java.util.List;

/**
 * BaseTest — port of auth.py::login_with_frontdoor_fallback()
 *
 * Login flow:
 *   1. Standard username/password login via the SF login form.
 *   2. If the org gates on email/identity verification (common when the
 *      test runs from an IP not on the Network Access whitelist), detect
 *      the interstitial and bypass it via a frontdoor URL built from an
 *      OAuth Client Credentials token.
 */
public class BaseTest {

    protected WebDriver driver;
    protected WebDriverWait wait;

    @BeforeClass
    public void setUp() {
        WebDriverManager.chromedriver().setup();

        ChromeOptions options = new ChromeOptions();
        if (Config.HEADLESS) {
            options.addArguments("--headless=new");
        }
        options.addArguments("--start-maximized");
        options.addArguments("--disable-notifications");

        driver = new ChromeDriver(options);
        wait   = new WebDriverWait(driver, Duration.ofSeconds(Config.WAIT_TIMEOUT));

        login();
    }

    @AfterClass(alwaysRun = true)
    public void tearDown() {
        if (driver != null) driver.quit();
    }

    // -----------------------------------------------------------------------
    // Login helpers — mirrors auth.py
    // -----------------------------------------------------------------------

    private void login() {
        // Step 1: standard browser login (mirrors standard_login())
        driver.get(Config.BASE_URL);
        wait.until(ExpectedConditions.visibilityOfElementLocated(By.id("username")))
            .sendKeys(Config.USERNAME);
        driver.findElement(By.id("password")).sendKeys(Config.PASSWORD);
        driver.findElement(By.id("Login")).click();

        // Wait for the post-login redirect to settle — either home or verification page
        wait.until(ExpectedConditions.or(
            ExpectedConditions.urlContains("lightning/page/home"),
            ExpectedConditions.urlContains("verify"),
            ExpectedConditions.urlContains("identity"),
            ExpectedConditions.urlContains("challenge")
        ));

        // Step 2: if verification page detected, bypass via frontdoor (mirrors
        // needs_frontdoor_bypass() + the goto(frontdoor_url) block)
        if (needsFrontdoorBypass()) {
            driver.get(SalesforceAuth.getFrontdoorUrl());
            wait.until(ExpectedConditions.urlContains("lightning/page/home"));
        }
    }

    /**
     * Mirrors needs_frontdoor_bypass() in auth.py.
     * Returns true when the post-login page is the email/identity verification
     * interstitial rather than the Lightning home page.
     */
    private boolean needsFrontdoorBypass() {
        String url = driver.getCurrentUrl().toLowerCase();
        if (url.contains("verify") || url.contains("identity") || url.contains("challenge")) {
            return true;
        }
        // Also check for a visible "Verify" button — same fallback as the Python version
        try {
            List<WebElement> verifyBtns = driver.findElements(By.xpath(
                "//button[@value='Verify' or @title='Verify'] | "
                + "//input[@value='Verify' or @title='Verify']"
            ));
            return !verifyBtns.isEmpty() && verifyBtns.get(0).isDisplayed();
        } catch (Exception e) {
            return false;
        }
    }
}
