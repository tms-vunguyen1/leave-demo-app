---
name: auth-setup
description: Convention for setting up authentication pre-condition in E2E tests using the configured auth strategy (api-cookie, ui-form, sso, none). Use when test scenario requires logged-in user.
model: sonnet
---

# Auth Setup for E2E Tests

Standard pattern for login pre-condition in CodeceptJS E2E tests. Strategy is set in `project.config.yaml` → `auth.strategy` and synced to `AUTH_STRATEGY` in `.env`.

## When to Use

- Scenario Pre-condition describes a logged-in user, in English ("User is logged in") or Vietnamese ("User đã đăng nhập") — both wordings count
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
Before(async ({ I }) => {
  page = new XxxPage(I);
  await I.ensureRoleSession('qc');
  page.goto();
});
```

Legacy (no session cache):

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

Prefer **one login per role** via cached Playwright `storageState` (roles in `project.config.yaml` → `auth.roles`, passwords in `.env` only):

```typescript
Before(async ({ I }) => {
  page = new XxxPage(I);
  await I.ensureRoleSession('qc'); // role key from project.config.yaml → auth.roles
  page.goto();
});
```

Legacy (logs in on every test — slower):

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
| `I.ensureRoleSession(roleKey)` | **Recommended** — login once per role, reuse `storageState` |
| `I.loginAsRole(roleKey)` | Alias for `ensureRoleSession` |
| `I.clearRoleSessionCache(roleKey?)` | Drop this worker's cached state; forces fresh login next time (other workers' accounts untouched) |
| `I.login(email, password)` | Login via configured strategy |
| `I.loginViaAPI(email, password)` | Alias for `login()` — backward compatible |
| `I.setAuthCookies()` | Inject cookies (api-cookie only; no-op for ui-form) |
| `I.clearAuth()` | Clear session — use in `After()` if needed |
| `I.isAuthenticated()` | Check session (cookie name from `AUTH_COOKIE_NAME`) |

Implementation: [`tests/helpers/auth.helper.ts`](../../../tests/helpers/auth.helper.ts) + [`tests/helpers/auth/strategies/`](../../../tests/helpers/auth/strategies/).

## Test Users & Roles

Roles are declared in **`project.config.yaml`** → `auth.roles` (role name + `usernameEnv` / `passwordEnv`, or `accounts: [...]` for one login per parallel worker/job). Values come from `.env`.

`tests/data/test.data.ts` mirrors those roles for assertions and legacy `loginViaAPI` calls:

```typescript
testUsers.qc           // from auth.roles.qc
testUsers.<role>       // any other key declared in auth.roles
testUsers.qcUsername   // TEST_USER_USERNAME
```

Cache directory (gitignored): `output/auth-storage/<role>@<usernameEnv>.json` by default (one file per role and account). Disable with `AUTH_SESSION_CACHE=false` or `auth.sessionCache: false`.

### Session-cache settings (`project.config.yaml` → `auth`)

| Key | Default | Purpose |
|-----|---------|---------|
| `sessionCache` | `true` | Reuse a role's `storageState` instead of logging in per scenario |
| `sessionCacheDir` | `output/auth-storage` | Where `<role>@<usernameEnv>.json` is written |
| `sessionCacheTtlMinutes` | `60` | Max age of a reused session (`0` = no age limit) |
| `validatePath` | `""` | Endpoint answering 2xx only while the session is live, e.g. `/api/me` |

## How Session Reuse Works

1. **First scenario of a role** — strategy login (API / form / SSO), then the Playwright `storageState` of the current context is written to `<auth.sessionCacheDir>/<role>.json` (temp file + rename, so parallel workers never read a half-written file), together with a `savedAt` timestamp.
2. **Later scenarios** — cookies and `localStorage` from that file are applied to the context CodeceptJS already created for the test. The browser is **not** restarted, so `emulate` / windowSize, `basicAuth`, trace and video settings stay intact.
3. **Invalid cache** — state that is expired, older than `sessionCacheTtlMinutes`, unreadable, or rejected by `isAuthenticated()` is deleted and replaced by exactly one fresh login.
4. **Role switching** — cookies are cleared, `localStorage` / `sessionStorage` of open pages is wiped (including keys the app wrote itself) and the previous role's seeded keys are dropped before a role's state is applied, so two roles never share a session inside one worker.
5. **`auth.strategy: none`** — `ensureRoleSession()` only validates the role key, then does nothing (public pages need no login).

`localStorage` is seeded through an init script, so it lands on the **next navigation** — keep `page.goto()` after `ensureRoleSession()` in `Before()`. It is seeded **once** per applied session: a later `page.goto()` inside the same test does **not** restore the login-time values, so a test may change or clear `localStorage` (a settings toggle, a logout flow) and assert on it. The marker key `__codeceptAuthSeed` is how that is tracked; it is stripped from the cached file.

## Detecting a dead session

`isAuthenticated()` checks the `AUTH_COOKIE_NAME` cookie — presence only. A cookie can outlive the session it points at (server restart, revoked token, idle timeout), and an api-cookie session cookie carries no expiry at all, so two guards cover that:

- `sessionCacheTtlMinutes` (default 60) retires a cached session on age. This is what stops `npm run test:parallel` / `test:responsive` — which do **not** run `pretest` clean — from restoring a session cached hours earlier.
- `auth.validatePath` (e.g. `/api/me`) makes the app the authority: a 2xx means logged in, anything else triggers exactly one fresh login. Set it whenever the app has such an endpoint; redirects are not followed, so a 302 to `/login` correctly reads as logged out.

A project that keeps auth **only** in `localStorage` must set `auth.validatePath` or override `isAuthenticated()` in its strategy — otherwise every scenario treats the cache as invalid and logs in again.

When login succeeds but the session check still fails, the error names the strategy, the expected cookie and the cookie names actually found (never values) — that distinguishes wrong credentials from a wrong `auth.cookieName`. Both are environment/config problems: **STOP and report to QC**, do not change the test (see the `fix-rerun-workflow` skill).

Clear the cache: `npm run auth:clear-cache` (all roles) or `npm run auth:clear-cache -- qc` (one role). Inside a test, `I.clearRoleSessionCache(roleKey?)` deletes state files only — leftovers of an interrupted write are cleaned by the npm command, so clearing never breaks a save that a parallel worker has in flight.

## When NOT to Use Pre-login

- Scenario explicitly tests login UI flow → fill login form manually in steps
- Scenario tests login failure → do not pre-login

## After() Cleanup

Only add `I.clearAuth()` in `After()` when test modifies auth state (e.g. logout flow test).
