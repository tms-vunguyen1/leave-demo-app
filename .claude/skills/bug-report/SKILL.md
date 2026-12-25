---
name: bug-report
description: >-
  Draft a bug report (docs/bug-report-template.md) for every failing TC that failure-analysis concluded is a
  Dev Code Issue, from the evidence the run already collected. Never files the bug, never guesses a field,
  never edits a scenario, a test or the app. Use after failure-analysis, when QC wants to log a bug.
model: sonnet
---

# Bug Report — a reproducible draft from the run's evidence

`scripts/bug-report.js` puts the facts of the run into the fields of `docs/bug-report-template.md`. **You** review
each draft, write the parts that need wording, and say what is missing. The result is a **draft for QC**: nothing is
sent to Redmine / Jira / any tracker.

## When to use

- `failure-analysis` has run and at least one TC is a **Dev Code Issue**.
- QC wants a report developers can reproduce from. Not for `Automation Test Issue` or `Inconclusive`: those are not bugs.

## Input

| Source | Role |
|--------|------|
| `output/failure-analysis/latest.json` (`analysis.json`) | The conclusion per TC and its basis. **Only `dev-code-issue` becomes a draft** |
| `output/failure-analysis/latest.facts.json` | Scenario, steps that ran, environment, commits, evidence. Must have the **same `stamp`** as `latest.json`, else the script stops |
| `allure-results/*-result.json` | `@role-<roleKey>` tag of the TC (to know the role). Missing after `npm run clean`: the role is then unverified |
| `project.config.yaml` → `auth.roles`, `.env` | Username of the role (`usernameEnv`). The password variable is **never read** |
| `docs/bug-report-template.md` | The 13 fields of the report |

## Steps (AI)

1. Make sure `failure-analysis` has been run on the run you want to report. If `output/failure-analysis/latest.json`
   is missing or older than the run, tell QC to run **failure-analysis** first. Never write `analysis.json` yourself here.
2. Draft:
   ```bash
   npm run bug:report                       # every Dev Code Issue of latest.json
   npm run bug:report -- --tag @TC-XXX-001  # limit the scope (one TC id per flag, repeatable; --tc TC-XXX-001 works too)
   ```
   Output: `output/bug-reports/<stamp>/<TC-ID>.md` and `index.md`. A full run also rewrites `output/bug-reports/latest.index.md`; a run limited with `--tag` / `--tc` does not (its index is the one in its own folder).
   Read what the script printed: *skipped* lines say why a TC is not a bug (Automation Test Issue, Inconclusive,
   not in `facts.json`). Do not report those.
3. Open each draft and check it against what you can see:
   - **Title:** `[Module] short description`. Reword when the TC name is a test title ("Verify …") rather than a defect.
   - **Steps to Reproduce:** they come from the scenario's *Steps*. Check the numbering matches what the test did up to
     the failing step; do not add a step the run did not perform. Without scenario steps they are the technical steps
     that ran — say so, QC may want to rewrite them.
   - **Expected / Actual:** Expected is the requirement / AC as QC approved it; Actual is what the assertion and the
     evidence show. Look at the screenshot before you write Actual. Do not turn a masked `[REDACTED]` into a value.
   - **Evidence:** paths only. Open the screenshot to confirm it shows the defect.
4. **INCOMPLETE** drafts: report the list of gaps at the top of the draft to QC; do **not** fill a gap from memory or by
   inference. A field stays `[Unverified: <reason>]` until there is proof (read from a file, screenshot, or QC's answer).
5. Summarise in chat: drafts written (complete / INCOMPLETE), skipped TCs with the reason, what QC must do next.

## What the script fills, and what stays with QC

| Field | Source | Stays empty / marked |
|-------|--------|----------------------|
| Bug ID | `DRAFT-<TC ID>-<stamp>` | The tracker gives the real ID |
| Reported By | — | `[QC to decide]`; the date is the run's start date in UTC, not the date of the report |
| Environment | `run-meta.json`: name + website URL; commits of the app and the test code | Missing meta → `[Unverified]` |
| Browser / Device | `configurations.failedIn` when run-multiple | Otherwise unverified |
| Preconditions | Scenario *Pre-condition* | — |
| Test Data → Account / Role | Tag `@role-<key>`, else the `Role: <key>` prefix of the Feature title → `auth.roles.<key>.usernameEnv`. A `Common` / `API` feature has no role (N/A, not a gap) | **Username only, never a password**; it comes from the `.env` of the machine that runs `bug:report` and may be a real email: QC checks it before sharing |
| Test Data → Input Data | Steps that ran (`fill`, `select`, `type`, …) up to the failing step, already masked | Values created inside test code are not visible → unverified |
| Related Record / ID | — | Always `[Unverified]` (the run does not record it) |
| Severity / Priority | — | `[QC to decide]`; do not suggest a value |

A draft is **INCOMPLETE** when Expected, Actual or evidence is missing (no screenshot or video counts), the app version
is unknown, the Account cannot be read, the scenario excerpt was cut, or `facts.json` carries **any signal other than the
informational ones** (`fails-in-some-configurations`, `requirement-reconciled`, `requirement-minor-change`,
`requirement-no-baseline`, `app-changes-unmatched`, `changed-since-run`). A blocking signal (`flaky`, `scenario-unconfirmed`,
`no-scenario`, `environment-differs`, `requirement-changed`, `many-changes`, dirty / unreliable commits, app source missing, …)
means the cause or the Expected Result is in doubt: say so to QC, do not argue it away.

## Must not

- Create or update an issue in Redmine, Jira or any tracker, and attach anything to one.
- Fill Severity, Priority or Reported By, or invent a step, a value, an account or an AC.
- Report a TC that is not `dev-code-issue` in `analysis.json`. To change the conclusion, QC edits `analysis.json` or re-runs
  `failure-analysis`; there is no override.
- Copy a screenshot, video or trace into the report folder or quote a trace. They are not masked: a trace holds typed values
  (passwords) in plain text. QC reviews them before attaching.
- Edit a scenario, a test, a page object or the app; re-run the tests; commit.
- Check whether the bug already exists on the tracker (out of scope: QC checks duplicates when filing).

One draft per TC. TCs that fail for the same cause are merged by QC when the bug is filed.

## Related

- **failure-analysis** — produces `analysis.json`; run it first.
- **fail-test-report** — triage page of the run.
- **fix-rerun-workflow** — for `Automation Test Issue`, not for a bug report.
