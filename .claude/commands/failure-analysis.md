---
model: sonnet
---

# Failure Analysis

For every failing TC of the latest run, decide whether the cause is the **app** (Dev Code Issue), the
**automation test** (Automation Test Issue) or **unclear** (Inconclusive), with evidence and a proposed next step.
Works with or without `test-history/` (the last PASS is used when it exists).

## When to use

- A run has failures and QC wants to know whose fault it is **before** fixing code or filing a bug.
- Before a bug report: only a `Dev Code Issue` with enough evidence becomes a bug.

## How to use

1. Run tests first (**run-test**) so `./allure-results/` exists. For the "last PASS" comparison, earlier runs must
   have been recorded with **run-report**.
2. Run this command (Command Palette → "Failure Analysis"); optionally name the TCs (`@TC-…`).
3. AI follows skill **`failure-analysis`** (`.claude/skills/failure-analysis/SKILL.md`).

---

## AI tasks

- Read skill `failure-analysis` first.
- Run: `npm run analyze:fail` (add `-- --tag @TC-XXX-001` to limit the scope) and read `output/failure-analysis/latest.facts.json`.
- Per TC: Requirement (`docs/requirements/`, diffed against the last PASS) → Scenario → Test code → app behaviour at the failing step (source in `.app-under-test/`) →
  history diff when it exists. Say **Inconclusive** whenever a blocking signal applies.
- Write `output/failure-analysis/<stamp>/analysis.md` + `analysis.json` (copy to `latest.*`) and summarise in chat.
- **Propose only.** Do not edit scenarios, tests, page objects or the app; do not run fix-rerun; do not commit.

---

## Reference

```bash
npm run analyze:fail                        # collect facts for every failing TC
npm run analyze:fail -- --tag @TC-ORD-001   # one TC (repeatable; --tc TC-ORD-001 works too)
```

---

## Related commands

- **run-test** — produces `allure-results`
- **run-report** — records the run as a period (history for the "last PASS")
- **fail-test-report** — triage page with a category hint
- **fix-rerun** — changes the script after QC agrees with a proposal
