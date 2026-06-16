## Feature: Register

## Page: https://mizuno.daijob.com/member/reg_login?org_method_name=register

### Test Case: TC-001 User can register and is redirected to Quick Resume

**Pre-condition:** User đã ở trang register và có basic auth `daijob/daijob2waww`. Dữ liệu test dùng email ngẫu nhiên có đuôi `@tomosia.com` và password `Le1234567`.

**Steps:**

1. Mở trang register.
2. Nhập email vào textbox `E-mail`.
3. Nhập password hợp lệ vào textbox `パスワード`.
4. Tick checkbox `Terms of Use and Privacy Policy`.
5. Chờ khoảng 10s để xử lý captcha thủ công nếu có.
6. Click button `同意して会員登録する（無料）`.
7. Chờ redirect tới trang registerFinish và kiểm tra thông báo `登録が完了しました！`.
8. Chờ tiếp redirect tới trang quick_resume và kiểm tra URL chứa `/members/resume/quick_resume/`.

**Expected Result:**

- Đăng ký thành công.
- Hiển thị message thành công `登録が完了しました！`.
- Người dùng được chuyển tới `registerFinish` theo URL `https://mizuno.daijob.com/id/members/registerfinish/finish?url_parameters=&destination=members%2Fresume%2Fnew_resume%3Fspecified_destination%3Dquick_resume`.
- Sau đó redirect tới màn `quick_resume` và URL chứa `/members/resume/quick_resume/`.
