---
model: haiku
---

# Run E2E Test

Only **run** tests (single file, by tag, or all). Does not generate spec or auto-fix.

## When to use

- You already have the spec and need to run to verify pass/fail.
- After changing code and want to rerun quickly.

## How to use
1. Run `bash enviroment.sh` to set up the Node environment (nvm use v20 + `playwright install --with-deps`).
2. (Optional) Specify the test file or tag to run; if not specified, AI will ask or run all.
3. Run this command (Command Palette → "Run Test").

---

## AI tasks

- Run `bash enviroment.sh` first.
  - If the file is missing or the command fails (e.g. fresh clone without nvm set up), fall back manually: `nvm use v20` then `npx playwright install --with-deps`, and report the fallback to the user instead of silently continuing.
- If tests were just generated or modified, suggest running **validate-spec** first when lint/type errors are suspected.
- Determine run scope:
  - **Single file:** `npx codeceptjs run tests/e2e/features/<feature>/<feature>_test.ts`
  - **By tag:** `npm run test:tag @<tag_name>` (e.g. `@smoke`)
  - **All:** `npm test`
- Execute the command and record output (pass/fail, error logs if any).
- Report the result clearly to the user. If fail → suggest **fail-test-report** (markdown summary of failing TCs) and/or the **fix-rerun** command per case.

---

## Reference: test run commands

```bash
# Run a single test file
npx codeceptjs run tests/e2e/features/<feature>/<feature>_test.ts

# Run by tag
npm run test:tag @smoke

# Run all tests
npm test
```

---

## Related commands

- **generate-spec** — Generate spec before running.
- **fail-test-report** — Markdown summary of failing TCs after a run (skill `fail-test-report`, `npm run report:fail`).
- **fix-rerun** — Analyze log; skill `fix-rerun-workflow`; rerun when allowed.
- **generate** — Full flow: generate → run → fix-rerun (if fail).
