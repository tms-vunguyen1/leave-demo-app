---
model: sonnet
---

# Check Coverage

Compare a scenario markdown file against its E2E test implementation — find missing steps, assertions, and traceability gaps.

**Not in scope:** requirement ↔ scenario. Use **Sync Scenario** first when spec changed or Redmine is stale.

## When to use

- After **Generate Spec** — confirm automation covers the scenario.
- Before merging a PR that touches `docs/scenarios/` or `tests/e2e/`.
- When QC suspects test code drifted from the approved scenario.

## How to use

1. Provide (or open) the scenario file: `docs/scenarios/<feature>.md`.
2. Provide the matching test file: `tests/e2e/features/<feature>/<feature>_test.ts`.
3. Run **Check Coverage** from the Command Palette.

## AI tasks

- Apply agent **`coverage-checker`**: parse scenario Test Cases vs test Scenarios, map steps → actions, Expected → assertions.
- Read Page Object `tests/e2e/pages/<feature>.page.ts` when it exists.
- Read `project.config.yaml` → `testManagement` for TMS traceability checks.
- Output structured coverage report with verdict and recommended action.
- Do **not** edit files unless QC asks to fix gaps.

## Related commands

- **generate-spec** — upstream (creates code to check)
- **validate-spec** — syntax/lint (complementary, not coverage)
- **review-scenario** — upstream (scenario quality before code gen)
