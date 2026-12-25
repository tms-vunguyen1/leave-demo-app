---
name: setup-project
description: Interview QC to configure this base template for a specific project — fills project.config.yaml, .env, wires the auth flow, cleans stale placeholder boilerplate, and records QC preferences to memory. Use once per new project after cloning the base repo, or re-run to reconfigure.
model: sonnet
---

# Setup Project Wizard

This repo is a shared **base template** (CodeceptJS + Playwright). This skill turns it into a working project setup by interviewing QC once, previewing the exact file changes, and only writing after confirm.

## When to Use

- Fresh clone of this base repo, before writing any scenario/test.
- QC wants to reconfigure an already-set-up project (change auth flow, add env, etc.).

---

# Step 0 — Scan Current State (read-only)

Before asking anything, read:

- **`project.config.yaml`** — project name, apps under test (`appsUnderTest.repos`), diff base branch, auth strategy, workflow prefs (primary source of truth, commit-safe).
- `.env` — If the `.env` file does not exist, automatically create it by copying `.env.sample`. Then interview the QC to collect the required configuration values. If .env already exists, only prompt for missing or unset values without overwriting existing configurations. Secret values (passwords, API keys, tokens, etc.) must never be guessed; leave them blank with a `# TODO` placeholder for the QC to fill in later.
- `tests/data/test.data.ts` — is `testUsers` already real, and are the generic `users` (`admin`/`customer`) and `testData` (`products`/`orders`) placeholders still present and unused by any test?
- `tests/helpers/auth/` + `tests/helpers/auth.helper.ts` — which auth strategy is active (`AUTH_STRATEGY` / `project.config.yaml` → `auth.strategy`)?
- `config/loadProjectConfig.ts` — runtime loader syncs auth defaults from manifest to env when `.env` omits them.
- `docs/AI-CONFIG.md` — does it already have a project-identity section, or still generic?

Use this to skip questions whose answer is already evident. If most of the above looks already customized (not a fresh clone), ask once: reconfigure everything, or only the parts still missing/placeholder?

---

# Step 1 — Interview (grouped, `AskUserQuestion`, max 4 per call)

Only ask what Step 0 could not determine.

### Group A — Project identity

- Project name.
- Redmine project key/prefix.
- App repo(s) under test (git URL + repo key such as `web`, `admin`).
- Default branch.
- Diff base branch per repository.

### Group B — Environment & URL

- `WEBSITE_URL`
- `API_URL`
- Is Basic Auth required?

### Group C — Auth flow

Strategy:

- `api-cookie`
- `ui-form`
- `sso`
- `none`

If API:

- Login endpoint path.
- Payload shape.

If UI Form:

- Login page path.
- Username selector.
- Password selector.
- Submit selector.

Test user roles needed (environment variable names only — never ask for actual credentials). Each role is written to `project.config.yaml` → `auth.roles` as `usernameEnv` + `passwordEnv`; session reuse uses Playwright `storageState` (`auth.sessionCache`).

Session check endpoint (`auth.validatePath`): an endpoint that answers 2xx only while logged in (e.g. `/api/me`). Ask for it whenever `auth.sessionCache` stays on — without it a session the server has already dropped is reused from cache and every scenario of that role fails; `npm run validate:config` warns when it is empty. If the app has none, leave it empty and tell QC to run `npm run auth:clear-cache` after each deploy.

### Group D — Conventions

- Primary UI language for assertion text (`JP` / `VN` / `EN`).
- Preferred language for AI-generated content and responses:
  - `EN`
  - `JA`
  - `VI`

The selected AI language becomes the default language for this repository and should be used by all future AI skills unless the user explicitly overrides it.

This applies to:

- Requirement analysis
- Requirement clarification
- Test scenario generation
- Test case generation
- Automation code generation
- Bug reports
- Test reports
- Code review comments
- Pull Request summaries
- Documentation
- Commit summaries
- General AI responses

### Group E — Workflow preference (feeds memory in Step 4)

- CSV-flow vs Redmine-flow as the primary source of test scenarios.
- `/generate` full-flow vs `/generate-spec` + `/validate-spec` + `/run-test`.
- Whether QC typically uses Playwright Codegen.
- Whether QC maintains `docs/page-snapshots/`.

### Group F — Redmine/MCP

- Confirm `REDMINE_URL` will be configured.
- Confirm MCP read-only mode is acceptable.

---

# Step 2 — Preview (no writes yet)

Summarize the exact intended change per file, then ask one confirmation question:

> **Apply these changes?**

Preview:

- **`project.config.yaml`**
  - Project name
  - Redmine prefix
  - `appsUnderTest`
  - `auth.strategy`
  - `auth.roles` (env var names per role)
  - `auth.sessionCache` / `sessionCacheDir` / `validatePath`
  - `testManagement`
  - Workflow preferences
  - No secrets stored.

- **`.env`**
  - Populate missing configuration values.
  - Sync:
    - `AUTH_STRATEGY`
    - `AUTH_API_LOGIN_PATH`
    - `AUTH_COOKIE_NAME`
    - UI-form variables
  - Secret values remain blank with `# TODO`.

- **`.env.sample`**
  - Add any missing keys from `.env`.
  - Keep both files synchronized.

- **`tests/helpers/auth/`**
  - Configure active authentication strategy.
  - `api-cookie`
  - `ui-form`
  - `sso`
  - `none`

- **`tests/data/test.data.ts`**
  - Remove unused generic placeholders (after confirmation).
  - `testUsers` mirrors `auth.roles` via `buildTestUsersFromRoles()`; add non-cached fixtures (e.g. invalid user) only when QC confirms, with `Object.defineProperties` — never `Object.assign` or spread, which read every lazy role getter at import time (see `.claude/rules/test-data-convention.md`).

- **`docs/AI-CONFIG.md`**
  - Add/update the project info section (**"Thông tin dự án"** — keep the Vietnamese heading, `docs/AI-CONFIG.md` is written in Vietnamese).
  - Include:
    - Project name
    - Redmine key
    - Base URL
    - Authentication strategy

- **`README.md`**
  - Replace generic base-template information with project-specific information if still unchanged.

- **AI workflow preference**
  - Preferred AI response language (`EN` / `JA` / `VI`).
  - This preference will be stored in workflow memory only.
  - No project configuration files will be modified.

- **`CLAUDE.md`** (repo root)
  - Ensure the "AI Workflow Preference (auto-enforced)" section exists, pointing to the memory file (never the language value itself).
  - Create the file if missing; if present, only add the section if it's not already there — never overwrite unrelated content.

---

# Step 3 — Apply

Only after QC confirms the preview:

- Edit/write each affected file.
- Apply only the confirmed changes.
- Never bypass the confirmation step.

---

# Step 4 — Record Memory

Follow the project's existing memory format (see `user_profile.md` / `project_workflow.md`).

### Project memory

Create/update (example: `current_project_setup.md`)

Store:

- Project name
- Redmine key
- Selected authentication strategy

Include:

**Why**

Why this project was configured this way.

Reference `project.config.yaml` instead of duplicating configuration values.

---

### Workflow preference memory

Create/update (example: `qc_workflow_preference.md`)

Store:

- CSV-flow vs Redmine-flow preference.
- `/generate` vs split-step workflow preference.
- Playwright Codegen usage habit.
- Page snapshot usage habit.
- Preferred AI response language:
  - `EN`
  - `JA`
  - `VI`

**Why**

These are long-term workflow preferences.

Future AI skills should automatically use them to decide:

- Which workflow to execute.
- Which scenario source to prioritize.
- Which language to generate responses in.

Do **not** duplicate:

- `.env`
- Code
- Secrets
- File contents

Memory stores **decisions** and **why**, not configuration values.

Update `MEMORY.md` with one-line pointers for any newly created memory files.

---

### Enforce language pref every session

Create/update repo-root `CLAUDE.md` (add the section if missing, don't overwrite unrelated content) with an instruction to check the workflow-preference memory file for AI response language and apply it before responding, unless the user explicitly overrides it in-conversation. `CLAUDE.md` must reference the memory file, never hardcode the language value itself — that stays in memory only.

---

# Rules

- Never invent or guess secret values (passwords, API keys, tokens).
- Leave unknown secrets blank with a `# TODO`.
- Never delete generic test data without confirmation.
- Never skip the Step 2 confirmation gate.
- If SSO is selected, do not fabricate an implementation.
- Leave `strategies/sso.ts` as a TODO.
- Never store secrets in `project.config.yaml`.
- Store secrets only in `.env`.
- AI response language is a workflow preference, **not** a project configuration.
- Never store the preferred AI language in `.env`.
- Never store the preferred AI language in `project.config.yaml`.
- Store it only in workflow memory.
- All future AI commands and skills should default to the stored language unless the user explicitly requests another language.
- `CLAUDE.md` may contain an instruction to check memory for the language, but never the language value itself.

---

# Quality Checklist

- No unnecessary interview questions were asked.
- `project.config.yaml` is synchronized with authentication-related `.env` values.
- `.env.sample` contains the same keys as `.env`.
- No generic placeholder remains unless QC explicitly chose to keep it.
- `docs/AI-CONFIG.md` contains an up-to-date project identity section.
- Workflow preferences have been recorded in memory.
- AI response language preference has been recorded in workflow memory.
- Future AI skills default to the stored language.
- Memory contains decisions and rationale only.
- No secrets or configuration values are stored in memory.
- Repo-root `CLAUDE.md` has the auto-enforce language section (pointer only, no hardcoded value).