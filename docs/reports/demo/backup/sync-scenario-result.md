# Kết luận /sync-scenario LEAVE-103, spec-delta (buổi tập 08/12/2026, Sonnet, 59 giây, khoảng 0,32 USD)

Mình đã viết báo cáo gap cho LEAVE-103 (authority `spec-delta`) tại `docs/requirements/LEAVE-103/scenario-gap-report.md`. Chưa chạy test hay validate gì, vì bước này chỉ so sánh.

**Sync status: `❌ drift (blocking automation)`**

Nếu sinh hoặc sửa test từ scenario hiện tại, test sẽ vẫn mã hoá hành vi cũ "mọi đơn một cấp duyệt".

| Gap | Code | Nội dung |
|---|---|---|
| GAP-001 | CHANGED_BEHAVIOR | `TC-LEAVE-103-001` chưa nêu số ngày của đơn. Cần giới hạn đơn ≤ 3 ngày và thêm kiểm tra trạng thái "Đã duyệt". |
| GAP-002 | UNCOVERED_AC | Thêm `TC-LEAVE-103-003`: đơn ≥ 4 ngày, Quản lý duyệt xong thì trạng thái là "Chờ giám đốc duyệt". |
| GAP-003 | UNCOVERED_AC | AC5, thông báo "Đã chuyển đơn cho giám đốc duyệt": gộp vào Expected của `TC-LEAVE-103-003`, phụ thuộc GAP-002. |
| GAP-004 | UNCOVERED_AC | Thêm `TC-LEAVE-103-004`: Giám đốc duyệt xong thì trạng thái là "Đã duyệt". Đang bị chặn bởi các câu hỏi mở bên dưới. |

- **Không gap:** `TC-LEAVE-103-002` (AC3, từ chối) giữ nguyên.
- **Không có tag mồ côi:** đề xuất không xoá hay đánh số lại `TC-…` nào, nên không có tag `@TC-…` mồ côi dù `linkTagToCaseId` đang bật.

**Câu hỏi mở cần QC trả lời (chi tiết trong mục Notes của báo cáo)**
- Số ngày tính theo ngày lịch hay ngày làm việc, và có cần case biên 3/4 ngày không?
- Giám đốc duyệt ở đâu và thấy thông báo nào? Delta không nêu.
- `auth.roles` trong `project.config.yaml` chưa có role giám đốc, cần thêm trước khi tự động hoá GAP-004.
- Giám đốc từ chối đơn 2 cấp có theo AC3 không?

AC2 nói chung "Duyệt → trạng thái Đã duyệt", nhưng với đơn ≥ 4 ngày kết quả khác. Mình coi delta thu hẹp AC2 xuống đơn ≤ 3 ngày thay vì nâng thành `AUTHORITY_CONFLICT`. Nếu không đúng thì QC báo lại.

Bước tiếp theo: QC tick `[x]` hoặc ghi `APPROVE:` trong báo cáo, rồi chạy Apply Scenario Sync, Review Scenario, Check Coverage, Generate Spec. Báo cáo cũng ghi Redmine chưa cập nhật AC4 mới nên nên cập nhật ticket.

Mình không ghi memory vì thư mục memory chưa có `qc_workflow_preference.md`. Báo cáo viết bằng tiếng Việt theo ngôn ngữ của bạn và của các scenario hiện có.
