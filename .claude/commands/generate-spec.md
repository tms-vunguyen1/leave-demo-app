---
model: sonnet
---

# Generate E2E Test Spec

Only **create/update** Page Object and test file from scenario. Does not run tests.

## When to use

- QC has a scenario (Pre-condition, Steps, Expected) and needs to generate code.
- You only need to generate the spec and will run tests with another command (e.g. `run-test`).

## How to use

1. Open a scenario file (e.g. `docs/scenarios/*.md`) or paste the scenario content into the chat.
2. Run this command (Command Palette → "Generate Spec" or trigger the command).
3. If no scenario is in context: ask QC to provide the file path (e.g. `docs/scenarios/home.md`) or paste the content.

---

## AI tasks

- Read the test scenario (Pre-condition, Steps, Expected). If user has not provided it → ask for the file path or pasted content.
- Apply **agent** `automation-test-spec`: read `.claude/rules/ai-automation-test.md`, `docs/test-scenario-template.md`; if HTML is available use `docs/page-snapshots/`.
- Create or update:
  - Page Object in `tests/e2e/pages/`
  - Test file in `tests/e2e/features/<feature>/<feature>_test.ts`
- For new pages: update `codecept.conf.ts` and `steps.d.ts`.
- Output a short summary: which scenario was covered and which files were created or modified.
- Suggest **check-coverage** to verify scenario ↔ test mapping.

---

## Related commands

- **review-scenario** — Review scenario before generating (recommended for Redmine/CSV output).
- **check-coverage** — Verify automation covers scenario after generation.
- **validate-spec** — Lint + typecheck before running.
- **run-test** — Run tests after generating.
- **fix-rerun** — Skill `fix-rerun-workflow`; rerun when test fails.
- **generate** — Full flow: generate → run → fix-rerun (if fail).
