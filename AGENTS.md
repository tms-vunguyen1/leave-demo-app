# Instructions for AI agents

A **condensed** reference so any agent (Claude Code, Cursor, Codex, …) can understand this repo in a single read. Full workflow, agents/skills/commands/rules: **[docs/AI-CONFIG.md](docs/AI-CONFIG.md)**.

**Project configuration:** `project.config.yaml`, `.env` (never commit secrets).

**Response language:** reply in the language the user writes in; keep technical terms, code, commands and exact UI strings verbatim. Documents sent to the client follow the language agreed for the project — ask QC if it has not been stated. (Claude Code may carry a per-machine override in its auto-memory, `qc_workflow_preference.md` via [CLAUDE.md](CLAUDE.md); that file lives outside this repo, so no other agent can or needs to read it.)

**Skills and rules named in this file** — `auth-setup`, `html-to-outline`, `test-management-sync`, `fix-rerun-workflow`, … — are plain markdown committed here: a skill is `.claude/skills/<name>/SKILL.md`, a rule is `.claude/rules/<name>.md`. Open and follow that file; no agent needs built-in support for them.

---

## Overview

An **E2E** base template built on **CodeceptJS + Playwright** (TypeScript): UI/API testing, parallel runs, Allure reporting, auth helpers, and an AI workflow that turns a requirement/scenario into Page Objects + tests.

**Runtime:** Node.js **20** (matches CI). First-time setup: see [README.md](README.md).

**API tests:** there is no separate directory — put them in `tests/e2e/features/<feature>/` like any other test and tag them `.tag('@api')`; `npm run test:api` filters by that tag. `codecept.conf.ts` scans only `tests/e2e/features/**/*_test.ts` (plus `**/*.feature` for Gherkin), so a file outside that path will **never run**.

Cloning the front-end to cross-check a requirement: only under `.app-under-test/<repo-key>/` (never commit the app repo).

---

## Main npm commands

| Command | Purpose |
|---------|---------|
| `npm test` | Run the full E2E suite (`pretest` clears artifacts first) |
| `npm run test:tag -- @tag_name` | Filter by **one** tag (e.g. `@TC-HAIJ-123-001`) — the `@manual` / `@skip` opt-out still applies |
| `npm run test:smoke` / `test:api` / `test:responsive` | Predefined tag groups |
| `npm run test:parallel` / `test:serial` / `test:batches` | Batch 1 = `run-workers 4` without the serial tests; batch 2 = only the serial tests (role `exclusive`, `auth.accountRules`, `e2e.serialTestCases`), one worker; `test:batches` runs both. Selected by `E2E_BATCH=parallel\|serial`, which narrows the config `grep` (a CLI `--grep` replaces it) |
| `npm run validate:spec` | **ESLint + TypeScript + config + naming + AI models** — run this after generating/editing code, before running tests |
| `npm run validate:naming` | Feature titles, slug scope, TC IDs (unique within and across scenario files) and tags against `docs/test-naming-convention.md`; also checks each `Feature('…')` matches its scenario's `## Feature:` byte for byte, and that every `AC-n` in `**Covers:**` / `VP-n` in `**Viewpoint:**` exists (a missing Covers line, a missing `requirement.md`, or one with no AC IDs yet only warns); in each `docs/requirements/<KEY>/test-proposal.md`, an AC/VP that does not exist or a row mixing Viewpoint Types is an error (part of `validate:spec`) |
| `npm run coverage:ac -- <KEY>` | Test Advisor's deterministic AC coverage for `docs/requirements/<KEY>/`: ratio of AC with a TC, uncovered AC, AI-derived AC to check, approved proposal rows with no TC, duplicate-TC candidates, and a next step derived from that state; `--json` for the agent. Report only — never fails CI |
| `npm run validate:ai-models` | Every `.claude/` agent/command/skill pins `model: haiku` or `model: sonnet`; a command is never weaker than the agent it runs inline (part of `validate:spec`; mapping in [docs/AI-CONFIG.md](docs/AI-CONFIG.md#model-cho-agent-command-skill)) |
| `npm run test:unit` | Unit tests for helpers (`tests/unit/`, Node test runner; no browser) |
| `npm run test:cleanup-orphans` | Remove leftover seeded data after an interrupted run |
| `npm run generate:def` | Regenerate `steps.d.ts` after adding a new Page Object |
| `npm run check:def` | CI gate: `steps.d.ts` must match `generate:def` output |
| `npm run lint` / `lint:fix` / `typecheck` / `validate:config` | Individual parts of `validate:spec` (ESLint also covers the plain `.js` CLIs in `scripts/`) |
| `npm run allure:generate` / `allure:open` | Reporting after a test run |
| `npm run report:fail` | Markdown summary of failing TCs → `output/fail-reports/latest.md` (skill `fail-test-report`) |
| `npm run evidence -- @tag` | Record viewer evidence (mp4 + screenshots + runbook per TC, `output/evidence/index.md`) from the tagged E2E tests; needs `ffmpeg` (skill `evidence`) |
| `npm run clean` | Clear artifacts before a run (`pretest`) — **keeps** `output/fail-reports/` and `output/evidence/` |
| `npm run html:outline` | Extract a selector-relevant YAML outline from an HTML snapshot (skill `html-to-outline`) |
| `npm run clean:html` | Clean HTML snapshots before committing |
| `npm run auth:clear-cache` | Clear per-role Playwright storageState cache (`output/auth-storage/`) |
| Pre-commit (husky) | `.lintstagedrc.cjs`: ESLint every staged `.ts`/`.js` except generated `steps.d.ts` and the standalone `steps.js`, then Prettier, then `tsc --noEmit` (whole project) when a `.ts` file is staged. It also reads files with only unstaged edits, so it can block on (or be fooled by) work that is not being committed; `validate:spec` in CI stays the final gate, including for `--no-verify` commits |

Claude Code: the matching commands live in `.claude/commands/` (described in [docs/AI-CONFIG.md](docs/AI-CONFIG.md#commands)).

---

## E2E code conventions (summary)

Details + examples: `.claude/rules/ai-automation-test.md`, plus the `test-naming-convention.md` and `test-data-convention.md` rules. QC reference for naming: [docs/test-naming-convention.md](docs/test-naming-convention.md).

| Aspect | Convention |
|--------|------------|
| **Page Object** | `tests/e2e/pages/<feature>.page.ts` — class extends `BasePage`, locators **private**, methods camelCase |
| **Test file** | `tests/e2e/features/<feature>/<feature>_test.ts` |
| **Page Object import** | `import XxxPage from '../../pages/xxx.page'` |
| **Locator priority** | `[data-testid]` > `#id` > `[name]` > `label[for]` > XPath |
| **Feature title** | One `Feature('…')` per file, matching `## Feature:` in the scenario **byte for byte** — `{Common \| Role: <roleKey> \| API} · {Module} — {Screen or flow}`; this string is what groups the Allure **Suites** tree ([docs/test-naming-convention.md](docs/test-naming-convention.md)) |
| **Test Case ID** | Redmine: `TC-<ISSUE-KEY>-NNN` · CSV / handwritten: `TC-<MODULE>-NNN` — `NNN` is 3 digits, sequential within each scenario file (`requirement-scenario-convention.md`). Below, `TC-<ID>` stands for this whole ID (e.g. `TC-HAIJ-123-001`, `TC-AUTH-001`) |
| **Scenario title** | `TC-<ID>: <behavior description>` — e.g. `TC-HAIJ-123-001: Login with invalid password` |
| **Tag traceability** | `.tag('@<slug>')` (= the feature folder name) + `.tag('@role-<roleKey>')` when the test logs in as a role + `.tag('@smoke')` etc.; when `project.config.yaml` → `testManagement.linkTagToCaseId: true`, also add `.tag('@TC-<ID>')` (skill `test-management-sync`) |
| **Opt-out tags** | `@manual` (manual-only steps such as captcha/OTP), `@skip` (paused) — **not** run by any test command or CI, matched as whole tags; opt in with `npm run test:tag -- @manual`, `CODECEPT_INCLUDE_EXCLUDED_TAGS=1 npm run test:<profile>`, or edit `e2e.excludeTagsByDefault` in `project.config.yaml` |
| **AC traceability** | Under each `### Test Case` title: `**Covers:** AC-n` (required when the case comes from AC, `—` otherwise) and optional `**Viewpoint:** VP-xxx (<Type>)` from `docs/test-viewpoint.md`; AC IDs live in `docs/requirements/<KEY>/requirement.md` and are never renumbered — [docs/specs/test-advisor.md](docs/specs/test-advisor.md) |
| **Test data** | From a test file: `import { testUsers } from '../../../data/test.data'`; roles in `project.config.yaml` → `auth.roles`; never hardcode passwords |
| **Seed/cleanup API** | `project.config.yaml` → `testDataSeed.entities`; `I.seedTestData('<entity>')` / `I.cleanupAllSeededTestData()`; shared bootstrap ids: `I.grabBootstrapSeededId('<entity>')` — skill `test-data-seed` |
| **Test data labels** | `{{testTag}}` in `seed.fixtures.ts` = `<runId>-w<slot>-<TC-ID>` (unique per run, worker and test case); `await I.grabTestTag()` reads it; `await I.trackCreatedData('<entity>', id)` registers a record made outside `seedTestData` (e.g. through the UI) for cleanup. Skill `test-data-seed` |
| **New Page Object** | Tests import it directly (see *Page Object import*); **also** register it in `codecept.conf.ts` → `include` and run `npm run generate:def` so `steps.d.ts` stays in sync — never hand-edit `steps.d.ts` (`npm run check:def` gates it in CI) |
| **Login pre-condition** | Skill `auth-setup`: `await I.ensureRoleSession('<role>')` (session cached per role); use legacy login helpers when the scenario tests the login UI itself |
| **Accounts per role** | `auth.roles.<role>.accounts: [{ usernameEnv, passwordEnv }, ...]` (one per parallel worker/job; a single pair = shared account). Tag tests that log in as a role with `@role-<roleKey>`; the run stops before any browser opens when a role lacks accounts, two accounts share a login or a value is unset. Spec: [docs/specs/multi-account-parallel.md](docs/specs/multi-account-parallel.md) |
| **Account in the report** | Every test gets an Allure parameter `account (<role>)` = the env var NAME of the username it used (never a value), so a failure says whose session it ran in |
| **Serial tests / pinned account** | No new tag: a test is serial when its role is `exclusive`, matches an `auth.accountRules` entry (`match: { tc \| folder \| role }`, `role`, `account` = a `usernameEnv` of that role) or its TC id is in `e2e.serialTestCases`. A matched test uses the named account. Config shape is checked by `validate:config` |

Scenario markdown (Redmine/CSV): `docs/scenarios/*.md` — format and confidence tags: `requirement-scenario-convention.md`.

---

## AI workflow (happy path)

```text
Init Project (once)
  → Redmine+FE: Generate Scenario from Requirement → agent test-advisor runs, without stopping for approval:
      test-proposal.md (rows auto-ticked, open Q-xx) → scenario → review → coverage-report.md
    requirement.md already in repo: Test Advisor → same agent; a KEY that already has TCs gets Covers on old TCs, test-proposal.md mapped to them, coverage-report.md
    CSV | handwritten: Test Scenario → docs/scenarios/*.md → [Test Advisor — Coverage when requirement.md exists]
  → [QC review: untick/strike rows or answer Q-xx in test-proposal.md, then re-run]
  → Generate Spec → Validate Spec → [Check Coverage]
  → Run Test → (on failure) Fail Test Report (skill fail-test-report, full-run triage)
                → Fix Rerun (skill fix-rerun-workflow, max 2 cycles)

When spec or Redmine is stale (epic or issue):
  → Sync Scenario (skill sync-scenario) → QC approves gap report
  → Apply Scenario Sync → Review Scenario → Check Coverage
  → then Generate Spec / update tests
```

- **Generate Spec:** only creates/updates Page Objects + tests — it does not run tests.
- **Generate:** the full chain (spec → validate → coverage → run → fix-rerun).
- **Fix Rerun:** read `.claude/skills/fix-rerun-workflow/SKILL.md` **before** changing any code.

Diagram and QC steps: [docs/AI-CONFIG.md — Quy trình sử dụng](docs/AI-CONFIG.md#quy-trình-sử-dụng).

---

## What AI must not do on its own (unless QC explicitly asks)

- **Change an assertion / expected value** (text, URL, visibility) during **fix-rerun** to force a pass — always **STOP** and report to QC (likely a product bug or an incorrect scenario).
- **Swap in a guessed locator** or point at a different element when the intended element never appears after an adequate wait — **STOP**.
- **Switch user/role** away from the scenario's Pre-condition just to make a test pass — **STOP**.
- **Write secrets** (passwords, API keys, tokens) into code, or commit `.env` — use `.env` / `test.data.ts` + environment variables.
- **Hardcode a URL/credential** in a test to work around a wrong environment — ask QC to fix `.env`.
- **Edit a scenario** after Redmine/generate without QC approval (especially cases carrying `⚠️ Implementation Mismatches`). Only exception: Test Advisor adds a missing `**Covers:**` line to an old TC and lists it in its report.
- **Edit scenarios during Sync Scenario** — only write the gap report; update scenario files via **Apply Scenario Sync** after QC approval.
- **Park a test with `Scenario.skip()` / `xScenario()` / `Feature.skip()`** — those still emit an Allure result with `status: skipped`. Park it with `.tag('@skip')`, which the grep filters out before the run so nothing reaches the report.
- **Skip `validate:spec`** before claiming the code is ready to run.
- **Commit/push on its own** unless the user or the **commit** command asks; never force-push `main`/`master`.

Allowed during **fix-rerun (ALLOW):** a different locator for the **same element** in the same scenario step, a reasonable wait, logging in as the correct role, and reordering action steps to match the scenario — see the fix-rerun-workflow skill.

---

## Further reading (by task)

| Need | Document |
|------|----------|
| Full workflow + command palette | [docs/AI-CONFIG.md](docs/AI-CONFIG.md) |
| Scenario template | [docs/test-scenario-template.md](docs/test-scenario-template.md) |
| Test Advisor (test proposal, AC coverage) and the shared viewpoint catalog | [docs/specs/test-advisor.md](docs/specs/test-advisor.md), [docs/test-viewpoint.md](docs/test-viewpoint.md) |
| TC ID / Feature / tag naming for Allure | [docs/test-naming-convention.md](docs/test-naming-convention.md) |
| Sync Scenario gap codes & sync status values | [docs/scenario-sync-reference.md](docs/scenario-sync-reference.md) |
| Setup / running tests manually | [README.md](README.md) |
| Claude Code's per-machine language override | [CLAUDE.md](CLAUDE.md) |
