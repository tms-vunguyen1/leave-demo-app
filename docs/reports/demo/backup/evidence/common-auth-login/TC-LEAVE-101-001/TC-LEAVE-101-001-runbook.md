# Runbook bằng chứng — TC-LEAVE-101-001

TC-LEAVE-101-001: Nhân viên đăng nhập thành công

| | |
|---|---|
| Kết quả | **PASS** |
| Chức năng | common-auth-login |
| Tag | @common-auth-login @TC-LEAVE-101-001 @smoke |
| Thời lượng test | 00:07 |
| Video | [TC-LEAVE-101-001.mp4](./TC-LEAVE-101-001.mp4) |

## Các bước

| # | Thời điểm | Bước | Ảnh chụp |
|---|---|---|---|
| 1 | 00:00 | Goto | [01-goto.png](./01-goto.png) |
| 2 | 00:01 | Login | [02-login.png](./02-login.png)<br>[03-login.png](./03-login.png) |
| 3 | 00:05 | Wait in url "/requests", 5 | [04-wait-in-url-requests-5.png](./04-wait-in-url-requests-5.png)<br>[05-wait-in-url-requests-5.png](./05-wait-in-url-requests-5.png) |
| 4 | 00:06 | See current user name | [06-see-current-user-name.png](./06-see-current-user-name.png) |

## Cách quay lại

```bash
npm run evidence -- @TC-LEAVE-101-001
```

## Lưu ý

Mốc thời gian tính từ lúc test bắt đầu, có thể lệch vài trăm mili-giây so với video. Chỉ quay trên môi trường dữ liệu giả.
