---
description: Convention for managing test data in tests/data/. Applies when generating or updating test files that need credentials or test fixtures.
paths:
  - "tests/**/*.ts"
---

# Test Data Convention

## Location

All test data in `tests/data/test.data.ts`. Do not hardcode credentials or fixtures in test files or Page Objects.

## Standard Import

```typescript
import { testUsers } from '../../data/test.data';
```

## Standard Accounts

| Export | Use case |
|--------|----------|
| `testUsers.qc` | Standard QC account — use for most E2E tests |
| `testUsers.qcUsername` | Username-based login scenarios |

## Adding New Test Data

```typescript
export const testUsers = {
  qc: { ... },           // existing — do not change
  newRole: {             // add new role here
    email: process.env.NEW_ROLE_EMAIL || 'fallback@example.com',
    password: process.env.NEW_ROLE_PASSWORD || 'FallbackPass123',
  },
};
```

## Rules

1. **Env vars first** — always `process.env.X || 'fallback'` pattern
2. **No real credentials in fallback** — use obviously fake values for non-QC accounts
3. **Single source of truth** — import from `test.data.ts`, never hardcode in test/page files
4. **Japanese UI text** — keep inline in assertions (`I.see('テキスト')`), not in test data

## What NOT to Store Here

- Selectors / locators → Page Object files
- URLs / paths → Page Object constructor or `codecept.conf.ts`
- Expected text / UI labels → inline in test assertions
