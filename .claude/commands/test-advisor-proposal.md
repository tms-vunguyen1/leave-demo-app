---
model: sonnet
---

# Test Advisor — Proposal

Analyse a requirement against the Test Viewpoint catalog (`docs/test-viewpoint.md`) **before** tests are written: proposed TCs per screen and viewpoint, plus the questions QC/BA must answer. Output: `docs/requirements/<KEY>/test-proposal.md`. Design: `docs/specs/test-advisor.md`.

## When to use

- A requirement exists (`docs/requirements/<KEY>/requirement.md`) and no scenario has been generated yet.
- QC answered questions in an existing `test-proposal.md`, or the requirement changed → run again; the proposal is **updated**, never overwritten, and QC's manual edits are kept.

**Not for:** editing scenarios. Once a scenario exists, a proposal change reaches it only through **Sync Scenario** → **Apply Scenario Sync**.

## How to use

1. Provide the **KEY** (Redmine issue key, or the module code for handwritten/CSV requirements).
2. Optional: the list of screens/functions in scope; the `repoKey` if source code should be read (`project.config.yaml` → `appsUnderTest`).
3. Run **Test Advisor — Proposal** from the Command Palette.

## AI tasks

1. Apply skill **`test-proposal`** for `<KEY>` (it reads the rule for the format).
2. Report to QC what the skill reports: AC IDs assigned or derived (`[derived]`), P rows new / ticked / waiting (`chờ Q-xx`) / struck, open and applied `Q-xx`.
3. Next step for QC:

```text
(tuỳ chọn) QC bỏ tick hoặc gạch dòng P-xxx, trả lời Q-xx trong test-proposal.md
  → (nếu có trả lời) chạy lại Test Advisor — Proposal
  → Generate Scenario (requirement-to-test-scenario sinh TC cho các dòng [x])
  → Review Scenario → Test Advisor — Coverage
```

To run the whole flow (proposal → scenario → coverage) in one go, use **Generate Scenario from Requirement**, which runs agent `test-advisor`.

## Related

- **Test Advisor — Coverage** — AC coverage report once scenarios exist
- **Generate Scenario from Requirement** · **Generate Test Scenario** — consume the approved proposal
- **Sync Scenario** — requirement changed after scenarios were generated
