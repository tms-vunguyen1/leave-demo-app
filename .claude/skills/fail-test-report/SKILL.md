---
name: fail-test-report
description: >-
  Aggregate a finished E2E run (Allure results or a saved CLI log) into one markdown
  report focused on failing TCs — counts, fix-rerun category hint, flaky detection,
  scenario traceability. Use after `npm test` / run-test when there are failures, or
  when QC wants a summary before fix-rerun or a bug report.
model: sonnet
---

# Fail Test Report — failing TCs in one page

Generate a **markdown** report from `allure-results/` (preferred) or a saved CodeceptJS CLI log. Not a replacement for the Allure UI — a **single triage page** so QC can decide what to handle first.

## When to use

- Right after a **full** run or a large scope (`npm test`, command **run-test**).
- At least one TC is **failed** / **broken**, or you need to confirm "nothing failed".
- Before batch **fix-rerun**: you need the TC list with category, gate and scenario links.

Never use this skill to **edit** tests — analyze and write the report only. Code changes → skill `fix-rerun-workflow`.

## Input (in priority order)

| Source | Condition |
|--------|-----------|
| **Allure** | `./allure-results/` holds `*-result.json` from the latest run |
| **CLI log** | Allure is gone (after `npm run clean`, etc.) — a terminal log saved to a file. The parser reads the `-- FAILURES:` block, so a log from `npm test` (`--steps`) works |

Notes:
- `pretest` runs `clean`, so Allure results exist only **after** the run that produced them and **before** the next clean.
- `clean` **keeps** `output/fail-reports/` but deletes screenshots/videos/traces in `output/`, so attachment paths in older reports go stale after the next run.
- Passing `--log` **wins** over `allure-results` (the script warns when it skips Allure).

## Steps (AI)

1. Confirm a run has finished (the user just ran run-test, or the log is in context).
2. Run the script:
   ```bash
   npm run report:fail
   ```
   Or from a saved log:
   ```bash
   node scripts/generate-fail-report.js --log path/to/codecept-run.log
   ```
3. Read `output/fail-reports/latest.md` (plus the timestamped snapshot when history matters).
4. **Enrich the report** (mandatory when something failed):
   - For each `TC-*`: open the matching `docs/scenarios/*.md` and quote the suspect **Pre-condition / step** (1–2 lines) in the chat answer — do not copy the whole scenario into the file unless QC asks.
   - **Re-check the category** against the real message: the script classifies on the message only, so it stays a **hint**, not a verdict (taxonomy: skill `fix-rerun-workflow`).
   - State **STOP vs ALLOW** explicitly; assertion / env / data → **STOP**.
5. Report to the user:
   - passed/failed/broken counts (from the report).
   - Any row whose **Fail/Lần chạy** is below 100% or carries `⚠️ flaky`: say it is **suspected flaky** (it passed in another profile/worker) and must be verified before filing a bug or running fix-rerun.
   - The priority table (copied or summarized).
   - File path: `output/fail-reports/latest.md`.
   - Next: command **report** (Allure UI), **fix-rerun** per case.

Script exit code: `0` nothing failed; `2` something failed (so CI and commands can branch on it).

## Output files

| File | Description |
|------|-------------|
| `output/fail-reports/fail-report-<timestamp>.md` | Snapshot per run (newest 20 kept, older pruned) |
| `output/fail-reports/latest.md` | Latest report (overwritten) |

Attempts of the same TC (`run-multiple`, `run-workers`, retry) collapse into **one row**: column `Fail/Lần chạy` (e.g. `2/3 ⚠️ flaky`), the list of failing profiles/workers, and messages that differ between attempts. Allure records no browser/viewport, so from Allure the profile is `thread` (pid); the **CLI log** source does carry `browser` + `windowSize` from its `◯ Metadata` block.

`output/` is gitignored — the report is **local**. To keep one in the repo, copy it to `docs/reports/` and commit it **only** when the user asks.

## Category (script hint)

Same taxonomy as skill `fix-rerun-workflow`: `environment`, `test-data`, `auth`, `selector`, `timeout`, `assertion`, `unknown`. The AI **adjusts** it after reading the full message/trace.

Classification order in the script: `environment` → `test-data` → **`assertion`** → `auth` → `timeout` → `selector`. `assertion` is checked **before** `auth`/`selector`/`timeout` because fix-rerun always STOPs on assertions — a wrong label would make a STOP case look fixable. Only the message is classified; the stack trace is used for network signals only (`ECONNREFUSED`, `net::ERR_*`), because traces carry file paths (`login.page.ts`, `auth_test.ts`) that match unrelated keywords. When one row holds several categories, the gate shown is the **strictest** one (assertion / environment / test-data → STOP).

## Chat template (after running the script)

Add a short block to the answer, written in the response language (AGENTS.md → Response language) — keep the structure, translate the headings and labels:

```markdown
## Failed run summary

- **Failed:** N case(s) — see `output/fail-reports/latest.md`
- **STOP first:** [TC assertion/env/data]
- **fix-rerun candidates (ALLOW):** [TC + category]
- **Suspected flaky:** [TC + pass/fail counts]

## Next steps

- [ ] Allure: command **report**
- [ ] fix-rerun per TC (read skill fix-rerun-workflow)
```

## Related

- Command **fail-test-report** — palette entry for this skill.
- **run-test** — produces `allure-results`.
- **report** — Allure HTML.
- **fix-rerun-workflow** — STOP/ALLOW gates when fixing and rerunning a case.
- Unit tests for the script: `tests/unit/fail-report.test.ts` (`npm run test:unit`).
