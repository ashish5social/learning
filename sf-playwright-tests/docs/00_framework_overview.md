# Test Automation Framework — Overview & Architecture

## What You Have Built

You have a **professional-grade test automation framework** targeting Salesforce Lightning, built on three pillars:

| Pillar | Technology | Purpose |
|--------|-----------|---------|
| UI tests | Python + Playwright | End-to-end browser automation |
| API tests | Python + Requests | REST API validation |
| Test runner | pytest | Orchestration, fixtures, reporting |

---

## Folder Structure (Annotated)

```
sf-playwright-tests/
│
├── api/                          ← API client layer
│   ├── __init__.py
│   └── sf_api_client.py          ← Thin wrapper around requests.Session
│
├── pages/                        ← Page Object layer (UI abstraction)
│   ├── __init__.py
│   ├── account_page.py           ← Account form, list, heading
│   └── login_page.py             ← Login flow
│
├── tests/                        ← All test files (pytest discovers here)
│   ├── conftest.py               ← Shared fixtures (browser, page, auth)
│   ├── test_account_creation.py  ← UI tests
│   └── api/
│       ├── __init__.py
│       └── test_account_api.py   ← API tests
│
├── config.py                     ← Reads config.properties → Python constants
├── sf_auth.py                    ← Authentication (SOAP + OAuth strategies)
│
├── pytest.ini                    ← pytest settings (addopts, testpaths)
├── requirements.txt              ← pip dependencies
└── docs/                         ← YOU ARE HERE
```

---

## How the Layers Communicate

```
┌──────────────────────────────────────────────────────┐
│                     pytest runner                    │
│  discovers tests → resolves fixtures → runs tests   │
└────────────────┬──────────────────────────┬─────────┘
                 │                          │
        ┌────────▼──────────┐    ┌──────────▼──────────┐
        │   UI test file    │    │   API test file      │
        │ test_account_     │    │ test_account_api.py  │
        │ creation.py       │    │                      │
        └────────┬──────────┘    └──────────┬──────────┘
                 │                          │
        ┌────────▼──────────┐    ┌──────────▼──────────┐
        │   Page Objects    │    │  SalesforceApiClient │
        │ pages/account_    │    │  api/sf_api_client   │
        │ page.py           │    │  .py                 │
        └────────┬──────────┘    └──────────┬──────────┘
                 │                          │
        ┌────────▼──────────┐    ┌──────────▼──────────┐
        │  Playwright API   │    │  requests.Session    │
        │  (browser control)│    │  (HTTP calls)        │
        └────────┬──────────┘    └──────────┬──────────┘
                 │                          │
        ┌────────▼──────────────────────────▼──────────┐
        │              Salesforce org                   │
        │         (Lightning UI + REST API)             │
        └───────────────────────────────────────────────┘
```

---

## The Test Pyramid Applied to This Framework

```
        /\
       /  \          E2E / UI tests  ← Playwright tests
      /────\              (slow, high confidence)
     /      \
    /────────\        API / Integration tests  ← Requests tests
   /          \           (fast, server-side)
  /────────────\
 /              \     Unit tests  ← (not in scope here, but the
/────────────────\     bottom is the widest: run the most of these)
```

**Practical rule for this stack:**
- 1 UI test for every user journey (prove the end-to-end works)
- 3–5 API tests for every business rule (edge cases, validation, error handling)
- API tests run ~15× faster → run them on every commit

---

## Authentication Flow

Both UI and API tests share the same auth module (`sf_auth.py`):

```
Strategy 1: SOAP Partner API
  POST /services/Soap/u/59.0
  → XML response → extract <sessionId>
  → Use as Bearer token for REST API
  → Use as ?sid= for frontdoor.jsp (browser login)

Strategy 2: OAuth Client Credentials (fallback)
  POST /services/oauth2/token
  → JSON response → extract access_token
  → API-only (frontdoor.jsp may reject this)
```

The SOAP sessionId is special: it is a **real user session**, so it works for both browser automation (frontdoor.jsp) and REST API calls. The OAuth CC token works only for API.

---

## Configuration Strategy

```
config.properties  (git-ignored, never committed)
        ↓
config.py          (reads the file → Python module constants)
        ↓
sf_auth.py / sf_api_client.py / pages/*.py
```

All sensitive values live in one place. To point the framework at a different org, edit only `config.properties`.

---

## Documents in This Series

| # | File | What You Will Learn |
|---|------|---------------------|
| 01 | `01_python_for_automation.md` | Python features every automation engineer must know |
| 02 | `02_pytest_deep_dive.md` | pytest from zero to expert (fixtures, markers, plugins) |
| 03 | `03_playwright_ui_testing.md` | Playwright locators, waits, assertions, shadow DOM |
| 04 | `04_api_testing_with_requests.md` | REST concepts, requests library, assertions |
| 05 | `05_page_object_model.md` | POM design pattern, when to use it, how to extend it |
| 06 | `06_test_data_management.md` | Data-driven tests, factories, cleanup strategies |
| 07 | `07_reporting_and_ci.md` | HTML reports, Allure, GitHub Actions, parallel runs |
| 08 | `08_advanced_patterns.md` | Builder pattern, retry logic, custom markers, tagging |
| 09 | `09_exercises.md` | Hands-on exercises to cement each concept |

Read them in order. Each builds on the previous.
