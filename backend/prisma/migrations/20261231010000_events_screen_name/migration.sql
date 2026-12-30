-- Đổi tên màn Lịch giỗ và mừng thọ thành Lịch sự kiện; mã chức năng và quyền giữ nguyên.
UPDATE "CHUCNANG" SET "tenChucNang" = 'Lịch sự kiện', "tenManHinhTuongUng" = 'Lịch sự kiện'
WHERE "maChucNang" = 'su-kien';
