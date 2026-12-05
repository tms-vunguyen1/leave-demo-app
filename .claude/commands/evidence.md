---
model: haiku
---

# Evidence

Record viewer-facing evidence (mp4 + screenshots + runbook) from the existing E2E tests.

## When to use

- A reviewer, customer or UAT needs proof that a feature works.
- Attaching evidence to a PR or a hand-off.

## How to use

1. Know which tag to record: a TC (`@TC-…`), a group (`@smoke`) or a feature slug.
2. Run this command — AI follows skill **`evidence`** (`.claude/skills/evidence/SKILL.md`).

---

## AI tasks

- Read skill `evidence` first.
- Check `ffmpeg` is installed; run `npm run evidence -- @<tag>`.
- Report the paths of `output/evidence/index.md` and each TC's mp4 + runbook, and which TCs failed.
- Do **not** modify tests or commit anything.

---

## Related commands

- **run-test** — ordinary run (no evidence)
- **report** — Allure report
- **fail-test-report** — triage of failing TCs
