---
model: haiku
---

# Run Report

Record the latest E2E run as **one period** and rebuild the multi-period summary
(`test-history/summary.xlsx` + `summary.md`): results per screen across all earlier periods, coverage, and a
comparison with the previous period.

## When to use

- QC wants the run to count as a reporting period — e.g. the monthly check ("December" next to November, October, …).
- Comparing the latest run with the previous periods.
- **Every call adds a period** (not read-only). Use `--dry-run` to only look.

## How to use

1. Run tests first (**run-test**) so `./allure-results/` (and `run-meta.json`) exist.
2. Run this command (Command Palette → "Run Report"); tell the AI the label for the period if it has one.
3. AI follows skill **`run-report`** (`.claude/skills/run-report/SKILL.md`).

---

## AI tasks

- Read skill `run-report` first.
- Run: `npm run report:run -- --label "<label>"` (add `--dry-run` for a preview).
- If the script warns that scope or environment is unknown, **ask QC** and re-run with `--scope` / `--env`
  (remove the wrongly recorded period first with `--remove <run-id>`). Never guess.
- Open `test-history/summary.md` and present: counts, coverage, newly FAIL / FAIL→PASS / still FAIL, and any
  difference in scope / environment / commit between the two periods.
- Do **not** modify tests, scenarios or `test-history/` by hand; do **not** commit unless the user asks.

---

## Reference

```bash
npm run report:run -- --label "December"          # record a period
npm run report:run -- --dry-run                   # preview only
npm run report:run -- --scope full --env staging  # when run-meta.json is missing
npm run report:run -- --remove <run-id>           # drop a period recorded by mistake
npm run report:run -- --compare <A> <B>           # compare any two periods
npm run report:run -- --rebuild                   # rebuild the summary files (e.g. the Excel was open); adds no period
```

---

## Related commands

- **run-test** — produces `allure-results`
- **fail-test-report** — triage page for the failing TCs
- **report** — Allure HTML report
