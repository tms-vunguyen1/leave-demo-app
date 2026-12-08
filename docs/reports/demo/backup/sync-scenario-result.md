Tôi đã viết xong gap report cho LEAVE-103 tại `docs/requirements/LEAVE-103/scenario-gap-report.md`. Tôi không sửa scenario, test hay `requirement.md`.

**Sync status: ❌ drift (blocking automation).** Scenario hiện chỉ mô tả luồng một cấp, nên chưa nên sinh hay sửa test từ nó.

| Gap | Mã | Nội dung đề xuất |
|---|---|---|
| GAP-001 | CHANGED_BEHAVIOR | TC-001: ghi rõ đơn ≤ 3 ngày và thêm kiểm tra trạng thái "Đã duyệt" |
| GAP-002 | UNCOVERED_AC | Thêm TC-003: đơn ≥ 4 ngày, Quản lý duyệt thì hiện "Đã chuyển đơn cho giám đốc duyệt" và trạng thái "Chờ giám đốc duyệt" |
| GAP-003 | UNCOVERED_AC | Thêm TC-004: Giám đốc duyệt thì đơn thành "Đã duyệt" |
| GAP-004 | UNCOVERED_AC | Thêm TC-005: ranh giới đúng 3 ngày |

TC-002 (Từ chối) khớp yêu cầu mới, không có gap.

- **GAP-003 chưa thể Apply.** `auth.roles` chỉ có `employee` và `manager`, chưa có role Giám đốc. Cần QC trả lời Q1–Q3: tên role và tài khoản test, trang nơi Giám đốc duyệt, và thông báo khi Giám đốc duyệt.
- **Còn hai câu hỏi khác.** Q4 hỏi Giám đốc có được từ chối đơn "Chờ giám đốc duyệt" không. Q5 hỏi "từ 4 ngày" tính theo ngày lịch hay ngày làm việc. Q5 ảnh hưởng dữ liệu của GAP-002 và GAP-004.
- **Expected của TC-003.** Tôi không ghi việc đơn rời danh sách chờ của Quản lý, vì khách hàng chưa nói điều này (Q2).
- **Test hiện tại vẫn đúng.** Seed đang dùng đơn 2 ngày (11–12/01/2027), nên TC-001 và TC-002 vẫn nằm đúng nhánh ≤ 3 ngày. Các case ≥ 4 ngày cần dữ liệu seed riêng.
- **`requirement.md` đã lỗi thời.** AC 4 ("chỉ một cấp duyệt") và History Notes còn giữ nội dung cũ. Báo cáo có nêu rõ để QC cập nhật tay hoặc thêm `spec-delta.md`.
- **Chưa đối chiếu mã nguồn FE.** Các case đề xuất đều ở mức `[AC]`.

Bước tiếp theo: QC trả lời Q1–Q5 và tick các mục duyệt, rồi chạy Apply Scenario Sync → Review Scenario → Check Coverage → Generate Spec.
