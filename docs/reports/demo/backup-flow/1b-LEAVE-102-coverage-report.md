# Coverage report: LEAVE-102

> Sinh bởi test-advisor-coverage ngày 2026-12-25. Các con số lấy từ `npm run coverage:ac -- LEAVE-102`; mục gắn "đề xuất" là phán đoán của AI, QC quyết định.

## Tổng quan
- Tỷ lệ AC đã bao phủ: 5/5 (100%)

## AC chưa có TC
Không có.

## TC thiếu
### (a) Theo đề xuất đã duyệt
Không có.
### (b) Thiếu Viewpoint Type (đề xuất)
- AC-2 (bộ lọc trạng thái): TC hiện có chỉ kiểm tra Happy Path, chưa có Error Handling cho trường hợp lọc ra không có đơn (VP-094) — đề xuất (đang chờ Q-01)
- AC-3 (tạo đơn): chưa có Validation (để trống Từ ngày/Đến ngày/Lý do, VP-019, VP-020) và Error Handling (bấm "Gửi đơn" liên tục, VP-068) — đề xuất (Validation đang chờ Q-02)

## TC trùng (đề xuất)
| Cặp | Covers | Màn hình | Kết luận | Lý do |
|---|---|---|---|---|
| TC-LEAVE-102-001 ↔ TC-LEAVE-102-002 | AC-2 | /requests | khác dữ liệu | Cùng flow lọc nhưng khác trạng thái được chọn (Chờ duyệt / Đã duyệt), giữ cả hai |
| TC-LEAVE-102-004 ↔ TC-LEAVE-102-007 | AC-4 | /requests | khác dữ liệu | Cùng flow nhập ngày rồi "Gửi đơn", nhưng 004 là Đến ngày trước Từ ngày (báo lỗi), 007 là Đến ngày bằng Từ ngày (tạo được) — giữ cả hai |

---
Bước tiếp: chạy **check-coverage** để so scenario với code test.
