---
name: auth-setup
description: Convention for setting up authentication pre-condition in E2E tests using the configured auth strategy (api-cookie, ui-form, sso, none). Use when test scenario requires logged-in user.
---

# Auth Setup for E2E Tests

Standard pattern for login pre-condition in CodeceptJS E2E tests. Strategy is set in `project.config.yaml` → `auth.strategy` and synced to `AUTH_STRATEGY` in `.env`.

## When to Use

- Scenario Pre-condition: "User is logged in" / "User đã đăng nhập"
- `Before()` block needs authenticated session
- Generating Page Object for pages requiring login

## Strategy Selection

| Strategy | When | Pre-condition pattern |
|----------|------|----------------------|
| `api-cookie` (default) | App exposes login API returning cookies | `loginViaAPI` + `setAuthCookies` |
| `ui-form` | Login via browser form | `loginViaAPI` (delegates to form fill) — no `setAuthCookies` needed |
| `sso` | OAuth/SAML — template in `strategies/sso.ts` + `SSO_*` env vars | `login()` navigates IdP; customize per project |
| `none` | Public pages only | Skip login in `Before()` |

Read active strategy from `project.config.yaml` or `process.env.AUTH_STRATEGY`.

## Standard Pattern (sso)

Set in `.env` after Init Project (`auth.strategy: sso`):

```env
SSO_LOGIN_URL=https://idp.example.com/oauth/authorize?...
SSO_SUCCESS_URL_PATTERN=^https://app\.example\.com/
SSO_EMAIL_FIELD=#email
SSO_PASSWORD_FIELD=#password
SSO_SUBMIT_BUTTON=button[type="submit"]
```

```typescript
Before(async ({ I }) => {
  page = new XxxPage(I);
  await I.login(testUsers.qc.email, testUsers.qc.password);
  page.goto();
});
```

Customize `tests/helpers/auth/strategies/sso.ts` for redirect-only OAuth (no form), storageState reuse, or MFA.

## Standard Pattern (api-cookie)

```typescript
import { testUsers } from '../../data/test.data';

Before(async ({ I }) => {
  page = new XxxPage(I);
  await I.loginViaAPI(testUsers.qc.email, testUsers.qc.password);
  await I.setAuthCookies();
  page.goto();
});
```

## Standard Pattern (ui-form)

```typescript
import { testUsers } from '../../data/test.data';

Before(async ({ I }) => {
  page = new XxxPage(I);
  await I.loginViaAPI(testUsers.qc.email, testUsers.qc.password);
  page.goto();
});
```

## Available Auth Methods

| Method | Usage |
|--------|-------|
| `I.login(email, password)` | Login via configured strategy |
| `I.loginViaAPI(email, password)` | Alias for `login()` — backward compatible |
| `I.setAuthCookies()` | Inject cookies (api-cookie only; no-op for ui-form) |
| `I.clearAuth()` | Clear session — use in `After()` if needed |
| `I.isAuthenticated()` | Check session (cookie name from `AUTH_COOKIE_NAME`) |

Implementation: [`tests/helpers/auth.helper.ts`](../../helpers/auth.helper.ts) + [`tests/helpers/auth/strategies/`](../../helpers/auth/strategies/).

## Test Users

From `tests/data/test.data.ts`:

```typescript
testUsers.qc          // { email, password } — standard QC account
testUsers.qcUsername  // username string (when project uses username login)
```

Prefer env vars: `TEST_USER_EMAIL`, `TEST_USER_PASSWORD` in `.env`.

## When NOT to Use Pre-login

- Scenario explicitly tests login UI flow → fill login form manually in steps
- Scenario tests login failure → do not pre-login

## After() Cleanup

Only add `I.clearAuth()` in `After()` when test modifies auth state (e.g. logout flow test).
