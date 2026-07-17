---
name: pull-project-source
description: Clones or updates the frontend repo under test, checks out the branch tied to a requirement, detects the framework (Vue/React/Nuxt), and produces a token-cheap scoped git diff. Use before generating a Test Scenario from a Redmine requirement, or whenever you need to inspect actual FE code changes for a ticket.
---

# Pull Project Source

Get a working copy of the frontend repo, on the right branch, with a cheap
scoped diff — without ever reading the whole repo or whole diff.

## When to Use

- Orchestrator command `generate-scenario-from-requirement`, step 2.
- User asks "check the actual FE code for issue X" / "what changed for this ticket".
- Never invoked on its own to produce a scenario — it only produces source context for `requirement-to-test-scenario`.

## Inputs

- `repoUrl` — required the first time this repo is used, optional afterward (cache reused).
- `branch` — optional, auto-resolved from `issueKey` if omitted.
- `issueKey` — optional, used for branch auto-resolution (e.g. `HAIJ-123`).

## Process

1. **Resolve clone path.** Local cache lives at `.fe-source/<repo-name>/` inside this QA repo (`<repo-name>` derived from the URL). This QA repo and the FE app repo are always separate — never assume the current shell cwd is the FE app.
   - If the path exists and `git -C <path> remote get-url origin` matches `repoUrl`: reuse it.
   - If it exists with a **different** remote: stop and ask the user to resolve/pick a different cache path — never delete or overwrite.
   - If it doesn't exist: `git clone <repoUrl> .fe-source/<repo-name>`.
2. **Update.** For an existing clone: `rtk git -C .fe-source/<repo-name> fetch` then `rtk git -C .fe-source/<repo-name> pull`.
3. **Resolve branch** if not given:
   - Try matching `issueKey` against `git branch -r` names.
   - If no match, try `git log --all --grep=<issueKey> --oneline` and derive the branch from a matching commit.
   - If still unresolved: **ask the user for the branch name explicitly** — never default silently to `main`.
4. **Checkout.** `git -C <path> checkout <branch>` — use raw `git`, not `rtk git` (it has no `clone`/`checkout` subcommand).
5. **Detect framework.** Read `<path>/package.json` dependencies for `vue`/`nuxt`/`react`/`next`; note the package manager (lockfile present).
6. **Scoped diff.**
   - `rtk git -C <path> diff origin/main...<branch> --stat` first — never a raw full diff.
   - Keep only paths under `src/pages`, `src/views`, `src/router`, `src/components`, `src/app`.
   - Drop lockfiles, snapshots, and generated files. Never read anything under `node_modules/`, `dist/`, `build/`, `.next/`, `.nuxt/`, `.output/`, `coverage/` even if a stray match slips through the allowlist.
   - Do **not** read full file bodies in this skill — return only the changed-file path list + stat. Full reads happen later in `requirement-to-test-scenario`, and only for files the requirement actually references.
7. **Route → file map (lightweight, no AST).** Grep for the route table so the downstream skill doesn't have to guess:
   - Vue (non-Nuxt): `grep -rn "path:" src/router` for the routes file → match `path` to `component`.
   - Nuxt: file-based — `pages/foo/bar.vue` **is** the route `/foo/bar` (and `pages/foo/[id].vue` → `/foo/:id`). No route-table file to grep.
   - React Router: `grep -rn "<Route" src/router` or wherever `<Routes>`/`createBrowserRouter` is defined.
   - Next.js: file-based — `pages/foo/bar.tsx` or `app/foo/bar/page.tsx` → `/foo/bar`, same idea as Nuxt.
   - If no route can be matched to the requirement's feature/page keyword by name, return `routeResolved: false` for that entry rather than guessing a path.

## Output

Return a short structured block:

```
workingDir: .fe-source/<repo-name>
framework: <vue|nuxt|react|next|unknown>
branch: <branch>
changedFiles: [<path>, ...]
routeMap: [{ route: <path>, component: <file> }, ...]  # only entries actually matched, no guesses
diffResolved: true|false
```

`diffResolved: false` means no branch could be matched — the downstream skill must know this and generate at lower confidence (requirement-only). An empty/partial `routeMap` is normal — `requirement-to-test-scenario` falls back to filename/keyword matching for anything not resolved here.

## Quality Checklist

- Never assumes the current shell cwd is the FE app under test.
- Never overwrites/deletes a clone directory with a mismatched remote — asks instead.
- No full-diff or whole-repo reads; `--stat` first, then path-filtered only.
- Branch resolution failure is reported explicitly, never silently guessed.
- Route → file matches are only reported when found by grep/file-convention — never a guessed path.
- No reads under `node_modules/`, `dist/`, `build/`, `.next/`, `.nuxt/`, `.output/`, `coverage/`.
