# Failure analysis — 2026-12-25T14-09-49

Run: full · environment: unnamed (http://localhost:3100) · test commit c11c35d · app web@d93d886 (last PASS: test 7907bf4, app b1c7c1b)
Totals: Dev Code Issue 2 · Automation Test Issue 1 · Inconclusive 1

Screenshots/videos/traces were not opened (text facts, test code and app source only). Traces hold typed values in plain text — do not attach them to a bug.

## TC-LEAVE-102-004 — Không tạo được đơn khi Đến ngày trước Từ ngày → **Dev Code Issue**

- **Why:** AC-4 and the scenario require "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu"; the app returns a different text. The test matches the scenario.
- **Requirement / Expected:** "Hiển thị "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu"" (`docs/scenarios/employee-leave-requests.md`; AC-4, `docs/requirements/LEAVE-102/requirement.md:14`)
- **Assertion / Actual:** `I see … [data-testid=form-error]` — expected "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu", got "Ngày kết thúc không hợp lệ"
- **Test code:** `employee-leave-requests_test.ts` (TC-102-004) + `leave-request-form.page.ts:23` — same text and element as the scenario.
- **App:** `.app-under-test/web/demo-app/server.js:136` — `if (toDate < fromDate) return 'Ngày kết thúc không hợp lệ'`
- **History:** no history — this TC never passed. Requirement unchanged in repo.
- **Signals:** none
- **Evidence:** `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-102-004/`
- **Proposal:** Create a bug (bug-report step). If BA says the shorter message is intended, update the requirement → sync-scenario instead.

## TC-LEAVE-102-003 — Tạo đơn nghỉ phép thành công → **Automation Test Issue**

- **Why:** In release 2 (d93d886) the "Đã gửi đơn thành công" notice became a client-side element inserted after 3000 ms. The page object still asserts immediately and says "no wait needed". URL and table waits passed; only the immediate `I.see` failed.
- **Requirement / Expected:** "Hiển thị "Đã gửi đơn thành công"" (AC-3, `LEAVE-102/requirement.md:13`). No timing is specified.
- **Assertion / Actual:** `I see "Đã gửi đơn thành công", [data-testid=flash-message]` — element not found (text itself unchanged in `MSG.created`)
- **Test code:** `leave-requests.page.ts:43-46` `seeFlashMessage` uses `I.see` (no wait); comment "Server-rendered with the page" is outdated.
- **App:** `server.js:16` `CREATED_TOAST_DELAY_MS = 3000`; `server.js:210-211` inserts the flash via `setTimeout`.
- **History:** last PASS 2026-12-25T14-07-45; test code unchanged, app changed (server.js, package.json, README.md — README/package.json ruled out, cannot affect the page).
- **Signals:** app-changes-unmatched
- **Evidence:** `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-102-003/`
- **Proposal:** Change `seeFlashMessage` to `I.waitForText(text, 5, flashMessage)` (QC approves, then fix-rerun). Not verified: whether a 3 s delay is acceptable — ask BA/Dev whether AC-3 should state a limit.

## TC-LEAVE-103-001 — Duyệt đơn nghỉ phép → **Dev Code Issue**

- **Why:** Requirement, scenario and test all say "Đã duyệt đơn"; the app now shows "Duyệt đơn thành công". The test code of this TC is unchanged since the last PASS; the app changed.
- **Requirement / Expected:** "Hiển thị thông báo "Đã duyệt đơn"" (AC-2, `LEAVE-103/requirement.md:12`; `docs/scenarios/manager-leave-approval.md`)
- **Assertion / Actual:** `I wait for text "Đã duyệt đơn" in [data-testid=toast]` timed out after 5 s; app text per source is "Duyệt đơn thành công" (screenshot not viewed).
- **Test code:** `manager-leave-approval_test.ts` TC-103-001, `leave-approval.page.ts:25-28` — matches the scenario.
- **App:** `server.js:12` `approved: 'Duyệt đơn thành công'` (was `'Đã duyệt đơn'` at b1c7c1b)
- **History:** last PASS 2026-12-25T14-07-45; test unchanged, app changed, requirement unchanged.
- **Signals:** app-changes-unmatched (server.js is the cause; README/package.json ruled out)
- **Evidence:** `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-103-001/`
- **Proposal:** Create a bug. Ask BA first whether the reword is intended: if yes, update requirement → sync-scenario → script instead.

## TC-LEAVE-103-002 — Từ chối đơn nghỉ phép → **Inconclusive**

- **Why:** Same pattern as 103-001 (`server.js:13` `rejected: 'Từ chối đơn thành công'`, was "Đã từ chối đơn"), but signal `many-changes` applies: this TC's block was edited since the last PASS (`I.waitForElement('[data-testid="request-table"]', 5)` added in c11c35d) and the app changed, so by rule the diff cannot isolate the cause.
- **Requirement / Expected:** "Hiển thị thông báo "Đã từ chối đơn"" (AC-3, `LEAVE-103/requirement.md:13`)
- **Assertion / Actual:** `I wait for text "Đã từ chối đơn" in [data-testid=toast]` timed out; the new table wait and the click passed.
- **Test code:** the added wait is before the click and does not touch the toast assertion.
- **App:** `server.js:13` as above.
- **History:** last PASS 2026-12-25T14-07-45; test code +1 line, app changed.
- **Signals:** many-changes, app-changes-unmatched
- **Evidence:** `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-103-002/`
- **Proposal:** QC to confirm on the screenshot that the toast reads "Từ chối đơn thành công". If so it is the same Dev Code Issue as 103-001 and can join that bug.
