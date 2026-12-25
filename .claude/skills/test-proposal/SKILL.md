---
name: test-proposal
description: Test Advisor step 1 — analyses docs/requirements/<KEY>/requirement.md against the Test Viewpoint catalog and writes or updates docs/requirements/<KEY>/test-proposal.md (AC IDs, scope, proposed P rows ticked automatically, open Q questions). Use from command test-advisor-proposal or agent test-advisor, before scenarios are generated or after QC answers questions.
model: sonnet
---

# Test Proposal

Turn one requirement into the list of test cases worth writing, grounded in the AC and the shared viewpoint catalog. Design: `docs/specs/test-advisor.md`.

**Read first:** `.claude/rules/requirement-scenario-convention.md`, sections *AC IDs* and `test-proposal.md` — they hold the file format, the table shapes the scripts parse, what `[x]` means and the ID rules. This skill only says how to fill them.

## Input

- `<KEY>` — Redmine issue key, or the module code for a handwritten/CSV requirement.
- `docs/requirements/<KEY>/requirement.md` (required).
- `docs/test-viewpoint.md` — the shared catalog (`VP ID | Category | Level 1 | Level 2 | Checkpoint | Viewpoint Type`). Never edit it.
- Optional: the screen/function list from QC; `docs/page-outlines/*.yaml`; app source via skill `pull-project-source` when `project.config.yaml` → `appsUnderTest` is configured.
- On a re-run: the existing `test-proposal.md`, including QC's manual edits and `Trả lời:` lines.
- When the KEY already has TCs: its scenarios in `docs/scenarios/` (the `cases` of `npm run coverage:ac -- <KEY> --json`).

## Output

- `docs/requirements/<KEY>/test-proposal.md` — created, or updated in place.
- `requirement.md` — only its `## Acceptance Criteria` section, when AC IDs were assigned or `[derived]` AC added.
- Existing scenarios — only a `**Covers:**` line added under a TC that has none (step 4b).
- A short report (step 6).

## Done when

- Every active AC has at least one P row, or a `Q-xx` saying why it cannot be tested yet.
- Every P row cites VP IDs that exist in the catalog, all of the one Viewpoint Type written in brackets.
- Every row that depends on an open question is `[ ]` with `(chờ Q-xx)`; every other new row is `[x]`.
- No number in the file comes from the catalog's examples.
- `npm run validate:naming` reports no error for this KEY.
- KEY that already had TCs: every TC with a clear AC has `**Covers:**`; each row an existing TC covers has it in the mapping; scenarios changed only by added `**Covers:**` lines.

## Process

### 1. AC IDs

- No `requirement.md` → stop: the caller must create it (skill `redmine-requirement-reader`, or QC by hand in the same format).
- Read `## Acceptance Criteria` and handle exactly one case:
  - **AC already carry `AC-n`** → keep them. A top-level bullet without an ID (added by hand later; an indented bullet details the AC above it) → `- AC-<next unused number>: <same text>`.
  - **AC exist without IDs** (QC-written file, older Redmine pull: `1. …`, `- …`) → rewrite each as `- AC-<n>: <same text>` in file order, text unchanged.
  - **Only the line `No explicit AC field — derived from Description`** → keep that line and write below it `- AC-<n> [derived]: …`, one per concrete, testable statement in the Description. Never derive an AC the Description does not state. `[derived]` AC count toward the ratio at once; list them for QC to check, and tell QC to strike any that is wrong.
- Edit nothing else in `requirement.md`. List every ID you assigned or derived in the report.

### 2. Scope (`## Phạm vi`)

- Screens/functions: the list QC gave; otherwise derive them from the requirement and add `Q-xx: Xác nhận phạm vi màn hình/chức năng`. This question does not hold rows back — QC narrows scope by unticking or striking rows.
- List only the **items the AC touch** (fields, buttons, lists, messages, permissions). Never sweep the whole screen.
- **Component type** (matched to the catalog's `Category`): from the requirement → `docs/page-outlines/*.yaml` → source via `pull-project-source`, in that order; write the one used in `Nguồn`. None of the three says → a `Q-xx`, never a guess.
- An item outside the AC that carries regression risk becomes a `Q-xx` for QC, never a P row.

### 3. Proposed rows (`## TC đề xuất`)

For each AC × in-scope item, take the catalog rows whose `Category` matches the component type (plus `All items` where relevant) and whose checkpoint the AC makes testable.

- **One P row = one AC + one situation.** Group VPs **of the same Viewpoint Type** when they are the same situation (e.g. "để trống" = Bắt buộc/Không input + Chỉ input space). Never one row per VP, and never mix types in one row.
- A value the row needs (max length, max days, date range…) comes from the requirement. When it is missing, add the row **and** a `Q-xx` naming the missing value and the VP — never a catalog example number.
- Display VPs (Layout, colour, font, alignment) and `Non-functional` VPs are still proposed, ending with `(@manual)`.
- **Tick on first write:** `[x]` for every row that depends on no open question; `[ ]` plus `(chờ Q-xx)` at the end of the description for a row that does.

### 4. Write the file

Write `test-proposal.md` exactly in the rule's format. Leave the TC cell of `## Đối chiếu P → TC` empty — scenario generation fills it — unless the KEY already has TCs (step 4b).

### 4b. KEY that already has TCs

1. **Covers for old TCs.** For each TC of this KEY with no `**Covers:**` line, read its title, Steps and Expected Result. When it clearly tests one or more active AC, insert `**Covers:** AC-n[, AC-m]` on its own line right under the `### Test Case` title, with a blank line around it. This is the only edit allowed in an existing scenario: never change the title, Pre-condition, Steps, Expected Result or any other line, and never add, delete or merge a TC. When the mapping is not clear, leave the TC as it is and list it in the report — never write `—` for it.
2. **Mapping from existing TCs.** Write the P rows from the AC as in step 3, then fill each row's TC cell with the existing TC IDs that test the same AC and situation; leave it empty when none does — those rows are the real gaps that coverage lists as "TC thiếu (a)". Add the rule's `Scenario đã được sinh` banner.
3. Report every TC you added Covers to, with the AC, so QC can check or revert it.

### 5. Re-run on an existing file — update, never overwrite

- QC's manual edits win: every existing row keeps its ID, tick state, wording and mapping row. A row QC unticked stays `[ ]` (postponed); a row QC struck stays struck.
- **Answered questions:** a `Q-xx` whose `Trả lời:` holds an answer and whose box is still `[ ]` is new. Apply it: update each row that waited on it — description gets `(cập nhật theo Q-xx)` instead of `(chờ Q-xx)`, value filled in, row ticked `[x]` unless it still waits on another open question — add any row the answer creates, then tick the question `[x]` (answer applied). Never change QC's question or answer text.
- New rows (AC added, scope widened) take the next free P number and follow the first-write tick rule.
- A row that no longer fits (AC struck, scope narrowed) is struck with its reason, per the rule.
- If the KEY already has scenarios (the mapping table has TCs, or `npm run coverage:ac -- <KEY> --json` lists `cases`), add the rule's `Scenario đã được sinh` banner and apply step 4b; this skill's only change to a scenario is step 4b. Appending TCs for approved rows is done by agent `test-advisor` (branch B4), not here.

### 6. Report

AC IDs assigned or derived; P rows new / ticked / waiting (`chờ Q-xx`) / struck; questions still open; questions applied this run; TCs given a `**Covers:**` line (step 4b) and TCs left without one.
