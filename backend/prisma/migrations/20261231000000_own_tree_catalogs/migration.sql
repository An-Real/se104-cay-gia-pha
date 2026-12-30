-- Mỗi cây có bộ danh mục riêng, đầy đủ. Dòng để trống maCayGiaPha chỉ còn là mẫu của quản trị viên,
-- được chép ra khi tạo cây; không hồ sơ hay phiếu nào dùng thẳng dòng mẫu.
-- Với mỗi cây đang có: chép các dòng mẫu cây chưa có (so theo tên, mốc mừng thọ so theo tuổi),
-- rồi đổi mã trong hồ sơ, phiếu của cây sang dòng của chính cây đó. Dòng cây đã có thì giữ nguyên.

CREATE TABLE "_CHEPDANHMUC" (
    "maCayGiaPha" TEXT NOT NULL,
    "maMau" TEXT NOT NULL,
    "maRieng" TEXT NOT NULL,
    "laDongMoi" INTEGER NOT NULL,
    PRIMARY KEY ("maCayGiaPha", "maMau")
);

-- QUEQUAN
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maQueQuan", MIN(r."maQueQuan"), 0
FROM "CAYGIAPHA" c JOIN "QUEQUAN" m ON m."maCayGiaPha" IS NULL
JOIN "QUEQUAN" r ON r."maCayGiaPha" = c."maCayGiaPha" AND lower(trim(r."tenQueQuan")) = lower(trim(m."tenQueQuan"))
GROUP BY c."maCayGiaPha", m."maQueQuan";
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maQueQuan",
    'QQ' || printf('%02d', (SELECT MAX(CAST(substr("maQueQuan", 3) AS INTEGER)) FROM "QUEQUAN")
        + ROW_NUMBER() OVER (ORDER BY c."maCayGiaPha", m."maQueQuan")), 1
FROM "CAYGIAPHA" c JOIN "QUEQUAN" m ON m."maCayGiaPha" IS NULL
WHERE NOT EXISTS (SELECT 1 FROM "_CHEPDANHMUC" x WHERE x."maCayGiaPha" = c."maCayGiaPha" AND x."maMau" = m."maQueQuan");
INSERT INTO "QUEQUAN" ("maQueQuan", "tenQueQuan", "maCayGiaPha")
SELECT x."maRieng", m."tenQueQuan", x."maCayGiaPha"
FROM "_CHEPDANHMUC" x JOIN "QUEQUAN" m ON m."maQueQuan" = x."maMau" WHERE x."laDongMoi" = 1;
UPDATE "THANHVIEN" SET "maQueQuan" = COALESCE((
    SELECT x."maRieng" FROM "_CHEPDANHMUC" x
    WHERE x."maMau" = "THANHVIEN"."maQueQuan" AND x."maCayGiaPha" = "THANHVIEN"."maCayGiaPha"
), "maQueQuan");
DELETE FROM "_CHEPDANHMUC";

-- NGHENGHIEP
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maNgheNghiep", MIN(r."maNgheNghiep"), 0
FROM "CAYGIAPHA" c JOIN "NGHENGHIEP" m ON m."maCayGiaPha" IS NULL
JOIN "NGHENGHIEP" r ON r."maCayGiaPha" = c."maCayGiaPha" AND lower(trim(r."tenNgheNghiep")) = lower(trim(m."tenNgheNghiep"))
GROUP BY c."maCayGiaPha", m."maNgheNghiep";
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maNgheNghiep",
    'NN' || printf('%02d', (SELECT MAX(CAST(substr("maNgheNghiep", 3) AS INTEGER)) FROM "NGHENGHIEP")
        + ROW_NUMBER() OVER (ORDER BY c."maCayGiaPha", m."maNgheNghiep")), 1
FROM "CAYGIAPHA" c JOIN "NGHENGHIEP" m ON m."maCayGiaPha" IS NULL
WHERE NOT EXISTS (SELECT 1 FROM "_CHEPDANHMUC" x WHERE x."maCayGiaPha" = c."maCayGiaPha" AND x."maMau" = m."maNgheNghiep");
INSERT INTO "NGHENGHIEP" ("maNgheNghiep", "tenNgheNghiep", "maCayGiaPha")
SELECT x."maRieng", m."tenNgheNghiep", x."maCayGiaPha"
FROM "_CHEPDANHMUC" x JOIN "NGHENGHIEP" m ON m."maNgheNghiep" = x."maMau" WHERE x."laDongMoi" = 1;
UPDATE "THANHVIEN" SET "maNgheNghiep" = COALESCE((
    SELECT x."maRieng" FROM "_CHEPDANHMUC" x
    WHERE x."maMau" = "THANHVIEN"."maNgheNghiep" AND x."maCayGiaPha" = "THANHVIEN"."maCayGiaPha"
), "maNgheNghiep");
DELETE FROM "_CHEPDANHMUC";

-- LOAITHANHTICH
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maLoaiThanhTich", MIN(r."maLoaiThanhTich"), 0
FROM "CAYGIAPHA" c JOIN "LOAITHANHTICH" m ON m."maCayGiaPha" IS NULL
JOIN "LOAITHANHTICH" r ON r."maCayGiaPha" = c."maCayGiaPha" AND lower(trim(r."tenLoaiThanhTich")) = lower(trim(m."tenLoaiThanhTich"))
GROUP BY c."maCayGiaPha", m."maLoaiThanhTich";
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maLoaiThanhTich",
    'LTT' || printf('%02d', (SELECT MAX(CAST(substr("maLoaiThanhTich", 4) AS INTEGER)) FROM "LOAITHANHTICH")
        + ROW_NUMBER() OVER (ORDER BY c."maCayGiaPha", m."maLoaiThanhTich")), 1
FROM "CAYGIAPHA" c JOIN "LOAITHANHTICH" m ON m."maCayGiaPha" IS NULL
WHERE NOT EXISTS (SELECT 1 FROM "_CHEPDANHMUC" x WHERE x."maCayGiaPha" = c."maCayGiaPha" AND x."maMau" = m."maLoaiThanhTich");
INSERT INTO "LOAITHANHTICH" ("maLoaiThanhTich", "tenLoaiThanhTich", "dinhMucKhenThuong", "maCayGiaPha")
SELECT x."maRieng", m."tenLoaiThanhTich", m."dinhMucKhenThuong", x."maCayGiaPha"
FROM "_CHEPDANHMUC" x JOIN "LOAITHANHTICH" m ON m."maLoaiThanhTich" = x."maMau" WHERE x."laDongMoi" = 1;
UPDATE "GHINHANTHANHTICH" SET "maLoaiThanhTich" = COALESCE((
    SELECT x."maRieng" FROM "_CHEPDANHMUC" x
    WHERE x."maMau" = "GHINHANTHANHTICH"."maLoaiThanhTich" AND x."maCayGiaPha" = (SELECT tv."maCayGiaPha" FROM "THANHVIEN" tv WHERE tv."maThanhVien" = "GHINHANTHANHTICH"."maThanhVien")
), "maLoaiThanhTich");
-- Loại mẫu và loại riêng cùng tên nay là một nên số liệu báo cáo đã lưu của chúng cộng lại.
CREATE TABLE "_CHEPBAOCAO" AS
SELECT b."maCayGiaPha", b."nam", COALESCE(x."maRieng", b."maLoaiThanhTich") AS "maLoaiThanhTich", SUM(b."soLuong") AS "soLuong"
FROM "BAOCAOTHANHTICH" b
LEFT JOIN "_CHEPDANHMUC" x ON x."maCayGiaPha" = b."maCayGiaPha" AND x."maMau" = b."maLoaiThanhTich"
GROUP BY 1, 2, 3;
DELETE FROM "BAOCAOTHANHTICH";
INSERT INTO "BAOCAOTHANHTICH" ("maCayGiaPha", "nam", "maLoaiThanhTich", "soLuong")
SELECT "maCayGiaPha", "nam", "maLoaiThanhTich", "soLuong" FROM "_CHEPBAOCAO";
DROP TABLE "_CHEPBAOCAO";
DELETE FROM "_CHEPDANHMUC";

-- NGUYENNHANMAT
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maNguyenNhan", MIN(r."maNguyenNhan"), 0
FROM "CAYGIAPHA" c JOIN "NGUYENNHANMAT" m ON m."maCayGiaPha" IS NULL
JOIN "NGUYENNHANMAT" r ON r."maCayGiaPha" = c."maCayGiaPha" AND lower(trim(r."tenNguyenNhan")) = lower(trim(m."tenNguyenNhan"))
GROUP BY c."maCayGiaPha", m."maNguyenNhan";
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maNguyenNhan",
    'NNM' || printf('%02d', (SELECT MAX(CAST(substr("maNguyenNhan", 4) AS INTEGER)) FROM "NGUYENNHANMAT")
        + ROW_NUMBER() OVER (ORDER BY c."maCayGiaPha", m."maNguyenNhan")), 1
FROM "CAYGIAPHA" c JOIN "NGUYENNHANMAT" m ON m."maCayGiaPha" IS NULL
WHERE NOT EXISTS (SELECT 1 FROM "_CHEPDANHMUC" x WHERE x."maCayGiaPha" = c."maCayGiaPha" AND x."maMau" = m."maNguyenNhan");
INSERT INTO "NGUYENNHANMAT" ("maNguyenNhan", "tenNguyenNhan", "maCayGiaPha")
SELECT x."maRieng", m."tenNguyenNhan", x."maCayGiaPha"
FROM "_CHEPDANHMUC" x JOIN "NGUYENNHANMAT" m ON m."maNguyenNhan" = x."maMau" WHERE x."laDongMoi" = 1;
UPDATE "KETTHUC" SET "maNguyenNhan" = COALESCE((
    SELECT x."maRieng" FROM "_CHEPDANHMUC" x
    WHERE x."maMau" = "KETTHUC"."maNguyenNhan" AND x."maCayGiaPha" = (SELECT tv."maCayGiaPha" FROM "THANHVIEN" tv WHERE tv."maThanhVien" = "KETTHUC"."maThanhVien")
), "maNguyenNhan");
DELETE FROM "_CHEPDANHMUC";

-- DIADIEMMAITANG
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maDiaDiem", MIN(r."maDiaDiem"), 0
FROM "CAYGIAPHA" c JOIN "DIADIEMMAITANG" m ON m."maCayGiaPha" IS NULL
JOIN "DIADIEMMAITANG" r ON r."maCayGiaPha" = c."maCayGiaPha" AND lower(trim(r."tenDiaDiem")) = lower(trim(m."tenDiaDiem"))
GROUP BY c."maCayGiaPha", m."maDiaDiem";
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maDiaDiem",
    'DD' || printf('%02d', (SELECT MAX(CAST(substr("maDiaDiem", 3) AS INTEGER)) FROM "DIADIEMMAITANG")
        + ROW_NUMBER() OVER (ORDER BY c."maCayGiaPha", m."maDiaDiem")), 1
FROM "CAYGIAPHA" c JOIN "DIADIEMMAITANG" m ON m."maCayGiaPha" IS NULL
WHERE NOT EXISTS (SELECT 1 FROM "_CHEPDANHMUC" x WHERE x."maCayGiaPha" = c."maCayGiaPha" AND x."maMau" = m."maDiaDiem");
INSERT INTO "DIADIEMMAITANG" ("maDiaDiem", "tenDiaDiem", "maCayGiaPha")
SELECT x."maRieng", m."tenDiaDiem", x."maCayGiaPha"
FROM "_CHEPDANHMUC" x JOIN "DIADIEMMAITANG" m ON m."maDiaDiem" = x."maMau" WHERE x."laDongMoi" = 1;
UPDATE "KETTHUC" SET "maDiaDiem" = COALESCE((
    SELECT x."maRieng" FROM "_CHEPDANHMUC" x
    WHERE x."maMau" = "KETTHUC"."maDiaDiem" AND x."maCayGiaPha" = (SELECT tv."maCayGiaPha" FROM "THANHVIEN" tv WHERE tv."maThanhVien" = "KETTHUC"."maThanhVien")
), "maDiaDiem");
DELETE FROM "_CHEPDANHMUC";

-- MOCTUOIMUNGTHO
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maMocTuoi", MIN(r."maMocTuoi"), 0
FROM "CAYGIAPHA" c JOIN "MOCTUOIMUNGTHO" m ON m."maCayGiaPha" IS NULL
JOIN "MOCTUOIMUNGTHO" r ON r."maCayGiaPha" = c."maCayGiaPha" AND r."tuoiMungTho" = m."tuoiMungTho"
GROUP BY c."maCayGiaPha", m."maMocTuoi";
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maMocTuoi",
    'MT' || printf('%02d', (SELECT MAX(CAST(substr("maMocTuoi", 3) AS INTEGER)) FROM "MOCTUOIMUNGTHO")
        + ROW_NUMBER() OVER (ORDER BY c."maCayGiaPha", m."maMocTuoi")), 1
FROM "CAYGIAPHA" c JOIN "MOCTUOIMUNGTHO" m ON m."maCayGiaPha" IS NULL
WHERE NOT EXISTS (SELECT 1 FROM "_CHEPDANHMUC" x WHERE x."maCayGiaPha" = c."maCayGiaPha" AND x."maMau" = m."maMocTuoi");
INSERT INTO "MOCTUOIMUNGTHO" ("maMocTuoi", "tuoiMungTho", "danhHieuMungTho", "maCayGiaPha")
SELECT x."maRieng", m."tuoiMungTho", m."danhHieuMungTho", x."maCayGiaPha"
FROM "_CHEPDANHMUC" x JOIN "MOCTUOIMUNGTHO" m ON m."maMocTuoi" = x."maMau" WHERE x."laDongMoi" = 1;
UPDATE "SUKIEN" SET "maMocTuoi" = COALESCE((
    SELECT x."maRieng" FROM "_CHEPDANHMUC" x
    WHERE x."maMau" = "SUKIEN"."maMocTuoi" AND x."maCayGiaPha" = "SUKIEN"."maCayGiaPha"
), "maMocTuoi");
DELETE FROM "_CHEPDANHMUC";

-- LOAITHUCHI
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maLoaiThuChi", MIN(r."maLoaiThuChi"), 0
FROM "CAYGIAPHA" c JOIN "LOAITHUCHI" m ON m."maCayGiaPha" IS NULL
JOIN "LOAITHUCHI" r ON r."maCayGiaPha" = c."maCayGiaPha" AND lower(trim(r."tenLoaiThuChi")) = lower(trim(m."tenLoaiThuChi"))
GROUP BY c."maCayGiaPha", m."maLoaiThuChi";
INSERT INTO "_CHEPDANHMUC"
SELECT c."maCayGiaPha", m."maLoaiThuChi",
    'LTC' || printf('%02d', (SELECT MAX(CAST(substr("maLoaiThuChi", 4) AS INTEGER)) FROM "LOAITHUCHI")
        + ROW_NUMBER() OVER (ORDER BY c."maCayGiaPha", m."maLoaiThuChi")), 1
FROM "CAYGIAPHA" c JOIN "LOAITHUCHI" m ON m."maCayGiaPha" IS NULL
WHERE NOT EXISTS (SELECT 1 FROM "_CHEPDANHMUC" x WHERE x."maCayGiaPha" = c."maCayGiaPha" AND x."maMau" = m."maLoaiThuChi");
INSERT INTO "LOAITHUCHI" ("maLoaiThuChi", "tenLoaiThuChi", "phanLoai", "dinhMucChi", "maCayGiaPha")
SELECT x."maRieng", m."tenLoaiThuChi", m."phanLoai", m."dinhMucChi", x."maCayGiaPha"
FROM "_CHEPDANHMUC" x JOIN "LOAITHUCHI" m ON m."maLoaiThuChi" = x."maMau" WHERE x."laDongMoi" = 1;
UPDATE "PHIEUTHUQUY" SET "maLoaiThuChi" = COALESCE((
    SELECT x."maRieng" FROM "_CHEPDANHMUC" x
    WHERE x."maMau" = "PHIEUTHUQUY"."maLoaiThuChi" AND x."maCayGiaPha" = "PHIEUTHUQUY"."maCayGiaPha"
), "maLoaiThuChi");
UPDATE "PHIEUCHIQUY" SET "maLoaiThuChi" = COALESCE((
    SELECT x."maRieng" FROM "_CHEPDANHMUC" x
    WHERE x."maMau" = "PHIEUCHIQUY"."maLoaiThuChi" AND x."maCayGiaPha" = "PHIEUCHIQUY"."maCayGiaPha"
), "maLoaiThuChi");
DELETE FROM "_CHEPDANHMUC";

DROP TABLE "_CHEPDANHMUC";
