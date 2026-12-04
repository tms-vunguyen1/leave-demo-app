---
name: git-workflow
description: Branch naming and commit message convention for this project. When work is tied to a Redmine issue, branch is feature/<ISSUE-KEY> and commit message is feat(<ISSUE-KEY>): <subject>. Use when creating a branch or writing a commit message.
model: haiku
---

# Git Workflow Convention

## Branch Naming

- **Has a Redmine issue key** (e.g. `HAIJ-123`): branch name is exactly `feature/<ISSUE-KEY>` — no extra words, case preserved as the issue key appears in Redmine.
  - Example: issue `HAIJ-123` → `feature/HAIJ-123`
- **No Redmine issue key**: ask the user for a short kebab-case description, branch name is `feature/<description>` (e.g. `feature/fix-login-timeout`). Never invent an issue key.
- Before creating/switching branch: run `git status`. If there are uncommitted changes, stop and ask whether to commit/stash first — never discard.

## Commit Message

Conventional Commits format, one line subject (+ body only if the "why" isn't obvious):

- **Has a Redmine issue key** (explicit input, or detected from the current branch name matching `feature/<ISSUE-KEY>`): type is always `feat`, scope is the issue key:
  `feat(<ISSUE-KEY>): <subject>`
  Example: `feat(HAIJ-123): add visa field validation to quick resume`
- **No Redmine issue key**: standard Conventional Commit, no scope, type chosen by what actually changed (`feat`/`fix`/`refactor`/`docs`/`test`/`chore`):
  `<type>: <subject>`

## Redmine ID Detection

Priority order:
1. Issue key explicitly given by the user for this action.
2. Current branch name, if it matches `feature/<ISSUE-KEY>` (regex like `^feature/([A-Za-z]+-[0-9]+)$`).
3. Otherwise: no Redmine ID — use the no-scope commit format.

## Safety

Follow the project's standard git safety rules for every commit:
- Only commit when the user explicitly asks.
- Stage specific files by name — never blind `git add -A`/`git add .`.
- Never `--no-verify`, never `--amend` (always a new commit), never force-push.
- Pass the commit message via heredoc, ending with:
  `Co-Authored-By: Claude <noreply@anthropic.com>`
- Run `git status` after committing to confirm.

## Quality Checklist

- Branch name is `feature/<ISSUE-KEY>` exactly when an issue key is known — no prefix drift (`feat/`, `feature-`, etc.)
- Commit type is `feat` with scope `<ISSUE-KEY>` whenever a Redmine ID is known, even if the change itself reads more like a fix/refactor — the ticket is the unit of tracking here, not the commit's technical nature.
- No Redmine ID fabricated when none was given or detectable from the branch.
- Subject line is imperative, concise, describes the "why" when not obvious from the diff.
