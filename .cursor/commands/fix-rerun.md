# Fix & Rerun E2E Test

Analyze the log when tests **fail**, fix the code (Page Object / test file), then **rerun**. Use after you have run tests and see failures.

## When to use

- Tests just failed (wrong selector, timeout, assertion, missing step, etc.).
- You want the AI to analyze the log, fix according to convention, and rerun instead of fixing manually.

## How to use

1. Ensure the failed test run output/log is in context (paste the log or have just run **run-test**).
2. Run this command (Command Palette → "Fix Rerun").
3. AI will: analyze the error → fix code → rerun; repeat up to 2 fix+run cycles (max 3 runs from first failure).

---

## AI tasks

- If no failure log is in context → ask user to paste the log or run **run-test** first.
- **Analyze:** identify the cause (wrong selector, timeout, assertion, missing step, etc.) from log/stack trace.
- **Fix:** update Page Object or test file per `.cursor/rules/ai-automation-test.mdc`.
- **Rerun:** use the same command as for running tests (specific file / tag / all).
- **Repeat:** up to 2 fix+run cycles after the first. If still failing after 3 runs → report the error clearly and suggest QC checks (selector, env, data).

---

## Report to QC

- Files/code changed and why.
- Command run and final result (pass/fail).
- If still failing: main error log and suggested checks (selector, environment, data).

---

## Related commands

- **run-test** — Run tests (can be used before fix-rerun to get the log).
- **generate-spec** — Generate spec; if the new spec fails when run, use fix-rerun.
- **generate** — Full flow: generate → run → fix-rerun (if fail).
