-- Bỏ loại cây (chỉ là nhãn, không quy tắc nào dùng) và giới hạn số cây mỗi tài khoản.
ALTER TABLE "CAYGIAPHA" DROP COLUMN "loaiCay";
DELETE FROM "THAMSO" WHERE "tenThamSo" = 'SoCayGiaPhaToiDa';
