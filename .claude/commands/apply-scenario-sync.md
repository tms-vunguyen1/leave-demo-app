---
model: sonnet
---

# Apply Scenario Sync

Apply **QC-approved** changes from a scenario gap report to `docs/scenarios/*.md`. Run only **after** QC reviewed `scenario-gap-report.md` or `sync-gap-report.md`.

Does **not** run tests or update Page Objects — follow with **Review Scenario**, **Check Coverage**, then **Generate Spec** or manual test edits.

## When to use

- Gap report from **Sync Scenario** has QC decisions marked (see below).
- QC explicitly asks to update scenario files — not during the compare pass.

## QC approval format (in gap report)

QC edits the gap file and marks each proposed item:

```markdown
- [x] GAP-001 | UNCOVERED_AC | Add TC-HAIJ-123-004 for new email validation
- [ ] GAP-002 | ORPHAN_SCENARIO_CASE | TC-HAIJ-123-003 — keep for regression
```

Or a section:

```markdown
## QC decisions
- APPROVE: GAP-001, GAP-003
- REJECT: GAP-002
```

Only items marked **APPROVE** / checked `[x]` on **Proposed changes** may be implemented.

**Decision table (by gap code)** — Apply uses the table below to choose each action; a ticked item outside the edit rows is rejected, with the reason logged in `## Sync applied`:

| Code | Apply action |
|------|--------------|
| `UNCOVERED_AC` | Add a case or extend Steps/Expected |
| `CHANGED_BEHAVIOR`, `STALE_SOURCE_COMMENT` | Edit the case per the approved text |
| `ORPHAN_SCENARIO_CASE` | Do what QC wrote: remove, rewrite, or tag `@manual` |
| `AUTHORITY_CONFLICT`, `AMBIGUOUS_LINK`, `ORPHAN_FILE` | Reject unless QC's note names the winner / canonical file — then apply that |
| `IMPLEMENTATION_MISMATCH` | Reject — dev/QC triage, not a scenario edit |
| `MISSING_SCENARIO` | Reject → **Generate Scenario from Requirement** or a manual scenario; Apply only edits existing scenario files |
| `MISSING_REQUIREMENT` | Reject → QC adds `requirement.md`, re-run **Sync Scenario** |

An ID both checked `[x]` and listed under `REJECT` → skip it and ask QC.

What each code means for QC — meaning, blocking level, which codes Apply may act on: `docs/scenario-sync-reference.md`.

## AI tasks

1. Read skill **`sync-scenario`** Phase B rules + `requirement-scenario-convention.md`.
2. Parse approved IDs from the gap report path QC provides; skip any ID already listed as applied (APPLY IDs) under that report's `## Sync applied` — a re-run must not apply an item twice. An ID logged there only as rejected stays eligible, so QC can fix its note and re-run.
3. Update only the listed `docs/scenarios/<slug>.md` files — AC-first wording, preserve ID scheme `TC-<ISSUE-KEY>-NNN`.
4. Do **not** change Expected Result to match app code without QC direction.
5. Append a short `## Sync applied` note at the bottom of the gap report (date, files touched, APPLY IDs,
   plus any `@TC-<ID>` tag left dangling in `tests/e2e/**` by a removed/renumbered case — report, do not edit).
6. Suggest: **Review Scenario** → **Check Coverage** → **Generate Spec** (if automation must catch up).

## Related

- **Sync Scenario** — compare only (writes gap report)
- **Review Scenario** · **Check Coverage** · **Generate Spec**