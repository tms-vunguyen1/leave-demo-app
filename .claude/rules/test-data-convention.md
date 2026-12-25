---
description: Convention for managing test data in tests/data/. Applies when generating or updating test files that need credentials or test fixtures.
paths:
  - "tests/**/*.ts"
---

# Test Data Convention

## Location

All test data in `tests/data/test.data.ts`. Do not hardcode credentials or fixtures in test files or Page Objects.

## Roles (source of truth)

1. Declare roles in **`project.config.yaml`** → `auth.roles` (role name + `usernameEnv` / `passwordEnv`, or `accounts: [{ usernameEnv, passwordEnv }, ...]` for one login per parallel worker/job).
2. Set credential values in **`.env`** only.
3. `test.data.ts` mirrors roles via `buildTestUsersFromRoles()` — do not duplicate env var names in test files.

Add a new role during **Init Project** or by editing `project.config.yaml` + `.env.sample`, then re-run/build `testUsers`.

## Standard Import

```typescript
import { testUsers } from '../../data/test.data';
```

## Standard Accounts

| Export | Use case |
|--------|----------|
| `testUsers.qc` (and other keys from `auth.roles`) | Pre-condition login via `I.ensureRoleSession('<role>')` |
| `testUsers.qcUsername` | Username display / username-only flows (`TEST_USER_USERNAME`) |

Each role entry exposes `email`, `loginId`, and `password` (same identifier string) for backward compatibility.

Role entries are **resolved when read** (`testUsers.qc` is a getter), not when the file is imported, because the account depends on which parallel worker reads it. With several accounts per role, a test that reads a role without the `@role-<roleKey>` tag throws an error asking for the tag instead of returning placeholder credentials.

## API seed fixtures (`tests/data/seed.fixtures.ts`)

When `project.config.yaml` → `testDataSeed` is enabled, default create payloads live in **`tests/data/seed.fixtures.ts`** (not in scenario files). Map entity → fixture via `fixtureKey` or entity name. Use `I.seedTestData('order', { overrides })` in tests — see skill `test-data-seed`.

## Adding Project-Specific Fixtures

Negative or invalid users that must **not** be cached:

```typescript
// Add plain values with Object.defineProperty — NOT Object.assign or object spread: both read every
// role getter right here at import time (defeating per-worker resolution), and spread also drops
// the role index signature so testUsers.qc would not compile.
export const testUsers = Object.defineProperties(roleUsers, {
  qcUsername: { value: process.env.TEST_USER_USERNAME || 'qc_user', enumerable: true },
  invalidUser: {
    value: { loginId: 'not-registered', password: 'WrongPassword123!' },
    enumerable: true,
  },
}) as typeof roleUsers & { qcUsername: string; invalidUser: { loginId: string; password: string } };
```

Do **not** add `invalidUser` to `auth.roles` unless you need a cached session for that account.

## Rules

1. **Env vars first** — values only in `.env`; manifest lists env **names** only
2. **No real credentials in fallback** — use `xxx` or obviously fake placeholders in code when env unset
3. **Single source of truth** — import from `test.data.ts`, never hardcode in test/page files
4. **Japanese UI text** — keep inline in assertions (`I.see('テキスト')`), not in test data

## What NOT to Store Here

- Selectors / locators → Page Object files
- URLs / paths → Page Object constructor or `codecept.conf.ts`
- Expected text / UI labels → inline in test assertions
