---
name: auth-setup
description: Convention for setting up authentication pre-condition in E2E tests using AuthHelper.loginViaAPI() + setAuthCookies(). Use when test scenario requires logged-in user.
---

# Auth Setup for E2E Tests

Standard pattern for login pre-condition in CodeceptJS E2E tests.

## When to Use

- Scenario Pre-condition: "User is logged in" / "User đã đăng nhập"
- `Before()` block needs authenticated session
- Generating Page Object for pages requiring login

## Standard Pattern

```typescript
import { testUsers } from '../../data/test.data';

Before(async ({ I }) => {
  page = new XxxPage(I);
  await I.loginViaAPI(testUsers.qc.email, testUsers.qc.password);
  await I.setAuthCookies();
  page.goto();
});
```

## Available Auth Methods

| Method | Usage |
|--------|-------|
| `I.loginViaAPI(email, password)` | POST `/api/auth/login`, stores cookies |
| `I.setAuthCookies()` | Inject cookies into Playwright browser context |
| `I.clearAuth()` | Clear cookies — use in `After()` if needed |
| `I.isAuthenticated()` | Check if `auth_token` cookie present |

## Test Users

From `tests/data/test.data.ts`:

```typescript
testUsers.qc          // { email, password } — standard QC account
testUsers.qcUsername  // username string
```

Prefer env vars: `TEST_USER_EMAIL`, `TEST_USER_PASSWORD` in `.env`.

## When NOT to Use loginViaAPI

- Scenario explicitly tests login UI flow → fill login form manually
- Scenario tests login failure → do not pre-login

## After() Cleanup

Only add `I.clearAuth()` in `After()` when test modifies auth state (e.g. logout flow test).
