# Generate Scenario from Requirement

Generate a markdown Test Scenario directly from a Redmine requirement and the
actual frontend source code — no CSV, no manual writing. Stops after writing
the scenario so QC can review before any code is generated.

## When to use

- You have a Redmine issue key (e.g. `HAIJ-123`) and want a Test Scenario without a CSV export.
- You want the scenario grounded in the actual current frontend implementation, not just the requirement text.

## How to use

1. Provide: the Redmine issue key, and the FE repo URL (only required the first time for that repo — the local clone is cached and reused after). Branch is optional; it will be auto-resolved from the issue key if possible.
2. Run this command from the Command Palette: `Generate Scenario from Requirement`.
3. The AI will fetch the requirement, pull/diff the source, cross-check requirement vs code, and generate the scenario.
4. Review the output at `docs/scenarios/<feature>.md`, including any `⚠️ Implementation mismatch` warnings, before running `Generate Spec` or `Generate` on it.

## AI tasks (execute in order)

1. **Fetch requirement** — run skill `redmine-requirement-reader` on the issue key → `docs/requirements/<ISSUE-KEY>/requirement.md`.
2. **Pull source** — run skill `pull-project-source` with the repo URL/branch → working dir, framework, changed-file list, `diffResolved` flag.
3. **Generate scenario** — run skill `requirement-to-test-scenario` with the outputs of steps 1 and 2 → `docs/scenarios/<feature>.md`.
4. **Report to QC**: issue key, framework detected, changed files considered, scenario file(s) written, any mismatch warnings, whether the diff was resolved.

This command does **not** auto-chain into `generate-spec`/`generate`. Requirement+source-derived scenarios carry more interpretive risk (implicit acceptance criteria, possible mismatch flags) than a mechanical CSV transcription — a human checkpoint belongs here before automation effort is spent on a possibly-wrong scenario.

## Output

- `docs/requirements/<ISSUE-KEY>/requirement.md` — requirement summary (intermediate artifact, kept for traceability).
- `docs/scenarios/<feature>.md` — same template shape as any other scenario source:
  - `## Feature: ...`
  - `## Page: ...`
  - `### Test Case: ...`
  - `**Pre-condition:** ...`
  - `**Steps:**`
  - `**Expected Result:** ...`

## Related

- Skills: `@.claude/skills/redmine-requirement-reader/SKILL.md`, `@.claude/skills/pull-project-source/SKILL.md`, `@.claude/skills/requirement-to-test-scenario/SKILL.md`
- Template: `docs/test-scenario-template.md`
- Next step once reviewed: `Generate Spec` or `Generate` (same as any hand-written or CSV-derived scenario — no changes needed downstream).
