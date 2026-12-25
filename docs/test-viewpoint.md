# Test Viewpoint 

- Các con số ví dụ (20 record/page, 20 MB, 100.000 record, zoom 50%–200%) cần thay bằng giá trị trong requirement của dự án.

| VP ID | Category | Level 1 | Level 2 | Checkpoint | Viewpoint Type |
|---|---|---|---|---|---|
| VP-001 | All items | Layout | Đối tượng | Hiển thị đủ các đối tượng trên màn hình đúng như spec (label, item, button, icon) | Happy Path |
| VP-002 | All items | Layout | Vị trí, khoảng cách | Vị trí, thứ tự và khoảng cách giữa các đối tượng đúng thiết kế, không chồng chéo | Happy Path |
| VP-003 | All items | Layout | Màu sắc, font | Màu nền, màu chữ, font, font size đúng thiết kế trên toàn màn hình | Happy Path |
| VP-004 | All items | Layout | Label, chính tả | Label, tiêu đề, placeholder đúng nội dung spec, không sai chính tả | Happy Path |
| VP-005 | All items | Type |  | Loại của đối tượng đúng thiết kế (textbox, pull down, checkbox, button…) | Happy Path |
| VP-006 | All items | Giá trị khởi tạo |  | Giá trị default, trạng thái enable/disable và vị trí focus ban đầu của các item đúng spec | Happy Path |
| VP-007 | All items | Format | Ngày giờ | Ngày giờ hiển thị đúng format spec (VD: YYYY/MM/DD HH:mm) | Happy Path |
| VP-008 | All items | Format | Số, tiền | Số, tiền hiển thị đúng dấu phân cách hàng nghìn, số chữ số thập phân và đơn vị theo spec | Happy Path |
| VP-009 | All items | Format | Fullsize, halfsize | Ký tự fullsize/halfsize hiển thị đúng theo spec | Happy Path |
| VP-010 | All items | Fixed value |  | Item hiển thị giá trị cố định thì giá trị đúng như spec | Happy Path |
| VP-011 | All items | Align | Số, tiền | Dữ liệu số, tiền được canh phải | Happy Path |
| VP-012 | All items | Align | Text | Dữ liệu text được canh trái | Happy Path |
| VP-013 | All items | Align | Phân loại, No | Cột phân loại và số thứ tự (No) được canh giữa | Happy Path |
| VP-014 | All items | DB value | Mapping | Giá trị hiển thị được lấy đúng bảng, đúng cột trong DB | Happy Path |
| VP-015 | All items | DB value | Độ dài = maxlength | Dữ liệu trong DB có độ dài bằng maxlength thì hiển thị đủ, không vỡ layout | Boundary |
| VP-016 | All items | DB value | Null | Dữ liệu trong DB là null thì hiển thị đúng spec (để trống hoặc "-"), không lỗi | Boundary |
| VP-017 | All items | Tab key | Tab, Shift + Tab | Focus di chuyển lần lượt qua các đối tượng theo thứ tự trái sang phải, trên xuống dưới | Happy Path |
| VP-018 | All items | Enter key |  | Nhấn Enter trong form thì xử lý đúng spec (submit, search hoặc không làm gì) | Happy Path |
| VP-019 | Textbox | Bắt buộc | Không input | Để trống item bắt buộc rồi submit thì hiển thị msg lỗi | Validation |
| VP-020 | Textbox | Bắt buộc | Chỉ input space | Chỉ input space (halfsize, fullsize) thì xử lý như không input, hiển thị msg lỗi | Validation |
| VP-021 | Textbox | Minlength | minlength - 1 | Hiển thị msg lỗi | Boundary |
| VP-022 | Textbox | Minlength | minlength | Input được, không có lỗi | Boundary |
| VP-023 | Textbox | Maxlength | maxlength | Input được đủ maxlength ký tự và lưu đủ vào DB | Boundary |
| VP-024 | Textbox | Maxlength | maxlength + 1 | Khi nhập vượt maxlength, hệ thống xử lý theo spec (chặn ký tự vượt giới hạn hoặc hiển thị validation message); dữ liệu vượt giới hạn không được lưu. | Boundary |
| VP-025 | Textbox | Maxlength | Paste chuỗi dài | Paste chuỗi dài hơn maxlength thì bị cắt hoặc hiển thị msg lỗi theo spec | Boundary |
| VP-026 | Textbox | Space | Space ở đầu, cuối | Space ở đầu, cuối được trim hoặc giữ nguyên theo spec | Validation |
| VP-027 | Textbox | Password | Mask | Password được mask khi hiển thị; hành vi copy/paste phải tuân theo requirement và chính sách bảo mật của hệ thống. | Validation |
| VP-028 | Textbox | Zipcode | Ký tự cho phép | Chỉ input được số và 1 ký tự "-" theo format spec (VD: 123-4567) | Validation |
| VP-029 | Textbox | Phone number | Số ký tự | Chỉ input được số ký tự theo spec (VD: 10 hoặc 11 số) | Validation |
| VP-030 | Textbox | Phone number | Ký tự cho phép | Chỉ input được số và ký tự "-" | Validation |
| VP-031 | Textbox | Date | Format | Chỉ input được theo format "YYYY/MM/DD", sai format thì hiển thị msg lỗi | Validation |
| VP-032 | Textbox | Number/Money | Ký tự cho phép | Chỉ input được ký tự số; input chữ, ký tự đặc biệt thì bị chặn hoặc hiển thị msg lỗi | Validation |
| VP-033 | Textbox | Number/Money | Số âm, số thập phân | Số âm, số thập phân được chấp nhận hoặc hiển thị msg lỗi theo spec | Validation |
| VP-034 | Textbox | Number/Money | Giá trị min, max | Kiểm tra giá trị min và max; giá trị nhỏ hơn min hoặc lớn hơn max phải được xử lý theo validation rule trong spec. | Boundary |
| VP-035 | Textbox | Email | Format | Chỉ input được theo format X@abc.xyz (X chứa a-z, A-Z, 0-9, _ . -), sai format thì hiển thị msg lỗi | Validation |
| VP-036 | Textbox | Ký tự đặc biệt | Tiếng Nhật, tiếng Việt, emoji | Input, lưu và hiển thị đúng, không lỗi font; hoặc hiển thị msg lỗi nếu spec không cho phép | Validation |
| VP-037 | Text area | Input | Input bình thường | Input được, bộ đếm ký tự (nếu có) hiển thị đúng | Happy Path |
| VP-038 | Text area | Input | Ctrl + C, Ctrl + V | Paste được bằng bàn phím, số ký tự được đếm đúng | Happy Path |
| VP-039 | Text area | Input | Chuột phải, Copy & Paste | Paste được bằng chuột, số ký tự được đếm đúng | Happy Path |
| VP-040 | Text area | Input | Ký tự đặc biệt | Ký tự xuống dòng, halfsize, fullsize, space halfsize, space fullsize được đếm và lưu đúng spec | Happy Path |
| VP-041 | Text area | Placeholder |  | Placeholder đúng nội dung spec, chữ không bị cắt | Happy Path |
| VP-042 | Text area | Minlength | minlength - 1 | Hiển thị msg lỗi | Boundary |
| VP-043 | Text area | Maxlength | maxlength + 1 | Không input được ký tự thứ maxlength + 1, hoặc hiển thị msg lỗi theo spec | Boundary |
| VP-044 | Text area | Hiển thị | Nội dung nhiều dòng | Sau khi lưu, nội dung hiển thị đúng xuống dòng; có scroll khi vượt chiều cao | Happy Path |
| VP-045 | Pull down | Danh sách | Thứ tự | Các option hiển thị đúng thứ tự theo spec | Happy Path |
| VP-046 | Pull down | Danh sách | Nội dung | Đủ và đúng các option theo spec hoặc master DB | Happy Path |
| VP-047 | Pull down | Giá trị khởi tạo |  | Giá trị default đúng spec | Happy Path |
| VP-048 | Pull down | Data binding |  | Giá trị (VALUE) gửi lên server khớp với option được chọn | Happy Path |
| VP-049 | Pull down | Bắt buộc | Không chọn | Item bắt buộc mà không chọn thì hiển thị msg lỗi | Validation |
| VP-050 | Pull down | Liên kết | Pull down phụ thuộc | Đổi giá trị pull down cha thì danh sách pull down con được cập nhật, giá trị cũ không hợp lệ bị xóa | Happy Path |
| VP-051 | Checkbox | Event | Click checkbox | Item được check/uncheck | Happy Path |
| VP-052 | Checkbox | Event | Click label | Checkbox được check/uncheck (theo spec) | Happy Path |
| VP-053 | Checkbox | Check all | Click Check all | Check thì tất cả item được check, uncheck thì tất cả item được uncheck | Happy Path |
| VP-054 | Checkbox | Check all | Check từng item | Check đủ tất cả item thì Check all tự check; bỏ 1 item thì Check all tự uncheck | Happy Path |
| VP-055 | Radio button | Event | Click radio button | Item được chọn | Happy Path |
| VP-056 | Radio button | Event | Click label | Radio button được chọn (theo spec) | Happy Path |
| VP-057 | Radio button | Chọn một |  | Trong cùng một nhóm chỉ chọn được 1 radio button | Happy Path |
| VP-058 | Calendar | Giá trị khởi tạo |  | Giá trị default và format ngày hiển thị đúng spec (VD: YYYY/MM/DD) | Happy Path |
| VP-059 | Calendar | Chọn ngày |  | Chọn ngày bằng calendar và input tay đều được, giá trị hiển thị khớp nhau | Happy Path |
| VP-060 | Calendar | Ngày không hợp lệ | VD: 2027/02/30 | Hiển thị msg lỗi | Validation |
| VP-061 | Calendar | Giới hạn ngày | Quá khứ, tương lai, min/max date | Ngày ngoài giới hạn thì không chọn được | Boundary |
| VP-062 | Calendar | Năm nhuận | 29/02 | Chọn được ở năm nhuận, không có ở năm thường | Boundary |
| VP-063 | Calendar | Điều hướng |  | Chuyển tháng/năm, button Today, button Clear hoạt động đúng | Happy Path |
| VP-064 | Button | Trạng thái | Enable/disable | Button enable/disable đúng điều kiện theo spec | Happy Path |
| VP-065 | Button | Click check | Validate | Click submit thì validate data input trước khi xử lý | Validation |
| VP-066 | Button | Click check | Di chuyển màn hình | Click button thì di chuyển đúng màn hình đích | Happy Path |
| VP-067 | Button | Click check | Dialog xác nhận | Button xử lý quan trọng (xóa, gửi) hiển thị dialog xác nhận trước khi thực hiện | Happy Path |
| VP-068 | Button | Double click |  | Double click hoặc click liên tục thì chỉ xử lý 1 lần, không tạo dữ liệu trùng | Error Handling |
| VP-069 | Link | Trạng thái |  | Link active/disable đúng spec | Happy Path |
| VP-070 | Link | Click check | Link đích | Click link thì mở đúng URL theo spec (VD: http://localhost/XXX) | Happy Path |
| VP-071 | Link | Click check | Tab, cửa sổ mới | Link mở tab/cửa sổ mới (theo spec) thì mở đúng URL | Happy Path |
| VP-072 | Hover | Hiệu ứng |  | Hover vào button, link, icon, dòng trong bảng thì đổi màu và con trỏ chuột đúng thiết kế | Happy Path |
| VP-073 | Hover | Tooltip |  | Tooltip hiển thị đúng nội dung, đúng vị trí, không bị che hoặc tràn khỏi màn hình | Happy Path |
| VP-074 | Hover | Disable |  | Đối tượng bị disable thì không có hiệu ứng hover | Happy Path |
| VP-075 | Hover | Text bị cắt |  | Text dài bị cắt (…) thì khi hover hiển thị đầy đủ nội dung | Happy Path |
| VP-076 | Modal, popup | Hiển thị |  | Modal/popup hiển thị đúng vị trí, tiêu đề, nội dung, button theo spec | Happy Path |
| VP-077 | Modal, popup | Đóng popup | X, Cancel, ESC, click ra ngoài | Đóng được bằng các cách theo spec | Happy Path |
| VP-078 | Modal, popup | Đóng popup | Đóng khi đang input | Dữ liệu đang input không được lưu | Happy Path |
| VP-079 | Modal, popup | Màn hình phía sau |  | Khi popup đang mở thì không thao tác được màn hình phía sau | Happy Path |
| VP-080 | Modal, popup | Mở lại |  | Mở lại popup thì dữ liệu được reset về giá trị khởi tạo | Happy Path |
| VP-081 | Modal, popup | Nhiều popup |  | Mở popup chồng popup thì hiển thị đúng thứ tự, đóng đúng popup trên cùng | Happy Path |
| VP-082 | Breadcrumb | Hiển thị |  | Breadcrumb hiển thị đúng thứ tự cấp và tên màn hình theo spec | Happy Path |
| VP-083 | Breadcrumb | Click check |  | Click vào từng cấp thì di chuyển đúng màn hình, cấp hiện tại không có link | Happy Path |
| VP-084 | Breadcrumb | Cập nhật | Back trình duyệt | Breadcrumb cập nhật đúng khi di chuyển màn hình, kể cả khi dùng nút Back của trình duyệt | Happy Path |
| VP-085 | Breadcrumb | Text dài |  | Tên màn hình quá dài thì hiển thị (…) và không vỡ layout | Boundary |
| VP-086 | Search | Điều kiện search | Không input | Hiển thị toàn bộ data hoặc msg theo spec | Happy Path |
| VP-087 | Search | Điều kiện search | Từng item một | Kết quả đúng điều kiện của từng item | Happy Path |
| VP-088 | Search | Điều kiện search | Kết hợp nhiều item | Kết quả thỏa mãn tất cả điều kiện (AND/OR theo spec) | Happy Path |
| VP-089 | Search | Điều kiện search | Tất cả item | Kết quả đúng điều kiện | Happy Path |
| VP-090 | Search | Điều kiện search | Tiếng Nhật, tiếng Việt | Search được, kết quả đúng | Happy Path |
| VP-091 | Search | Điều kiện search | Ký tự %, _, ' | Tìm kiếm với %, _, ' được xử lý đúng theo quy tắc search trong spec; không gây lỗi, không làm sai lệch kết quả hoặc lộ dữ liệu. | Validation |
| VP-092 | Search | Điều kiện search | Khớp một phần, khớp chính xác | Cách so khớp đúng spec | Happy Path |
| VP-093 | Search | Kết quả | Có kết quả | Layout phần kết quả đúng spec, số record khớp DB | Happy Path |
| VP-094 | Search | Kết quả | Không có kết quả | Hiển thị msg không có dữ liệu | Error Handling |
| VP-095 | Search | Kết quả | Click Clear | Điều kiện search về giá trị khởi tạo | Happy Path |
| VP-096 | Search | Phân trang (20 record/page) | 1 record | Không hiển thị phân trang | Boundary |
| VP-097 | Search | Phân trang (20 record/page) | 19 record | Không hiển thị phân trang | Boundary |
| VP-098 | Search | Phân trang (20 record/page) | 20 record | Không hiển thị phân trang | Boundary |
| VP-099 | Search | Phân trang (20 record/page) | 21 record | Hiển thị phân trang, page 2 có 1 record | Boundary |
| VP-100 | Search | Phân trang (20 record/page) | 40 record | Hiển thị phân trang, page 2 có 20 record | Boundary |
| VP-101 | Search | Phân trang (20 record/page) | 41 record | Page 2 có 20 record, page 3 có 1 record | Boundary |
| VP-102 | Search | Phân trang (20 record/page) | Chuyển trang | Giữ nguyên điều kiện search và thứ tự sort | Happy Path |
| VP-103 | Sort | Chiều sort |  | Click tiêu đề cột thì sort tăng/giảm dần, icon thể hiện đúng chiều sort | Happy Path |
| VP-104 | Sort | Kiểu dữ liệu |  | Sort đúng theo kiểu dữ liệu: số theo giá trị, ngày theo thời gian, text tiếng Việt/tiếng Nhật | Happy Path |
| VP-105 | Sort | Giá trị null |  | Giá trị null/trống được sắp xếp ở vị trí theo spec | Boundary |
| VP-106 | Sort | Phạm vi sort |  | Sort trên toàn bộ dữ liệu, không chỉ trang hiện tại | Happy Path |
| VP-107 | File upload | Một file | Không chọn file | Click upload thì hiển thị msg lỗi | Validation |
| VP-108 | File upload | Một file | File hợp lệ | Upload thành công | Happy Path |
| VP-109 | File upload | Một file | Chọn file rồi xóa | Click upload thì hiển thị msg lỗi | Validation |
| VP-110 | File upload | Tên file | Tiếng Nhật, tiếng Việt, tiếng Anh | Upload thành công, tên file không lỗi font | Happy Path |
| VP-111 | File upload | Tên file | Ký tự đặc biệt | Upload được hoặc hiển thị msg lỗi theo spec | Validation |
| VP-112 | File upload | Tên file | Path dài tối đa | Path đúng max length upload được, vượt quá thì hiển thị msg lỗi | Boundary |
| VP-113 | File upload | Extension | Extension cho phép | Upload thành công | Happy Path |
| VP-114 | File upload | Extension | Extension không cho phép | Hiển thị msg lỗi | Validation |
| VP-115 | File upload | Extension | Không có extension | Hiển thị msg lỗi | Validation |
| VP-116 | File upload | Extension | Đổi đuôi file (VD: .exe thành .jpg) | File bị từ chối theo nội dung thật | Validation |
| VP-117 | File upload | File size | 0 byte | Xử lý theo spec (hiển thị msg lỗi hoặc chấp nhận) | Boundary |
| VP-118 | File upload | File size |  | Upload thành công, không bị timeout | Boundary |
| VP-119 | File upload | File size | > maxsize | Hiển thị msg lỗi | Boundary |
| VP-120 | File upload | Nhiều file | Tổng size ≤ maxsize | Upload thành công tất cả file | Boundary |
| VP-121 | File upload | Nhiều file | Tổng size > maxsize | Hiển thị msg lỗi | Boundary |
| VP-122 | File upload | Nhiều file | Vượt số lượng file tối đa | Hiển thị msg lỗi | Boundary |
| VP-123 | File upload | Upload thất bại | 1 file, nhiều file | Hiển thị msg lỗi, không lưu file dở dang | Error Handling |
| VP-124 | File upload | Upload lại |  | Upload, xóa rồi upload lại cùng file thì không lỗi | Happy Path |
| VP-125 | File upload | Lưu trên server |  | Tên file và đường dẫn lưu trên server đúng spec | Happy Path |
| VP-126 | File download | File name |  | Tên file download đúng format spec | Happy Path |
| VP-127 | File download | Format |  | Format, nội dung file đúng và mở được | Happy Path |
| VP-128 | File download | Lỗi file | File vật lý không tồn tại | Hiển thị msg lỗi | Error Handling |
| VP-129 | File download | Quyền | Truy cập URL trực tiếp | Không download được file không có quyền | Permission |
| VP-130 | File download | Performance |  | Thời gian download nằm trong ngưỡng spec | Non-functional |
| VP-131 | Import CSV | File name | Tiếng Nhật, tiếng Anh | Import thành công | Happy Path |
| VP-132 | Import CSV | File name | Ký tự đặc biệt | Import được hoặc hiển thị msg lỗi theo spec | Validation |
| VP-133 | Import CSV | Extension | .csv | Import thành công | Happy Path |
| VP-134 | Import CSV | Extension | .txt, .exe | Hiển thị msg lỗi | Validation |
| VP-135 | Import CSV | File size | 0 KB | Hiển thị msg lỗi | Boundary |
| VP-136 | Import CSV | File size | Size thông thường (VD: 15 KB) | Import thành công | Happy Path |
| VP-137 | Import CSV | File size | Size lớn (VD: 20 MB) | File có dung lượng trong giới hạn cấu hình được import thành công; file vượt giới hạn bị từ chối với thông báo phù hợp. | Boundary |
| VP-138 | Import CSV | Header | Có header, không có header | Xử lý đúng spec | Validation |
| VP-139 | Import CSV | Nội dung file | Sai format | Hiển thị msg lỗi, không import data | Validation |
| VP-140 | Import CSV | Nội dung file | Ký tự tiếng Nhật | Import đúng, không lỗi encoding | Happy Path |
| VP-141 | Import CSV | Nội dung file | Ký tự tiếng Anh | Import đúng | Happy Path |
| VP-142 | Import CSV | Nội dung file | Có dòng lỗi | Msg chỉ rõ dòng, cột lỗi | Validation |
| VP-143 | Import CSV | Số lượng record | 1 record | Import thành công | Boundary |
| VP-144 | Import CSV | Số lượng record | 1.000 record | Import thành công | Boundary |
| VP-145 | Import CSV | Số lượng record | 100.000 record | Kiểm tra import với số lượng record lớn: trong giới hạn thì xử lý đúng; vượt giới hạn thì bị từ chối/ xử lý theo spec và không làm hệ thống treo. | Boundary |
| VP-146 | Import CSV | DB | Mapping | Insert/update/delete đúng từng field trong CSV vào column tương ứng trong DB | Happy Path |
| VP-147 | Import CSV | DB | Rollback | Khi một record trong batch bị lỗi, dữ liệu được commit/rollback đúng theo transaction rule; không để lại dữ liệu ở trạng thái không nhất quán. | Error Handling |
| VP-148 | Import CSV | Performance |  | Thời gian import và tải server nằm trong ngưỡng spec | Non-functional |
| VP-149 | Export CSV | File name | Format | Tên file đúng format spec | Happy Path |
| VP-150 | Export CSV | File name | Trùng tên file đã tồn tại | Xử lý đúng spec (ghi đè hoặc đổi tên) | Boundary |
| VP-151 | Export CSV | Data | Format | Thứ tự cột, header, dấu phân cách đúng spec | Happy Path |
| VP-152 | Export CSV | Data | Giá trị | Giá trị khớp data trên màn hình, DB và điều kiện search | Happy Path |
| VP-153 | Export CSV | Data | Encoding | Đúng encoding spec (Shift-JIS, EUC, UTF-8…), mở bằng Excel không lỗi font | Happy Path |
| VP-154 | Export CSV | Data | Không có data | Xuất file chỉ có header hoặc hiển thị msg theo spec | Boundary |
| VP-155 | Export CSV | Data | Dấu phẩy, xuống dòng, ngoặc kép | Giá trị được escape đúng, không lệch cột | Boundary |
| VP-156 | Message | Nội dung |  | Nội dung msg đúng spec, không sai chính tả | Happy Path |
| VP-157 | Message | Parameter |  | Param truyền vào msg hiển thị đúng giá trị | Happy Path |
| VP-158 | Message | Hiển thị |  | Msg hiển thị đúng vị trí, đúng loại (lỗi, cảnh báo, thành công) | Happy Path |
| VP-159 | Message | Message common |  | Msg common thống nhất trên tất cả màn hình | Happy Path |
| VP-160 | Common | Tương quan | Ngày bắt đầu, kết thúc | Không chọn được ngày kết thúc trước ngày bắt đầu và ngược lại | Validation |
| VP-161 | Common | Flow di chuyển màn hình |  | Flow di chuyển giữa các màn hình đúng spec | Happy Path |
| VP-162 | Common | Back, F5 trình duyệt |  | Nhấn Back hoặc F5 thì không mất dữ liệu hoặc gửi lại dữ liệu ngoài spec | Error Handling |
| VP-163 | Common | Rời màn hình khi chưa lưu |  | Hiển thị cảnh báo mất dữ liệu theo spec | Error Handling |
| VP-164 | API | URL và Method |  | URL và Method của API đúng tài liệu spec | Happy Path |
| VP-165 | API | Parameter request | Cấu trúc | Cấu trúc params truyền đi đúng spec | Happy Path |
| VP-166 | API | Parameter request | Data valid | Với request hợp lệ, API trả về status code, response data và message đúng theo API specification. | Happy Path |
| VP-167 | API | Parameter request | Data invalid | Với request không hợp lệ, API trả về status code lỗi và message đúng theo API specification; không phát sinh thay đổi dữ liệu ngoài ý muốn. | Validation |
| VP-168 | API | Parameter request | Data null, thiếu param | Trả về status_code lỗi và message tương ứng | Validation |
| VP-169 | API | Parameter return | Cấu trúc | Cấu trúc property trả về đúng spec | Happy Path |
| VP-170 | API | Parameter return | Data | Data trả về phù hợp với data truyền đi | Happy Path |
| VP-171 | API | Parameter return | Mapping DB | Data trả về khớp với DB | Happy Path |
| VP-172 | API | Authentication | Không có token, token hết hạn | Trả về 401, không có data | Permission |
| VP-173 | DB operation check | Insert data | Mapping | Giá trị các item trên màn hình được insert đúng column table | Happy Path |
| VP-174 | DB operation check | Insert data | Tiếng Anh, tiếng Nhật | Lưu đúng, không lỗi font | Happy Path |
| VP-175 | DB operation check | Insert data | Cột hệ thống | Ngày tạo, người tạo được set đúng | Happy Path |
| VP-176 | DB operation check | Update data | Mapping | Giá trị các item trên màn hình được update đúng column table | Happy Path |
| VP-177 | DB operation check | Update data | Tiếng Anh, tiếng Nhật | Lưu đúng, không lỗi font | Happy Path |
| VP-178 | DB operation check | Update data | Cột hệ thống | Ngày cập nhật, người cập nhật được cập nhật; ngày tạo, người tạo không đổi | Happy Path |
| VP-179 | DB operation check | Delete data |  | Xóa đúng record (xóa mềm hoặc xóa cứng theo spec), dữ liệu liên quan được xử lý đúng | Happy Path |
| VP-180 | DB operation check | Transaction | Lỗi giữa chừng | Khi phát sinh lỗi trong transaction, dữ liệu được rollback/commit đúng theo transaction rule; không có dữ liệu dở dang hoặc không nhất quán. | Error Handling |
| VP-181 | Permission | Theo role |  | Mỗi role chỉ xem và thao tác được chức năng được cấp theo ma trận phân quyền | Permission |
| VP-182 | Permission | Hiển thị theo quyền |  | Menu, button không có quyền bị ẩn hoặc disable theo spec | Permission |
| VP-183 | Permission | Truy cập trực tiếp | URL màn hình không có quyền | Hiển thị màn hình lỗi hoặc không có quyền, không load data | Permission |
| VP-184 | Permission | Data của user khác | Đổi ID trên URL, request | Bị từ chối, không lộ data | Permission |
| VP-185 | Permission | API | Token của role thấp | Gọi API của role cao thì trả về 403, data không đổi | Permission |
| VP-186 | Session | Session timeout | Không thao tác quá thời gian spec | Session hết hạn, chuyển về màn hình login | Error Handling |
| VP-187 | Session | Session timeout | Submit sau khi timeout | Yêu cầu login lại, không trắng trang | Error Handling |
| VP-188 | Session | Logout | Nhấn Back sau khi logout | Không xem được dữ liệu | Permission |
| VP-189 | Session | Login nhiều nơi |  | Login cùng tài khoản ở nhiều trình duyệt thì xử lý đúng spec | Permission |
| VP-190 | Security | XSS | <script>alert(1)</script> | Hiển thị như text thường, không thực thi script | Validation |
| VP-191 | Security | SQL injection | ' OR '1'='1 | Không lỗi, không lộ data khi input vào textbox hoặc điều kiện search | Validation |
| VP-192 | Security | Truy cập trực tiếp | URL khi chưa login | Chuyển về màn hình login | Permission |
| VP-193 | Security | Thông tin lỗi |  | Màn hình lỗi không hiển thị stack trace, câu SQL, đường dẫn server | Error Handling |
| VP-194 | Error handling | Mất kết nối |  | Mất internet khi thao tác thì hiển thị msg, không mất dữ liệu đã nhập | Error Handling |
| VP-195 | Error handling | Lỗi server | 500, 503 | Hiển thị msg dễ hiểu, không treo màn hình | Error Handling |
| VP-196 | Error handling | Timeout |  | Server phản hồi chậm thì hiển thị loading, quá thời gian thì hiển thị msg timeout | Error Handling |
| VP-197 | Error handling | Data đã bị xóa |  | Thao tác với data đã bị user khác xóa thì hiển thị msg không tìm thấy | Error Handling |
| VP-198 | Error handling | Cập nhật đồng thời |  | 2 user cùng update 1 record thì xử lý đúng spec (VD: cảnh báo xung đột) | Error Handling |
| VP-199 | Performance | Thời gian phản hồi |  | Thời gian phản hồi của màn hình, search và thao tác lưu đáp ứng ngưỡng performance đã được thống nhất trong requirement/NFR. | Non-functional |
| VP-200 | Performance | Dữ liệu lớn |  | Với dữ liệu lớn (nhiều record, file lớn) màn hình không bị treo và có hiển thị loading | Non-functional |
| VP-201 | Performance | Thao tác lặp lại |  | Thao tác liên tục nhiều lần thì màn hình không bị chậm dần | Non-functional |
| VP-202 | Zoom in, zoom out | Tỉ lệ zoom | 50% - 200% | Ở các mức zoom trong phạm vi hỗ trợ, layout không bị vỡ, chồng chéo hoặc che khuất nội dung. | Non-functional |
| VP-203 | Zoom in, zoom out | Tỉ lệ zoom | 50% - 200% | Ở các mức zoom trong phạm vi hỗ trợ, các đối tượng vẫn hiển thị đầy đủ và thao tác được; xuất hiện scroll khi cần. | Non-functional |
| VP-204 | Zoom in, zoom out | Độ phân giải | VD: 1920x1080, 1366x768 | Màn hình hiển thị và hoạt động đúng ở các độ phân giải/viewport thuộc phạm vi hỗ trợ. | Non-functional |
| VP-205 | Scroll | Thao tác scroll |  | Scroll dọc, ngang được bằng chuột, bàn phím và kéo thanh cuộn | Happy Path |
| VP-206 | Scroll | Vị trí cố định |  | Header, menu, cột cố định giữ đúng vị trí khi scroll | Happy Path |
| VP-207 | Scroll | Lazy load |  | Tải thêm dữ liệu khi scroll thì không bị trùng, thiếu dữ liệu | Happy Path |
| VP-208 | Scroll | Scroll thừa |  | Không xuất hiện scroll ngang hoặc scroll lồng nhau khi không cần | Happy Path |
| VP-209 | Browser | Trình duyệt | Chrome, Edge, Firefox, Safari | Ứng dụng hiển thị và hoạt động đúng trên các trình duyệt, phiên bản thuộc phạm vi hỗ trợ. | Non-functional |
| VP-210 | Responsive / Viewport | Responsive layout | Supported viewport sizes | Ở các viewport được hỗ trợ, nội dung và component sắp xếp phù hợp; không bị tràn, chồng chéo hoặc mất chức năng. | Non-functional |
| VP-211 | Accessibility | Keyboard operation | Keyboard-only navigation | Các chức năng chính có thể thao tác bằng bàn phím; thứ tự focus hợp lý và không bị mắc kẹt trong focus. | Non-functional |
| VP-212 | Accessibility | Focus | Focus visibility | Phần tử đang focus có chỉ báo focus rõ ràng và không bị che khuất. | Non-functional |
| VP-213 | Input | IME | Japanese / Vietnamese IME composition | Dữ liệu nhập bằng IME được composition, xác nhận, lưu và hiển thị chính xác; không bị mất hoặc nhân đôi ký tự. | Happy Path |
| VP-214 | Data consistency | Cross-layer consistency | UI / API / DB consistency | Dữ liệu sau create/update/delete nhất quán giữa UI, API và DB theo quy tắc nghiệp vụ. | Happy Path |
| VP-215 | Concurrency | Concurrent access | Multiple users / workers | Khi nhiều user/worker thao tác đồng thời, dữ liệu và kết quả xử lý tuân theo concurrency rule; không phát sinh ghi đè ngoài ý muốn. | Error Handling |
| VP-216 | Security | CSRF | Cross-site request forgery | Request thay đổi dữ liệu không hợp lệ từ nguồn bên ngoài bị ngăn chặn theo cơ chế bảo vệ của hệ thống. | Permission |
| VP-217 | Security | Sensitive information | Logs and error responses | Thông tin nhạy cảm không bị ghi lộ trong log, response, URL hoặc thông báo lỗi. | Error Handling |
| VP-218 | API | Rate limiting | Requests exceed configured limit | Khi request vượt giới hạn, API xử lý theo rate-limit policy và trả response phù hợp; hệ thống vẫn ổn định. | Error Handling |
| VP-219 | API | Idempotency | Duplicate / retry request | Request được retry hoặc gửi lặp không tạo side effect ngoài ý muốn đối với operation yêu cầu idempotency. | Error Handling |
| VP-220 | Integration | External service failure | Timeout / unavailable / invalid response | Khi dịch vụ bên ngoài timeout, unavailable hoặc trả response không hợp lệ, hệ thống xử lý lỗi và giữ dữ liệu nhất quán. | Error Handling |
| VP-221 | Operation | Audit log | User action history | Các thao tác cần audit được ghi nhận đúng user, thời điểm, hành động và đối tượng; không ghi nhận sai hoặc thiếu. | Happy Path |
