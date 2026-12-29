-- Đổi tên hiển thị ba nhóm quyền có sẵn; mã nhóm và quyền giữ nguyên.
-- OR IGNORE: tên mới đã có nhóm tự tạo dùng thì giữ tên cũ.
UPDATE OR IGNORE "NHOMNGUOIDUNG" SET "tenNhomQuyen" = 'Quản trị viên'
WHERE "maNhomQuyen" = 'NQ_ADMIN' AND "tenNhomQuyen" = 'Quản trị hệ thống';
UPDATE OR IGNORE "NHOMNGUOIDUNG" SET "tenNhomQuyen" = 'Thành viên hệ thống'
WHERE "maNhomQuyen" = 'NQ_MEMBER' AND "tenNhomQuyen" = 'Thành viên dòng họ';
UPDATE OR IGNORE "NHOMNGUOIDUNG" SET "tenNhomQuyen" = 'Khách'
WHERE "maNhomQuyen" = 'NQ_GUEST' AND "tenNhomQuyen" = 'Khách tra cứu';
