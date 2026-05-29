package api;

import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import io.restassured.response.Response;
import io.restassured.specification.RequestSpecification;
import utils.Config;
import utils.SalesforceAuth;

import java.util.Map;

/**
 * SalesforceApiClient
 *
 * Thin RestAssured wrapper for the Salesforce REST API.
 *
 * RestAssured vs Python requests — at a glance
 * ─────────────────────────────────────────────
 * Python:  response = requests.post(url, headers={...}, json={...})
 *          assert response.status_code == 201
 *          account_id = response.json()["id"]
 *
 * Java:    Response r = given().body(map).post("/sobjects/Account");
 *          r.then().statusCode(201);
 *          String id = r.jsonPath().getString("id");
 *
 * RestAssured's fluent API reads almost like natural English and gives
 * much richer assertion failure messages than raw HttpClient.
 *
 * Authentication
 * ──────────────
 * SalesforceAuth.getAccessToken() is called once per client instance.
 * The returned session token (SOAP) works as a Bearer token for all
 * REST API v59.0 calls — no additional OAuth flow needed.
 */
public class SalesforceApiClient {

    /** Salesforce API version used for all requests. */
    public static final String API_VERSION = "v59.0";
    private static final String BASE_PATH  = "/services/data/" + API_VERSION;

    private final String accessToken;

    public SalesforceApiClient() {
        RestAssured.baseURI = Config.BASE_URL;
        // Obtain token once; reuse for every request in this client instance.
        this.accessToken = SalesforceAuth.getAccessToken();
    }

    // ── Low-level helpers ─────────────────────────────────────────────────────

    /**
     * Returns a pre-configured RequestSpecification with the Bearer token,
     * JSON content-type, and JSON accept header applied.
     *
     * RestAssured equivalent of Python requests.Session() with default headers.
     */
    private RequestSpecification given() {
        return RestAssured.given()
            .header("Authorization", "Bearer " + accessToken)
            .contentType(ContentType.JSON)
            .accept(ContentType.JSON);
    }

    // ── Account CRUD ──────────────────────────────────────────────────────────

    /**
     * POST /sobjects/Account — creates a new Account.
     *
     * Success: HTTP 201  {"id":"001...", "success":true, "errors":[]}
     * Failure: HTTP 400  [{"errorCode":"REQUIRED_FIELD_MISSING","message":"..."}]
     *
     * @param fields  map of field API names → values (e.g. "Name", "Phone", "Website")
     */
    public Response createAccount(Map<String, Object> fields) {
        return given()
            .body(fields)
            .post(BASE_PATH + "/sobjects/Account");
    }

    /**
     * GET /sobjects/Account/{id} — retrieves a single Account record.
     * Returns all fields by default; restrict with ?fields=Name,Phone.
     */
    public Response getAccount(String accountId) {
        return given()
            .get(BASE_PATH + "/sobjects/Account/" + accountId);
    }

    /**
     * DELETE /sobjects/Account/{id} — permanently deletes the record.
     * Success: HTTP 204 (no body).
     * Used in @AfterMethod to clean up test data.
     */
    public Response deleteAccount(String accountId) {
        return given()
            .delete(BASE_PATH + "/sobjects/Account/" + accountId);
    }

    /**
     * GET /query?q=... — executes a SOQL query.
     *
     * Python equivalent:  sf.query("SELECT Id FROM ...")  (simple_salesforce)
     * RestAssured:        given().queryParam("q", soql).get("/query")
     *
     * Response shape: {"totalSize":1,"done":true,"records":[{...}]}
     */
    public Response query(String soql) {
        return given()
            .queryParam("q", soql)
            .get(BASE_PATH + "/query");
    }
}
