# Bug Report — TC-LEAVE-103-001

> **Draft written by AI from `failure-analysis`.** Not sent to a tracker. The evidence below is **not masked** (screenshots, videos and traces may hold typed values): QC checks it before attaching it or sending it outside the team. Duplicate bugs on the tracker were not checked.

**1. Bug ID:**  
DRAFT-TC-LEAVE-103-001-2026-12-25T07-12-06-701 (temporary id; the tracker assigns the real one)

**2. Title:**  
[Leave] Toast sau khi duyệt đơn khác AC-2 ("Duyệt đơn thành công" thay vì "Đã duyệt đơn")

**3. Reported By / Date:**  
[QC to decide] / 25-12-2026 (UTC) (the date of the test run, not of this report)

**4. Environment:**  
- Environment: http://localhost:3100
- Browser / Device: [Unverified: browser/viewport is not recorded; the CodeceptJS default applies]
- Version / Build: app web@d93d886f13 · test code @c11c35db3d

**5. Related Test Case / Requirement:**  
TC-LEAVE-103-001 / docs/requirements/LEAVE-103/requirement.md — docs/requirements/LEAVE-103/requirement.md AC-2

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
Đã duyệt đơn

Requirement/AC: docs/requirements/LEAVE-103/requirement.md AC-2

**10. Actual Result:**  
timeout 5 s; app text is 'Duyệt đơn thành công' (from source)

Screenshot (`...failed.png`) confirms: on "Đơn chờ duyệt" a green toast reads "Duyệt đơn thành công" (not "Đã duyệt đơn"). The approval itself appears to have happened; only the toast wording differs from AC-2.

Assertion: wait for text in toast

**11. Evidence:**  
- Screenshot:
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-103-001/Main_session_-_Last_Seen_Screenshot__84fae56e-0c87-4780-b5e4-cd71ed81173a-attachment.png` — ⚠️ not masked: may show typed values (password inputs show dots only)
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-103-001/TC-LEAVE-103-001__Duy_t__n_ngh__ph_p__manager-leave-approval__role-manager__TC-LEAVE-103-001__smoke.failed.png` — ⚠️ not masked: may show typed values (password inputs show dots only)
- Video:
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-103-001/a6f870d6-6c44-4e1f-8baa-cbdcee93bf30_TC-LEAVE-103-001__Duy_t__n_ngh__ph_p__manager-leave-approval__role-manager__TC-LEAVE-103-001__smoke.failed.webm` — ⚠️ not masked: may show typed values (password inputs show dots only)
- Trace / Log:
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-103-001/72abc605-1311-4913-b458-cf9e1edd82f8_TC-LEAVE-103-001__Duy_t__n_ngh__ph_p__manager-leave-approval__role-manager__TC-LEAVE-103-001__smoke.failed.zip` — ⚠️ not masked: typed values are stored as plain text inside the zip (trace.trace): never attach it outside the team unreviewed
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-103-001/a6f870d6-6c44-4e1f-8baa-cbdcee93bf30_TC-LEAVE-103-001__Duy_t__n_ngh__ph_p__manager-leave-approval__role-manager__TC-LEAVE-103-001__smoke.failed.srt`

**12. Severity:**  
[QC to decide] — Critical / High / Medium / Low

**13. Priority:**  
[QC to decide] — High / Medium / Low

---

Basis for the Dev Code Issue conclusion (from analysis.json): App toast reworded to 'Duyệt đơn thành công'; AC-2, scenario and test say 'Đã duyệt đơn'.

failure-analysis proposal: Create a bug; confirm with BA whether the reword is intended (then update requirement and sync-scenario).

Notes:
- run-meta.json records only the URL, not the environment name.
- Account is read from environment variable TEST_MANAGER_EMAIL of the machine running bug:report; it may be a real email, check it before sharing outside the team.
- Steps come from the scenario; the test stopped at the failing step (the steps that ran are listed under Input Data).
- Input Data: there is no input step; QC confirms this flow needs no input data.
- Signal app-changes-unmatched: App files changed since the last PASS but none has a name matching this TC's screen: open the list in appDiff and decide whether any of them can affect this page (not a blocker by itself).
- analysis.json lists as unverified: screenshot not viewed
