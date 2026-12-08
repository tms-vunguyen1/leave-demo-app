---
model: haiku
---

# Allure Report

Generate and open Allure test report after test run.

## When to use

- After running tests, need visual report
- QC reviews results, screenshots, step logs

## How to use

1. Ensure tests ran (results in `./allure-results/`)
2. Run this command: `Report`

---

## AI tasks

- Check `./allure-results/` not empty — if empty: warn "No test results. Run tests first with **run-test**." and stop.
- Run: `npm run allure:generate`
- Run: `npm run allure:open`
- Report: path to generated report `./output/allure-report/index.html`

---

## Reference

```bash
# Generate report from results
npm run allure:generate

# Open in browser
npm run allure:open
```

---

## Related commands

- **run-test** — Run tests to produce allure-results
- **fail-test-report** — Markdown summary of failing cases (`npm run report:fail`)
- **generate** — Full flow (generate → run → fix if fail)
