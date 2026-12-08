# Agenda: Demo cải tiến Automation Testing

| | |
|---|---|
| **Thời lượng** | 60 phút |
| **Thành phần** | DM, leader, dev phụ trách cải tiến, QC |
| **Mục tiêu** | Báo cáo kết quả 10 cải tiến và cho thấy các cải tiến chạy thật; buổi họp không cần ra quyết định |
| **Ứng dụng demo** | Quản lý đơn nghỉ phép (thư mục `demo-app/` trong branch demo), do team tự xây dựng để demo ổn định |
| **Tài liệu trình chiếu** | `docs/reports/demo/slides.html` (mở bằng trình duyệt, phím ← → để chuyển slide, phím F để bật toàn màn hình) |
| **Kịch bản chi tiết** | `docs/reports/demo/kich-ban.md` |

## Phân nhóm nội dung

| Nhóm | Hạng mục | Cách trình bày |
|---|---|---|
| **Demo chạy thật** | 2.3 Fix Rerun, 2.10 Fail report, 2.2 Sync Scenario, 2.6 Evidence, 2.4 Session theo role, 2.5 Seed/cleanup, 2.9 Run profile (`@manual`) | Chạy trực tiếp trên app; output của buổi tập được giữ làm bản dự phòng |
| **Chỉ trình bày** | 2.1 Pre-commit, 2.7 AGENTS.md, 2.8 Naming | Mỗi hạng mục được tóm tắt trên slide 6 (vấn đề, giải pháp, số liệu) |

## Phân bổ thời gian

| Thời gian | Nội dung | Slide / thao tác | Kết quả người xem thấy được |
|---|---|---|---|
| 0–10′ | Bối cảnh, 10 cải tiến, số liệu kiểm chứng, ba cải tiến chỉ trình bày | Slide 1–6 | Vấn đề trước cải tiến; 10/10 hạng mục đạt; các số liệu 9/9 so với 4/9, 6 → 1 lần đăng nhập, ít token hơn khoảng 3 lần |
| 10–13′ | Giới thiệu app Đơn nghỉ phép | Slide 7, mở app trên trình duyệt | Ba màn hình, hai role, 11 test case |
| 13–21′ | **Màn 1:** chạy suite xanh | `npm test` | 10 passed; log app cho thấy mỗi role đăng nhập 1 lần, đơn seed được tạo rồi xoá; case In đơn (`@manual`) không chạy |
| 21–33′ | **Màn 2:** dev deploy v2, Fail report, Fix Rerun | Slide 8–9, `npm test`, `npm run report:fail`, lệnh Fix Rerun | 2 case fail; một case AI tự sửa (ALLOW, thêm wait), một case AI dừng lại (STOP, không sửa expected) |
| 33–38′ | **Màn 3:** Evidence | `npm run evidence -- @TC-LEAVE-102-003` | Video mp4, ảnh chụp từng bước và runbook; ô mật khẩu được làm mờ |
| 38–46′ | **Màn 4:** requirement thay đổi, Sync Scenario | Lệnh Sync Scenario (đã khởi động song song từ Màn 2) | Gap report ghi `❌ drift`; scenario và test không bị sửa |
| 46–60′ | Hiện trạng, việc còn lại, hỏi đáp | Slide 10–11 | 14 phút, gồm 4 phút dự phòng cho phần chạy chậm hơn dự kiến |

## Test case dùng trong demo

| Test case | Nội dung | Dùng ở |
|---|---|---|
| `TC-LEAVE-102-001`, `TC-LEAVE-102-002` | Lọc danh sách theo trạng thái, dữ liệu seed qua API | Màn 1 (seed/cleanup) |
| `TC-LEAVE-102-005` | In đơn, gắn `@manual` | Màn 1 (không chạy) |
| `TC-LEAVE-102-003` | Tạo đơn thành công | Màn 2 (ALLOW), Màn 3 (evidence) |
| `TC-LEAVE-103-001` | Quản lý duyệt đơn | Màn 2 (STOP), Màn 4 (Sync Scenario) |
| `TC-LEAVE-101-001` … `004` | Đăng nhập bằng form UI | Màn 1 (so sánh với nhóm dùng session theo role) |
