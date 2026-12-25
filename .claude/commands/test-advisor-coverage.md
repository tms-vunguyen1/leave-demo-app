---
model: sonnet
---

# Test Advisor — Coverage

Report how many Acceptance Criteria have a Test Case, which AC and proposed TCs are missing, and which TCs look duplicated. Output: `docs/requirements/<KEY>/coverage-report.md`. Design: `docs/specs/test-advisor.md` §4.

Every number comes from the script `npm run coverage:ac`; the AI only adds the items labelled **"đề xuất"** (missing Viewpoint Types, duplicate confirmation). The report never edits or deletes a TC.

## When to use

- After **Generate Scenario** / **Review Scenario**, before **Generate Spec**.
- After scenarios change, to re-measure AC coverage.

**Not for:** scenario ↔ test code — that is **Check Coverage** (`coverage-checker`). Coverage does not block CI at this stage.

## How to use

1. Provide the **KEY**.
2. Run **Test Advisor — Coverage** from the Command Palette.
   QC can also read the figures alone, without AI: `npm run coverage:ac -- <KEY>`.

## AI tasks

1. Apply skill **`ac-coverage-report`** for `<KEY>` — it runs `npm run coverage:ac -- <KEY> --json` once, adds the "đề xuất" items and writes `docs/requirements/<KEY>/coverage-report.md`.
2. Summarise to QC: ratio (or "không có nguồn AC" / "không có AC còn hiệu lực"), uncovered AC, AC the AI derived (`[derived]`, counted — for QC to check), missing TCs, duplicates.
3. Suggest the next step: the JSON's `nextStep`, copied verbatim (derived from the state — e.g. **Test Advisor** for approved proposal rows without a TC, **Sync Scenario** for AC with no proposal row, **Check Coverage** once test code exists).

## Related

- **Test Advisor — Proposal** — upstream (test proposal before scenarios)
- **Review Scenario** · **Check Coverage**
