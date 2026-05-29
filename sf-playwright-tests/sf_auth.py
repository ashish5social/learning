"""
sf_auth.py — mirrors SalesforceAuth.java

Same two-strategy approach:
  1. SOAP Partner API login (primary) — produces a genuine user-session token
     that frontdoor.jsp accepts.
  2. OAuth Client Credentials (fallback) — API-only token; may be rejected by
     frontdoor.jsp in some org configurations (same limitation as Java).

Python advantage: requests library makes the HTTP calls much more concise than
Java's HttpClient + HttpRequest builder chain.
"""
from __future__ import annotations

import re
from urllib.parse import quote

import requests  # pip install requests — one line vs Java's 6-line HttpClient setup

import config


def get_access_token() -> str:
    """
    Returns a valid Salesforce session token.
    Use as 'Authorization: Bearer <token>' for REST API calls.

    Java equivalent: SalesforceAuth.getAccessToken()
    """
    return _fetch_session_id()


def get_frontdoor_url() -> str:
    """
    Returns a frontdoor URL that lands the browser on Lightning home,
    bypassing the login form and email-verification page.

    Java equivalent: SalesforceAuth.getFrontdoorUrl()
    """
    session_id = _fetch_session_id()
    encoded_sid = quote(session_id)          # url_quote — '!' becomes '%21'
    encoded_ret = quote("/lightning/page/home")
    # Use BASE_URL (My Domain) — NOT instance_url from the token response.
    # A host mismatch causes ec=302 redirect back to the login page.
    return (
        f"{config.BASE_URL}/secur/frontdoor.jsp"
        f"?sid={encoded_sid}&retURL={encoded_ret}"
    )


# ── Strategy 1: SOAP Partner API ─────────────────────────────────────────────

def _fetch_via_soap() -> str:
    soap_urls = [
        f"{config.BASE_URL}/services/Soap/u/59.0",
        "https://login.salesforce.com/services/Soap/u/59.0",
        "https://test.salesforce.com/services/Soap/u/59.0",
    ]
    body = (
        '<?xml version="1.0" encoding="utf-8"?>'
        '<env:Envelope xmlns:env="http://schemas.xmlsoap.org/soap/envelope/">'
        "<env:Body>"
        '<n1:login xmlns:n1="urn:partner.soap.sforce.com">'
        f"<n1:username>{_xml(config.USERNAME)}</n1:username>"
        f"<n1:password>{_xml(config.PASSWORD)}</n1:password>"
        "</n1:login>"
        "</env:Body>"
        "</env:Envelope>"
    )
    headers = {"Content-Type": "text/xml; charset=UTF-8", "SOAPAction": "login"}
    errors: list[str] = []

    for url in soap_urls:
        try:
            r = requests.post(url, data=body.encode(), headers=headers, timeout=30)
            if r.status_code == 200:
                m = re.search(r"<sessionId>([^<]+)</sessionId>", r.text)
                if m:
                    sid = m.group(1)
                    print(f"[SalesforceAuth] SOAP login succeeded, sid prefix: {sid[:20]}")
                    return sid
            errors.append(f"SOAP ({url}): HTTP {r.status_code}")
        except Exception as e:
            errors.append(f"SOAP ({url}): {e}")

    raise RuntimeError("All SOAP endpoints failed:\n" + "\n".join(errors))


# ── Strategy 2: OAuth Client Credentials (fallback) ──────────────────────────

def _fetch_via_cc() -> str:
    if not config.CLIENT_ID or not config.CLIENT_SECRET:
        raise RuntimeError("sf.client.id and sf.client.secret must be set in config.properties.")

    # Python: one requests.post() call — Java needed ~15 lines of HttpClient setup
    r = requests.post(
        config.TOKEN_URL,
        data={
            "grant_type":    "client_credentials",
            "client_id":     config.CLIENT_ID,
            "client_secret": config.CLIENT_SECRET,
        },
        timeout=30,
    )
    if r.status_code != 200:
        raise RuntimeError(f"OAuth CC failed (HTTP {r.status_code}):\n{r.text}")

    sid = r.json()["access_token"]
    print(f"[SalesforceAuth] CC login succeeded, sid prefix: {sid[:20]}")
    return sid


def _fetch_session_id() -> str:
    errors: list[str] = []
    for strategy in (_fetch_via_soap, _fetch_via_cc):
        try:
            return strategy()
        except Exception as e:
            errors.append(str(e))
    raise RuntimeError("All auth strategies failed:\n" + "\n".join(errors))


def _xml(s: str) -> str:
    return (
        s.replace("&", "&amp;")
         .replace("<", "&lt;")
         .replace(">", "&gt;")
         .replace('"', "&quot;")
         .replace("'", "&apos;")
    )
