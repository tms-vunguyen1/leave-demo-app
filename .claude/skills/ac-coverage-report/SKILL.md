---
name: ac-coverage-report
description: Test Advisor step 2 — runs `npm run coverage:ac -- <KEY> --json` once and writes docs/requirements/<KEY>/coverage-report.md (script figures verbatim, plus AI "đề xuất" for missing Viewpoint Types and duplicate confirmation). Use from command test-advisor-coverage or agent test-advisor, after scenarios exist.
model: sonnet
---

# AC Coverage Report

Measure how far the scenarios of one KEY cover its Acceptance Criteria. Design: `docs/specs/test-advisor.md` §4.

**Read first:** `.claude/rules/requirement-scenario-convention.md`, section `coverage-report.md` — it holds the template and the rules for figures and empty sections.

## Input

- `<KEY>`.
- `docs/requirements/<KEY>/requirement.md`, `test-proposal.md` (optional), `docs/scenarios/*.md`, `docs/test-viewpoint.md` — read by the script; this skill reads scenarios only to judge (b) and duplicates.

## Output

- `docs/requirements/<KEY>/coverage-report.md`, regenerated on every run.
- The script's JSON, handed back to the caller (agent `test-advisor` acts on `missingProposed`).

## Done when

- Every figure and ID list in the report equals the JSON of this run.
- Every item that is AI judgement is labelled "đề xuất".
- No scenario file changed.

## Process

1. Run `npm run coverage:ac -- <KEY> --json` **once** and keep the JSON. Never recount by hand. `status` `no-requirement` / `no-ac-ids` → "Không có nguồn AC" (for `no-ac-ids`: run skill `test-proposal` first so the AC get IDs); `no-active-ac` → "Không có AC còn hiệu lực".
2. **TC thiếu (b), đề xuất:** for each covered AC, compare the Viewpoint Types of its TCs (`cases[].viewpoints`, looked up in the catalog) with the types the AC's items make applicable — e.g. an input field with only Happy Path is missing Validation/Boundary. Go through **every** covered AC and **every** applicable type, one line per AC × missing type — do not stop after the first gaps you find. An AC that states a limit or a comparison ("sau hoặc bằng", before/after, min/max, at most N) always makes **Boundary** applicable: the edge value itself (e.g. end date = start date) needs a TC. List only gaps you can ground in the AC and the catalog.
3. **TC trùng, đề xuất:** for each `duplicateCandidates` pair, read both TCs' Steps and Expected Result (`cases[].path`) and conclude `trùng` (same flow and data) or `khác dữ liệu` (same flow, different data — keep both), with one line of reason.
4. Write `coverage-report.md` in the rule's template.
5. Never delete, edit or merge a TC, even a confirmed duplicate. Report the ratio (or its status text), uncovered AC, missing TCs (a)/(b) and duplicate verdicts; the next step is the JSON's `nextStep`, copied verbatim — never a fixed line.
