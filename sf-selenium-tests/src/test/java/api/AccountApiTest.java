package api;

import io.restassured.response.Response;
import org.testng.Assert;
import org.testng.annotations.*;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;

/**
 * AccountApiTest — REST API mirror of tests.AccountCreationTest
 *
 * Each test here corresponds 1-to-1 with a UI test but uses the
 * Salesforce REST API instead of a browser.
 *
 * UI test flow:                    API test flow:
 * ──────────────────────────────   ──────────────────────────────────────────
 * Open browser, log in             SalesforceAuth.getAccessToken()
 * Navigate to Accounts list        (no navigation needed)
 * Click "New", fill form           POST /sobjects/Account  {Name, Phone, ...}
 * Click "Save"                     Assert HTTP 201
 * Read heading from page           GET  /sobjects/Account/{id}
 * Assert heading == name           Assert Name == name
 *
 * Why API tests complement UI tests
 * ──────────────────────────────────
 * • Speed:      API tests run in ~2 s vs ~30 s for a browser-based test.
 * • Stability:  No flakiness from DOM rendering, animations, or Shadow DOM.
 * • Coverage:   API tests validate the server-side business rules
 *               independently of the Lightning front-end.
 * • Cleanup:    API tests delete their own data via DELETE — no stale records.
 *
 * No browser, no WebDriver, no BaseTest inheritance needed.
 */
public class AccountApiTest {

    private SalesforceApiClient api;

    /**
     * RecordType Id for "Business" Account records.
     * Queried once before the suite and reused in every create call —
     * mirrors the UI test which selects "Business" in the record-type popup.
     */
    private String businessRecordTypeId;

    // ── Timestamp helper — same format as UI AccountCreationTest.ts() ─────────

    private static String ts() {
        return LocalDateTime.now().format(DateTimeFormatter.ofPattern("ddMMyyyyHHmmss"));
    }

    // ── Suite setup ───────────────────────────────────────────────────────────

    @BeforeClass
    public void setUp() {
        api = new SalesforceApiClient();

        // Query the "Business" RecordType ID — mirrors the UI record-type selector.
        // The API requires RecordTypeId; UI shows a radio button labelled "Business".
        Response r = api.query(
            "SELECT Id FROM RecordType "
            + "WHERE SObjectType = 'Account' AND Name = 'Business' LIMIT 1"
        );
        r.then().statusCode(200);
        businessRecordTypeId = r.jsonPath().getString("records[0].Id");
        System.out.println("[AccountApiTest] Business RecordTypeId = " + businessRecordTypeId);
    }

    // ── Helper: build Account payload ────────────────────────────────────────

    private Map<String, Object> accountPayload(String name, String phone, String website) {
        Map<String, Object> p = new HashMap<>();
        p.put("Name", name);
        if (phone   != null && !phone.isEmpty())   p.put("Phone",   phone);
        if (website != null && !website.isEmpty()) p.put("Website", website);
        if (businessRecordTypeId != null)          p.put("RecordTypeId", businessRecordTypeId);
        return p;
    }

    // ── Test 1: Create account with all fields ────────────────────────────────
    //
    // UI mirror: testCreateBasicAccount()
    //   browser → form → save → assert heading
    //
    // API equivalent:
    //   POST /sobjects/Account → assert 201 → GET /sobjects/Account/{id} → assert fields

    @Test
    public void testCreateAccountViaApi() {
        String name = "API Test Account " + ts();

        // ── Create ──
        Response createResp = api.createAccount(
            accountPayload(name, "9876543210", "https://api-test.com")
        );
        createResp.then().statusCode(201);

        String accountId = createResp.jsonPath().getString("id");
        Assert.assertNotNull(accountId, "POST /sobjects/Account should return an id");
        System.out.println("[testCreateAccountViaApi] Created Account: name='" + name + "' id=" + accountId);

        try {
            // ── Verify ──
            Response getResp = api.getAccount(accountId);
            getResp.then().statusCode(200);

            Assert.assertEquals(getResp.jsonPath().getString("Name"),    name);
            Assert.assertEquals(getResp.jsonPath().getString("Phone"),   "9876543210");
            Assert.assertEquals(getResp.jsonPath().getString("Website"), "https://api-test.com");

        } finally {
            // ── Cleanup — always delete even if assertions fail ──
            api.deleteAccount(accountId).then().statusCode(204);
            System.out.println("[testCreateAccountViaApi] Deleted Account id=" + accountId);
        }
    }

    // ── Test 2: Create account with name only ─────────────────────────────────
    //
    // UI mirror: testCreateAccountNameOnly()

    @Test
    public void testCreateAccountNameOnlyViaApi() {
        String name = "API Minimal Account " + ts();

        Response createResp = api.createAccount(accountPayload(name, null, null));
        createResp.then().statusCode(201);

        String accountId = createResp.jsonPath().getString("id");
        Assert.assertNotNull(accountId);
        System.out.println("[testCreateAccountNameOnlyViaApi] Created Account: name='" + name + "' id=" + accountId);

        try {
            Response getResp = api.getAccount(accountId);
            getResp.then().statusCode(200);
            Assert.assertEquals(getResp.jsonPath().getString("Name"), name);
        } finally {
            api.deleteAccount(accountId).then().statusCode(204);
            System.out.println("[testCreateAccountNameOnlyViaApi] Deleted Account id=" + accountId);
        }
    }

    // ── Test 3: Data-driven — multiple accounts ───────────────────────────────
    //
    // UI mirror: testCreateMultipleAccounts() with @DataProvider
    //
    // RestAssured + TestNG @DataProvider works exactly like the UI test —
    // same @DataProvider annotation, same Object[][] shape.

    @Test(dataProvider = "accountData")
    public void testCreateMultipleAccountsViaApi(String baseName, String phone, String website) {
        String uniqueName = baseName + " " + ts();

        Response createResp = api.createAccount(
            accountPayload(uniqueName, phone, website)
        );
        createResp.then().statusCode(201);

        String accountId = createResp.jsonPath().getString("id");
        Assert.assertNotNull(accountId);
        System.out.println("[testCreateMultipleAccountsViaApi] Created Account: name='" + uniqueName + "' id=" + accountId);

        try {
            Response getResp = api.getAccount(accountId);
            getResp.then().statusCode(200);
            Assert.assertEquals(getResp.jsonPath().getString("Name"),    uniqueName);
            Assert.assertEquals(getResp.jsonPath().getString("Phone"),   phone);
            Assert.assertEquals(getResp.jsonPath().getString("Website"), website);
        } finally {
            api.deleteAccount(accountId).then().statusCode(204);
            System.out.println("[testCreateMultipleAccountsViaApi] Deleted Account id=" + accountId);
        }
    }

    @DataProvider(name = "accountData")
    public Object[][] accountData() {
        return new Object[][] {
            { "API Acme Corporation",  "1111111111", "https://acme.com"    },
            { "API Globex Industries", "2222222222", "https://globex.com"  },
            { "API Initech Solutions", "3333333333", "https://initech.com" },
        };
    }

    // ── Test 4: Account Name is required ─────────────────────────────────────
    //
    // UI mirror: testAccountNameIsRequired()
    //   browser → open new form → click Save without a name → assert error message
    //
    // API equivalent:
    //   POST /sobjects/Account with no Name field → assert HTTP 400
    //   Response body: [{"errorCode":"REQUIRED_FIELD_MISSING","message":"...","fields":["Name"]}]
    //
    // RestAssured advantage: no need to find a DOM error message —
    // the HTTP status code and JSON error body make the assertion unambiguous.

    @Test
    public void testAccountNameIsRequiredViaApi() {
        // Deliberately omit "Name" — the API must reject this with 400
        Map<String, Object> payload = new HashMap<>();
        payload.put("Phone", "1234567890");  // phone only, no name

        Response resp = api.createAccount(payload);
        resp.then().statusCode(400);

        // Salesforce returns an array of error objects
        String errorCode = resp.jsonPath().getString("[0].errorCode");
        String message   = resp.jsonPath().getString("[0].message");

        Assert.assertNotNull(errorCode, "Expected an errorCode in the 400 response");
        System.out.println("[AccountApiTest] Validation error — " + errorCode + ": " + message);

        // The error code for a missing required field is REQUIRED_FIELD_MISSING
        Assert.assertEquals(errorCode, "REQUIRED_FIELD_MISSING",
            "Expected REQUIRED_FIELD_MISSING but got: " + errorCode);
    }
}
