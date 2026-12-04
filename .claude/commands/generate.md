---
model: sonnet
---

# Generate & Run E2E Test (Full flow, with retry fix)

Runs the **full flow**: Generate test spec → Run test → If fail, auto-fix and rerun.

Use when you want a single command to do everything. To run each step separately, use the sub-commands below.

## How to use

1. Open a scenario file (e.g. `docs/scenarios/*.md`) or paste the scenario content into the chat.
2. Run this command (Command Palette → "Generate" or trigger the command).
3. If no scenario is in context: ask QC to provide the file path (e.g. `docs/scenarios/home.md`) or paste the content.

---

## Sub-commands (can be used separately)

| Command | Description |
|--------|--------|
| **generate-spec** | Only create/update Page Object + test file from scenario. |
| **validate-spec** | ESLint + TypeScript check before running tests. |
| **check-coverage** | Scenario vs test file coverage mapping. |
| **run-test** | Only run tests (single file / by tag / all). |
| **fix-rerun** | Analyze fail log; skill `fix-rerun-workflow` (STOP/ALLOW policy); rerun within its cycle limit. |

---

## AI tasks (execute in order)

### Step 1: Generate test spec

- If scenario was just created (Redmine/CSV) and not yet reviewed → suggest **review-scenario** first; proceed only on ✅ or QC-confirmed ⚠️.
- Execute the **generate-spec** command content: read scenario, use agent `automation-test-spec`, create/update Page Object and test file, update `codecept.conf.ts` and `steps.d.ts` if new page.
- Run **validate-spec** (`npm run validate:spec`) and fix any lint/type errors before running tests.
- Run **check-coverage** (agent `coverage-checker`) — report gaps; fix blockers before run-test if verdict is ❌.
- Output a short summary: which scenario was covered and which files were created or modified.

### Step 2: Run test spec

- Execute the **run-test** command content: run tests for the generated feature (or all if cannot determine). Record output (pass/fail and error logs if any).

### Step 3: Retry fix on failure

- If tests **pass** → Report success and finish.
- If tests **fail** → Execute **fix-rerun** (command + skill `fix-rerun-workflow`, rule `ai-automation-test`): analyze log, STOP or ALLOW fix, rerun within the skill's cycle limit. If still failing or STOP → report per the skill.

---

## Reference: test run commands

```bash
# Run a single test file
npx codeceptjs run tests/e2e/features/<feature>/<feature>_test.ts --steps

# Run by tag
npm run test:tag @smoke

# Run all tests
npm test
```

---

## Summary output to report to QC

- Page Object / test files created or modified.
- Command run and result (pass/fail).
- If fixes were applied: brief description of changes and result of the last run.
- If still failing after retries: main error log and suggested checks.
