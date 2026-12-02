---
description: Unified Test Case ID, Feature title, Scenario title, slug folder, and tags for Allure-ready CodeceptJS tests. Apply when writing docs/scenarios, generating tests, or reviewing naming.
paths:
  - "docs/scenarios/**/*.md"
  - "tests/e2e/**/*.ts"
---

# Test naming & Allure grouping

Full QC reference: `docs/test-naming-convention.md`. Summary for code generation:

## Slug (`<feature>`)

- Path: `docs/scenarios/<slug>.md`, `tests/e2e/features/<slug>/<slug>_test.ts` — API tests live here too, tagged `@api` (there is no `tests/api/`)
- Format: `kebab-case`, scope prefix is **required**: `{roleKey}-{module}` or `common-{module}` or `api-{module}` — `validate:naming` rejects a slug without one
- `roleKey` must exist in `project.config.yaml` → `auth.roles` and be lowercase `kebab-case` itself (`admin-staff`, not `adminStaff`) — it is reused verbatim as the slug scope, `@role-<roleKey>` and `Role: <roleKey>`

## Feature string (markdown `## Feature:` === `Feature('…')` in test)

Template — use exact punctuation:

```text
{ScopeLabel} · {Module} — {Screen or flow}
```

- `ScopeLabel`: `Common` | `Role: <roleKey>` | `API`
- One `Feature()` per test file; string must match scenario markdown byte-for-byte

Examples:

- `Common · Authentication — Login`
- `Role: admin · Orders — List and filter`

Do not use bare names like `Authentication` or `Checkout Flow`.

## Test Case ID

| Source | Pattern |
|--------|---------|
| CSV / manual | `TC-<MODULE>-<NNN>` |
| Redmine | `TC-<ISSUE-KEY>-<NNN>` (see `requirement-scenario-convention.md`) |
| With `caseIdPrefix`, no issue | `TC-<PREFIX>-<MODULE>-<NNN>` |

`NNN` = 3 digits per file.

## Scenario title in code

```typescript
Scenario('TC-<ID>: <Short behavior title>', async ({ I }) => {
```

- Copy ID from scenario; strip confidence brackets from markdown title
- Always include `: ` after ID

## Tags (order)

`.tag('@<slug>')` + `.tag('@role-<roleKey>')` when role-scoped + `.tag('@TC-<ID>')` if `linkTagToCaseId` + suite tags (`@smoke`, etc.)

## Allure

`Feature()` becomes the `parentSuite`/`suite` label, i.e. the **Suites** tab; inconsistent Feature strings mix roles there — enforce the scope prefix (`Role: …`, `Common ·`, `API ·`). The **Behaviors** tab needs `epic`/`feature`/`story` labels, which this project does not set — do not promise role grouping there (`docs/test-naming-convention.md` §6).
## Check before claiming a spec is ready

`npm run validate:naming` (inside `validate:spec`) enforces this file: one `Feature()` per test file, the scope prefix and the exact separators (middle dot U+00B7, em dash U+2014), the `Feature()` string against the scenario's `## Feature:` byte for byte, a scope prefix on the slug itself, kebab-case `auth.roles` keys, `TC-<ID>: ` scenario titles, TC IDs unique both inside a file and across `docs/scenarios/`, the `@<slug>` tag and `@role-<roleKey>` when role-scoped. Do not hand-write the separators — copy them from the scenario markdown.

It does **not** read `Before()`, so it cannot tell that `I.ensureRoleSession('qc')` contradicts `Feature('Role: admin · …')` — QC checks that by hand (`docs/test-naming-convention.md` §7).
