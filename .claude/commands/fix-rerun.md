---
model: sonnet
---

# Fix & Rerun E2E Test

After a failed run: classify the failure, apply **STOP / ALLOW** policy, fix only when allowed, then rerun.

## When to use

- Tests just failed and the failure log is (or will be) in context.
- You want AI to triage, optionally fix Page Object / test, and rerun instead of doing it manually.

## How to use

1. Paste the failure log or run **run-test** first so output is in context.
2. Run this command (Command Palette → **Fix Rerun**).
3. AI loads the **fix-rerun-workflow** skill (STOP/ALLOW policy included) and applies the **ai-automation-test** rule when touching `tests/e2e/`.

---

## AI tasks

- If no failure log → ask for log or suggest **run-test**.
- **Skill:** `.claude/skills/fix-rerun-workflow/SKILL.md` (session workflow: classify → gate → fix → rerun → report, plus the STOP/ALLOW policy).
- **Rerun** same scope as the prior run (file / tag / all); cycle limit per the skill's policy.
- On STOP or still failing after cycles → **Report to QC** per the skill (no silent assertion patches).

---

## Related commands

- **run-test** — Produce the failure log.
- **validate-spec** — Lint/typecheck before E2E.
- **generate-spec** — If a new spec fails on first run, use fix-rerun.
- **generate** — Full flow; chains fix-rerun on failure.