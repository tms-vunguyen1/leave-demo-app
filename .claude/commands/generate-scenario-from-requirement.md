---
model: sonnet
---

# Generate Scenario from Requirement

Generate a markdown Test Scenario directly from a Redmine requirement and the
actual app source code — no CSV, no manual writing. Stops after writing
the scenario so QC can review before any code is generated.

## When to use

- You have a Redmine issue key (e.g. `HAIJ-123`) and want a Test Scenario without a CSV export.
- You want the scenario grounded in the actual current app implementation, not just the requirement text.

## How to use

1. Provide: the **Redmine issue key**.
2. **Multi-repo:** read `project.config.yaml` → `appsUnderTest.repos`. If more than one repo is configured (or user mentions admin/mobile/etc.), ask which **`repoKey`** to use (`web`, `admin`, …) before pulling source. Default: `appsUnderTest.default`.
3. **First clone per repo:** provide git URL if `repos[repoKey].url` is empty. Cache lives at `.app-under-test/<repo-key>/`.
4. Branch is optional — auto-resolved from issue key when possible.
5. Run this command from the Command Palette: **Generate Scenario from Requirement**.
6. After generation, run **Review Scenario** before **Generate Spec**.

## AI tasks (execute in order)

0. **Resolve repo** — read `project.config.yaml`:
   - List configured keys: `appsUnderTest.repos`.
   - If multiple repos and user did not specify → ask for `repoKey` once.
   - If single repo or only `default` has URL → use `appsUnderTest.default`.
1. **Fetch requirement** — skill `redmine-requirement-reader` → `docs/requirements/<ISSUE-KEY>/requirement.md`.
2. **Pull source** — skill `pull-project-source` with `repoKey`, optional `repoUrl`, optional `branch`, `issueKey` → working dir, framework, changed files, `diffResolved`.
3. **Generate scenario** — skill `requirement-to-test-scenario` → `docs/scenarios/<slug>.md` (`docs/test-naming-convention.md`: Feature named by role and module, TC IDs `TC-<ISSUE-KEY>-NNN`).
4. **Report to QC:** issue key, `repoKey`, framework, changed files, scenario path, mismatch warnings, diff resolved flag.
5. **Suggest next step:** run **Review Scenario** on the new file before **Generate Spec**.

This command does **not** auto-chain into `generate-spec`/`generate`.

## Output

- `docs/requirements/<ISSUE-KEY>/requirement.md`
- `docs/scenarios/<slug>.md` (Feature/TC theo `docs/test-naming-convention.md`)

## Related

- Skills: `redmine-requirement-reader`, `pull-project-source`, `requirement-to-test-scenario`
- When spec changes later: **Sync Scenario** → QC approves gap → **Apply Scenario Sync** (instead of re-running this command blindly)
- Next: **Review Scenario** → **Generate Spec** or **Generate**
