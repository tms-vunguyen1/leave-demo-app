# Fixture: ac-coverage

Fixture cho `tests/unit/ac-coverage.test.ts`. Các lỗi được cài sẵn theo docs/specs/test-advisor.md §8. Khi sửa fixture, phải sửa unit test tương ứng.

- `requirement.md` (KEY `LEAVE`) có 6 AC: AC-3 bị gạch, AC-5 mang nhãn `[derived]` và vẫn được tính. Mẫu số là 5 (AC-1, AC-2, AC-4, AC-5, AC-6).
- AC-6 không có TC nào bao phủ, nên tỷ lệ là 4/5 = 80%. AC-5 hiện ở dòng "AC do AI tách từ mô tả".
- AC-4 chỉ được bao phủ bởi `TC-LIST-001`. TC này thuộc KEY `LEAVE` nhờ bảng đối chiếu P → TC, không nhờ tiền tố ID.
- TC thiếu (a) gồm P-004 (đã duyệt nhưng không có TC) và P-005 (trỏ tới `TC-LEAVE-099`, một TC không tồn tại). P-006 chưa duyệt và P-007 đã bị gạch, nên không bị báo.
- Ứng viên trùng chỉ có một cặp: `TC-LEAVE-002` và `TC-LEAVE-003`.
- `validate:naming` phải báo lỗi với `TC-LEAVE-007` (`Covers: AC-9`) và `TC-LEAVE-008` (`VP-999`). Nó chỉ cảnh báo với `TC-LEAVE-005` (trỏ tới AC-3 đã gạch) và `TC-LEAVE-009` (thiếu dòng `Covers`).
- `no-active-ac/requirement.md` có mọi AC đều bị gạch (kể cả một AC `[derived]`), nên báo cáo phải ghi "không có AC còn hiệu lực".
