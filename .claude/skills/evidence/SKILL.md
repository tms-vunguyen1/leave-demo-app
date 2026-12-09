---
name: evidence
description: >-
  Record operation evidence for viewers (reviewer, customer, UAT) from the existing E2E tests —
  an mp4 per test case, screenshots and a runbook — via `npm run evidence -- @tag`. Use when
  someone asks for proof that a feature works, a demo video, or evidence to attach to a PR/UAT.
model: haiku
---

# Evidence — mp4 + screenshots + runbook from the E2E tests

Not for debugging (that is the failure video/trace). This is for **people who read the result**: a reviewer, a customer, UAT. The steps come from the E2E tests themselves — there is no separate step script to write or keep in sync.

## Before running

1. `ffmpeg` on PATH (`brew install ffmpeg` / `apt-get install ffmpeg`). The runner stops at once with the install hint if it is missing.
2. The tests must run against **fake / staging data only** — the video shows whatever the page shows.
3. If the pages show secrets (API key, e-mail…), list their CSS selectors in `project.config.yaml` → `evidence.maskSelectors` (password inputs are always blurred). Do this **before** recording, not after.
   Limit: the first line of a failure message goes into `meta.json` and the runbook as-is, and an assertion such as `I.see('<text>')` repeats `<text>` there — blur does not reach it. Check the FAIL runbooks for typed values before sharing them.

## Run

```bash
npm run evidence -- @TC-AUTH-001      # one TC (tag @TC-… needs testManagement.linkTagToCaseId: true)
npm run evidence -- @smoke            # a whole group
```

One tag only, same rules as `npm run test:tag` (the `@manual` / `@skip` opt-out still applies). Recording is **off** in every other command and in CI. The runner always records headless, whatever `HEADLESS` says: in a headed window each screenshot resizes the page surface and the video flickers.

## Output (`output/evidence/`, kept by `npm run clean`)

| File | Contents |
|---|---|
| `index.md` | One table: TC, result (PASS/FAIL), duration, links to the mp4 and the runbook |
| `<feature-slug>/<TC-ID>/<TC-ID>.mp4` | The operation video (H.264) |
| `<feature-slug>/<TC-ID>/NN-*.png` | Screenshots: end of each step group, and after each `I.see*` / `I.waitFor*` (max `evidence.maxScreenshots`) |
| `<feature-slug>/<TC-ID>/<TC-ID>-runbook.md` | Timeline (mm:ss → step → screenshot), the re-record command, the error of a failed TC |

Re-recording a TC **overwrites** its directory. Failed TCs get evidence too (marked FAIL).

## How the steps get their names

- Each **Page Object method call** is one step (`submitForm` → "Submit form").
- `I.say('Đăng nhập bằng tài khoản admin')` overrides the derived name and groups everything until the next `I.say` — use it where a customer-readable label matters.
- Bare `I.*` actions are grouped until an assertion; their label is the raw step text with arguments (URLs, locators); the value of an input step (`fillField`, `type`…) is always left out.

## AI tasks

- Pick the tag from what the user wants proven (a TC id, `@smoke`, a feature slug). Ask only if it cannot be derived.
- Run the command; do **not** edit tests to get nicer evidence unless asked — suggest `I.say(...)` for unclear step names.
- Report back the **exact paths**: `output/evidence/index.md` and the mp4/runbook of the TC(s); say which TCs FAILED.
- If the runner prints `warning: … video not found`, say so — that TC has screenshots and a runbook but no mp4.
- Never commit `output/` (git-ignored). The user attaches the files to the PR / sends them.
