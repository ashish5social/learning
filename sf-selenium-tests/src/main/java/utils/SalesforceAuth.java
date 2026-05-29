package utils;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * SalesforceAuth — mirrors auth.py::get_frontdoor_url()
 *
 * Strategy 1 (preferred): OAuth Client Credentials — no user credentials
 *   needed, but the token must be accepted by frontdoor.jsp. Some org
 *   configs reject CC tokens there (API-only sessions).
 *
 * Strategy 2 (fallback): SOAP Partner API login — produces a genuine user
 *   session token that frontdoor.jsp always accepts. No security token
 *   needed when the profile/IP is already trusted (System Admin with
 *   "Relax IP restrictions" on the Connected App).
 *
 * The frontdoor URL always uses Config.BASE_URL (My Domain) so the browser
 * cookie domain matches the org — using instance_url from the token
 * response causes ec=302 when it differs from the My Domain host.
 */
public class SalesforceAuth {

    /**
     * Returns a valid Salesforce session token using the same two-strategy
     * logic as before.  Callers that only need the raw token (e.g. API tests
     * that set "Authorization: Bearer <token>") should call this directly
     * rather than parsing it back out of the frontdoor URL.
     */
    public static String getAccessToken() {
        StringBuilder errors = new StringBuilder();

        // Strategy 1: SOAP — produces a genuine user-session token
        try {
            String sid = fetchViaSOAP();
            System.out.println("[SalesforceAuth] SOAP login succeeded, sid prefix: "
                + sid.substring(0, Math.min(20, sid.length())));
            return sid;
        } catch (Exception e) {
            errors.append("SOAP: ").append(e.getMessage()).append("\n");
            System.err.println("[SalesforceAuth] SOAP failed: " + e.getMessage());
        }

        // Strategy 2: OAuth Client Credentials (API-only; rejected by frontdoor.jsp
        // but perfectly valid for direct REST API calls)
        if (!Config.CLIENT_ID.isEmpty() && !Config.CLIENT_SECRET.isEmpty()) {
            try {
                String token = fetchViaClientCredentials();
                System.out.println("[SalesforceAuth] CC login succeeded, sid prefix: "
                    + token.substring(0, Math.min(20, token.length())));
                return token;
            } catch (Exception e) {
                errors.append("OAuth CC: ").append(e.getMessage()).append("\n");
                System.err.println("[SalesforceAuth] CC failed: " + e.getMessage());
            }
        }

        throw new RuntimeException("All auth strategies failed:\n" + errors);
    }

    /**
     * Builds the frontdoor.jsp bypass URL for browser login.
     * Delegates to getAccessToken() so the two-strategy logic stays in one place.
     */
    public static String getFrontdoorUrl() {
        String sessionId = getAccessToken();

        // URL-encode sid so '!' becomes '%21', matching Python's url_quote().
        // Use Config.BASE_URL (My Domain), NOT instance_url from the response —
        // a host mismatch causes ec=302.
        String encodedSid    = URLEncoder.encode(sessionId, StandardCharsets.UTF_8);
        String encodedRetUrl = URLEncoder.encode("/lightning/page/home", StandardCharsets.UTF_8);
        return Config.BASE_URL + "/secur/frontdoor.jsp"
            + "?sid="    + encodedSid
            + "&retURL=" + encodedRetUrl;
    }

    // -----------------------------------------------------------------------
    // Strategy 1: OAuth Client Credentials
    // -----------------------------------------------------------------------

    private static String fetchViaClientCredentials() throws Exception {
        String body = "grant_type=client_credentials"
            + "&client_id="     + URLEncoder.encode(Config.CLIENT_ID,     StandardCharsets.UTF_8)
            + "&client_secret=" + URLEncoder.encode(Config.CLIENT_SECRET, StandardCharsets.UTF_8);

        HttpClient client = HttpClient.newHttpClient();
        HttpRequest request = HttpRequest.newBuilder()
            .uri(URI.create(Config.TOKEN_URL))
            .header("Content-Type", "application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString(body))
            .build();

        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());

        if (response.statusCode() != 200) {
            throw new RuntimeException(
                "HTTP " + response.statusCode() + ": " + response.body()
            );
        }
        return extractField(response.body(), "access_token");
    }

    // -----------------------------------------------------------------------
    // Strategy 2: SOAP Partner API login
    // Produces a genuine user-session token that frontdoor.jsp accepts.
    // No security token needed when the IP/profile is already trusted.
    // -----------------------------------------------------------------------

    private static String fetchViaSOAP() throws Exception {
        // Try the My Domain SOAP endpoint first, then the standard login endpoint
        String[] soapUrls = {
            Config.BASE_URL + "/services/Soap/u/59.0",
            "https://login.salesforce.com/services/Soap/u/59.0",
            "https://test.salesforce.com/services/Soap/u/59.0"
        };

        String soapBody =
            "<?xml version=\"1.0\" encoding=\"utf-8\"?>"
            + "<env:Envelope xmlns:env=\"http://schemas.xmlsoap.org/soap/envelope/\">"
            +   "<env:Body>"
            +     "<n1:login xmlns:n1=\"urn:partner.soap.sforce.com\">"
            +       "<n1:username>" + xmlEscape(Config.USERNAME) + "</n1:username>"
            +       "<n1:password>" + xmlEscape(Config.PASSWORD) + "</n1:password>"
            +     "</n1:login>"
            +   "</env:Body>"
            + "</env:Envelope>";

        HttpClient client = HttpClient.newHttpClient();
        StringBuilder attemptErrors = new StringBuilder();

        for (String soapUrl : soapUrls) {
            try {
                HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(soapUrl))
                    .header("Content-Type", "text/xml; charset=UTF-8")
                    .header("SOAPAction", "login")
                    .POST(HttpRequest.BodyPublishers.ofString(soapBody))
                    .build();

                HttpResponse<String> response =
                    client.send(request, HttpResponse.BodyHandlers.ofString());

                if (response.statusCode() == 200) {
                    return extractXmlTag(response.body(), "sessionId");
                }
                attemptErrors.append(soapUrl).append(": HTTP ")
                    .append(response.statusCode()).append("\n");

            } catch (Exception e) {
                attemptErrors.append(soapUrl).append(": ").append(e.getMessage()).append("\n");
            }
        }
        throw new RuntimeException("All SOAP endpoints failed:\n" + attemptErrors);
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    private static String extractField(String json, String field) {
        Matcher m = Pattern.compile(
            "\"" + field + "\"\\s*:\\s*\"([^\"]+)\""
        ).matcher(json);
        if (m.find()) return m.group(1);
        throw new RuntimeException("\"" + field + "\" not found in response: " + json);
    }

    private static String extractXmlTag(String xml, String tag) {
        Matcher m = Pattern.compile(
            "<(?:[^:>]+:)?" + tag + ">([^<]+)</(?:[^:>]+:)?" + tag + ">"
        ).matcher(xml);
        if (m.find()) return m.group(1);
        throw new RuntimeException("<" + tag + "> not found in SOAP response:\n" + xml);
    }

    private static String xmlEscape(String s) {
        return s.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }
}
