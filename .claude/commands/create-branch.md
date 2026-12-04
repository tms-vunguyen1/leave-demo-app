---
model: haiku
---

# Create Branch

Create a new git branch following the project's naming convention: `feature/<ISSUE-KEY>` when tied to a Redmine issue, otherwise `feature/<description>`.

## When to use

- Starting work on a Redmine issue (e.g. after `Generate Scenario from Requirement`, or before writing automation/implementation code for a ticket).
- Starting work with no ticket — just need a properly-named feature branch.

## How to use

1. Provide a Redmine issue key (e.g. `HAIJ-123`) if this work is tied to one. If not, provide a short description instead.
2. Run this command from the Command Palette: `Create Branch`.

## AI tasks

- Follow `@.claude/skills/git-workflow/SKILL.md` for naming rules.
- Run `git status` first. If there are uncommitted changes, stop and ask the user whether to commit/stash before switching branches — never discard work.
- Has issue key → `git checkout -b feature/<ISSUE-KEY>`.
- No issue key → ask for a short kebab-case description, then `git checkout -b feature/<description>`.
- Report the branch created and current `git status`.

## Related

- Skill: `@.claude/skills/git-workflow/SKILL.md`
- Next step: `Commit` (uses the same issue key, detected from this branch name)
