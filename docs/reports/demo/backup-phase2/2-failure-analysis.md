# Failure analysis — 2026-12-25T02-59-18

Run: full · env (unnamed) http://localhost:3000 · test commit 24edf2a · app web@d4ccdaf (last PASS: web@abe93f1, same test commit)
Totals: Dev Code Issue 1 · Automation Test Issue 1 · Inconclusive 0

## TC-LEAVE-103-001 — Duyệt đơn nghỉ phép → **Dev Code Issue**

- **Why:** The requirement/scenario says the toast is "Đã duyệt đơn"; the app now shows "Duyệt đơn thành công". Test code is unchanged since the last PASS and matches the scenario; only the app changed.
- **Requirement / Expected:** "Hiển thị thông báo "Đã duyệt đơn"" (`docs/scenarios/manager-leave-approval.md:15`, `docs/requirements/LEAVE-103/requirement.md:12`)
- **Assertion / Actual:** `I wait for text "Đã duyệt đơn", 5, [data-testid=toast]` — timeout 5000ms. Screenshot shows the toast "Duyệt đơn thành công".
- **Test code:** `tests/e2e/features/manager-leave-approval/manager-leave-approval_test.ts:20` — `seeToast('Đã duyệt đơn')`, matches the scenario.
- **App:** `.app-under-test/web/demo-app/server.js:12` — `approved: 'Duyệt đơn thành công'`; line 252 renders it in `data-testid="toast"`. `rejected` (line 13) is still "Đã từ chối đơn", so the wording is also inconsistent. The release note (README:45) mentions only the 102 toast change, not this text.
- **History:** last PASS P1 2026-12-25T02-58-31; test code and requirement unchanged, app changed (server.js, package.json, README.md).
- **Signals:** app-changes-unmatched (ruled out: package.json, README.md; server.js holds the message)
- **Evidence:** `output/failure-analysis/2026-12-25T02-59-18/evidence/TC-LEAVE-103-001/` (screenshot; trace/video may hold typed values — do not attach unreviewed)
- **Proposal:** Create a bug (bug-report step uses analysis.json): toast text differs from the AC. If BA confirms the new wording is intended, update requirement + scenario via sync-scenario instead.
- **Not verified:** the raw `git diff` of server.js (not run); cause read from the source at the run's SHA.

## TC-LEAVE-102-003 — Tạo đơn nghỉ phép thành công → **Automation Test Issue**

- **Why:** The scenario's Expected (flash "Đã gửi đơn thành công" after returning to /requests) still holds, but the app now renders it up to 3s after the list loads, while the test checks immediately with `I.see`. The scenario does not require an instant notice.
- **Requirement / Expected:** "Hiển thị "Đã gửi đơn thành công"" (`docs/scenarios/employee-leave-requests.md`, TC-LEAVE-102-003)
- **Assertion / Actual:** `I see "Đã gửi đơn thành công", [data-testid=flash-message]` — element not found. Earlier steps passed (URL `/requests?created=1`, table visible).
- **Test code:** `tests/e2e/pages/leave-requests.page.ts:43-46` — `seeFlashMessage` uses `I.see`, comment "Server-rendered… no wait needed" is outdated.
- **App:** `.app-under-test/web/demo-app/server.js:16,201` — `CREATED_TOAST_DELAY_MS = 3000`; flash inserted by `setTimeout`, same text and `data-testid="flash-message"`; README:45 documents it as by design (release 2).
- **History:** last PASS P1; test code, scenario and requirement unchanged; app changed.
- **Signals:** app-changes-unmatched (server.js is the relevant file; README documents the change)
- **Evidence:** `output/failure-analysis/2026-12-25T02-59-18/evidence/TC-LEAVE-102-003/`
- **Proposal:** In `leave-requests.page.ts` change `seeFlashMessage` to `I.waitForText(text, 5, this.flashMessage)` and fix the comment, after QC approval (fix-rerun). QC to confirm a ≤3s delay is acceptable.
- **Not verified:** whether LEAVE-102 allows a delayed notice (the requirement does not mention it).
