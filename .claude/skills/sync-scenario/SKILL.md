---
name: sync-scenario
description: Compares refreshed or QC-authored requirements against existing docs/scenarios/*.md, writes a scenario gap report (per issue or epic scope), and never edits scenario files until QC approves. Use when Redmine is stale, client spec changed offline, or before re-generating automation for an epic.
model: sonnet
---

# Sync Scenario (requirement ↔ scenario)

Detect drift between **business requirement** and **markdown test scenarios**
before touching Page Objects or `*_test.ts`. This skill fills the gap that
`check-coverage` / `coverage-checker` do not cover (scenario ↔ code only).

## When to Use

- Client changed spec but the original Redmine issue was **not** updated.
- QC refreshed AC in `docs/requirements/<ISSUE-KEY>/requirement.md` or added `spec-delta.md`.
- Epic release: re-validate all issues under an epic before **generate-spec** / **fix-rerun**.
- Periodic audit: "does our scenario doc still match what we agreed to test?"

**Do not use** for scenario ↔ automation gaps — run command **Check Coverage** instead.

### Out of scope / limitations

- **CSV-only** scenarios (`TC-MODULE-NNN`, no `<!-- Source: Redmine -->`, no `docs/requirements/<KEY>/`): there is nothing authoritative to diff — QC must add `docs/requirements/<KEY>/requirement.md` (or pasted AC) or extend CSV → re-import, then sync.
- **Creating a brand-new scenario file** from scratch: gap type `MISSING_SCENARIO` → command **Generate Scenario from Requirement** (or manual scenario) — **Apply Scenario Sync** only edits existing `docs/scenarios/*.md`.
- Comparison is **heuristic** (text/AC bullets vs Steps/Expected), not a formal diff tool — QC validates the gap report.

## Code & status reference (keep in sync)

`docs/scenario-sync-reference.md` is the **human-facing** description of every code and status in this
skill: gap codes, report-level sync status (four values), authority modes, match quality, gap IDs, QC approval lines. The tables below
stay here because Apply **uses the gap-code decision table** for them — **adding, renaming or removing any code means editing all
three in the same change**: this file (A4), `docs/scenario-sync-reference.md`, and the decision table in
command `apply-scenario-sync`.

## Hard rules

1. **Never** edit `docs/scenarios/*.md` in the sync (compare) pass.
2. **Never** edit `tests/e2e/**` in this skill — automation comes **after** scenario is QC-approved.
3. The compare pass writes only inside `docs/requirements/<KEY>/`: the gap report, the optional
   `epic-scope.md` (A0), and a refreshed `requirement.md` when QC chose `redmine-refresh`.
   Nothing else — in particular nothing under `docs/scenarios/` or `tests/`.
4. Applying scenario edits is a **separate** step: command **Apply Scenario Sync** only after QC marks decisions in the gap file.

## Inputs

| Input | Required | Notes |
|-------|----------|-------|
| **Scope** | Yes | Single `ISSUE-KEY` or **epic** key (`EPIC-KEY`) |
| **Requirement authority** | Yes (QC) | See table below |
| `repoKey` | If re-pulling FE later | Same as `generate-scenario-from-requirement` |
| Child issue list | Optional | When epic search in Redmine is ambiguous, QC pastes keys |

### Requirement authority (QC chooses one per run)

| Mode | Compare using | Typical when |
|------|----------------|--------------|
| `redmine-refresh` | New `docs/requirements/<KEY>/requirement.md` from skill `redmine-requirement-reader` | Ticket is source of truth |
| `local-requirement` | Existing or QC-edited `requirement.md` on disk | Offline spec; Redmine stale |
| `spec-delta` | Effective AC = merge of `requirement.md` + `spec-delta.md` (rules below) | Client sent change log only |
| `pasted` | Requirement block QC pasted in chat | Ad-hoc review |

Always record the chosen mode in the gap report header. QC-facing description of each mode: `docs/scenario-sync-reference.md` → *Requirement authority*.

### `spec-delta` merge rules (effective requirement)

1. Start from `## Acceptance Criteria` in `requirement.md`. File missing or without AC → the delta alone is the effective AC when it is self-contained; otherwise `MISSING_REQUIREMENT` (see A1).
2. Apply `spec-delta.md` → `## Changed / added AC` as **add** or **replace-by-intent** (same topic, new wording → treat as `CHANGED_BEHAVIOR` vs scenario, not duplicate AC).
3. Apply `## Removed / deprecated` → mark those AC as removed; matching scenario cases → candidate `ORPHAN_SCENARIO_CASE`.
4. On conflict between `requirement.md` and delta without QC note → `AUTHORITY_CONFLICT` in gap report; do not pick a winner in Phase A.

## Process — Phase A (compare only)

### A0 — Resolve scope

**Single issue:** scope = `[ISSUE-KEY]`.

**Epic:**

1. Redmine read-only: `mcp__redmine__getIssue` on epic → title, project, description (fallback `mcp__redmine__search` per `redmine-requirement-reader`).
2. List child issues:
   - Prefer relations / children on epic, then project-scoped `search` (`parent_id`, epic plugin fields — syntax depends on MCP).
   - If unresolved → **stop and ask QC** for a bullet list of issue keys (do not guess).
3. Write `docs/requirements/<EPIC-KEY>/epic-scope.md` (issue keys + titles) — optional but recommended for epic runs.

For each issue key in scope, run A1–A5.

**Epic output:**

- **Required:** `docs/requirements/<EPIC-KEY>/sync-gap-report.md` (all children in one file for QC sign-off).
- **Optional:** a read-only per-child copy in `docs/requirements/<CHILD-ISSUE-KEY>/scenario-gap-report.md` (keeps the epic IDs `GAP-<CHILD-ISSUE-KEY>-NNN`) when epic is large and owners work per ticket — QC marks decisions only in the epic `sync-gap-report.md`, never in the copy.

### A1 — Load requirement snapshot

- `redmine-refresh`: run `redmine-requirement-reader` → overwrite `docs/requirements/<ISSUE-KEY>/requirement.md`.
- Other modes: read local files only; do not call Redmine unless QC asked.

Parse:

- `## Acceptance Criteria` bullets (explicit AC).
- `## History Notes` — surface superseded AC (stale scenario risk).
- If mode is `spec-delta` → build **effective AC** per merge rules above.

**No requirement to compare against.** The chosen authority can yield nothing — `requirement.md`
absent (common with `local-requirement` on an issue never pulled from Redmine), present but with no
`## Acceptance Criteria`, or an epic child with no `docs/requirements/<KEY>/` folder at all.
In that case (under `spec-delta`: only when the delta is not self-contained either — merge rule 1), for that issue:

- Record `MISSING_REQUIREMENT`; **skip A3/A4** for it — comparing against nothing would turn every
  scenario case into a false `ORPHAN_SCENARIO_CASE`.
- Keep going with the remaining issues in an epic; never abort the whole run for one child.
- Report-level sync status for an issue with `MISSING_REQUIREMENT` is `⛔ not assessed` — never assign
  `✅`, `⚠️`, or `❌`; those three imply a comparison occurred.
- Proposed action is for QC, not for Apply: pull the ticket (`redmine-refresh`), write
  `requirement.md` by hand, or re-run with `pasted` AC.

### A2 — Locate linked scenario file(s)

Search `docs/scenarios/**/*.md` for:

- `<!-- Source: Redmine <ISSUE-KEY>` in HTML comment, or
- Test Case IDs matching `TC-<ISSUE-KEY>-`

| Situation | Gap type |
|-----------|----------|
| No scenario file | `MISSING_SCENARIO` |
| Scenario file but no `TC-<ISSUE-KEY>-*` | `ORPHAN_FILE` / wrong linkage |
| Multiple files same key | `AMBIGUOUS_LINK` — list all; QC picks canonical |

### A3 — Map requirement ↔ test cases

Build a table per issue:

| Req item | Best matching `### Test Case:` | Match quality |
|----------|--------------------------------|---------------|
| AC bullet / numbered behavior | `TC-<ISSUE-KEY>-NNN` | `full` / `partial` / `none` |

Heuristics (not AST — QC confirms):

- Match AC bullet to **Expected Result** bullets first, then **Steps**.
- One AC may map to **multiple** test cases (that is fine). One case covering **multiple** AC is also
  fine — set match quality `partial` when it only covers part of an AC. `partial` is a **match
  quality, not a gap code**: raise a gap only when the uncovered part is real, as `UNCOVERED_AC`.
- `full` / `partial` / `none` are described for QC in `docs/scenario-sync-reference.md` → *Match quality*.
- Scenario case with **no** AC anchor → `ORPHAN_SCENARIO_CASE` (still in file; may be Phase 2 `[Code-inferred]` — note in report, do not auto-delete).
- AC with **no** case → `UNCOVERED_AC`.

### A4 — Classify gaps

Use stable type codes (for Apply step):

| Code | Meaning | Typical action (QC decides in Apply) |
|------|---------|----------------------------------------|
| `UNCOVERED_AC` | New/changed AC not reflected in scenario | Add case or extend Steps/Expected |
| `ORPHAN_SCENARIO_CASE` | Case not justified by current requirement | Remove, rewrite, or mark `@manual` |
| `CHANGED_BEHAVIOR` | Same ID but Steps/Expected drift from AC | Edit case |
| `STALE_SOURCE_COMMENT` | Redmine comment says AC changed; scenario unchanged | Edit after QC confirms |
| `MISSING_SCENARIO` | Requirement exists, no scenario file | Run `generate-scenario-from-requirement` or manual scenario |
| `IMPLEMENTATION_MISMATCH` | Existing `## ⚠️ Implementation Mismatches` still open | QC/dev triage — not auto-fixed here |
| `AUTHORITY_CONFLICT` | Delta vs Redmine vs scenario disagree | QC picks winner before Apply |
| `ORPHAN_FILE` | Scenario file linked to the issue but holds no `TC-<ISSUE-KEY>-*` | QC fixes the linkage (`<!-- Source: … -->` or IDs) |
| `AMBIGUOUS_LINK` | Several scenario files claim the same issue | QC picks the canonical file before Apply |
| `MISSING_REQUIREMENT` | No AC to compare against (no `requirement.md`, or no `## Acceptance Criteria`) | QC supplies the requirement — never an Apply item |

Every code raised anywhere in Phase A must appear in this table — **Apply Scenario Sync** looks each one up in its decision table —
and in `docs/scenario-sync-reference.md`, which is what QC reads.

**One row, one code.** Several codes often fit the same case (a case whose Expected contradicts a
rewritten AC is both `CHANGED_BEHAVIOR` and `STALE_SOURCE_COMMENT`). Pick the **first** match below
and mention the rest in the excerpt, so Apply gets exactly one action per row:

`AUTHORITY_CONFLICT` → `MISSING_SCENARIO` → `AMBIGUOUS_LINK` → `ORPHAN_FILE` → `CHANGED_BEHAVIOR`
→ `UNCOVERED_AC` → `ORPHAN_SCENARIO_CASE` → `STALE_SOURCE_COMMENT` → `IMPLEMENTATION_MISMATCH`

(Ordering rationale: trust the requirement first, then fix file-level linkage, then case content.
`MISSING_REQUIREMENT` never competes — it skips A3/A4 for that issue.)

**Gap IDs must be unique inside one report**, because Apply resolves QC approvals by ID:

| Report | ID format |
|--------|-----------|
| Per issue | `GAP-001`, `GAP-002`, … |
| Epic aggregate | `GAP-<ISSUE-KEY>-001` — a bare `GAP-001` would repeat in every child section and Apply could not tell them apart |

### A5 — Write gap report

Template: `docs/scenario-sync-gap-template.md`.

**Paths:**

- Per issue: `docs/requirements/<ISSUE-KEY>/scenario-gap-report.md`
- Epic aggregate: `docs/requirements/<EPIC-KEY>/sync-gap-report.md` (sections per child issue)

**Re-running must not destroy QC work.** Before writing, check whether the target file already exists:

| Existing file | Action |
|---------------|--------|
| Absent | Write it |
| Present, no decision marks (no `[x]`, no GAP ID after `APPROVE:` / `REJECT` in `## QC decisions`) | Overwrite, say so |
| Present **with** QC decisions | **Do not overwrite.** Write a dated copy beside it (`scenario-gap-report-<YYYY-MM-DD>.md`, epic: `sync-gap-report-<YYYY-MM-DD>.md`; that name already taken → append `-2`, `-3`, …) and tell QC which file is new, so approvals already given are not silently lost |

**Impact on automation.** When a proposed change would remove or renumber a `TC-<ISSUE-KEY>-NNN`, and
`project.config.yaml` → `testManagement.linkTagToCaseId` is `true`, any test tagged `.tag('@TC-<ID>')`
becomes an orphan tag. List those `tests/e2e/**` files in the gap item so QC approves with that cost in
view — do **not** edit them here (see skill `test-management-sync`).

Report must include:

- **Sync status** (`## Sync status` in the report) — from gap codes present, not judgement:

  | Sync status | When |
  |---------|------|
  | `✅ in sync` | No gap rows at all |
  | `⚠️ drift (non-blocking)` | Only `ORPHAN_SCENARIO_CASE`, `STALE_SOURCE_COMMENT`, `IMPLEMENTATION_MISMATCH` — the scenario still describes the agreed behaviour correctly |
  | `❌ drift (blocking automation)` | Any of `UNCOVERED_AC`, `CHANGED_BEHAVIOR`, `MISSING_SCENARIO`, `ORPHAN_FILE`, `AMBIGUOUS_LINK`, `AUTHORITY_CONFLICT` — generating or fixing tests from this scenario would encode the wrong behaviour |
  | `⛔ not assessed` | `MISSING_REQUIREMENT` — nothing was compared; do not use `✅`, `⚠️`, or `❌` — they imply a comparison happened |

  Mixed epic: report sync status = worst among issues that **were** assessed, and the unassessed ones
  are listed in their own line so QC sees the run was partial. Same table in Vietnamese for QC:
  `docs/scenario-sync-reference.md` → *Sync status*.
- Authority mode + date
- Summary counts by gap code
- Per-issue tables: Req excerpt → Scenario ID → gap code → **proposed change** (text only)
- **Proposed changes** section: one line per gap, `- [ ] <GAP-ID> | <GAP_CODE> | <change>`.
  The code is mandatory — **Apply Scenario Sync** looks it up in the decision table and must be able to reject `MISSING_SCENARIO` / `MISSING_REQUIREMENT` even when QC ticked them.
- A legend line right under the report title, so the report explains its own codes:
  `_Gap code, sync status & authority: [docs/scenario-sync-reference.md](../../scenario-sync-reference.md)_`
  (path is relative to `docs/requirements/<KEY>/`)
- Explicit footer: `Scenario files were NOT modified in this run.`

Stop and suggest: QC reviews → **Apply Scenario Sync** (approved items only) → **Review Scenario** → **Check Coverage** → **generate-spec** / manual test edits.

## Process — Phase B (apply — separate command)

Implemented by command **Apply Scenario Sync** (reads QC approvals in gap file).

- Edit **only existing** `docs/scenarios/*.md` listed in the gap report — no new scenario files in this command.
- Per-code action (incl. rejecting `MISSING_SCENARIO` / `MISSING_REQUIREMENT`): decision table in command **Apply Scenario Sync**.
- New `TC-<ISSUE-KEY>-NNN` IDs: next free sequence in that scenario file; keep `<!-- Source: Redmine … -->` and optionally append sync date in gap report `## Sync applied`, not in the HTML comment unless QC asks.
- Follow `docs/test-scenario-template.md` and `requirement-scenario-convention.md`.
- Re-use `requirement-to-test-scenario` **wording rules**: AC-first Expected Result; do not silently align to app code.
- Removing or renumbering a case leaves `.tag('@TC-<old-ID>')` dangling in `tests/e2e/**`. Report the
  affected files in `## Sync applied` so **Check Coverage** picks them up; never edit tests here.
- After apply: never chain to generate-spec without **Review Scenario** → **Check Coverage**.

## Optional — Phase C (re-ground in FE)

Only when QC explicitly asks after scenario is updated:

- `pull-project-source` + update confidence tags / mismatch section — same rules as `requirement-to-test-scenario` Phase 1.5.
- Still **no** automation code in this skill.

## Output checklist

- [ ] Gap report path(s) written
- [ ] Epic scope file (if epic)
- [ ] No changes under `docs/scenarios/` or `tests/` in Phase A
- [ ] Next commands stated: Apply (if needed) → review-scenario → check-coverage

## Related

- Commands: `sync-scenario`, `apply-scenario-sync`, `review-scenario`, `check-coverage`, `generate-scenario-from-requirement`, `generate-spec`
- Docs: `docs/scenario-sync-reference.md` (codes & statuses for QC), `docs/scenario-sync-gap-template.md` (report structure)
- Skills: `redmine-requirement-reader`, `requirement-to-test-scenario`, `pull-project-source`
- Agents: `scenario-reviewer` (scenario quality), `coverage-checker` (scenario ↔ code)