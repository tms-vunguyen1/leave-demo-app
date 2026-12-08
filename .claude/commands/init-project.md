---
model: sonnet
---

# Init Project

Interview QC and configure this base template for a specific project by following `@.claude/skills/setup-project/SKILL.md`.

## When to use

- Right after cloning this base repo for a new project (before writing any scenario/test).
- Re-running later to reconfigure (e.g. auth flow changed, new environment added).

## How to use

1. Run this command from the Command Palette: **Init Project** (file: `.claude/commands/init-project.md`).
2. Answer the grouped questions (project identity, environment/URL, auth flow, conventions, workflow preference, Redmine/MCP).
3. Review the preview of file changes and confirm before anything is written.

## AI tasks

- Follow `@.claude/skills/setup-project/SKILL.md` step by step: scan → interview → preview → apply (only after confirm) → record memory.
- Never overwrite `.env`/config files without an explicit confirm step.
- Never guess secrets (passwords, API keys) — leave them blank with a `# TODO` marker for QC to fill.

## Related

- Skill: `@.claude/skills/setup-project/SKILL.md`
- Manual fallback: `README.md` section "Cấu hình môi trường"
- Next step: `Generate Test Scenario` / `Generate Scenario from Requirement`
