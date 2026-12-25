---
model: sonnet
---

# Test Advisor

One entry point for a KEY whose `docs/requirements/<KEY>/requirement.md` is already in the repo (Redmine pulled earlier, CSV or handwritten). It detects whether the KEY already has TCs and routes:

- **No TC yet** → test proposal → scenario → AC coverage.
- **Has TCs** → assigns missing AC IDs, adds `**Covers:**` to old TCs whose AC is clear, creates or updates `test-proposal.md` mapped to the existing TCs, on a re-run after QC has reviewed `test-proposal.md`, appends TCs for its approved (`[x]`) rows that have none, then measures AC coverage; no `test-proposal.md` needed beforehand.

To pull the requirement from Redmine first, use **Generate Scenario from Requirement** instead — it runs the same agent.

## How to use

1. Provide the **KEY**.
2. Run **Test Advisor** from the Command Palette.

## AI tasks

1. No `requirement.md` → stop and tell QC to create it (or run **Generate Scenario from Requirement**).
2. Apply agent **`test-advisor`** (`.claude/agents/test-advisor.md`) for `<KEY>`, without a source result.
3. Relay the agent's final report, including which branch it took.

## Related

- **Test Advisor — Proposal** / **Test Advisor — Coverage** — run one step alone
- **Sync Scenario** — when the requirement or Redmine changed: add TCs for AC that have no proposal row
