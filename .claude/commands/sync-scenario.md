---
model: sonnet
---

# Sync Scenario

Compare **requirement** vs existing **markdown scenario** (`docs/scenarios/`). Write a gap report for QC — **do not** edit scenarios or automation in this command.

Use when the client changed spec, Redmine is stale, or before re-syncing automation for an **epic**.

## When to use

- Spec changed offline but Redmine was not updated.
- Epic regression: verify all issues under an epic still match scenarios.
- Before **generate-spec** / large **fix-rerun** after requirement churn.

**Not for:** scenario ↔ test code — use **Check Coverage** (`coverage-checker`).

## How to use

1. Provide **scope**: single issue key (`HAIJ-123`) or **epic** key (`HAIJ-100`).
2. Choose **requirement authority** (tell AI explicitly):
   - `redmine-refresh` — pull latest Redmine into `docs/requirements/<KEY>/requirement.md`
   - `local-requirement` — use on-disk `requirement.md` only
   - `spec-delta` — also read `docs/requirements/<KEY>/spec-delta.md`
   - `pasted` — paste updated AC in chat
3. For epic: if Redmine cannot list children, paste the child issue keys.
4. Run from Command Palette: **Sync Scenario**.

## AI tasks

1. Read skill **`sync-scenario`** and template `docs/scenario-sync-gap-template.md` (code/status meanings for QC: `docs/scenario-sync-reference.md`).
2. Resolve scope (issue or epic + children).
3. Load requirement per authority mode (`redmine-requirement-reader` only when `redmine-refresh`).
4. Find linked `docs/scenarios/*.md` via `<!-- Source: Redmine … -->` or `TC-<ISSUE-KEY>-*`.
5. Write gap report:
   - Issue: `docs/requirements/<ISSUE-KEY>/scenario-gap-report.md`
   - Epic: `docs/requirements/<EPIC-KEY>/sync-gap-report.md` (+ optional `epic-scope.md`)
   - If a report already carries QC decisions, write a dated copy instead of overwriting it.
6. **Do not** modify `docs/scenarios/` or `tests/e2e/`.
7. Tell QC next steps:

```text
QC đọc gap report → đánh dấu quyết định trong file
  → Apply Scenario Sync (chỉ mục đã duyệt)
  → Review Scenario
  → Check Coverage
  → Generate Spec / sửa test thủ công
```

## Related

- **Apply Scenario Sync** — apply QC-approved gap items to `docs/scenarios/`
- `docs/scenario-sync-reference.md` — gap codes, sync status values, authority modes, Gap ID rules
- **Generate Scenario from Requirement** — tạo scenario mới khi `MISSING_SCENARIO`
- **Review Scenario** · **Check Coverage** · **Generate Spec**