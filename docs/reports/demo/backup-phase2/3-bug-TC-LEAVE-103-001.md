# Bug Report — TC-LEAVE-103-001

> **Draft written by AI from `failure-analysis`.** Not sent to a tracker. The evidence below is **not masked** (screenshots, videos and traces may hold typed values): QC checks it before attaching it or sending it outside the team. Duplicate bugs on the tracker were not checked.

**1. Bug ID:**  
DRAFT-TC-LEAVE-103-001-2026-12-24T20-00-55-714 (temporary id; the tracker assigns the real one)

**2. Title:**  
[Leave] Toast sau khi duyệt đơn hiển thị "Duyệt đơn thành công" thay vì "Đã duyệt đơn"

**3. Reported By / Date:**  
[QC to decide] / 24-12-2026 (UTC) (the date of the test run, not of this report)

**4. Environment:**  
- Environment: http://localhost:3000
- Browser / Device: [Unverified: browser/viewport is not recorded; the CodeceptJS default applies]
- Version / Build: app web@d4ccdafb87 · test code @24edf2a515

**5. Related Test Case / Requirement:**  
TC-LEAVE-103-001 / docs/requirements/LEAVE-103/requirement.md, docs/requirements/LEAVE-103/spec-delta.md — docs/requirements/LEAVE-103/requirement.md:12 — thông báo "Đã duyệt đơn"

**6. Preconditions:**  
Đã đăng nhập bằng role `manager`; nhân viên có một đơn "Chờ duyệt" (tạo qua API seed)

**7. Test Data:**  
- Account: quanly@demo.local (account TEST_MANAGER_EMAIL used in the run, value from the .env of the machine running bug:report)
- User Role: manager
- Input Data: [Unverified: no input step was recorded (the flow may need no input, or the data is generated in the test code)]
- Related Record / ID: [Unverified: the script cannot read the id of a record created/seeded during the run]

**8. Steps to Reproduce:**
1. Mở `/approvals`
2. Bấm "Duyệt" ở đơn vừa tạo

**9. Expected Result:**  
Hiển thị thông báo "Đã duyệt đơn"

Requirement/AC: docs/requirements/LEAVE-103/requirement.md:12 — thông báo "Đã duyệt đơn"

**10. Actual Result:**  
Toast shows 'Duyệt đơn thành công' (screenshot)

Assertion: I wait for text "Đã duyệt đơn", 5, [data-testid=toast] — timeout 5000ms

**11. Evidence:**  
- Screenshot:
  - `output/failure-analysis/2026-12-25T02-59-18/evidence/TC-LEAVE-103-001/Main_session_-_Last_Seen_Screenshot__d5209875-864c-4673-bbf4-88aad354446d-attachment.png` — ⚠️ not masked: may show typed values (password inputs show dots only)
  - `output/failure-analysis/2026-12-25T02-59-18/evidence/TC-LEAVE-103-001/TC-LEAVE-103-001__Duy_t__n_ngh__ph_p__manager-leave-approval__role-manager__TC-LEAVE-103-001__smoke.failed.png` — ⚠️ not masked: may show typed values (password inputs show dots only)
- Video:
  - `output/failure-analysis/2026-12-25T02-59-18/evidence/TC-LEAVE-103-001/b70624d4-4f91-4850-8803-6de3033c17a5_TC-LEAVE-103-001__Duy_t__n_ngh__ph_p__manager-leave-approval__role-manager__TC-LEAVE-103-001__smoke.failed.webm` — ⚠️ not masked: may show typed values (password inputs show dots only)
- Trace / Log:
  - `output/failure-analysis/2026-12-25T02-59-18/evidence/TC-LEAVE-103-001/5c4fddc6-8705-48a1-82d7-85ab07a60316_TC-LEAVE-103-001__Duy_t__n_ngh__ph_p__manager-leave-approval__role-manager__TC-LEAVE-103-001__smoke.failed.zip` — ⚠️ not masked: typed values are stored as plain text inside the zip (trace.trace): never attach it outside the team unreviewed
  - `output/failure-analysis/2026-12-25T02-59-18/evidence/TC-LEAVE-103-001/b70624d4-4f91-4850-8803-6de3033c17a5_TC-LEAVE-103-001__Duy_t__n_ngh__ph_p__manager-leave-approval__role-manager__TC-LEAVE-103-001__smoke.failed.srt`

**12. Severity:**  
[QC to decide] — Critical / High / Medium / Low

**13. Priority:**  
[QC to decide] — High / Medium / Low

---

Basis for the Dev Code Issue conclusion (from analysis.json): App toast text changed to 'Duyệt đơn thành công'; requirement/scenario expect 'Đã duyệt đơn'. Test unchanged and matches the scenario; it passed before the app change.

failure-analysis proposal: Create a bug (text differs from AC). If BA confirms the new wording, update requirement/scenario via sync-scenario instead.

Notes:
- run-meta.json records only the URL, not the environment name.
- Account is read from environment variable TEST_MANAGER_EMAIL of the machine running bug:report; it may be a real email, check it before sharing outside the team.
- Steps come from the scenario; the test stopped at the failing step (the steps that ran are listed under Input Data).
- Input Data: there is no input step; QC confirms this flow needs no input data.
- Signal app-changes-unmatched: App files changed since the last PASS but none has a name matching this TC's screen: open the list in appDiff and decide whether any of them can affect this page (not a blocker by itself).
- analysis.json lists as unverified: raw git diff of server.js (not run)
