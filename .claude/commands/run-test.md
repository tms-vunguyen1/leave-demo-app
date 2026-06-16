# Run E2E Test

Only **run** tests (single file, by tag, or all). Does not generate spec or auto-fix.

## When to use

- You already have the spec and need to run to verify pass/fail.
- After changing code and want to rerun quickly.

## How to use
1. Check file `enviroment.sh`and run command here for setup enviroment node.
1. (Optional) Specify the test file or tag to run; if not specified, AI will ask or run all.
2. Run this command (Command Palette → "Run Test").

---

## AI tasks

- Determine run scope:
  - Run bash `enviroment.sh`
  - **Single file:** `npx codeceptjs run tests/e2e/features/<feature>/<feature>_test.ts`
  - **By tag:** `npm run test:tag @<tag_name>` (e.g. `@smoke`)
  - **All:** `npm test`
- Execute the command and record output (pass/fail, error logs if any).
- Report the result clearly to the user. If fail → suggest using the **fix-rerun** command.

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
- **fix-rerun** — Analyze log, fix code and rerun when tests fail.
- **generate** — Full flow: generate → run → fix-rerun (if fail).
