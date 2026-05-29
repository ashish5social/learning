"""
sf_api_client.py — Salesforce REST API client using requests.

Java equivalent: api/SalesforceApiClient.java (RestAssured)

requests vs RestAssured — at a glance
──────────────────────────────────────
Java (RestAssured):
    given()
        .header("Authorization", "Bearer " + token)
        .contentType(ContentType.JSON)
        .body(fields)
        .post("/services/data/v59.0/sobjects/Account")
    .then()
        .statusCode(201);

Python (requests):
    session.post(base_url + "/sobjects/Account", json=fields)

Python's requests uses a Session object with shared headers — shorter
and more readable than RestAssured's fluent builder chain.
"""
from __future__ import annotations

import requests

import config
import sf_auth

API_VERSION = "v59.0"
_BASE_PATH  = f"/services/data/{API_VERSION}"


class SalesforceApiClient:
    """
    Thin requests wrapper for the Salesforce REST API.
    Authenticates once per instance; reuses the session for all calls.

    Python equivalent of Java's SalesforceApiClient.java.
    """

    def __init__(self) -> None:
        token = sf_auth.get_access_token()
        # requests.Session re-uses the TCP connection and sends the same
        # headers on every call — no need to repeat them per request.
        self.session = requests.Session()
        self.session.headers.update({
            "Authorization": f"Bearer {token}",
            "Content-Type":  "application/json",
            "Accept":        "application/json",
        })
        self.base_url = config.BASE_URL + _BASE_PATH

    # ── Account CRUD ──────────────────────────────────────────────────────────

    def create_account(self, fields: dict) -> requests.Response:
        """
        POST /sobjects/Account — creates a new Account.

        Success: HTTP 201  {"id": "001...", "success": True, "errors": []}
        Failure: HTTP 400  [{"errorCode": "REQUIRED_FIELD_MISSING", ...}]

        Java:   given().body(fields).post(BASE_PATH + "/sobjects/Account")
        Python: session.post(base_url + "/sobjects/Account", json=fields)
        """
        return self.session.post(
            f"{self.base_url}/sobjects/Account",
            json=fields,
        )

    def get_account(self, account_id: str) -> requests.Response:
        """
        GET /sobjects/Account/{id} — retrieves a single Account record.
        Returns all fields; filter with ?fields=Name,Phone if needed.
        """
        return self.session.get(
            f"{self.base_url}/sobjects/Account/{account_id}",
        )

    def delete_account(self, account_id: str) -> requests.Response:
        """
        DELETE /sobjects/Account/{id} — permanently deletes the record.
        Success: HTTP 204 (no body).
        Called in test teardown to keep the org clean.
        """
        return self.session.delete(
            f"{self.base_url}/sobjects/Account/{account_id}",
        )

    def query(self, soql: str) -> requests.Response:
        """
        GET /query?q=... — executes a SOQL query.

        Java:   given().queryParam("q", soql).get(BASE_PATH + "/query")
        Python: session.get(base_url + "/query", params={"q": soql})

        Response shape: {"totalSize": 1, "done": True, "records": [...]}
        """
        return self.session.get(
            f"{self.base_url}/query",
            params={"q": soql},
        )
