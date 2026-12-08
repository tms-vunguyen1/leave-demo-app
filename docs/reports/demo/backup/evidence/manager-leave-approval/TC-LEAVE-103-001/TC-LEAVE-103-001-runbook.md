# Runbook bằng chứng — TC-LEAVE-103-001

TC-LEAVE-103-001: Duyệt đơn nghỉ phép

| | |
|---|---|
| Kết quả | **PASS** |
| Chức năng | manager-leave-approval |
| Tag | @manager-leave-approval @role-manager @TC-LEAVE-103-001 @smoke |
| Thời lượng test | 00:06 |
| Video | [TC-LEAVE-103-001.mp4](./TC-LEAVE-103-001.mp4) |

## Các bước

| # | Thời điểm | Bước | Ảnh chụp |
|---|---|---|---|
| 1 | 00:00 | Ensure role session "manager" | [01-ensure-role-session-manager.png](./01-ensure-role-session-manager.png) |
| 2 | 00:02 | Goto | [02-goto.png](./02-goto.png) |
| 3 | 00:03 | Approve | [03-approve.png](./03-approve.png)<br>[04-approve.png](./04-approve.png) |
| 4 | 00:05 | See toast | [05-see-toast.png](./05-see-toast.png)<br>[06-see-toast.png](./06-see-toast.png) |
| 5 | 00:06 | Dont see pending request | [07-dont-see-pending-request.png](./07-dont-see-pending-request.png) |

## Cách quay lại

```bash
npm run evidence -- @TC-LEAVE-103-001
```

## Lưu ý

Mốc thời gian tính từ lúc test bắt đầu, có thể lệch vài trăm mili-giây so với video. Chỉ quay trên môi trường dữ liệu giả.
