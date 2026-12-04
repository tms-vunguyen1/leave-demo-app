---
name: test-management-sync
description: Convention for linking E2E tests to TestRail, Jira, or Redmine test cases via scenario IDs, tags, and traceability metadata. Use when generating tests, checking coverage, or exporting case mapping for TMS.
model: sonnet
---

# Test Management Sync

Link automation artifacts to a Test Management System (TMS) without hardcoding TMS API calls in every test.

## Configuration

Read `project.config.yaml` → `testManagement`:

```yaml
testManagement:
  provider: none       # testrail | jira | redmine | none
  caseIdPrefix: ""     # e.g. HAIJ — produces TC-HAIJ-001
  linkTagToCaseId: true # add @TC-HAIJ-001 tag alongside title
```

## Naming conventions

Full Allure / role grouping: **`docs/test-naming-convention.md`** and rule `test-naming-convention.md`.

| Layer | Format | Example |
|-------|--------|---------|
| Feature (markdown + code) | `{Scope} · {Module} — {Screen}` | `Role: admin · Orders — List and filter` |
| Scenario markdown | `### Test Case: TC-… Title` | `TC-HAIJ-123-001 Login success` |
| Test Scenario title | `TC-<ID>: Title` | `Scenario('TC-HAIJ-123-001: Login success', ...)` |
| Tag (slug) | `@<kebab-slug>` | `@admin-orders` (matches folder) |
| Tag (role) | `@role-<roleKey>` when role-scoped | `@role-admin` |
| Tag (TMS case) | `@TC-…` when `linkTagToCaseId: true` | `@TC-HAIJ-123-001` |
| Tag (smoke) | `@smoke` for CI smoke suite | |

Redmine-sourced scenarios: keep `<!-- Source: Redmine ISSUE-KEY, ... -->` in markdown; test title uses `TC-<ISSUE-KEY>-NNN`.

## When generating tests (`automation-test-spec`)

1. Copy **exact** Test Case ID from scenario into Scenario title.
2. Add feature tag + TMS case tag (if `linkTagToCaseId`).
3. Do not invent case IDs not present in scenario.

## Coverage export (manual / Phase 4)

When QC asks for TMS mapping table, output:

| TMS Case ID | Scenario file | Test file | Scenario title | Tags | Status |
|-------------|---------------|-----------|----------------|------|--------|
| TC-HAIJ-123-001 | docs/scenarios/common-auth-login.md | common-auth-login_test.ts | TC-HAIJ-123-001: ... | @common-auth-login @TC-HAIJ-123-001 | automated |

Status: `automated` | `partial` (from coverage-checker) | `not automated`.

## Provider notes

| Provider | ID source | Notes |
|----------|-----------|-------|
| **TestRail** | Case ID in CSV export or C<number> | Map `TC-HAIJ-001` ↔ TestRail case ID in spreadsheet |
| **Jira** | Issue key + sub-task | Use `@HAIJ-123` tag; Xray case ID in title if provided |
| **Redmine** | Issue key in scenario traceability | `TC-<ISSUE-KEY>-NNN` from requirement flow |
| **none** | Local `TC-<MODULE>-NNN` only | CSV/manual scenarios (`test-naming-convention.md`) |

## API integration (future)

Do not call TMS APIs from this skill unless QC explicitly provides credentials and asks for sync. This skill is **convention + mapping table** only.

## Quality checklist

- Every automated test has scenario ID in title when scenario defines one.
- Tags filterable: `npm run test:tag @TC-HAIJ-123-001`
- No duplicate case IDs across test files for the same flow.
- Coverage-checker verdict consulted before marking `automated` in export.
