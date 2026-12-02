---
description: Convention for scenarios/requirements generated from Redmine + app source (pull-project-source, redmine-requirement-reader, requirement-to-test-scenario skills). Applies when writing/updating docs/scenarios or docs/requirements files.
paths:
  - "docs/scenarios/**/*.md"
  - "docs/requirements/**/requirement.md"
  - "docs/requirements/**/*gap-report*.md"
  - "docs/requirements/**/spec-delta.md"
---

# Requirement + Source Scenario Convention

Rules for output produced by the Redmine/git-based scenario pipeline
(`generate-scenario-from-requirement` command). Keeps this second entry
point byte-shape-compatible with the existing CSV/manual pipeline so
`generate-spec`/`generate` need zero changes.

## Gap reports & offline spec (`sync-scenario`)

- Compare pass writes only gap reports — never edits `docs/scenarios/` in the same step.
- Gap codes, sync status (report-level and four values), authority modes and QC approval lines are described in `docs/scenario-sync-reference.md` — read it before writing or interpreting a gap report; report structure: `docs/scenario-sync-gap-template.md`
- Per issue: `docs/requirements/<ISSUE-KEY>/scenario-gap-report.md`
- Epic aggregate: `docs/requirements/<EPIC-KEY>/sync-gap-report.md`; optional `epic-scope.md` (child issue keys)
- Optional offline delta when Redmine is stale: `docs/requirements/<ISSUE-KEY>/spec-delta.md` — structure in `docs/scenario-sync-gap-template.md`; QC decides authority in **Sync Scenario**
- Scenario file edits after drift: only via command **Apply Scenario Sync** with QC-approved items (`[x]` or `APPROVE:`)

## `docs/requirements/<ISSUE-KEY>/requirement.md`

- Folder is the exact Redmine issue key (e.g. `docs/requirements/HAIJ-123/`), file inside is always named `requirement.md` — no feature name, no free text.
- Fixed section order: `## Description` → `## Acceptance Criteria` → `## Attachments` → `## History Notes`. Do not reorder, do not add sections.
- Acceptance Criteria: if there is no dedicated custom field, write literally `"No explicit AC field — derived from Description"` — never fabricate bullet points that aren't grounded in Redmine content.
- Attachments are listed by name/type only. Do not paste downloaded attachment content into this file.
- History Notes must call out explicitly if a comment changed/superseded the original AC (e.g. `"AC updated in comment #4 — ..."`). This is the single most important line QC checks; never omit it if present.

## `docs/scenarios/<feature>.md` (when sourced from Redmine, not CSV)

- Must still match `docs/test-scenario-template.md` exactly: `## Feature` → `## Page` → `### Test Case` → `**Pre-condition:**` → `**Steps:**` → `**Expected Result:**`. No new top-level sections.
- First line of the file (right after any front content, before `## Feature`) must be the traceability comment:
  `<!-- Source: Redmine <ISSUE-KEY>, app repo <repo-key> @ <branch>/<short-sha> -->`
  This is the only allowed deviation from the plain template — it's an HTML comment, invisible to downstream markdown parsing, never a heading or bullet.
- Test Case ID format: `TC-<ISSUE-KEY>-NNN` (NNN zero-padded 3 digits, sequential per file) — distinguishes Redmine-sourced cases from CSV-sourced `TC-<MODULE>-NNN` at a glance. All ID patterns in one place: `test-naming-convention.md` / `docs/test-naming-convention.md`. A bare `TC-NNN` with no module is never valid.
- Each `### Test Case` title carries exactly one confidence bracket tag right after the ID, before the title text: `[AC]` (requirement-only, not yet/couldn't be source-confirmed), `[AC — needs source confirmation]`, `[AC+Code-confirmed]`, or `[Code-inferred]` (Phase 2 case that exists because of source behavior, not explicit AC) — plus a category bracket for Phase 2 (`[Negative]`, `[Permission]`, `[Boundary]`, etc). Never leave a Test Case untagged.
- `⚠️ Implementation mismatch` findings (from `requirement-to-test-scenario`) never go inside a `### Test Case` block — they go as bullet lines in one `## ⚠️ Implementation Mismatches` section at the very end of the file, referencing the Test Case ID:
  `- TC-<ISSUE-KEY>-NNN: requirement says X, source (<file>) shows Y — confirm intended behavior before automating.`
  A Test Case's own `**Expected Result:**` always keeps the requirement's wording verbatim, even when a mismatch is reported for it. Omit the section entirely when there are no mismatches — never an empty heading.
- If the source diff could not be resolved (`diffResolved: false` from `pull-project-source`), the file must carry:
  `<!-- Source diff: not resolved — requirement-only, lower confidence -->`
  immediately below the `Source:` comment line, and every Test Case in the file stays tagged `[AC]` — never silently presented as code-confirmed.
- No selectors, no automation code, no invented edge/negative cases unless grounded in AC or source (Phase 2) — those belong to agent `automation-test-spec` (downstream)

## Git / source access (`pull-project-source`)

- App-under-test clone cache lives only at `.app-under-test/<repo-key>/` (gitignored) — one folder per repo key from `project.config.yaml` → `appsUnderTest.repos`; never clone into any other path in this QA repo, never commit anything under `.app-under-test/`.
- Use `rtk git -C .app-under-test/<repo-key> ...` for `fetch`/`pull`/`diff`/`log`/`branch` (fallback raw `git` when RTK not installed); use raw `git clone`/`git -C ... checkout` only for the two operations `rtk git` doesn't support.
- Diff reads are always `--stat` first, then filtered per-repo via `pathFilters` — never a full unfiltered diff, never a whole-repo read.

## Redmine access (`redmine-requirement-reader`)

- Read-only tools only (`getIssue`, `search`, `getWikiPage(s)`) — never call a write/update Redmine tool from this pipeline.
- Never fetch/download an attachment unless it's the only remaining way to resolve a genuine ambiguity — HTML/attachments are last resort, requirement text + source code come first.
