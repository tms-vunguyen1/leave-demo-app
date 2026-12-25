---
name: failure-analysis
description: >-
  Decide, for each failing TC of the latest run, whether the cause is the app (Dev Code Issue), the
  automation test (Automation Test Issue) or unclear (Inconclusive), with the evidence behind it and a
  proposed next step. Works with and without test-history/. Proposes only — never edits a scenario,
  a test or the app. Use after a run with failures, before fix-rerun or a bug report.
model: sonnet
---

# Failure Analysis — app bug or test bug?

`scripts/analyze-failures.js` collects the **facts** of every failing TC; **you** read them and write the
conclusion. The script never concludes, so the judgement below is yours — and so is the duty to say
**Inconclusive** when the facts do not support more.

Not the same as `fail-test-report` (one triage page, category *hint* from the message only) or
`fix-rerun-workflow` (changes code and re-runs). This skill **changes nothing**: no scenario, no test
script, no page object, no app file. Its answer is a proposal for QC.

## When to use

- A run has failures and QC wants to know **whose fault** before fixing or filing a bug.
- Before a **bug report**: only a `Dev Code Issue` with enough evidence becomes a bug.

## Input

| Source | Role |
|--------|------|
| `allure-results/*-result.json` + `run-meta.json` | The failing TCs, assertion, steps, attachments; environment and commits of this run |
| `docs/scenarios/*.md` | The scenario block of the TC — the requirement/AC as QC approved it |
| `tests/e2e/…_test.ts`, `tests/e2e/pages/` | The test code (read the files named in the facts) |
| `test-history/history/*.json` | Last PASS of the TC, with the commits of that run (may not exist) |
| `.app-under-test/<repo>/` | Source of the front end: what the app does at the failing step |
| `docs/requirements/<ISSUE-KEY>/requirement.md` (+ `spec-delta.md`) | The requirement as saved in the repo (skill `redmine-requirement-reader`). The script diffs it against the last PASS. Redmine itself is **never queried or diffed** |

## Steps (AI)

1. Make sure a run has finished and `allure-results/` still has its results (`npm run clean` removes them).
   If `output/fail-reports/latest.md` is missing, suggest **fail-test-report** first (optional).
2. Collect facts:
   ```bash
   npm run analyze:fail                       # every failing TC
   npm run analyze:fail -- --tag @TC-XXX-001  # limit the scope (repeatable)
   ```
   Output: `output/failure-analysis/<stamp>/facts.json`, `evidence/<TC>/…`, `output/failure-analysis/latest.facts.json`.
   Text (messages, step names, diffs, subtitles, html/json evidence) is already masked. Screenshots, videos and traces
   are copied as they are and carry `risk`: **a trace holds typed values (passwords) as plain text** — never quote it,
   and never attach a trace or video to a bug or send it outside the team without review. Evidence also lists the
   video / trace / screenshot Playwright wrote under `output/` for the TC (found by its id), not only Allure attachments.
   Read what the script printed, not only the file:
   - *Failing result without a TC id* — a failure nobody can map to a TC. It is **not analysed**; tell QC (the title lacks `TC-…`).
   - *unreadable or without a status* (`unreadableResults`) — a result file that could not be parsed; it may be a failing TC. Not analysed; tell QC.
   - *Failed, then passed on retry* — failed and then passed on a retry **in the same run** (same process): flaky; not
     analysed. Mention it, do not file it as a bug. A pass on **another** browser / viewport (run-multiple) does not hide a
     failure: that TC is analysed and carries `fails-in-some-configurations`.
   - *History file malformed* — a period is missing from the comparison; say so.
   - `staleResultsSkipped` / *No run-meta.json* — results of an earlier run were left out, or environment and commits are unknown.
3. Read `latest.facts.json`. **Many failing TCs (more than ~15):** do not read the whole file. Analyse in batches
   (`--tag @TC-…` per feature or per signal), most severe first, and tell QC which TCs are still open.
   **What failed is the code of the run**, not what is on disk now: when `changedSinceRun` lists a file or an app
   (signal `changed-since-run`), read that file as it was at the run — `git show <changedSinceRun.testCommit>:<file>`,
   or `git -C .app-under-test/<repo> show <runSha>:<file>` — and never judge the failure against the edited copy.
   For **each** case, in this order:
   1. **Requirement → Scenario:** `scenario.excerpt` — what should happen (Expected Result). When `requirement` is not
      null, open the files it lists (the AC behind the scenario). `requirement: null` = a CSV TC or a requirement nobody
      pulled into `docs/requirements/`: say so, do not guess an AC.
   2. **Scenario → Test code:** open `testFile` (and the page object it uses). Does the assertion at the failing
      step say what the scenario says? Same element, same text, same URL?
   3. **Failing step:** `failedStep`, `steps`, `assertion.message` (Expected vs Actual), `assertion.traceExcerpt`,
      and the evidence files (look at the screenshot; read text evidence). Under run-multiple an evidence entry has
      `configuration` (e.g. `responsive_tablet_2`) and `outcome` (`failed` / `passed`): use the files of the configuration
      in `configurations.failedIn`, not a screenshot of a viewport that passed.
      `configurations.otherFailures` holds the message of each other failing configuration: if they differ, say so.
      Files under `output/` written before this run started are left out (`staleArtifactsSkipped`): only `npm test`
      clears `output/`, so after `test:tag` / `test:smoke` / `test:responsive` the files of earlier runs are still there.
      Without `run-meta.json` they cannot be told apart — then say that the evidence may include earlier runs. **`assertion.maskedCount` > 0** (or an
      evidence file with `maskedCount` > 0) means a secret-looking part was replaced by `[REDACTED]` — it can also hit
      a harmless UI string such as `"Password: required"`. Never treat a masked value as what the app showed: take the
      text from the scenario or the screenshot, or write `not verified`.
      An evidence entry with a `note` (outside allure-results/, missing, not copied) was **not** copied: say so.
   4. **App behaviour at that step:** read the source in `appSource[].path` for the screen/route involved
      (the diff in `history.appDiff` shows where to look). Cite the file and what it does.
   5. **History** (when `history.hasHistory`): `lastPass` run, `history.testCodeDiff`, `history.appDiff`. Without
      history, skip this and say so. Read the diffs at the granularity they have:
      - Requirement: `history.requirementDiff` compares the saved `requirement.md` / `spec-delta.md` at the last PASS with the
        file **now (working tree)**, so a requirement QC just refreshed counts even if not committed (`uncommitted: true`).
        It sees only what was pulled into the repo: a change still sitting in Redmine is invisible, so tell QC to run
        `redmine-refresh` (sync-scenario) first when the requirement may be stale. The diff covers the whole file, so read
        it and say whether the changed lines touch this TC. `files[].sections` says which section changed and whether it
        can alter the Expected; `relatedLines` are the changed lines that share a word or number with this TC's scenario
        and `unrelatedLineCount` the others — a **hint** to find the line quickly, never a reason to ignore a blocker.
        Formatting-only edits (spacing, `*` vs `-` bullets, blank lines, CRLF) are not a change: the file shows
        `formattingOnly: true` and no signal. A changed word or number (`8 %` → `8%`) is a change.
      - Test code: `testFileChanged` is the whole file; **`tcBlockChanged`** is an edit inside this TC's own `Scenario(...)`,
        **`sharedCodeChanged`** an edit above the first Scenario (imports, helpers). An edit to another TC of the same
        file leaves both false. `scenarioChanged` is the same for the scenario block.
      - App: `relevantFiles` are all changed files under the app's `pathFilters`; **`relatedFiles`** are those whose
        path matches this screen (scenario slug, `## Page:` route, test folder). Related files are where to look first,
        but a path match is a guess: when `app-changes-unmatched` is raised, still open the other files and say which
        you excluded and why.
      A diff with `history.testCodeDiff.diffMaskedCounts[<file>]` > 0 had a secret-looking part replaced by `[REDACTED]`:
      read that line from the file itself, not from the diff.
   6. **`signals`**: every entry is a reason to be careful (see the rules below).
4. Write the conclusion per TC (rules below) and save it:
   - `output/failure-analysis/<stamp>/analysis.md` — read by QC (template below)
   - `output/failure-analysis/<stamp>/analysis.json` — read by the bug-report step (shape below)
   - copy both to `output/failure-analysis/latest.md` and `latest.json`. **Batches:** a filtered run (`--tag`) also
     replaces `latest.facts.json`, so after each batch **merge** its cases into `latest.md` / `latest.json` (append the
     cases, recompute the totals, keep the earlier batches) — never overwrite them. Each batch keeps its own
     `<stamp>/analysis.*`. Say in the chat which TCs are still not analysed.
5. Report to the user: counts per conclusion, then per TC one line (id · conclusion · reason · next step), and where
   the files are. Quote the scenario line and the assertion that matter. Do not paste the whole facts file.

## Conclusion rules

| Conclusion | Needs ALL of |
|-----------|--------------|
| **Dev Code Issue** — the app does not meet the Requirement/AC | The scenario's Expected is clear and not flagged unconfirmed · the test code **matches** that Expected · Actual (message / screenshot / steps) **contradicts** it · the app source or the app diff supports it, **or** the same TC passed before and only the app changed · **no** blocking signal |
| **Automation Test Issue** — scenario, expected result or script is wrong or outdated | One of: the test code disagrees with the scenario (other text, URL, element, order of steps) · the script was changed since the last PASS while the app was not · the scenario no longer matches what the app source does and the app is the confirmed reference (say who confirms) |
| **Inconclusive** — not enough proof, or several things changed | Anything else. Always give the missing proof |

**Signals** (from the facts file):

| Signal | Effect |
|--------|--------|
| `no-scenario`, `scenario-unconfirmed` | No reliable Expected → **Inconclusive** (ask QC/BA to confirm the AC). `scenario-unconfirmed` is raised by a `[Code-inferred]` / `[AC — needs source confirmation]` tag, a "confirm with QC" note, or an entry in the file's `## ⚠️ Implementation Mismatches` section (`scenario.mismatches` lists the lines for this TC) |
| `fails-in-some-configurations` | Under run-multiple the TC failed on some browsers / viewports (`configurations.failedIn`) and passed on the others. Not flakiness and not a blocker: judge the failing configuration as usual, and say in `Why` that the behaviour is specific to it (a layout / browser difference can be a real bug) |
| `flaky`, `env-or-data` | Not a product behaviour yet → **Inconclusive**: re-run / check environment or data first |
| `requirement-changed` | A part of `requirement.md` that can alter the Expected Result changed since the last PASS — Acceptance Criteria, History Notes, an unknown section, the Description of an issue with "No explicit AC field", or a `spec-delta.md` that appeared / was deleted — and no scenario sync was applied after it → the scenario may be outdated → **Inconclusive**, always. Proposal: run **sync-scenario**, QC approves, re-run. Say which changed lines look related (`relatedLines`) but do not conclude `Dev Code Issue` / `Automation Test Issue` |
| `requirement-reconciled` | The requirement changed, **and** a scenario sync was applied after it (the gap report has `## Sync applied`, and both it and the scenario were committed after the last commit that touched the requirement, up to HEAD — so a requirement edit committed after the run still needs its own sync). Not a blocker: judge as usual, but open the changed lines and check that this TC's scenario really carries the change; say so in `Why` |
| `requirement-minor-change` | Only Description (with an AC section of its own), Attachments or the title changed. Information only |
| `requirement-no-baseline` | The requirement file did not exist at the last PASS: its change cannot be told. Information only; say so, not a blocker |
| `many-changes` | The app changed **and** this TC's test code/scenario changed since the last PASS — files of this screen, or app files that match no screen by name (several screens can share one file, so an unmatched change cannot be ruled out) → **Inconclusive** |
| `app-changes-unmatched` | App files changed since the last PASS but none matches this screen. Not a blocker by itself; check the list and say which files you ruled out |
| `dirty-test-commit`, `commit-at-report-time`, `last-pass-commit-unreliable`, `test-diff-unavailable` | The code diff cannot be trusted (uncommitted code, SHA not recorded, last PASS not exactly its commit) → do not argue from it; judge on scenario vs test vs app only, or **Inconclusive** |
| `environment-differs` | The last PASS ran on another environment — name, website URL or API URL differ where both runs recorded them — or nothing comparable was recorded: the environment or its data can explain the failure → **Inconclusive** until QC confirms the same environment |
| `no-code-change` | Test code, scenario, requirement and app are the same as at the last PASS: the code did not change, so it passed before and fails now with the same code → environment, data or flakiness → **Inconclusive** |
| `app-source-missing`, `app-source-not-recorded`, `app-diff-unavailable` | The app cannot be read → **never** `Dev Code Issue`; `Automation Test Issue` only if the test visibly contradicts the scenario |
| `changed-since-run` | The test file, the scenario or the app source was edited / pulled after this run (`changedSinceRun`). Not a blocker by itself: read the run's version (see step 3) and judge that. If the scenario was edited after the run, say which version the test followed. Never argue "the test matches the scenario" from the edited copy |
| `run-meta-missing` | Environment and commits unknown → say so; no history-based argument |

Also:
- The category in `hint` is a **hint** (message only). Never use it as the conclusion.
- No history is **not** a reason for Inconclusive by itself: decide from Requirement, Scenario, test code and the app.
- Never state something as seen that you did not read. A statement with no evidence is written as `not verified`.
- If two readings both fit, it is Inconclusive; list what would tell them apart.

## What to propose (not to do)

| Conclusion | Proposal |
|-----------|----------|
| Dev Code Issue | Create a bug (the **bug report** step uses `analysis.json`). Do not file it from here |
| Automation Test Issue | Update the scenario / script — name the file, the line and the change. QC approves; then **sync-scenario** (scenario) or **fix-rerun** (script). Do not edit it here |
| Inconclusive | Hand to QC with the exact question or proof needed |

## `analysis.md` template

```markdown
# Failure analysis — <stamp>

Run: <scope> · <environment name> · test commit <sha> · app <repo>@<sha>
Totals: Dev Code Issue N · Automation Test Issue N · Inconclusive N

## TC-XXX-001 — <name> → **Dev Code Issue | Automation Test Issue | Inconclusive**

- **Why:** <1–3 sentences>
- **Requirement / Expected:** "<quote from the scenario>" (`docs/scenarios/…md`)
- **Assertion / Actual:** `<step>` — expected "<…>", got "<…>"
- **Test code:** `<file:line>` — <matches / differs from the scenario how>
- **App:** `<.app-under-test/…file>` — <what the code does> (or "not verified: source not available")
- **History:** last PASS <period id, date>; test code <changed/unchanged>, app <changed/unchanged> (or "no history: <reason>")
- **Signals:** <codes, or none>
- **Evidence:** <paths under output/failure-analysis/<stamp>/evidence/<TC>/>
- **Proposal:** <next step; for Inconclusive the question for QC>
```

## `analysis.json` shape

```json
{
  "stamp": "…", "run": { "scope": "…", "environment": "…", "testCommit": "…", "apps": [] },
  "cases": [
    {
      "id": "TC-XXX-001",
      "conclusion": "dev-code-issue | automation-test-issue | inconclusive",
      "reason": "…",
      "basis": { "requirement": "…", "expected": "…", "assertion": "…", "actual": "…", "testCode": "…", "app": "…", "diff": "…" },
      "signals": ["…"],
      "evidence": ["output/failure-analysis/…"],
      "proposal": "…",
      "notVerified": ["…"]
    }
  ]
}
```

`basis.*` that has no proof is `null` and listed in `notVerified` — never filled by guess. `basis.requirement` is the
saved requirement (a file of `requirement.files`, and the AC line that matters); when `requirement` is null it is `null`
and listed in `notVerified` — the scenario's Expected Result goes in `basis.expected`, not here.

## Must not

- Edit a scenario, a test, a page object, a config or the app; run `fix-rerun` on your own.
- Change an expected value to make the case consistent. That is a proposal for QC.
- Re-run the app or the tests to "see what happens" (the evidence of the failed run is the evidence).
- Put secrets in the files. The script masks text; if you quote something from an image or a video, leave out
  passwords and tokens. Binary evidence is **not** masked — say so when it will leave the team.
- Commit anything.

## Related

- **fail-test-report** — triage page with a category hint; run it first if QC wants the overview.
- **fix-rerun-workflow** — the only place where test code is changed, after QC agrees with the proposal.
- **run-report** — records the run as a period; `test-history/` is what this skill reads for the last PASS.
