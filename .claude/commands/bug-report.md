---
model: sonnet
---

# Bug Report

Draft a bug report (`docs/bug-report-template.md`) for every failing TC that **failure-analysis** concluded is a
**Dev Code Issue**, using the evidence already collected by the run. Drafts only: nothing is filed on a tracker.

## When to use

- After **failure-analysis**, when QC wants to log a bug for a Dev Code Issue.
- Not for `Automation Test Issue` or `Inconclusive` TCs.

## How to use

1. Run **failure-analysis** first (`output/failure-analysis/latest.json` must exist and match the run).
2. Run this command (Command Palette → "Bug Report"); optionally name the TCs (`@TC-…`).
3. AI follows skill **`bug-report`** (`.claude/skills/bug-report/SKILL.md`).

---

## AI tasks

- Read skill `bug-report` first.
- Run: `npm run bug:report` (add `-- --tag @TC-XXX-001` to limit the scope) and read the index it printed (`output/bug-reports/latest.index.md` for a full run, `<stamp>/index.md` for a limited one).
- Open each draft in `output/bug-reports/<stamp>/`, check Title, Steps, Expected, Actual and Evidence against the screenshot and the facts.
- Do **not** fill a gap by guess: a field without proof stays `[Unverified: …]`. Report the gaps of every INCOMPLETE draft to QC.
- Never fill Severity, Priority or Reported By; never include a password; never create an issue on a tracker; never edit a scenario, test or the app; do not commit.
- Summarise in chat: drafts (complete / INCOMPLETE), skipped TCs and why, what QC does next.

---

## Reference

```bash
npm run bug:report                        # every Dev Code Issue of the latest analysis
npm run bug:report -- --tag @TC-ORD-001   # one TC (repeatable; --tc TC-ORD-001 works too)
```

Output: `output/bug-reports/<stamp>/<TC-ID>.md` and `index.md`; a full run also rewrites `output/bug-reports/latest.index.md` (a run limited with `--tag` does not). Kept by `npm run clean`, not committed.
Evidence (screenshot, video, trace) is referenced by path and is **not masked**: QC reviews it before attaching.

---

## Related commands

- **failure-analysis** — decides app vs automation test; produces the input of this command
- **fail-test-report** — triage page with a category hint
- **fix-rerun** — for an Automation Test Issue
