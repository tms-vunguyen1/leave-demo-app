---
name: csv-to-test-scenario
description: Converts structured CSV test case exports into markdown test scenarios using docs/test-scenario-template.md. Use when the user provides a CSV file, spreadsheet export, or asks to convert CSV rows into QC test scenarios.
model: sonnet
---

# CSV to Test Scenario

Convert CSV test-case exports into the project test scenario template in `docs/test-scenario-template.md`.

## When to Use

- User provides a CSV file with test case rows
- User asks to convert spreadsheet/export data into QC scenarios
- Input files look like exported Excel/CSV test cases, for example `example.csv`

## Goal

Turn each row of the CSV into a clean markdown test scenario that matches:

- `## Feature: ...`
- `## Page: ...`
- `### Test Case: ...`
- `**Pre-condition:** ...`
- `**Steps:**`
- `**Expected Result:** ...`

Save the generated markdown into `docs/scenarios/` using a clear, feature-based filename unless the user asks for a different location.

## Input Mapping

Read the CSV headers and map them as follows:

- `Test Case ID` -> scenario ID in the test case title, **renumbered to `TC-<MODULE>-<NNN>`** (see Conversion Rule 3). A CSV ID of `001` / `TC-001` / `TC_1` carries no module, so keep its order but rewrite the ID.
- `Scenario Name` -> scenario title
- `Description` -> optional context to keep if it helps clarify intent
- `Preconditions` -> `Pre-condition`
- `Test Steps` -> numbered `Steps`
- `Assertions/Validation` -> `Expected Result`
- `Category`, `Priority`, `Tags` -> keep only if useful as metadata; do not force them into the template

If the CSV includes line breaks inside a cell, preserve the meaning and normalize it into readable markdown.

## Conversion Rules

1. Prefer one CSV row = one test case section.
2. Derive `Feature` using `docs/test-naming-convention.md`: `{Common|Role: x|API} · {Module} — {Screen}`; slug filename e.g. `common-auth-login.md`.
3. Test Case ID: `TC-<MODULE>-<NNN>` — `<MODULE>` is 2–12 chars of `A-Z`/`-` taken from the slug (`quick-resume` → `QR`, `admin-orders` → `ADMIN-ORD`), `<NNN>` is 3 digits sequential **within the file**. Never emit a bare `TC-001`: mixing it with `TC-AUTH-001` is what makes the Allure report unsortable. Redmine-sourced scenarios keep `TC-<ISSUE-KEY>-<NNN>` instead (rule `requirement-scenario-convention.md`).
4. Derive the `Page` from the URL/path in `Preconditions` when present.
5. Keep Japanese UI text exactly as written in the source.
6. Do not invent selectors, locators, or automation code.
7. Do not translate business terms unless the source already provides a translation.
8. Split multi-step text into numbered steps in the order it appears.
9. Split assertions into bullet points if there is more than one expected result.
10. If a field is missing or ambiguous, ask for clarification before finalizing the scenario.
11. **Covers / Viewpoint** (`docs/test-scenario-template.md`): when `docs/requirements/<MODULE>/requirement.md` exists, write `**Covers:** AC-n` under each title — from an AC column in the CSV, or from the approved row in `docs/requirements/<MODULE>/test-proposal.md` (then fill that proposal's `Đối chiếu P → TC` table). Never guess an AC: when the CSV row names none, write `**Covers:** —` and list the row to QC. `**Viewpoint:** VP-xxx (<Type>)` only when the CSV or the proposal gives it. Without a `requirement.md`, omit both lines and tell QC that `npm run validate:naming` will warn about the missing Covers.

## Output Format

Write the result in the exact template structure from `docs/test-scenario-template.md`, then save it as a markdown file under `docs/scenarios/`.

Recommended file naming:

- `docs/scenarios/<feature>.md`
- If the CSV covers one feature area, keep all scenarios in one file.
- If the CSV covers multiple feature areas, split by feature into separate files.

Example:

```markdown
## Feature: Common · Quick Resume — Quick resume form

## Page: /members/resume/quick_resume

### Test Case: TC-QR-001 Hiển thị visa field khi user có visa

**Pre-condition:** User đang ở trang quick resume. URL chứa `/members/resume/quick_resume`.

**Steps:**
1. Chọn field `就労許可（ビザ）= 日本の就労ビザがある`
2. Check hiển thị 2 field `ビザ詳細`, `ビザ期間`

**Expected Result:**
- Hiển thị 2 field `ビザ詳細`, `ビザ期間`
```

## Quality Checklist

- Feature name is consistent across all rows from the same CSV
- Page path is accurate and matches the source data
- Test case title includes the scenario ID
- Preconditions are concise and readable
- Steps are sequential and action-oriented
- Expected Result matches the assertions from the CSV
- Source UI labels remain exact, especially Japanese text
- `**Covers:**` present on every case when the module has a `requirement.md`, never a guessed AC

