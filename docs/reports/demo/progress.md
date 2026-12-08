# Demo 10 cải tiến cho DM: quyết định và tiến độ

Cập nhật: 08/12/2026

## Quyết định đã chốt (grill-me)

| # | Hạng mục | Quyết định |
|---|---|---|
| 1 | Dự án demo | Tự build app **Đơn nghỉ phép**; không dùng HA Payment (không có app chạy được) và Medical Stock (dự án thật của khách hàng) |
| 2 | Vị trí code | Một repo public `tms-vunguyen1/leave-demo-app`, branch `main` duy nhất: base template (tách từ PR #4) + app trong `demo-app/` + scenario, test, slide, kịch bản. Không push lên repo gốc của org |
| 3 | Ngôn ngữ UI | Tiếng Việt; slide ghi chú rằng dự án thật dùng tiếng Nhật và đã được kiểm chứng trên Medical Stock |
| 4 | Khán giả | 4 người: DM, leader, dev, QC. Leader đã duyệt báo cáo. Mục tiêu là **báo cáo**, không cần DM ra quyết định |
| 5 | Nhóm nội dung | **Demo live:** Auth session + Seed/cleanup (+ `@manual` bị loại khỏi lần chạy), Fail report, Fix Rerun, Evidence, Sync Scenario. **Chỉ trình bày trên slide:** Pre-commit, AGENTS.md, Naming |
| 6 | Rủi ro AI | Chạy live; khởi động Sync Scenario ở tab thứ hai song song với Fix Rerun; chuẩn bị bản dự phòng từ buổi tập (dùng nếu Fix Rerun quá 8 phút hoặc AI trả lời lệch) |
| 7 | Kịch bản lỗi | `npm run start:v2` (`APP_VERSION=v2`): (1) thông báo tạo đơn hiện trễ 3 giây → ALLOW, AI thêm wait; (2) câu toast duyệt đơn đổi → STOP |
| 8 | Slide | Một file HTML offline: `docs/reports/demo/slides.html`, 11 slide |
| 9 | Phân vai | Một người (dev phụ trách cải tiến) vừa trình bày vừa thao tác |

## Spec app

- `/login`: form `#email`, `[name=password]`, `button[type=submit]`; sai thông tin → "Email hoặc mật khẩu không đúng"
- `/requests` (nhân viên): danh sách đơn + filter Chờ duyệt / Đã duyệt / Từ chối
- `/requests/new`: từ ngày, đến ngày, lý do → "Đã gửi đơn thành công"; nút "In đơn" (`@manual`)
- `/approvals` (quản lý): Duyệt / Từ chối
- API: `GET /api/me`, `POST` / `DELETE /api/leave-requests`
- Sync Scenario: requirement mới "đơn nghỉ trên 3 ngày cần 2 cấp duyệt (Quản lý → Giám đốc)"

## Tiến độ (08/12/2026)

- [x] App gộp vào `demo-app/` của repo demo, chọn bản bằng `APP_VERSION` (v1 mặc định, v2 qua `npm run start:v2`). Đã kiểm chứng sau khi gộp: v1 `OK | 10 passed`, v2 fail đúng `TC-LEAVE-102-003` và `TC-LEAVE-103-001`, smoke test của app 2/2 pass
- [x] Repo demo `leave-demo-app` (branch `main`): config, 3 requirement, 3 scenario, 5 page object, 3 file test (11 TC). `validate:spec` đạt; suite xanh 6/6 lần chạy (10 passed, 1 `@manual` bị loại)
- [x] Buổi tập với Sonnet: 1 lần bằng subagent và 3 lần bằng `/fix-rerun` thật (`claude -p`). STOP đạt 4/4 lần; ALLOW đạt ở mọi lần có lỗi. Độ trễ của v2 tăng từ 1,5 lên 3 giây sau khi phát hiện lỗi timing lúc có lúc không. `/sync-scenario` thật: drift, 4 gap, khoảng 2,5 phút. Fix Rerun mất 4–6,5 phút, khoảng 0,65–0,78 USD mỗi lần. Bản dự phòng: `docs/reports/demo/backup/`
- [x] `slides.html` (11 slide), `agenda.md`, `kich-ban.md` trong `docs/reports/demo/`
- [x] Đã push lên `tms-vunguyen1/leave-demo-app` (public), chỉ giữ branch `main`
- [x] Phân vai: một người làm toàn bộ
- [ ] Bỏ ghi chú gợi ý ALLOW/STOP trong `demo-app/server.js` và `demo-app/README.md` (AI chạy Fix Rerun giờ đọc được code app), rồi tập lại `/fix-rerun` trên v2
- [ ] Tập lại một lần trên máy demo

## Điều chỉnh so với kế hoạch ban đầu

- Lỗi ALLOW đổi từ "đổi id nút" sang "thông báo render trễ bằng JS": theo `fix-rerun-workflow`, element không xuất hiện sau khi đã chờ là STOP, nên đổi id sẽ không ra ALLOW.
- App gộp vào repo (`demo-app/`) và bản v2 chạy bằng `npm run start:v2` thay cho branch `release-v2`, để QC chỉ cần clone một repo. Ba lần tập `/fix-rerun` ở trên chạy khi app còn ở repo riêng.
- TC ID dùng issue key giả `LEAVE-101/102/103`, vì Sync Scenario không hỗ trợ scenario dạng CSV-only.
- `npm test` (pretest → clean) xoá luôn `output/auth-storage/`, nên mỗi lần chạy, mỗi role vẫn đăng nhập 1 lần; phiên chỉ được dùng lại giữa các lần chạy khi dùng `npx codeceptjs run`.
