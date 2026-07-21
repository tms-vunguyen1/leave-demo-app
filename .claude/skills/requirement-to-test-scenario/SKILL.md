---
name: requirement-to-test-scenario
description: Generates markdown Test Scenarios in docs/test-scenario-template.md format from a Redmine Business Requirement plus the actual changed frontend source files (not HTML). Includes requirement-vs-source mismatch check and Phase 2 edge/negative/permission cases when supported by AC or source.
---

# Requirement + Source to Test Scenario

Generate Test Scenario markdown from a Redmine requirement and the actual
frontend implementation. Requirement is the primary source of truth; source
code confirms/fills in UI mechanics but never silently overrides requirement
intent. HTML snapshots are not used here — that is `html-to-selectors`'s
job later in the pipeline, only when truly needed.

## When to Use

- Orchestrator command `generate-scenario-from-requirement`, step 3, given both a requirement summary (from `redmine-requirement-reader`) and a resolved source diff/changed-file list (from `pull-project-source`).
- Not for CSV input — that is `csv-to-test-scenario`.

## Process

### Phase 1 — Happy path & inline validation

1. Extract explicit behaviors/Acceptance Criteria from the requirement summary.
2. For each changed file relevant to a requirement claim, resolve which file to read using `pull-project-source`'s `routeMap` first; if the route wasn't in `routeMap`, fall back to matching by filename/component name/route keyword. If neither resolves a file with reasonable confidence, do not guess — note "page/component not identified" in the scenario instead of picking an arbitrary file.
3. Read **only the resolved file(s)** — not the whole repo. Look for: form fields + `required`/`disabled`/`readonly`/validation attributes, API calls (fetch/axios/endpoint strings), conditional rendering tied to the field/flow in question.
4. Validation rules are often centralized, not inline — if the component imports a validation schema/composable/hook (e.g. `yup`, `zod`, `vee-validate`, a `useXxxValidation` composable, or a `*.schema.ts` file), follow that import and read the schema file too, not just the component's template attributes.
5. **Light mismatch check**: for each concrete, checkable requirement claim, do a plain textual check against the matched source (including any followed validation schema). If source contradicts the requirement, add directly under the relevant Test Case:
   `> ⚠️ Implementation mismatch: requirement says X, source (<file>) shows Y — confirm intended behavior before automating.`
6. Generate happy-path scenarios for explicit Acceptance Criteria plus validation obviously visible in the diff or schema.

### Phase 2 — Edge, negative, permission (when grounded)

After Phase 1 cases, add additional test cases **only when** requirement AC or source code explicitly supports them — never invent speculative cases.

| Category | Generate when | Example |
|----------|---------------|---------|
| **Negative / validation** | Schema shows min/max/required/pattern; AC mentions error message | Submit empty required field → see validation error |
| **Permission / role** | AC or source shows role check, `disabled` by role, guard, `v-if` on permission | Company user cannot edit Email field |
| **Boundary** | AC or schema defines min/max length, numeric range | Password shorter than min length → error |
| **Conditional UI** | Source shows conditional render (`v-if`, ternary, early return) tied to user input/state | Select visa type → visa detail fields appear |
| **Error / API failure** | AC mentions error handling; source shows catch/error branch in this diff | API returns 422 → display server error |

Rules for Phase 2:
- Each Phase 2 case gets its own `### Test Case: TC-<ISSUE-KEY>-NNN` with sequential IDs after happy-path cases.
- Prefix title hint in brackets when useful: `[Negative]`, `[Permission]`, `[Boundary]` — e.g. `TC-HAIJ-123-002 [Negative] Submit without required email`.
- If Phase 2 scope is implied by AC but source diff is insufficient to confirm UI behavior, add the test case with a note: `> ℹ️ Phase 2 case — confirm UI/error text with QC before automating.`
- Do **not** add timeout, concurrency, or security cases unless explicitly in AC.

### Finalization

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

Add one traceability comment right after the Feature heading:

`<!-- Source: Redmine <ISSUE-KEY>, app repo <repo-key> @ <branch>/<short-sha> -->`

Include any `Implementation mismatch` callouts directly under the relevant Test Case.

Example (Phase 1 + Phase 2):

```markdown
<!-- Source: Redmine HAIJ-123, app repo web @ feature/quick-resume-visa/a1b2c3d -->

## Feature: Quick Resume

## Page: /members/resume/quick_resume

### Test Case: TC-HAIJ-123-001 Display visa fields when user has visa

**Pre-condition:** User is on the quick resume page. URL contains `/members/resume/quick_resume`.

**Steps:**
1. Select field `就労許可（ビザ）= 日本の就労ビザがある`
2. Check that fields `ビザ詳細`, `ビザ期間` are displayed

**Expected Result:**
- Fields `ビザ詳細`, `ビザ期間` are displayed

### Test Case: TC-HAIJ-123-002 [Negative] Submit without selecting visa type when required

**Pre-condition:** User is on the quick resume page with empty visa selection.

**Steps:**
1. Leave field `就労許可（ビザ）` empty
2. Click Save / Next

**Expected Result:**
- Validation error is displayed for required visa field
```

## Quality Checklist

- Requirement is the primary source for scope and acceptance criteria; source code confirms/fills in UI mechanics, never overrides requirement intent.
- Happy-path cases cover explicit AC; Phase 2 cases are grounded in AC or visible source/schema — not speculative.
- Any requirement-vs-code contradiction is flagged inline, not silently resolved.
- No invented selectors/automation code.
- No guessed page/component — if `routeMap` and filename/keyword matching both fail, this is stated explicitly.
- Centralized validation (schema/composable imports), not just inline template attributes, was checked when present.
- Output matches `docs/test-scenario-template.md` shape exactly (compare against `docs/scenarios/register.md`).
- Traceability comment present; requirement-only fallback labeled when diff couldn't be resolved.
- Feature/Page naming consistent with existing files in `docs/scenarios/`.
- Test Case IDs sequential: TC-<ISSUE-KEY>-001, -002, ...
