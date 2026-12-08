# Template — Scenario sync gap report

Used for output of skill `sync-scenario`. Copy the structure below; AI fills real content. **Do not** edit `docs/scenarios/` when only generating this report.

**What each gap code / sync status / authority mode means:** [scenario-sync-reference.md](scenario-sync-reference.md) — the single reference for readers of the report (written in Vietnamese for QC). This file describes the **structure** only.

---

```markdown
# Scenario sync gap report

_Gap code, sync status & authority: [docs/scenario-sync-reference.md](../../scenario-sync-reference.md)_

| Field | Value |
|-------|--------|
| Scope | `<ISSUE-KEY>` or Epic `<EPIC-KEY>` |
| Requirement authority | `redmine-refresh` \| `local-requirement` \| `spec-delta` \| `pasted` |
| Generated | `<YYYY-MM-DD>` |
| Scenario file(s) | `docs/scenarios/<slug>.md` (or _MISSING_) |

## Sync status

`✅ in sync` | `⚠️ drift (non-blocking)` | `❌ drift (blocking automation)` | `⛔ not assessed`

_Pick from gap codes present (severity table: [scenario-sync-reference.md](../../scenario-sync-reference.md#2-sync-status-trạng-thái-của-báo-cáo)): no gaps → `✅`; only
`ORPHAN_SCENARIO_CASE` / `STALE_SOURCE_COMMENT` / `IMPLEMENTATION_MISMATCH` → `⚠️`; any of
`UNCOVERED_AC` / `CHANGED_BEHAVIOR` / `MISSING_SCENARIO` / `ORPHAN_FILE` / `AMBIGUOUS_LINK` /
`AUTHORITY_CONFLICT` → `❌`; `MISSING_REQUIREMENT` → `⛔`. Partial epic run: record the sync status of each assessed issue and list the unassessed issues separately._

_Gap ID: per-issue reports use `GAP-001`; epic aggregate reports must use `GAP-<ISSUE-KEY>-001` to avoid collisions ([details](../../scenario-sync-reference.md#5-gap-id))._

## Summary

| Gap code | Count |
|----------|------:|
| UNCOVERED_AC | 0 |
| ORPHAN_SCENARIO_CASE | 0 |
| CHANGED_BEHAVIOR | 0 |
| STALE_SOURCE_COMMENT | 0 |
| MISSING_SCENARIO | 0 |
| MISSING_REQUIREMENT | 0 |
| ORPHAN_FILE | 0 |
| AMBIGUOUS_LINK | 0 |
| IMPLEMENTATION_MISMATCH | 0 |
| AUTHORITY_CONFLICT | 0 |

## Per-issue detail

### `<ISSUE-KEY>` — <title>

**Requirement:** `docs/requirements/<ISSUE-KEY>/requirement.md`  
**Scenario:** `docs/scenarios/<slug>.md`

| Gap ID | Req / AC excerpt | Scenario `TC-…` | Gap type | Proposed change |
|--------|------------------|-----------------|----------|-----------------|
| GAP-001 | … | TC-XXX-001 | CHANGED_BEHAVIOR | Update Expected: … |

## Automation impact

Fill only when a change would delete or renumber a `TC-…` and `testManagement.linkTagToCaseId: true`.
Tags `@TC-<ID>` in the files below become orphan tags after Apply — **do not** edit them in this step.

| Gap ID | Affected TC | Test file with tag |
|--------|-------------|----------------------|
| GAP-00x | TC-XXX-003 | `tests/e2e/features/<feature>/<feature>_test.ts` |

## Proposed changes (QC approve before Apply)

Required 3-field format — **Apply Scenario Sync uses the decision table (by gap code)** to choose the action; missing code cannot be applied
([code list](../../scenario-sync-reference.md#1-gap-code-mã-loại-lệch)):
`- [ ] <GAP-ID> | <GAP_CODE> | <change description>`

- [ ] GAP-001 | UNCOVERED_AC | Add TC-XXX-004 for …
- [ ] GAP-002 | CHANGED_BEHAVIOR | Change Expected of TC-XXX-002 to …
- [ ] GAP-003 | MISSING_REQUIREMENT | _Apply will reject — QC adds requirement.md then re-run Sync_

## QC decisions

_(QC fills after review — or mark `[x]` on each Proposed changes line)_

- APPROVE:
- REJECT:

## Notes

- History / superseded AC from requirement:
- Open `## ⚠️ Implementation Mismatches` in scenario (if any):

---

**Footer:** Scenario files were **NOT** modified in the Sync Scenario run.  
**Next:** Apply Scenario Sync (approved only) → Review Scenario → Check Coverage → Generate Spec.
```

## `spec-delta.md` (optional)

When Redmine is stale, QC may add a file next to the requirement:

`docs/requirements/<ISSUE-KEY>/spec-delta.md`

```markdown
# Spec delta (offline change)

## Changed / added AC
- …

## Removed / deprecated
- …

## Source
- Email from client YYYY-MM-DD / Figma / wiki link (no secrets)
```

Run **Sync Scenario** with authority `spec-delta`.