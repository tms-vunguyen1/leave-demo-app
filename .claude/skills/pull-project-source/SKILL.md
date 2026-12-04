---
name: pull-project-source
description: Clones or updates app repo(s) under test, checks out the branch tied to a requirement, detects the framework (Vue/React/Nuxt), and produces a token-cheap scoped git diff. Supports multiple repos via project.config.yaml appsUnderTest.repos. Use before generating a Test Scenario from a Redmine requirement.
model: sonnet
---

# Pull Project Source

Get a working copy of the app under test, on the right branch, with a cheap
scoped diff — without ever reading the whole repo or whole diff.

Local cache root: **`.app-under-test/<repo-key>/`** — one folder per registered repo.

## When to Use

- Orchestrator command `generate-scenario-from-requirement`, step 2.
- User asks "check the actual app code for issue X" / "what changed for this ticket".
- Never invoked on its own to produce a scenario — it only produces source context for `requirement-to-test-scenario`.

## Config (read first)

Read **`project.config.yaml`** at repo root → `appsUnderTest`:

- `appsUnderTest.default` — repo key used when user omits `repoKey` / `repoUrl` (e.g. `web`).
- `appsUnderTest.repos.<key>.url` — git URL for that app.
- `appsUnderTest.repos.<key>.defaultBranch` — fallback when branch auto-resolution fails (still ask user before using silently).
- `appsUnderTest.repos.<key>.diffBaseBranch` — base for diff (default `main`; use `develop` for GitFlow).
- `appsUnderTest.repos.<key>.pathFilters` — path prefixes to keep from `--stat` output.

**Multi-repo:** each key in `repos` maps to `.app-under-test/<key>/`. When a requirement targets a specific app (admin vs web), pass `repoKey` explicitly.

If `project.config.yaml` is missing or fields empty, ask user once and suggest running **Init Project**.

## Inputs

- `repoKey` — optional, key from `appsUnderTest.repos` (e.g. `web`, `admin`). Defaults to `appsUnderTest.default`.
- `repoUrl` — optional; resolved from `repos[repoKey].url`. Required on first use if config has no URL for that key.
- `branch` — optional, auto-resolved from `issueKey` if omitted.
- `issueKey` — optional, used for branch auto-resolution (e.g. `HAIJ-123`).

## Git command helper (RTK optional)

RTK is optional per README. Prefer `rtk git` when available; fall back to raw `git`:

```bash
# Wrapper logic — use in shell steps:
if command -v rtk >/dev/null 2>&1; then
  GIT="rtk git"
else
  GIT="git"
fi
$GIT -C .app-under-test/<repo-key> fetch
```

Always use **raw `git`** for `clone` and `checkout` (RTK has no these subcommands).

## Process

1. **Resolve repo key and URL.**
   - `repoKey` = input → else `appsUnderTest.default` → else ask user.
   - `repoUrl` = input → else `repos[repoKey].url` → else ask user (first-time setup).
   - Load per-repo settings: `defaultBranch`, `diffBaseBranch`, `pathFilters` from `repos[repoKey]`.
2. **Resolve clone path.** Local cache lives at `.app-under-test/<repo-key>/` inside this QA repo. This QA repo and the app-under-test repo are always separate — never assume the current shell cwd is the app.
   - If the path exists and `git -C <path> remote get-url origin` matches `repoUrl`: reuse it.
   - If it exists with a **different** remote: stop and ask the user to resolve (pick another `repoKey` or remove stale cache manually) — never delete or overwrite.
   - If it doesn't exist: `git clone <repoUrl> .app-under-test/<repo-key>`.
3. **Update.** For an existing clone: fetch + pull using the RTK/raw-git wrapper above.
4. **Resolve branch** if not given:
   - Try matching `issueKey` against `git branch -r` names.
   - If no match, try `git log --all --grep=<issueKey> --oneline` and derive the branch from a matching commit.
   - If still unresolved: **ask the user for the branch name explicitly** — never default silently to `main` unless user confirms `defaultBranch` for this repo key.
5. **Checkout.** `git -C <path> checkout <branch>`.
6. **Detect framework.** Read `<path>/package.json` dependencies for `vue`/`nuxt`/`react`/`next`; note the package manager (lockfile present).
7. **Scoped diff.**
   - Resolve `baseBranch` from `repos[repoKey].diffBaseBranch` (fallback `main`).
   - Run diff with RTK/raw-git wrapper: `git -C <path> diff origin/<baseBranch>...<branch> --stat` first — never a raw full diff.
   - Keep only paths matching `pathFilters` for this repo key.
   - Drop lockfiles, snapshots, and generated files. Never read anything under `node_modules/`, `dist/`, `build/`, `.next/`, `.nuxt/`, `.output/`, `coverage/` even if a stray match slips through the allowlist.
   - Do **not** read full file bodies in this skill — return only the changed-file path list + stat. Full reads happen later in `requirement-to-test-scenario`, and only for files the requirement actually references.
8. **Route → file map (lightweight, no AST).** Grep for the route table so the downstream skill doesn't have to guess:
   - Vue (non-Nuxt): `grep -rn "path:" src/router` for the routes file → match `path` to `component`.
   - Nuxt: file-based — `pages/foo/bar.vue` **is** the route `/foo/bar` (and `pages/foo/[id].vue` → `/foo/:id`). No route-table file to grep.
   - React Router: `grep -rn "<Route" src/router` or wherever `<Routes>`/`createBrowserRouter` is defined.
   - Next.js: file-based — `pages/foo/bar.tsx` or `app/foo/bar/page.tsx` → `/foo/bar`, same idea as Nuxt.
   - If no route can be matched to the requirement's feature/page keyword by name, return `routeResolved: false` for that entry rather than guessing a path.

## Output

Return a short structured block:

```
repoKey: <key>
workingDir: .app-under-test/<repo-key>
framework: <vue|nuxt|react|next|unknown>
branch: <branch>
diffBaseBranch: <base>
changedFiles: [<path>, ...]
routeMap: [{ route: <path>, component: <file> }, ...]  # only entries actually matched, no guesses
diffResolved: true|false
```

`diffResolved: false` means no branch could be matched — the downstream skill must know this and generate at lower confidence (requirement-only). An empty/partial `routeMap` is normal — `requirement-to-test-scenario` falls back to filename/keyword matching for anything not resolved here.

## Quality Checklist

- Never assumes the current shell cwd is the app under test.
- Never overwrites/deletes a clone directory with a mismatched remote — asks instead.
- Cache path is always `.app-under-test/<repo-key>/` — never clone elsewhere in this QA repo.
- Uses per-repo `diffBaseBranch` from `project.config.yaml`, not hardcoded `main`.
- Falls back to raw `git` when RTK is not installed.
- No full-diff or whole-repo reads; `--stat` first, then path-filtered only.
- Branch resolution failure is reported explicitly, never silently guessed.
- Route → file matches are only reported when found by grep/file-convention — never a guessed path.
- No reads under `node_modules/`, `dist/`, `build/`, `.next/`, `.nuxt/`, `.output/`, `coverage/`.
