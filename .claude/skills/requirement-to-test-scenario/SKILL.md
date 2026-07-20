---
name: requirement-to-test-scenario
description: Generates markdown Test Scenarios in docs/test-scenario-template.md format from a Redmine Business Requirement plus the actual changed frontend source files (not HTML). Includes a lightweight requirement-vs-source mismatch check. Use when both a requirement summary and frontend source/diff are available and the user wants a Test Scenario without writing it by hand or providing a CSV.
---

# Requirement + Source to Test Scenario

Generate Test Scenario markdown from a Redmine requirement and the actual
frontend implementation. Requirement is the primary source of truth; source
code confirms/fills in UI mechanics but never silently overrides requirement
intent. HTML snapshots are not used here — that is `html-to-selectors`'
job later in the pipeline, only when truly needed.

## When to Use

- Orchestrator command `generate-scenario-from-requirement`, step 3, given both a requirement summary (from `redmine-requirement-reader`) and a resolved source diff/changed-file list (from `pull-project-source`).
- Not for CSV input — that is `csv-to-test-scenario`.

## Process

1. Extract explicit behaviors/Acceptance Criteria from the requirement summary.
2. For each changed file relevant to a requirement claim, resolve which file to read using `pull-project-source`'s `routeMap` first; if the route wasn't in `routeMap`, fall back to matching by filename/component name/route keyword. If neither resolves a file with reasonable confidence, do not guess — note "page/component not identified" in the scenario instead of picking an arbitrary file.
3. Read **only the resolved file(s)** — not the whole repo. Look for: form fields + `required`/`disabled`/`readonly`/validation attributes, API calls (fetch/axios/endpoint strings), conditional rendering tied to the field/flow in question.
4. Validation rules are often centralized, not inline — if the component imports a validation schema/composable/hook (e.g. `yup`, `zod`, `vee-validate`, a `useXxxValidation` composable, or a `*.schema.ts` file), follow that import and read the schema file too, not just the component's template attributes.
5. **Light mismatch check** (Phase-1 scope — full AST-based mapping is Phase 2): for each concrete, checkable requirement claim (e.g. "Company cannot edit Email"), do a plain textual check against the matched source (including any followed validation schema). If source contradicts the requirement, add directly under the relevant Test Case:
   `> ⚠️ Implementation mismatch: requirement says X, source (<file>) shows Y — confirm intended behavior before automating.`
   Always surface both sides — never silently prefer code over requirement, and never silently prefer requirement over an obvious code contradiction. This check is textual/heuristic only, not authoritative; treat it as best-effort for QC judgment.
6. Generate scenarios only for what's directly supported by explicit Acceptance Criteria plus validation obviously visible in the diff or schema (e.g. a `required` attribute or a schema rule added in this change). Do **not** expand into negative/permission/timeout/edge cases — that is Skill 6 / Phase 2, out of scope here.
7. If `pull-project-source` reported `diffResolved: false`, generate from requirement text alone and label the file:
   `<!-- Source diff: not resolved — requirement-only, lower confidence -->`
8. Do not invent selectors or automation code — this skill's output is markdown scenario only.

## Output Format

Write the result in the exact template structure from `docs/test-scenario-template.md`, then save it under `docs/scenarios/<feature>.md`.

- `## Feature: [derived from Redmine issue subject/tracker]`
- `## Page: [route identified from the source diff]`
- `### Test Case: [TC-<ISSUE-KEY>-NNN] [title]`
- `**Pre-condition:** ...`
- `**Steps:** 1. ... 2. ...`
- `**Expected Result:** - ...`

Add one traceability comment right after the Feature heading (additive metadata only — does not change the fields `generate-spec`/agent `automation-test-spec` already parse):

`<!-- Source: Redmine <ISSUE-KEY>, FE repo @ <branch>/<short-sha> -->`

Include any `Implementation mismatch` callouts from step 3 directly under the relevant Test Case.

Example:

```markdown
<!-- Source: Redmine HAIJ-123, FE repo @ feature/quick-resume-visa/a1b2c3d -->

## Feature: Quick Resume

## Page: /members/resume/quick_resume

### Test Case: TC-HAIJ-123-001 Display visa fields when user has visa

**Pre-condition:** User is on the quick resume page. URL contains `/members/resume/quick_resume`.

**Steps:**
1. Select field `就労許可（ビザ）= 日本の就労ビザがある`
2. Check that fields `ビザ詳細`, `ビザ期間` are displayed

**Expected Result:**
- Fields `ビザ詳細`, `ビザ期間` are displayed
```

## Quality Checklist

- Requirement is the primary source for scope and acceptance criteria; source code confirms/fills in UI mechanics, never overrides requirement intent.
- Any requirement-vs-code contradiction is flagged inline, not silently resolved.
- No happy-path-only bias is claimed as "coverage" — this skill intentionally does not generate edge/negative cases (Phase 2 concern).
- No invented selectors/automation code.
- No guessed page/component — if `routeMap` and filename/keyword matching both fail, this is stated explicitly, not papered over.
- Centralized validation (schema/composable imports), not just inline template attributes, was checked when present.
- Output matches `docs/test-scenario-template.md` shape exactly (compare against `docs/scenarios/register.md`).
- Traceability comment present; requirement-only fallback labeled when diff couldn't be resolved.
- Feature/Page naming consistent with existing files in `docs/scenarios/`.
