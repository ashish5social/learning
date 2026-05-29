"""
config.py — mirrors Config.java

Reads key=value pairs from config.properties (no section headers needed).
Java uses java.util.Properties; here we parse the file directly.
"""
from pathlib import Path


def _load() -> dict:
    props: dict = {}
    path = Path(__file__).parent / "config.properties"
    with open(path) as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#"):
                key, _, val = line.partition("=")
                props[key.strip()] = val.strip()
    return props


_p = _load()

BASE_URL      = _p.get("sf.base.url",      "https://ideahelix2.my.salesforce.com")
USERNAME      = _p.get("sf.username",      "")
PASSWORD      = _p.get("sf.password",      "")
CLIENT_ID     = _p.get("sf.client.id",     "")
CLIENT_SECRET = _p.get("sf.client.secret", "")
TOKEN_URL     = BASE_URL + "/services/oauth2/token"
HEADLESS      = _p.get("sf.headless", "false").lower() == "true"
WAIT_TIMEOUT  = 20_000   # milliseconds — Playwright timeouts are in ms, not seconds
