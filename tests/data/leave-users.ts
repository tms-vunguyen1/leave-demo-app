// Tên hiển thị của các tài khoản demo (demo-app/server.js), để test so header với đúng tài khoản đang
// đăng nhập — khi role có nhiều tài khoản (auth.roles.<role>.accounts), mỗi worker dùng một tài khoản khác.
export const displayNameByEmail: Record<string, string> = {
  'nhanvien@demo.local': 'Nguyễn Văn An',
  'nhanvien2@demo.local': 'Nhân viên 2',
  'nhanvien3@demo.local': 'Nhân viên 3',
  'nhanvien4@demo.local': 'Nhân viên 4',
  'quanly@demo.local': 'Trần Thị Bình',
};
