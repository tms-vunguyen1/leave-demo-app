---
model: sonnet
---

# Review Scenario

Review a markdown test scenario for completeness and automation-readiness **before** generating Page Object / test code.

## When to use

- After `Generate Scenario from Requirement` or `Generate Test Scenario`.
- After **Apply Scenario Sync** (scenario vừa cập nhật theo gap report đã duyệt).
- Before `Generate Spec` or `Generate` on a new/updated scenario.
- When QC wants a structured review checklist without writing code yet.

## How to use

1. Open or point to a scenario file (e.g. `docs/scenarios/<feature>.md`).
2. Run this command from the Command Palette: **Review Scenario**.
3. Read the review report; fix blockers in the scenario before running `Generate Spec`.

## AI tasks

- Apply agent **`scenario-reviewer`**: read scenario against `docs/test-scenario-template.md`, `docs/test-naming-convention.md` (examples in §8), and `.claude/rules/requirement-scenario-convention.md` when Redmine-sourced.
- Cross-check `project.config.yaml` for auth strategy / UI language when pre-condition mentions login.
- Output the structured review report (Verdict, Blockers, Warnings, Checklist, Next step).
- Do **not** edit the scenario unless QC explicitly asks to apply fixes.

## Related commands

- **generate-scenario-from-requirement** — upstream (Redmine → scenario)
- **sync-scenario** / **apply-scenario-sync** — cập nhật scenario khi spec đổi (sau duyệt gap)
- **generate-test-scenario** — upstream (CSV → scenario)
- **check-coverage** — sau review, trước hoặc sau generate-spec khi automation đã có
- **generate-spec** — downstream (scenario → code) — run only after ✅ or acknowledged ⚠️
