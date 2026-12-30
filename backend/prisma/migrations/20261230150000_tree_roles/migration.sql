-- Vai trong cây còn ba loại: Thành viên cây (chỉ xem), Thủ quỹ cây (xem và ghi thu chi), Quản trị viên cây.
-- Người đang có quyền Sửa trở thành Thành viên cây; không ai tự lên Quản trị viên cây.
UPDATE "CHIASECAY" SET "quyen" = 'Thành viên cây' WHERE "quyen" IN ('Xem', 'Sửa');
UPDATE "CHIASECAY" SET "quyen" = 'Thủ quỹ cây' WHERE "quyen" = 'Thủ quỹ';
