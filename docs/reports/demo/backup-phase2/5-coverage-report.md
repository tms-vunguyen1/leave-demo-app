# Coverage report: LEAVE-102

> Sinh bởi test-advisor-coverage ngày 2026-12-25. Các con số lấy từ `npm run coverage:ac -- LEAVE-102`; mục gắn "đề xuất" là phán đoán của AI, QC quyết định.

## Tổng quan
- Tỷ lệ AC đã bao phủ: 4/5 (80%)

## AC chưa có TC
- AC-1: Danh sách chỉ hiển thị đơn của nhân viên đang đăng nhập, gồm: mã, từ ngày, đến ngày, số ngày, lý do, trạng thái.

## TC thiếu
### (a) Theo đề xuất đã duyệt
- P-001: chưa có TC trong bảng đối chiếu (AC-1)
- P-002: chưa có TC trong bảng đối chiếu (AC-1)
- P-004: chưa có TC trong bảng đối chiếu (AC-2)
- P-005: chưa có TC trong bảng đối chiếu (AC-2)
- P-008: chưa có TC trong bảng đối chiếu (AC-2)
- P-009: chưa có TC trong bảng đối chiếu (AC-2)
- P-012: chưa có TC trong bảng đối chiếu (AC-3)
- P-016: chưa có TC trong bảng đối chiếu (AC-4)

### (b) Thiếu Viewpoint Type (đề xuất)
Lưu ý: cả 5 TC hiện chưa có dòng `**Viewpoint:**`, nên chưa so sánh được theo Viewpoint Type đã khai báo; các mục dưới đây dựa trên nội dung AC và Steps/Expected của TC.
- AC-4 (Đến ngày / Từ ngày): chỉ có TC Validation (Đến ngày trước Từ ngày), thiếu Boundary (VP-160) — AC nêu "sau hoặc bằng", nên Đến ngày = Từ ngày cần một TC (trùng P-016) — đề xuất
- AC-2 (Bộ lọc trạng thái): mới có TC lọc "Chờ duyệt" và "Đã duyệt", thiếu Happy Path cho "Từ chối" và "Tất cả" (VP-087, VP-086; trùng P-008, P-009) — đề xuất
- AC-3 (Gửi đơn): chỉ có Happy Path, thiếu Error Handling khi bấm "Gửi đơn" nhiều lần (VP-068; trùng P-012) — đề xuất

## TC trùng (đề xuất)
| Cặp | Covers | Màn hình | Kết luận | Lý do |
|---|---|---|---|---|
| TC-LEAVE-102-001 ↔ TC-LEAVE-102-002 | AC-2 | /requests | khác dữ liệu | Cùng flow lọc nhưng khác trạng thái được chọn ("Chờ duyệt" và "Đã duyệt") và kết quả mong đợi tương ứng — giữ cả hai (khớp P-006 và P-007) |

---
Bước tiếp: QC review test-proposal.md (bỏ tick/gạch hàng, trả lời Q-xx), rồi chạy lại **test-advisor** để thêm TC cho các hàng đã duyệt mà chưa có TC.
