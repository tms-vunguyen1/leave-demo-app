---
name: setup-project
description: Interview QC to configure this base template for a specific project — fills project.config.yaml, .env, wires the auth flow, cleans stale placeholder boilerplate, and records QC preferences to memory. Use once per new project after cloning the base repo, or re-run to reconfigure.
---

# Setup Project Wizard

This repo is a shared **base template** (CodeceptJS + Playwright). This skill turns it into a working project setup by interviewing QC once, previewing the exact file changes, and only writing after confirm.

## When to Use

- Fresh clone of this base repo, before writing any scenario/test.
- QC wants to reconfigure an already-set-up project (change auth flow, add env, etc.).

## Step 0 — Scan Current State (read-only)

Before asking anything, read:

- **`project.config.yaml`** — project name, apps under test (`appsUnderTest.repos`), diff base branch, auth strategy, workflow prefs (primary source of truth, commit-safe).
- `.env` — If the `.env` file does not exist, automatically create it by copying `.env.sample`. Then interview the QC to collect the required configuration values. If .env already exists, only prompt for missing or unset values without overwriting existing configurations. Secret values (passwords, API keys, tokens, etc.) must never be guessed; leave them blank with a # TODO placeholder for the QC to fill in later.
- `tests/data/test.data.ts` — is `testUsers` already real, and are the generic `users` (`admin`/`customer`) and `testData` (`products`/`orders`) placeholders still present and unused by any test?
- `tests/helpers/auth/` + `tests/helpers/auth.helper.ts` — which auth strategy is active (`AUTH_STRATEGY` / `project.config.yaml` → `auth.strategy`)?
- `config/loadProjectConfig.ts` — runtime loader syncs auth defaults from manifest to env when `.env` omits them.
- `docs/AI-CONFIG.md` — does it already have a project-identity section, or still generic?

Use this to skip questions whose answer is already evident. If most of the above looks already customized (not a fresh clone), ask once: reconfigure everything, or only the parts still missing/placeholder?

## Step 1 — Interview (grouped, `AskUserQuestion`, max 4 per call)

Only ask what Step 0 could not determine.

**Group A — Project identity:** project name, Redmine project key/prefix, app repo(s) under test (git URL + repo key e.g. `web`, `admin`) + default branch + diff base branch per repo.

**Group B — Environment & URL:** `WEBSITE_URL`, `API_URL`, is Basic Auth required.

**Group C — Auth flow:** strategy — `api-cookie` / `ui-form` / `sso` / `none`. If API: login endpoint path and payload shape. If UI form: login page path + field selectors. Test user roles needed (env var names only — never ask for real secret values in chat).

**Group D — Conventions:** primary UI language for assertion text (JP/VN/EN).

**Group E — Workflow preference (feeds memory in Step 4):** CSV-flow vs Redmine-flow as the primary path to a scenario; `/generate` full-flow vs splitting `/generate-spec` + `/validate-spec` + `/run-test`; whether QC typically uses Playwright Codegen + `docs/page-snapshots/`.

**Group F — Redmine/MCP:** confirm `REDMINE_URL` will be set, MCP read-only mode is fine.

## Step 2 — Preview (no writes yet)

Summarize the exact intended change per file, then ask one confirm question ("Apply these changes?") before touching anything:

- **`project.config.yaml`** — project name, Redmine prefix, `appsUnderTest`, `auth.strategy`, `testManagement`, workflow prefs. No secrets in this file.
- **`.env`** — which fields get set; sync `AUTH_STRATEGY`, `AUTH_API_LOGIN_PATH`, `AUTH_COOKIE_NAME`, UI-form env vars from manifest; empty secret fields get `# TODO: set value`.
- **`.env.sample`** — add any field present in real `.env` but missing here, so the sample stays in sync.
- **`tests/helpers/auth/`** — set active strategy via env; for `api-cookie`: confirm `apiLoginPath` in strategy config. For `ui-form`: confirm login path/selectors in `project.config.yaml` + env. For `sso`: leave stub in `strategies/sso.ts` with TODO for QC. For `none`: no login wiring needed.
- **`tests/data/test.data.ts`** — remove unused generic placeholders if any; extend `testUsers` with roles from Group C.
- **`docs/AI-CONFIG.md`** — add/update a short "Thông tin dự án" section near the top (project name, Redmine key, base URL, auth strategy summary) so future AI sessions in this repo don't need to re-derive this.
- **`README.md`** — update project name/description if still the generic base-template text.

## Step 3 — Apply

Only after QC confirms the preview: write each file with Edit/Write. Do not batch past the confirm gate — if QC only confirms part of the list, apply only that part.

## Step 4 — Record Memory

Follow this project's existing memory format (see `user_profile.md` / `project_workflow.md` in the memory dir for the exact frontmatter shape: `name`, `description`, `metadata: {node_type: memory, type: ..., originSessionId: ...}`).

- **Project memory** (create/update, e.g. `current_project_setup.md`): project name, Redmine key, chosen auth strategy — with **Why:** = QC's setup decision. Point to `project.config.yaml` for details; do not duplicate values.
- **Feedback/preference memory** (create/update, e.g. `qc_workflow_preference.md`): the Group E answers — CSV vs Redmine-flow preference, full-flow vs split-step preference, Codegen/page-snapshot usage habit.
- **Do not** duplicate `.env` values, code, or file contents into memory — memory holds the *decision and why*, not the config value itself.
- Add one-line pointers for any new memory file to `MEMORY.md`.

## Rules

- Never invent or guess secret values (passwords, API keys, tokens) — leave blank with a `# TODO` marker.
- Never delete generic test-data objects without asking first — confirm as part of Step 2's preview, not silently.
- Never skip the Step 2 confirm gate, even on a re-run.
- If Group C reports SSO, do not fabricate a login implementation — flag `strategies/sso.ts` for QC to implement.
- Never put secrets in `project.config.yaml` — only in `.env`.

## Quality Checklist

- No question asked whose answer was already determinable from Step 0's scan.
- `project.config.yaml` updated and consistent with `.env` auth-related keys.
- `.env.sample` and `.env` have the same set of keys after apply (no drift left behind).
- No generic placeholder remains unless QC explicitly chose to keep it.
- `docs/AI-CONFIG.md` project-identity section is present and matches what was actually applied.
- New/updated memory files contain decisions and "why", not raw config values.
