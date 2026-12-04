---
name: requirement-to-test-scenario
description: Generates markdown Test Scenarios in docs/test-scenario-template.md format from a Redmine Business Requirement, drafted AC-first and only then confirmed against the actual changed frontend source files (not HTML). Tags each case by confidence (AC-only vs code-confirmed vs code-inferred) and reports requirement-vs-source mismatches in a separate section, never inline in a test case.
model: sonnet
---

# Requirement + Source to Test Scenario

Generate Test Scenario markdown from a Redmine requirement and the actual
frontend implementation. Requirement is the **only** source of scope and
wording — source code is read *after* the draft exists, purely to confirm
selectors/fields are real and to check for contradictions. Code never adds
steps, fields, or expected results the requirement didn't ask for, and never
rewrites a test case's wording to match what the code actually does. HTML
snapshots are not used here — that is `html-to-selectors`'s job later in the
pipeline, only when truly needed.

## Why AC-first, not code-first

Reading code before writing the scenario means the scenario ends up
describing what the code happens to do, not what the requirement asked for —
if the code is buggy, incomplete, or mid-refactor, that gets silently baked
into the "expected" test scenario. Drafting from the requirement text alone
first, then treating code strictly as a confirmation/contradiction pass,
keeps the scenario an independent check on the code instead of a mirror of it.

## When to Use

- Orchestrator command `generate-scenario-from-requirement`, step 3, given both a requirement summary (from `redmine-requirement-reader`) and a resolved source diff/changed-file list (from `pull-project-source`).
- Not for CSV input — that is `csv-to-test-scenario`.

## Process

### Phase 1 — Draft from requirement only (no code read yet)

1. Extract explicit behaviors/Acceptance Criteria from the requirement summary.
2. Write happy-path Test Cases for each explicit AC, using the requirement's own wording for fields, steps, and expected results. Do not open any source file in this phase.
3. Tag every case from this phase `[AC]` in the title bracket.
4. If AC references a UI mechanic it doesn't fully specify (e.g. "user selects visa type" without naming the exact field/options), write the case with the requirement's own terms and mark it `[AC — needs source confirmation]` rather than guessing UI details.

### Phase 1.5 — Source confirmation pass (code as confirmation only)

5. For each changed file relevant to a Phase 1 case, resolve which file to read using `pull-project-source`'s `routeMap` first; if the route wasn't in `routeMap`, fall back to matching by filename/component name/route keyword. If neither resolves a file with reasonable confidence, do not guess — note "page/component not identified" and leave the case tagged `[AC]` only (unconfirmed).
6. Read **only the resolved file(s)** — not the whole repo. Look for: the fields/flow the Phase 1 case already names, `required`/`disabled`/`readonly`/validation attributes on them, and conditional rendering tied to them.
7. Validation rules are often centralized, not inline — if the component imports a validation schema/composable/hook (e.g. `yup`, `zod`, `vee-validate`, a `useXxxValidation` composable, or a `*.schema.ts` file), follow that import and read the schema file too.
8. **Update confidence tag, never the wording**: if source confirms the AC's fields/flow exist and match → upgrade the case's tag to `[AC+Code-confirmed]`. Confirming means filling in a selector/field detail the requirement left implicit (e.g. exact option values) — it does not mean rewording the Expected Result to match what the code does if that differs from the AC.
9. **Mismatch check, reported separately, not inline**: for each concrete, checkable requirement claim, do a plain textual check against the matched source (including any followed validation schema). If source contradicts the requirement, do **not** touch the Test Case — instead add an entry to the `## ⚠️ Implementation Mismatches` section at the end of the document (see Output Format). The Test Case keeps the requirement's wording as-is; QC decides which one is right.

### Phase 2 — Edge, negative, permission (code-inferred, when grounded)

After Phase 1/1.5 cases, add additional test cases **only when** requirement AC or source code explicitly supports them — never invent speculative cases. These are necessarily code-aware since they often aren't spelled out in AC; tag them accordingly.

| Category | Generate when | Example |
|----------|---------------|---------|
| **Negative / validation** | Schema shows min/max/required/pattern; AC mentions error message | Submit empty required field → see validation error |
| **Permission / role** | AC or source shows role check, `disabled` by role, guard, `v-if` on permission | Company user cannot edit Email field |
| **Boundary** | AC or schema defines min/max length, numeric range | Password shorter than min length → error |
| **Conditional UI** | Source shows conditional render (`v-if`, ternary, early return) tied to user input/state | Select visa type → visa detail fields appear |
| **Error / API failure** | AC mentions error handling; source shows catch/error branch in this diff | API returns 422 → display server error |

Rules for Phase 2:
- Each Phase 2 case gets its own `### Test Case: TC-<ISSUE-KEY>-NNN` with sequential IDs after Phase 1 cases.
- Tag by confidence: `[AC+Code-confirmed]` when the AC explicitly implies this case and source confirms the mechanic; `[Code-inferred]` when source is the only reason this case exists (AC didn't ask for it) — plus the category hint, e.g. `TC-HAIJ-123-002 [Code-inferred][Negative] Submit without required email`.
- If Phase 2 scope is implied by AC but source diff is insufficient to confirm UI behavior, add the test case with a note: `> ℹ️ Phase 2 case — confirm UI/error text with QC before automating.`
- Do **not** add timeout, concurrency, or security cases unless explicitly in AC.

### Finalization

10. If `pull-project-source` reported `diffResolved: false`, skip Phase 1.5/Phase 2 entirely — every case stays `[AC]` — and label the file:
    `<!-- Source diff: not resolved — requirement-only, all cases unconfirmed -->`
11. Do not invent selectors or automation code — this skill's output is markdown scenario only.

## Output Format

Write the result in the exact template structure from `docs/test-scenario-template.md`, then save it under `docs/scenarios/<slug>.md`.

**Naming (Allure / role):** follow `docs/test-naming-convention.md` — do not invent a bare feature title from the issue subject alone.

- **File slug** (`<slug>`): `kebab-case`, prefer `{scope}-{module}` — e.g. `common-quick-resume`, `admin-orders`. Use `Role: <roleKey>` in Feature when Pre-condition is a logged-in role (`auth.roles`); use `Common` for guest/public; derive scope from AC (permission cases → often `Role: …`).
- `## Feature: {ScopeLabel} · {Module} — {Screen or flow}` — e.g. `Common · Quick Resume — Visa fields`, `Role: admin · Orders — List and filter`
- `## Page: [route identified from the source diff]`
- `### Test Case: [TC-<ISSUE-KEY>-NNN] [confidence tag][category tag if Phase 2] [title]`
- `**Pre-condition:** ...`
- `**Steps:** 1. ... 2. ...`
- `**Expected Result:** - ...`

Add one traceability comment right after the Feature heading:

`<!-- Source: Redmine <ISSUE-KEY>, app repo <repo-key> @ <branch>/<short-sha> -->`

**Confidence tags** (exactly one per Test Case, in the title bracket):
- `[AC]` — drafted from requirement only, not yet checked against source (or source didn't resolve).
- `[AC — needs source confirmation]` — AC implies a UI mechanic it doesn't fully specify; source couldn't confirm it either.
- `[AC+Code-confirmed]` — requirement-driven case, source confirmed the fields/flow exist and match.
- `[Code-inferred]` — Phase 2 case that exists because of source behavior, not explicit AC.

**Mismatches** go in one section at the very end of the file, never inline in a Test Case:

```markdown
## ⚠️ Implementation Mismatches

- TC-HAIJ-123-001: requirement says X, source (`src/pages/foo.vue`) shows Y — confirm intended behavior before automating.
```

If there are no mismatches, omit the section entirely (don't write an empty heading).

Example (Phase 1 + Phase 1.5 + Phase 2):

```markdown
<!-- Source: Redmine HAIJ-123, app repo web @ feature/quick-resume-visa/a1b2c3d -->

## Feature: Common · Quick Resume — Visa fields

## Page: /members/resume/quick_resume

### Test Case: TC-HAIJ-123-001 [AC+Code-confirmed] Display visa fields when user has visa

**Pre-condition:** User is on the quick resume page. URL contains `/members/resume/quick_resume`.

**Steps:**
1. Select field `就労許可（ビザ）= 日本の就労ビザがある`
2. Check that fields `ビザ詳細`, `ビザ期間` are displayed

**Expected Result:**
- Fields `ビザ詳細`, `ビザ期間` are displayed

### Test Case: TC-HAIJ-123-002 [Code-inferred][Negative] Submit without selecting visa type when required

**Pre-condition:** User is on the quick resume page with empty visa selection.

**Steps:**
1. Leave field `就労許可（ビザ）` empty
2. Click Save / Next

**Expected Result:**
- Validation error is displayed for required visa field

## ⚠️ Implementation Mismatches

- TC-HAIJ-123-001: requirement says visa detail fields are optional, source (`src/pages/quick_resume.vue`) marks them `required` — confirm intended behavior before automating.
```

## Quality Checklist

- Phase 1 drafted from requirement text alone, before any source file was read.
- Every Test Case carries exactly one confidence tag; Phase 2 cases also carry a category tag.
- Source confirmation only upgrades a tag or fills an implicit detail — it never rewords a Test Case's steps/Expected Result to match code behavior.
- Any requirement-vs-code contradiction is in the `## ⚠️ Implementation Mismatches` section, never inline under a Test Case.
- No invented selectors/automation code.
- No guessed page/component — if `routeMap` and filename/keyword matching both fail, this is stated explicitly and the case stays `[AC]`.
- Centralized validation (schema/composable imports), not just inline template attributes, was checked when present.
- Output matches `docs/test-scenario-template.md` shape exactly.
- Traceability comment present; `diffResolved: false` means every case stays `[AC]`.
- `## Feature:` matches `docs/test-naming-convention.md`; filename slug aligns (e.g. `common-quick-resume.md` for the example above).
- Feature/Page naming consistent with existing files in `docs/scenarios/` when extending a module.
- Test Case IDs sequential: TC-<ISSUE-KEY>-001, -002, ...
