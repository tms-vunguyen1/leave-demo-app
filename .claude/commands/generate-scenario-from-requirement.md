---
model: sonnet
---

# Generate Scenario from Requirement

Generate a markdown Test Scenario directly from a Redmine requirement and the
actual app source code — no CSV, no manual writing. Runs the Test Advisor
pipeline end to end (test proposal → scenario → AC coverage) and stops before
any code is generated, so QC can review.

## When to use

- You have a Redmine issue key (e.g. `HAIJ-123`) and want a Test Scenario without a CSV export.
- You want the scenario grounded in the actual current app implementation, not just the requirement text.

## How to use

1. Provide: the **Redmine issue key**.
2. **Multi-repo:** read `project.config.yaml` → `appsUnderTest.repos`. If more than one repo is configured (or user mentions admin/mobile/etc.), ask which **`repoKey`** to use (`web`, `admin`, …) before pulling source. Default: `appsUnderTest.default`.
3. **First clone per repo:** provide git URL if `repos[repoKey].url` is empty. Cache lives at `.app-under-test/<repo-key>/`.
4. Branch is optional — auto-resolved from issue key when possible.
5. Run this command from the Command Palette: **Generate Scenario from Requirement**.
6. Afterwards QC may untick/strike rows or answer questions in `docs/requirements/<KEY>/test-proposal.md`; the next run keeps those edits.

## AI tasks (execute in order)

0. **Resolve repo** — read `project.config.yaml`:
   - List configured keys: `appsUnderTest.repos`.
   - If multiple repos and user did not specify → ask for `repoKey` once.
   - If single repo or only `default` has URL → use `appsUnderTest.default`.
1. **Fetch requirement** — skill `redmine-requirement-reader` → `docs/requirements/<ISSUE-KEY>/requirement.md`.
2. **Pull source** — skill `pull-project-source` with `repoKey`, optional `repoUrl`, optional `branch`, `issueKey` → working dir, framework, changed files, `diffResolved`.
3. **Test Advisor pipeline** — apply agent **`test-advisor`** (`.claude/agents/test-advisor.md`) for `<ISSUE-KEY>`, passing the step-2 result. The agent first checks whether the KEY already has TCs. No TC: it writes `test-proposal.md`, generates the scenario from the ticked rows through `requirement-to-test-scenario` (`docs/test-naming-convention.md`: Feature named by role and module, TC IDs `TC-<ISSUE-KEY>-NNN`), reviews it and writes `coverage-report.md`. Has TCs: it assigns missing AC IDs, adds `**Covers:**` to old TCs whose AC is clear, creates or updates `test-proposal.md` mapped to the existing TCs, writes `coverage-report.md` and points to **Sync Scenario** for the missing TCs.
4. **Report to QC:** issue key, `repoKey`, framework, changed files, diff resolved flag, then the agent's final report (files written, coverage, open questions, mismatch warnings, review findings).
5. **Suggest next step:** answer open questions and re-run, or **Generate Spec**.

This command does **not** auto-chain into `generate-spec`/`generate`.

## Output

- `docs/requirements/<ISSUE-KEY>/requirement.md`
- `docs/requirements/<ISSUE-KEY>/test-proposal.md`, `coverage-report.md`
- `docs/scenarios/<slug>.md` (Feature/TC theo `docs/test-naming-convention.md`)

## Related

- Skills: `redmine-requirement-reader`, `pull-project-source`; agent `test-advisor` (skills `test-proposal`, `requirement-to-test-scenario`, `ac-coverage-report`)
- When spec changes later: **Sync Scenario** → QC approves gap → **Apply Scenario Sync** (instead of re-running this command blindly)
- Next: **Generate Spec** or **Generate** (the pipeline already ran the scenario review)
