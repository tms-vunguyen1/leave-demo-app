---
model: haiku
---

# Commit

Create a git commit following the project's convention: `feat(<ISSUE-KEY>): <subject>` when tied to a Redmine issue, otherwise a standard Conventional Commit.

## When to use

- Committing work done on a `feature/<ISSUE-KEY>` branch.
- Committing any other change that needs a properly-formatted commit message.

## How to use

1. (Optional) Provide a Redmine issue key — otherwise it's auto-detected from the current branch name if it matches `feature/<ISSUE-KEY>`.
2. Run this command from the Command Palette: `Commit`.

## AI tasks

- Follow `@.claude/skills/git-workflow/SKILL.md` for the Redmine ID detection order and message format.
- Run `git status` and `git diff` to see what changed. Stage specific files by name — never blind `git add -A`/`git add .`. If something looks like it might contain a secret, check its contents before staging.
- Determine Redmine ID: explicit input → current branch name (`feature/<ISSUE-KEY>` pattern) → none.
- Build the message:
  - Redmine ID known: `feat(<ISSUE-KEY>): <subject>`
  - No Redmine ID: `<type>: <subject>` (type = `feat`/`fix`/`refactor`/`docs`/`test`/`chore`, whichever matches the actual change)
- Commit via heredoc, ending with `Co-Authored-By: Claude <noreply@anthropic.com>`. Never `--no-verify`, never `--amend`.
- Run `git status` after to confirm the commit succeeded.

## Related

- Skill: `@.claude/skills/git-workflow/SKILL.md`
- Typically follows: `Create Branch`
