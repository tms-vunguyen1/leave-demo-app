---
description: Convention for scenarios/requirements generated from Redmine + app source (pull-project-source, redmine-requirement-reader, requirement-to-test-scenario skills). Applies when writing/updating docs/scenarios or docs/requirements files.
paths:
  - "docs/scenarios/**/*.md"
  - "docs/requirements/**/requirement.md"
  - "docs/requirements/**/test-proposal.md"
  - "docs/requirements/**/coverage-report.md"
  - "docs/requirements/**/*gap-report*.md"
  - "docs/requirements/**/spec-delta.md"
---

# Requirement + Source Scenario Convention

Rules for output produced by the Redmine/git-based scenario pipeline
(`generate-scenario-from-requirement` command). Keeps this second entry
point byte-shape-compatible with the existing CSV/manual pipeline so
`generate-spec`/`generate` need zero changes.

## Gap reports & offline spec (`sync-scenario`)

- Compare pass writes only gap reports — never edits `docs/scenarios/` in the same step.
- Gap codes, sync status (report-level and four values), authority modes and QC approval lines are described in `docs/scenario-sync-reference.md` — read it before writing or interpreting a gap report; report structure: `docs/scenario-sync-gap-template.md`
- Per issue: `docs/requirements/<ISSUE-KEY>/scenario-gap-report.md`
- Epic aggregate: `docs/requirements/<EPIC-KEY>/sync-gap-report.md`; optional `epic-scope.md` (child issue keys)
- Optional offline delta when Redmine is stale: `docs/requirements/<ISSUE-KEY>/spec-delta.md` — structure in `docs/scenario-sync-gap-template.md`; QC decides authority in **Sync Scenario**
- Scenario file edits after drift: only via command **Apply Scenario Sync** with QC-approved items (`[x]` or `APPROVE:`)

## `docs/requirements/<ISSUE-KEY>/requirement.md`

- Folder is the exact Redmine issue key (e.g. `docs/requirements/HAIJ-123/`), file inside is always named `requirement.md` — no feature name, no free text.
- Fixed section order: `## Description` → `## Acceptance Criteria` → `## Attachments` → `## History Notes`. Do not reorder, do not add sections.
- Acceptance Criteria: if there is no dedicated custom field, write literally `"No explicit AC field — derived from Description"` — never fabricate bullet points that aren't grounded in Redmine content. The only bullets allowed **below** that line are AC written by skill `test-proposal`, labelled `[derived]` (see AC IDs).
- **AC IDs** (Test Advisor, `docs/specs/test-advisor.md` §3.2): every AC bullet carries a stable ID — `- AC-1: …`. IDs increase and are **never renumbered or reused**; a dropped AC stays struck with its reason: `- ~~AC-3~~ (removed in comment #4): …`.
  - `redmine-requirement-reader` assigns IDs only to **explicit** AC from Redmine, and on a re-fetch keeps existing IDs: same AC → same ID, new AC → next number, vanished AC → struck with reason.
  - Skill `test-proposal` derives AC from the Description below the `No explicit AC field` line as `- AC-<n> [derived]: …`, and assigns IDs to a QC-written file that has none (telling QC). A `[derived]` AC counts toward coverage at once, like any other; the label only records that the AI split it out. QC drops a wrong one by striking it.
- Attachments are listed by name/type only. Do not paste downloaded attachment content into this file.
- History Notes must call out explicitly if a comment changed/superseded the original AC (e.g. `"AC updated in comment #4 — ..."`). This is the single most important line QC checks; never omit it if present.

## `docs/requirements/<KEY>/test-proposal.md` (Test Advisor)

This rule is the only place that defines the format; skills and agents link here instead of copying it.

- `<KEY>` is the Redmine issue key, or the module code for handwritten/CSV requirements (QC creates `requirement.md` in the same format).
- Written by skill `test-proposal` (command **Test Advisor — Proposal**, or agent `test-advisor` in its pipeline). The TC cell of `## Đối chiếu P → TC` is the only part another skill writes (`requirement-to-test-scenario`, `csv-to-test-scenario`).
- Language follows the project's agreed language (default Vietnamese, like the catalog); IDs, paths, technical terms and the two markers the scripts parse — `(chờ Q-xx)` and `Trả lời:` — stay verbatim.

```markdown
# Test proposal: <KEY>

## Phạm vi
| Màn hình/chức năng | Item AC đụng tới | Loại thành phần | Nguồn |
|---|---|---|---|
| /leaves/new | Ngày bắt đầu | Textbox (date) | requirement |

## TC đề xuất
| Duyệt | ID tạm | Màn hình/chức năng | Mô tả | Viewpoint | AC |
|---|---|---|---|---|---|
| [ ] | P-001 | /leaves/new | Tạo đơn hợp lệ | VP-001 (Happy Path) | AC-1 |
| [ ] | ~~P-003~~ | | (bỏ: AC-3 đã bị gỡ) | | |

## Điểm chưa rõ cần QC/BA xác nhận
- [ ] Q-01: Requirement không nêu số ngày nghỉ tối đa của một đơn (VP-0xx Boundary). Trả lời: …

## Đối chiếu P → TC
| ID tạm | TC |
|---|---|
| P-001 | |
```

- **Table shapes are parsed** by `npm run coverage:ac` and `validate:naming`: proposal rows `| [ ] | P-xxx | … |`, mapping rows `| P-xxx | TC-…[, TC-…] |`. Do not change them; tables are told apart by shape, not heading.
- **Tick:** `[x]` = approved — only rows ticked `[x]` and not struck are generated into scenarios and counted as "TC thiếu (a)". `[ ]` = postponed: waiting on a question (`(chờ Q-xx)` at the end of the description) or unticked by QC. Skill `test-proposal` ticks rows itself; QC may untick (postpone) or strike (`~~P-xxx~~` with `(QC bỏ: <lý do>)`) any row at any time, and a re-run never changes the tick of an existing row except to apply a newly answered question. Once a row has a TC, unticking or striking it does not remove that TC from the scenario — that goes through Sync Scenario.
- **Questions:** `- [ ] Q-xx: … Trả lời: …`. The box is ticked `[x]` by `test-proposal` once the answer has been applied to the rows; `Trả lời: …` (ellipsis only) means unanswered.
- `Viewpoint` cell: `VP-019, VP-020 (Validation)` — VP IDs from `docs/test-viewpoint.md` and their Viewpoint Type; `AC` cell: `AC-n`, or `—` when the row comes from a viewpoint with no AC behind it. Display and `Non-functional` rows end their description with `(@manual)`.
- **IDs are stable:** P-xxx and Q-xx are never renumbered or reused; new ones take the next free number. A dropped row is struck with its reason: `| [ ] | ~~P-007~~ | | (bỏ: AC-3 đã bị gỡ) | | |`. A row changed by an answer carries `(cập nhật theo Q-xx)` in its description. Questions and QC's `Trả lời:` lines stay as written.
- A re-run **updates** the file, never overwrites it, and never edits scenarios — except adding a missing `**Covers:**` line to an old TC (skill `test-proposal` step 4b) and, in agent `test-advisor` branch B4, appending TCs for approved rows that have none, only on a re-run after QC has reviewed the proposal (existing TCs are never modified). When the KEY already has scenarios, the line right below the title is `> Scenario đã được sinh — QC review xong, chạy lại test-advisor để thêm TC cho hàng đã duyệt; thay đổi khác của đề xuất: chạy sync-scenario.`
- Viewpoints come from `docs/test-viewpoint.md`, shared by every project — never edit it per project. Its numbers (20 record/page, 20 MB, …) are examples only: the real value comes from the requirement, otherwise it becomes a `Q-xx` question.

## `docs/requirements/<KEY>/coverage-report.md` (Test Advisor)

- Regenerated on every run of skill `ac-coverage-report` (command **Test Advisor — Coverage**, or agent `test-advisor`). Figures and ID lists come only from `npm run coverage:ac -- <KEY> --json`, copied verbatim — never recounted by hand. AI judgements (section (b), duplicate verdicts) are labelled "đề xuất". Never "0%" or "100%" when there is no AC source: write "Không có nguồn AC" (status `no-requirement` / `no-ac-ids`) or "Không có AC còn hiệu lực" (`no-active-ac`: every AC is struck).

```markdown
# Coverage report: <KEY>

> Sinh bởi test-advisor-coverage ngày <YYYY-MM-DD>. Các con số lấy từ `npm run coverage:ac -- <KEY>`; mục gắn "đề xuất" là phán đoán của AI, QC quyết định.

## Tổng quan
- Tỷ lệ AC đã bao phủ: <covered>/<total> (<percent>%)  ← hoặc "Không có nguồn AC" / "Không có AC còn hiệu lực"
- AC do AI tách từ mô tả (đã tính vào tỷ lệ, QC kiểm tra): AC-…   ← từ `derivedAcs`; bỏ dòng khi rỗng
- <N> AC chưa có AC-ID, không tính vào tỷ lệ (chạy test-advisor để gán): …   ← từ `unidentifiedAcs`; bỏ dòng khi N = 0 hoặc status là `no-ac-ids`
- TC chưa có Covers (không tính vào tỷ lệ): TC-…   ← bỏ dòng khi rỗng

## AC chưa có TC
- AC-6: <nội dung AC>

## TC thiếu
### (a) Theo đề xuất đã duyệt
- P-004: chưa có TC trong bảng đối chiếu
### (b) Thiếu Viewpoint Type (đề xuất)
- AC-2 (Ngày kết thúc): chỉ có Validation, thiếu Boundary (VP-0xx) — đề xuất

## TC trùng (đề xuất)
| Cặp | Covers | Màn hình | Kết luận | Lý do |
|---|---|---|---|---|
| TC-…-002 ↔ TC-…-003 | AC-2 | /leaves/new | trùng | Steps và dữ liệu giống nhau |

---
Bước tiếp: <nextStep>   ← copy nguyên văn `nextStep` trong JSON của `coverage:ac`
```

- Write `không có` under an empty section instead of dropping it. Without `test-proposal.md`, section (a) reads `Chưa có test-proposal.md — scenario chưa qua Test Advisor.`
- The report never deletes, edits or merges a TC, even a confirmed duplicate.

## `docs/scenarios/<feature>.md` (when sourced from Redmine, not CSV)

- Must still match `docs/test-scenario-template.md` exactly: `## Feature` → `## Page` → `### Test Case` → `**Pre-condition:**` → `**Steps:**` → `**Expected Result:**`. No new top-level sections.
- First line of the file (right after any front content, before `## Feature`) must be the traceability comment:
  `<!-- Source: Redmine <ISSUE-KEY>, app repo <repo-key> @ <branch>/<short-sha> -->`
  This is the only allowed deviation from the plain template — it's an HTML comment, invisible to downstream markdown parsing, never a heading or bullet.
- Test Case ID format: `TC-<ISSUE-KEY>-NNN` (NNN zero-padded 3 digits, sequential per file) — distinguishes Redmine-sourced cases from CSV-sourced `TC-<MODULE>-NNN` at a glance. All ID patterns in one place: `test-naming-convention.md` / `docs/test-naming-convention.md`. A bare `TC-NNN` with no module is never valid.
- Each `### Test Case` title carries exactly one confidence bracket tag right after the ID, before the title text: `[AC]` (requirement-only, not yet/couldn't be source-confirmed), `[AC — needs source confirmation]`, `[AC+Code-confirmed]`, or `[Code-inferred]` (Phase 2 case that exists because of source behavior, not explicit AC). Never leave a Test Case untagged. The kind of check (validation, boundary, permission…) is no longer a title bracket: it is the `**Viewpoint:**` line below.
- Right under the `### Test Case` title, two traceability lines (`docs/test-scenario-template.md`): `**Covers:** AC-n[, AC-m]` — **required** for a case generated from AC, `—` for a case that comes from no AC (e.g. `[Code-inferred]`, viewpoint-only) or from a requirement whose AC section holds only the `No explicit AC field — derived from Description` line; and `**Viewpoint:** VP-xxx[, VP-yyy] (<Viewpoint Type>)` — optional, required for Phase 2 cases. `validate:naming` errors on an AC-ID or VP-ID that does not exist and only warns on a missing `Covers` line, a KEY without `requirement.md`, or a `requirement.md` with no AC IDs yet, so legacy scenarios keep passing CI.
- `⚠️ Implementation mismatch` findings (from `requirement-to-test-scenario`) never go inside a `### Test Case` block — they go as bullet lines in one `## ⚠️ Implementation Mismatches` section at the very end of the file, referencing the Test Case ID:
  `- TC-<ISSUE-KEY>-NNN: requirement says X, source (<file>) shows Y — confirm intended behavior before automating.`
  A Test Case's own `**Expected Result:**` always keeps the requirement's wording verbatim, even when a mismatch is reported for it. Omit the section entirely when there are no mismatches — never an empty heading.
- If the source diff could not be resolved (`diffResolved: false` from `pull-project-source`), the file must carry:
  `<!-- Source diff: not resolved — requirement-only, lower confidence -->`
  immediately below the `Source:` comment line, and every Test Case in the file stays tagged `[AC]` — never silently presented as code-confirmed.
- No selectors, no automation code, no invented edge/negative cases unless grounded in AC or source (Phase 2) — those belong to agent `automation-test-spec` (downstream)

## Git / source access (`pull-project-source`)

- App-under-test clone cache lives only at `.app-under-test/<repo-key>/` (gitignored) — one folder per repo key from `project.config.yaml` → `appsUnderTest.repos`; never clone into any other path in this QA repo, never commit anything under `.app-under-test/`.
- Use `rtk git -C .app-under-test/<repo-key> ...` for `fetch`/`pull`/`diff`/`log`/`branch` (fallback raw `git` when RTK not installed); use raw `git clone`/`git -C ... checkout` only for the two operations `rtk git` doesn't support.
- Diff reads are always `--stat` first, then filtered per-repo via `pathFilters` — never a full unfiltered diff, never a whole-repo read.

## Redmine access (`redmine-requirement-reader`)

- Read-only tools only (`getIssue`, `search`, `getWikiPage(s)`) — never call a write/update Redmine tool from this pipeline.
- Never fetch/download an attachment unless it's the only remaining way to resolve a genuine ambiguity — HTML/attachments are last resort, requirement text + source code come first.
