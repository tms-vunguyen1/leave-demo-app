---
model: sonnet
---

# Generate Test Scenario

Convert a CSV test-case export into markdown test scenarios by following `@.claude/skills/csv-to-test-scenario/SKILL.md`.

## When to use

- You have a CSV or spreadsheet export that contains test cases.
- You want to convert each CSV row into a QC-friendly scenario in markdown.
- The input is the current CSV file in this workspace, for example `docs/example.csv`.

## How to use

1. Open or attach the CSV file you want to convert.
2. Run this command from the Command Palette: `Generate Test Scenario`.
3. The AI will read the CSV headers, map them to the scenario template, and output one markdown test scenario per row.
4. The generated scenario markdown should be saved in `docs/scenarios/`.

## AI tasks

- Follow the mapping and conversion rules in `@.claude/skills/csv-to-test-scenario/SKILL.md`.
- Apply `docs/test-naming-convention.md` for `## Feature:`, TC IDs, and scenario filename slug (`docs/scenarios/<slug>.md`).
- Use `docs/test-scenario-template.md` as the output structure.
- Keep Japanese UI labels exactly as written in the CSV.
- Do not invent selectors, locators, or automation code.
- If the CSV is missing required context or a field is ambiguous, ask for clarification before finalizing the scenarios.
- Save the final markdown file(s) under `docs/scenarios/`.
- Suggest **Review Scenario** on the output before **Generate Spec**.

## Output

- `## Feature: {Common|Role: x|API} · {Module} — {Screen}` (see `docs/test-naming-convention.md`)
- `## Page: ...`
- `### Test Case: ...`
- `**Pre-condition:** ...`
- `**Steps:**`
- `**Expected Result:** ...`
- Saved file location: `docs/scenarios/<slug>.md` (`kebab-case`, e.g. `common-auth-login.md`)

## Related

- Skill: `@.claude/skills/csv-to-test-scenario/SKILL.md`
- Template: `docs/test-scenario-template.md`
- Example CSV export: `docs/example.csv`, `docs/csv/sample-register.csv`
- Output location: `docs/scenarios/<feature>.md` (the repo ships no sample scenario — follow the template's worked example and `docs/test-naming-convention.md` §8)
