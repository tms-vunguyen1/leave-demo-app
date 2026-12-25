---
name: run-report
description: >-
  Record the latest E2E run as one reporting period and rebuild the multi-period summary
  (test-history/summary.xlsx + summary.md): Pass / Fail / Skip / Not executed per screen across all
  earlier periods, coverage, and a comparison with the previous period. Use when QC wants a
  periodic result (e.g. the monthly check) or asks to compare a run with the previous ones. Every
  call adds one period to the history — it is not a read-only command.
model: haiku
---

# Run Report — one period per call, all periods in one file

Turns the **latest finished run** into one period of `test-history/` and regenerates the summary that lines
all periods up (oldest left, newest right) — like a manual test report with one column group per round.

Not a replacement for Allure (`report`) or the failing-TC triage page (`fail-test-report`). Never use this
skill to edit tests, scenarios or `test-history/` by hand.

## What counts as a period

**Each call to this skill = one period.** Test runs that never go through `run-report` are not recorded.
So only call it when QC wants the run to count (the monthly check, a release, …). To look without
recording, use `--dry-run`.

## Before you call it

1. A run has finished and `allure-results/` still holds its results (`npm test` wipes it at the start of the
   next run; `test:tag` / `test:smoke` do not, so stale results can pile up — the script warns about it).
2. Ask QC which **label** to give the period when it has a natural name ("December", "Release 1.4").
   A label is optional; without one the column shows the date.

## Steps (AI)

1. Run:
   ```bash
   npm run report:run -- --label "<label>"
   ```
   Add `--dry-run` when QC only wants a preview. Nothing is written then.
2. **Read the warnings the script prints** and act on them:
   - *No `run-meta.json`* — the run was not started through CodeceptJS bootstrap, so scope / environment are
     unknown. **Ask QC** what was run (`full`, `@smoke`, …) and on which environment, then re-run with
     `--scope <…> --env <…>`. If the period was already written, `--remove <run-id>` it first. Never guess.
   - *Commit taken at report time* — the commit may differ from the tested code; say so.
   - *TC ran but is in no scenario file* — the warning lists the TC ids with their status and test folder. Tell QC
     which ids; the scenario file is missing or the id is wrong. They are not counted in the total.
   - *Result whose name has no TC id* — the warning lists the test names that were ignored. Tell QC to name them
     `TC-<ID>: <description>` (`npm run validate:naming` checks this).
   - *Results of an earlier run left out* — the warning lists the tests dropped and when they started.
     `test:tag` / `test:smoke` do not clean `allure-results/`; the script drops results older than the run in
     `run-meta.json`. The period only holds the latest run — say so, and suggest `npm run clean` before the next run.
   - A warning lists at most 5 items and ends with `… and N more`: the full list is in `history/<run-id>.json`
     (`warnings`) and in the **Warnings** column of the Run history sheet.
   - *Could not write `summary.xlsx`* — the period **is saved**; ask QC to close the file, then run `--rebuild`.
     Do not call the command again without `--rebuild` (that would add a second period).
   - *Skipped an unreadable `history/*.json`* — a period is missing from the summary; tell QC, do not edit it.
3. Open `test-history/summary.md` and report to the user (in the response language, AGENTS.md):
   - the period (label, scope, environment, commits) and its counts, Execution coverage, Successful coverage
   - **newly FAIL**, **FAIL → PASS**, **still FAIL** against the previous period
   - any note that the two periods differ in scope / environment / commit — the comparison then covers only
     the TCs executed in both
   - where the files are (below)
4. Suggest next steps; do not do them unasked: **fail-test-report** for the failing TCs, **fix-rerun**, or a
   bug report.

## Options

| Option | Effect |
|--------|--------|
| `--label "<text>"` | Name of the period |
| `--scope <text>` / `--env <name>` | Fill in what `run-meta.json` could not provide |
| `--dry-run` | Compute and print, write nothing |
| `--remove <run-id>` | Delete a period recorded by mistake, then rebuild the summary |
| `--rebuild` | Rebuild `summary.xlsx` + `summary.md` from `history/*.json`, adding no period — use it when the Excel could not be written (open in another app) |
| `--compare <A> <B>` | Compare any two periods (run-id, label or unique run-id prefix) → `test-history/compare/<A>__<B>.md`; adds no period |

## Input

| Source | Role |
|--------|------|
| `allure-results/*-result.json` | Outcome of each TC (retries collapse into the latest result; `broken` = fail) |
| `allure-results/run-meta.json` | Scope, environment (name and origin only — never a password or token), test-code and app commits, start/end time, exit code. Written by `config/runMeta.ts` from the CodeceptJS bootstrap hook |
| `docs/scenarios/*.md` | **Every TC** — the denominator. A screen = one scenario file = one test file (its slug) |
| `tests/e2e/features/**/*_test.ts` | Which TCs have automation code, and their tags (`@manual`, `@skip`, `@example`) |

## How a TC is counted

| Situation | Column |
|-----------|--------|
| Has a result: passed / failed or broken / skipped | Pass / Fail / Skip |
| No automation code, or tagged `@manual` / `@skip` / `@example`, and no result | **Not executed** (Note: the reason, e.g. `no test code`, `@skip`) |
| Automated, but not run in this run (e.g. a `@smoke` run) | **Not executed** (Note: `not run: outside the scope of this period`) |
| In Allure but in no scenario | not counted; listed as a warning and in the Details sheet |

- **Execution coverage** = (Pass + Fail) / Total TC. **Test successful coverage** = Pass / Total TC.
  Total TC = every TC in `docs/scenarios/`.
- A screen that did not exist in an earlier period shows **N/A** there (never 0).
- Comparison: only TCs **executed in both** periods; how many were left out is printed.

## Output files

| File | Content | Committed |
|------|---------|-----------|
| `test-history/history/<run-id>.json` | One period: scope, environment, commits, **result of every TC**. The single source — the other files are generated from it | yes |
| `test-history/summary.xlsx` | Sheets **Summary** (screen × period, Sub total, coverage), **Details** (every TC, newest period, Automated/Manual; `NOT EXECUTED` status with the reason in the Note column), **Compare** (newest vs previous), **Run history** (one row per period) | no (binary, regenerated; gitignored) |
| `test-history/summary.md` | Short version for AI and PRs | yes |
| `test-history/compare/<A>__<B>.md` | Only for `--compare` | no (gitignored) |

`test-history/` is outside `output/`, so `npm run clean` (the `pretest` hook) never deletes it. Never edit these
files by hand: change the data (`history/*.json`) and re-run, or `--remove` the period.

## Chat template

```markdown
## Period <label or date> recorded

- **Scope / environment:** <scope> · <env> · test commit <sha>
- **Result:** Pass N · Fail N · Skip N · Not executed N · Total N — Execution coverage X % · Successful coverage Y %
- **Against <previous period>:** newly FAIL [TC…] · FAIL→PASS [TC…] · still FAIL [TC…]
- **Caveats:** <scope/commit differences, warnings the script printed>

Files: `test-history/summary.xlsx`, `test-history/summary.md`

## Next steps
- [ ] fail-test-report for the failing TCs
- [ ] commit `test-history/history/*.json` and `summary.md` (only when the user asks)
```

## Related

- Command **run-report** — palette entry for this skill.
- **run-test** — produces `allure-results/` and `run-meta.json`.
- **fail-test-report** — triage page for the failing TCs.
