---
model: sonnet
---

# Fail Test Report

Analyze the latest E2E run and write a **markdown summary** of all failed/broken test cases for faster QC triage.

## When to use

- After **run-test** / `npm test` (especially full suite) when there are failures.
- Before batch **fix-rerun** — need a prioritized list with scenario links.
- Confirm zero failures without opening Allure.
- After a parallel run (`test:parallel`, `test:responsive`) — the report collapses attempts of the same TC and flags suspected flaky cases.

## How to use

1. Run tests first (**run-test**) so `./allure-results/` is populated.
2. Run this command (Command Palette → "Fail Test Report").
3. AI follows skill **`fail-test-report`** (`.claude/skills/fail-test-report/SKILL.md`).

---

## AI tasks

- Read skill `fail-test-report` first.
- Run: `npm run report:fail` (or `node scripts/generate-fail-report.js --log <file>` for a saved CLI log — `--log` wins over `allure-results`).
- Open `output/fail-reports/latest.md`; enrich with scenario context from `docs/scenarios/*.md` per `TC-*`.
- Present summary in chat (counts, STOP vs ALLOW, suspected flaky, file path).
- Category is a hint from the message only — re-check it against the taxonomy in skill `fix-rerun-workflow`.
- Do **not** modify tests in this command — suggest **fix-rerun** per case.

---

## Reference

```bash
# Default (from allure-results)
npm run report:fail

# Fallback: saved Codecept CLI log (parses the `-- FAILURES:` block)
node scripts/generate-fail-report.js --log ./output/last-run.log
```

---

## Related commands

- **run-test** — produces `allure-results`
- **report** — Allure HTML report
- **fix-rerun** — fix allowed cases and rerun (skill `fix-rerun-workflow`)