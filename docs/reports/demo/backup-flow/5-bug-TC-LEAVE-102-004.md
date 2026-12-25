# Bug Report — TC-LEAVE-102-004

> **Draft written by AI from `failure-analysis`.** Not sent to a tracker. The evidence below is **not masked** (screenshots, videos and traces may hold typed values): QC checks it before attaching it or sending it outside the team. Duplicate bugs on the tracker were not checked.

**1. Bug ID:**  
DRAFT-TC-LEAVE-102-004-2026-12-25T07-12-06-701 (temporary id; the tracker assigns the real one)

**2. Title:**  
[Leave] Thông báo lỗi khi Đến ngày trước Từ ngày khác AC-4

**3. Reported By / Date:**  
[QC to decide] / 25-12-2026 (UTC) (the date of the test run, not of this report)

**4. Environment:**  
- Environment: http://localhost:3100
- Browser / Device: [Unverified: browser/viewport is not recorded; the CodeceptJS default applies]
- Version / Build: app web@d93d886f13 · test code @c11c35db3d

**5. Related Test Case / Requirement:**  
TC-LEAVE-102-004 / docs/requirements/LEAVE-102/requirement.md — docs/requirements/LEAVE-102/requirement.md AC-4

**6. Preconditions:**  
Đã đăng nhập bằng role `employee`

**7. Test Data:**  
- Account: nhanvien2@demo.local (account TEST_EMPLOYEE_2_EMAIL used in the run, value from the .env of the machine running bug:report)
- User Role: employee
- Input Data:
  - I fill field "#from-date", "2027-02-05"
  - I fill field "#to-date", "2027-02-01"
  - I fill field "#reason", "Kiểm tra ngày"
- Related Record / ID: [Unverified: the script cannot read the id of a record created/seeded during the run]

**8. Steps to Reproduce:**
1. Mở `/requests/new`
2. Nhập Từ ngày: 2027-02-05, Đến ngày: 2027-02-01, Lý do: "Kiểm tra ngày"
3. Bấm "Gửi đơn"

**9. Expected Result:**  
Ngày kết thúc phải sau hoặc bằng ngày bắt đầu

Requirement/AC: docs/requirements/LEAVE-102/requirement.md AC-4

**10. Actual Result:**  
Ngày kết thúc không hợp lệ

Screenshot (`...failed.png`) confirms: the form stays on "Tạo đơn nghỉ phép" with Từ ngày 2027-02-05 / Đến ngày 2027-02-01 and a red banner "Ngày kết thúc không hợp lệ". The request is rejected as expected; only the message differs from AC-4.

Assertion: I see form-error

**11. Evidence:**  
- Screenshot:
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-102-004/Main_session_-_Last_Seen_Screenshot__053144a7-dc92-4d78-9696-94806e29c8f5-attachment.png` — ⚠️ not masked: may show typed values (password inputs show dots only)
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-102-004/TC-LEAVE-102-004__Kh_ng_t_o__c__n_khi__n_ng_y_tr_c_T__ng_y__employee-leave-requests__role-emplo.failed.png` — ⚠️ not masked: may show typed values (password inputs show dots only)
- Video:
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-102-004/9b4cf486-0b49-45b4-afda-b908ed4d99af_TC-LEAVE-102-004__Kh_ng_t_o__c__n_khi__n_ng_y_tr_c_T__ng_y__employee-leave-requests__role-employee__TC-LEAVE-102-004.failed.webm` — ⚠️ not masked: may show typed values (password inputs show dots only)
- Trace / Log:
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-102-004/272a233c-5c4a-4320-894b-b824d52888a2_TC-LEAVE-102-004__Kh_ng_t_o__c__n_khi__n_ng_y_tr_c_T__ng_y__employee-leave-requests__role-employee__TC-LEAVE-102-004.failed.zip` — ⚠️ not masked: typed values are stored as plain text inside the zip (trace.trace): never attach it outside the team unreviewed
  - `output/failure-analysis/2026-12-25T14-09-49/evidence/TC-LEAVE-102-004/9b4cf486-0b49-45b4-afda-b908ed4d99af_TC-LEAVE-102-004__Kh_ng_t_o__c__n_khi__n_ng_y_tr_c_T__ng_y__employee-leave-requests__role-employee__TC-LEAVE-102-004.failed.srt`

**12. Severity:**  
[QC to decide] — Critical / High / Medium / Low

**13. Priority:**  
[QC to decide] — High / Medium / Low

---

Basis for the Dev Code Issue conclusion (from analysis.json): App message differs from AC-4; test matches the scenario.

failure-analysis proposal: Create a bug; if BA says the shorter message is intended, update requirement and sync-scenario instead.

Notes:
- run-meta.json records only the URL, not the environment name.
- Account is read from environment variable TEST_EMPLOYEE_2_EMAIL of the machine running bug:report; it may be a real email, check it before sharing outside the team.
- Steps come from the scenario; the test stopped at the failing step (the steps that ran are listed under Input Data).
- Input Data is read from the names of the steps that ran and only values with a recognisable label (password, token, PIN, OTP, …) are masked: QC reviews it before sharing outside the team.
- analysis.json lists as unverified: screenshot not viewed; no history (never passed)
