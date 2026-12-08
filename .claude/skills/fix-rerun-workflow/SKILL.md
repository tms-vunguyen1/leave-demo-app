---
name: fix-rerun-workflow
description: >-
  Workflow after E2E failure: classify log, apply STOP/ALLOW gates, fix when allowed,
  rerun. Use for fix-rerun command or generate (fix step).
model: sonnet
---

# Fix Rerun — Session workflow

Analyze failure log → gate STOP/ALLOW → (maybe) edit code → rerun. Prefer **stop and report to QC** over patching to pass.

**Scope:** the **Policy** below is mandatory for every Page Object / test edit during fix-rerun or the fix step of `generate`.

**Code conventions when ALLOW applies:** `.claude/rules/ai-automation-test.md`, `test-data-convention.md`.

## Steps

1. Failure log must be in context; if not → ask user to run **run-test** or paste the log.
2. Assign **one primary category** (see *Failure taxonomy*); note secondary if any.
3. **STOP** — if matched → do not edit test/PO; output *Report to QC*.
4. **ALLOW** — only when not STOP and within the four allowed groups.
5. Apply ALLOW fixes in Page Object / test files; document file, reason, and evidence (scenario / outline / log) per ALLOW change.
6. Rerun the same scope as the previous run.
7. Repeat within the cycle limit; when exhausted → report to QC.

**Login/role fixes (ALLOW only):** skill `auth-setup`.

## Policy

**Limit:** at most **2 fix+run cycles** (3 runs from the first failure). If still failing → report to QC; do not keep changing locators or assertions arbitrarily.

**Category order before editing code:** `environment` → `test-data` → `auth` (role) → others. Do not fix selectors until environment, auth, and data are verified.

### ALLOW — self-fix only in these 4 groups

1. **Same-element locator** (strict mode, fragile locator) — same scenario step in `docs/scenarios/*.md` and same outline/snapshot node (same label/name/id logic, not another control on screen).
   - **May:** change locator in Page Object only; prefer `[data-testid]` > `#id` > `[name]` > `label[for]`.
   - **May not:** map to a different element; reuse a similar label on another field; change locator because the element never appears after adequate wait (→ STOP).
2. **Wait time** — one reasonable round (`waitForElement`, `waitInUrl`, 5–10s) before the element must exist. First failure without adequate wait per `ai-automation-test.md` counts here; second cycle with same not-found → STOP.
3. **Login / role** matching scenario Pre-condition — fix `Before()` / `testUsers` using `auth-setup`; do not use a higher role just to pass.
4. **Step order / missing actions** — align with `docs/scenarios/*.md`; do not add off-scenario steps, `sleep`, or retries only to dodge failures.

**Assertions:** any text, URL, or visibility mismatch is **STOP** — never change `expected` in the test to match UI. Scenario typo → **review-scenario** or manual QC fix, not fix-rerun.

**Visibility / URL vs timing:** a failed visibility check (`I.seeElement`, per `ai-automation-test.md`) or URL check (`I.seeCurrentUrlEquals`) counts as an assertion mismatch **only after an adequate wait**. If the step ran without the `waitForElement` 5–10s required for dynamic content, or without a `waitInUrl` (ALLOW group 2) before the URL check, classify it as `timeout`, not `assertion` → ALLOW group 2, one round only. Once that wait is in place and the check still fails → **STOP**. A negative check (`dontSeeElement`, expecting absence) is never a timing issue — adding wait cannot fix it → **STOP**.

### STOP — do not edit test (QC decides)

| Situation | Signals | Do not |
|-----------|---------|--------|
| **Wrong environment** | `ECONNREFUSED`, 404 base URL, Basic Auth fail, wrong `WEBSITE_URL`/`.env`, VPN | Hardcode URL/credential; change flow/assertion to run on another env |
| **Missing / wrong test data** | Valid user in `test.data.ts` still fails; missing record; empty staging data; seed failed (`testDataSeed: create … failed`, seeding disabled) | Fake data breaking rules; drop scenario steps; drop the seed call or enable/retarget `testDataSeed` to get a pass |
| **Wrong role / permissions** | Correct Pre-condition user but `403`, missing menu/feature | Switch to higher role; drop permission assertions |
| **Element missing after wait** | Not found after ≥5–10s wait or one ALLOW wait bump | Guess locators; map to a different element |
| **Assertion mismatch** | Any expected vs actual text, URL, visibility | Weaken or “fix” expected in test |
| **Auth broken despite setup** | Session/cookie issues not fixed by `auth-setup` | Skip login |

On STOP: report to QC (see below); do not commit test changes unless QC asks.

### Failure taxonomy

| Category | Log hints | Outcome |
|----------|-----------|---------|
| **environment** | Connection/URL/auth env errors | STOP |
| **test-data** | Correct Pre-condition user still fails login; missing record / wrong state; any `testDataSeed: …` error (seed/cleanup over API — see skill `test-data-seed`) | STOP |
| **auth** | Missing login setup → ALLOW; correct role still `403` → STOP | Per gate |
| **selector** | Not found after wait → STOP; strict/fragile same element → ALLOW | Per gate |
| **timeout** | Visibility/URL/element check with no adequate wait → ALLOW once; still failing after wait → STOP | Per gate |
| **assertion** | Text mismatch; visibility / URL mismatch **after adequate wait** | **STOP** |
| **scenario-logic** | Flow diverges from scenario | ALLOW align steps only |

### Report to QC (STOP or exhausted cycles)

- Primary category (+ secondary).
- STOP reason or ALLOW changes (files, why, scenario/outline/log evidence).
- Commands run and pass/fail.
- Suggestions: env, accounts/roles, bug ticket, **review-scenario**, snapshot/outline; assertion fails → fix scenario or test manually.

## Related

- Command: `.claude/commands/fix-rerun.md`
- Rules: `ai-automation-test.md`, `test-data-convention.md`
