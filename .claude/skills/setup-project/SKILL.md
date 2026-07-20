---
name: setup-project
description: Interview QC to configure this base template for a specific project — fills .env, wires the auth flow, cleans stale placeholder boilerplate, and records QC preferences to memory. Use once per new project after cloning the base repo, or re-run to reconfigure.
---

# Setup Project Wizard

This repo is a shared **base template** (CodeceptJS + Playwright). This skill turns it into a working project setup by interviewing QC once, previewing the exact file changes, and only writing after confirm.

## When to Use

- Fresh clone of this base repo, before writing any scenario/test.
- QC wants to reconfigure an already-set-up project (change auth flow, add env, etc.).

## Step 0 — Scan Current State (read-only)

Before asking anything, read:

- `.env` (if it exists) vs `.env.sample` — which fields are already filled, which are empty, and which exist in `.env` but not in `.env.sample` (drift).
- `tests/data/test.data.ts` — is `testUsers` already real, and are the generic `users` (`admin`/`customer`) and `testData` (`products`/`orders`) placeholders still present and unused by any test?
- `tests/helpers/auth.helper.ts` — is `loginViaAPI` still hitting the generic `/api/auth/login` path, or already adapted?
- `config/environments/*.config.ts` — still hardcoded to `https://github.com/` (unused placeholder), or already wired into `codecept.conf.ts`?
- `docs/AI-CONFIG.md` — does it already have a project-identity section, or still generic?

Use this to skip questions whose answer is already evident. If most of the above looks already customized (not a fresh clone), ask once: reconfigure everything, or only the parts still missing/placeholder?

## Step 1 — Interview (grouped, `AskUserQuestion`, max 4 per call)

Only ask what Step 0 could not determine.

**Group A — Project identity:** project name, Redmine project key/prefix, FE repo git URL + default branch.

**Group B — Environment & URL:** `WEBSITE_URL`, `API_URL`, is Basic Auth required.

**Group C — Auth flow:** login type — API login endpoint / UI form login / SSO / no auth needed. If API: the login endpoint path and payload shape. Test user roles needed (env var names only — never ask for real secret values in chat).

**Group D — Conventions:** primary UI language for assertion text (JP/VN/EN), any tags needed beyond `@smoke`/`@api`.

**Group E — Workflow preference (feeds memory in Step 4):** CSV-flow vs Redmine-flow as the primary path to a scenario; `/generate` full-flow vs splitting `/generate-spec` + `/run-test`; whether QC typically uses Playwright Codegen + `docs/page-snapshots/`.

**Group F — Redmine/MCP:** confirm `REDMINE_URL` will be set, MCP read-only mode is fine.

## Step 2 — Preview (no writes yet)

Summarize the exact intended change per file, then ask one confirm question ("Apply these changes?") before touching anything:

- **`.env`** — which fields get set; empty secret fields get `# TODO: set value`.
- **`.env.sample`** — add any field present in real `.env` but missing here (e.g. project-specific role credentials from Group C), so the sample stays in sync.
- **`tests/helpers/auth.helper.ts`** — API login: update `loginViaAPI`'s endpoint path/payload to match Group C. UI-form login: replace with a form-fill flow using the `Playwright` actor instead of `REST`. SSO/no-auth: leave a clear note that QC must implement this manually — do not guess an SSO flow.
- **`tests/data/test.data.ts`** — remove the unused generic `users` (`admin`/`customer`) and `testData` (`products`/`orders`) objects; replace/extend `testUsers` with the roles named in Group C.
- **`config/environments/*.config.ts`** — if QC needs real multi-env switching, fill real values and wire them into `codecept.conf.ts`'s helpers; if not needed, delete both files (they are currently dead placeholder code, not used anywhere).
- **`docs/AI-CONFIG.md`** — add/update a short "Thông tin dự án" section near the top (project name, Redmine key, base URL, one-line auth flow summary) so future AI sessions in this repo don't need to re-derive this.
- **`README.md`** — update project name/description if still the generic base-template text.

## Step 3 — Apply

Only after QC confirms the preview: write each file with Edit/Write. Do not batch past the confirm gate — if QC only confirms part of the list, apply only that part.

## Step 4 — Record Memory

Follow this project's existing memory format (see `user_profile.md` / `project_workflow.md` in the memory dir for the exact frontmatter shape: `name`, `description`, `metadata: {node_type: memory, type: ..., originSessionId: ...}`).

- **Project memory** (create/update, e.g. `current_project_setup.md`): project name, Redmine key, chosen auth flow type — with **Why:** = QC's setup decision, so future scenario/test generation in this repo doesn't need to re-read `.env`.
- **Feedback/preference memory** (create/update, e.g. `qc_workflow_preference.md`): the Group E answers — CSV vs Redmine-flow preference, full-flow vs split-step preference, Codegen/page-snapshot usage habit. This is the "usage pattern" QC self-reported, not auto-instrumented.
- **Do not** duplicate `.env` values, code, or file contents into memory — that's already in the files and violates the "what not to save" rule. Memory holds the *decision and why*, not the config value itself.
- Add one-line pointers for any new memory file to `MEMORY.md`.

## Rules

- Never invent or guess secret values (passwords, API keys, tokens) — leave blank with a `# TODO` marker.
- Never delete `config/environments/*.config.ts` or generic test-data objects without asking first — confirm as part of Step 2's preview, not silently.
- Never skip the Step 2 confirm gate, even on a re-run.
- If Group C reports SSO/no-auth, do not fabricate a login implementation — flag it for QC to write.

## Quality Checklist

- No question asked whose answer was already determinable from Step 0's scan.
- `.env.sample` and `.env` have the same set of keys after apply (no drift left behind).
- No generic placeholder (`github.com` URL, `admin`/`customer`/`products`/`orders`) remains unless QC explicitly chose to keep it.
- `docs/AI-CONFIG.md` project-identity section is present and matches what was actually applied.
- New/updated memory files contain decisions and "why", not raw config values.
