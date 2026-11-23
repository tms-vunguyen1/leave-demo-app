# Fix & Rerun E2E Test

Analyze the log when tests **fail**, classify the failure, fix the code (Page Object / test file), then **rerun**.

## When to use

- Tests just failed (wrong selector, timeout, assertion, missing step, etc.).
- You want the AI to analyze the log, fix according to convention, and rerun instead of fixing manually.

## How to use

1. Ensure the failed test run output/log is in context (paste the log or have just run **run-test**).
2. Run this command (Command Palette → "Fix Rerun").
3. AI will: classify error → fix code → rerun; repeat up to 2 fix+run cycles (max 3 runs from first failure).

---

## Failure taxonomy (classify before fixing)

| Category | Log signals | Fix strategy | Do NOT |
|----------|-------------|--------------|--------|
| **selector** | `Element not found`, `locator resolved to N elements`, strict mode violation | Update locator in Page Object; prefer `#id`/`[name]`/`data-testid`; add `waitForElement` | Change assertion text blindly |
| **timeout** | `Timeout exceeded`, `waiting for selector`, navigation timeout | Increase wait (5–10s), add `waitForElement`/`waitInUrl`, check dynamic load | Swap selector without checking timing |
| **assertion** | `expected ... to be visible`, text mismatch, URL mismatch | Fix expected text/URL to match **actual UI** (incl. Japanese); verify env points to correct site | Weaken assertion to always pass |
| **environment** | `ECONNREFUSED`, 404 on base URL, Basic Auth failure, `WEBSITE_URL` wrong | Check `.env`, `project.config.yaml`, network/VPN; do not patch test logic | Hardcode URL/credentials in test file |
| **test-data** | Login fail, wrong user state, empty form validation from bad data | Check `tests/data/test.data.ts`, env vars `TEST_USER_*`; verify pre-condition account exists | Use fake data that violates business rules |
| **scenario-logic** | Test passes wrong flow, missing step, wrong pre-condition | Re-read `docs/scenarios/*.md`; fix test order/assertions to match scenario | Patch around with sleeps/retries only |
| **auth** | Cookie not set, redirect to login, `401`/`403` | Apply `auth-setup` skill; verify `AUTH_STRATEGY`, `loginViaAPI`+`setAuthCookies` for api-cookie | Skip login when scenario requires authenticated user |

**Rule:** Fix the **root category** first. If log shows multiple issues, address environment/auth before selector. After 2 failed fix cycles on the same category → stop and report to QC with evidence.

---

## AI tasks

- If no failure log is in context → ask user to paste the log or run **run-test** first.
- **Classify:** assign one primary category from the taxonomy above; note secondary if any.
- **Analyze:** map log/stack trace to specific file (Page Object vs test file vs env).
- **Fix:** update code or document env fix per `.claude/rules/ai-automation-test.mdc` — stay in category strategy.
- **Rerun:** same scope as prior run (file / tag / all).
- **Repeat:** up to 2 fix+run cycles. If still failing → report category, last error, and what QC should verify manually.

---

## Report to QC

- Failure category (primary + secondary if any).
- Files/code changed and why.
- Command run and final result (pass/fail).
- If still failing: main error log, category stuck, suggested manual checks.

---

## Related commands

- **run-test** — Run tests (can be used before fix-rerun to get the log).
- **validate-spec** — Catch syntax/lint errors before E2E run.
- **generate-spec** — Generate spec; if the new spec fails when run, use fix-rerun.
- **generate** — Full flow: generate → run → fix-rerun (if fail).
