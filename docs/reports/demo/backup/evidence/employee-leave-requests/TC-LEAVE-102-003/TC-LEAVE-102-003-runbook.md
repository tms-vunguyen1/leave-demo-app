# Runbook bằng chứng — TC-LEAVE-102-003

TC-LEAVE-102-003: Tạo đơn nghỉ phép thành công

| | |
|---|---|
| Kết quả | **PASS** |
| Chức năng | employee-leave-requests |
| Tag | @employee-leave-requests @role-employee @TC-LEAVE-102-003 @smoke |
| Thời lượng test | 00:10 |
| Video | [TC-LEAVE-102-003.mp4](./TC-LEAVE-102-003.mp4) |

## Các bước

| # | Thời điểm | Bước | Ảnh chụp |
|---|---|---|---|
| 1 | 00:00 | Ensure role session "employee" | [01-ensure-role-session-employee.png](./01-ensure-role-session-employee.png) |
| 2 | 00:00 | Goto | [02-goto.png](./02-goto.png) |
| 3 | 00:01 | Submit request | [03-submit-request.png](./03-submit-request.png)<br>[04-submit-request.png](./04-submit-request.png) |
| 4 | 00:07 | Wait in url "/requests?created=1", 5 | [05-wait-in-url-requests-created-1-5.png](./05-wait-in-url-requests-created-1-5.png) |
| 5 | 00:07 | Wait for list | [06-wait-for-list.png](./06-wait-for-list.png)<br>[07-wait-for-list.png](./07-wait-for-list.png) |
| 6 | 00:08 | See flash message | [08-see-flash-message.png](./08-see-flash-message.png)<br>[09-see-flash-message.png](./09-see-flash-message.png) |
| 7 | 00:08 | See request | [10-see-request.png](./10-see-request.png)<br>[11-see-request.png](./11-see-request.png) |

## Cách quay lại

```bash
npm run evidence -- @TC-LEAVE-102-003
```

## Lưu ý

Mốc thời gian tính từ lúc test bắt đầu, có thể lệch vài trăm mili-giây so với video. Chỉ quay trên môi trường dữ liệu giả.
