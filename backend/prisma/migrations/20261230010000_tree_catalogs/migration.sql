-- Danh mục của mỗi cây = mục chung (maCayGiaPha để trống, quản trị sửa) + mục riêng của cây (chủ cây sửa).
-- Mục đang có đều là mục chung nên giữ nguyên. Xóa cây thì mục riêng của cây bị xóa theo.

ALTER TABLE "QUEQUAN" ADD COLUMN "maCayGiaPha" TEXT REFERENCES "CAYGIAPHA" ("maCayGiaPha") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "QUEQUAN_tenQueQuan_key";
CREATE UNIQUE INDEX "QUEQUAN_maCayGiaPha_tenQueQuan_key" ON "QUEQUAN"("maCayGiaPha", "tenQueQuan");
-- SQLite coi các NULL là khác nhau, nên mục chung cần chỉ mục duy nhất riêng.
CREATE UNIQUE INDEX "QUEQUAN_chung_tenQueQuan_key" ON "QUEQUAN"("tenQueQuan") WHERE "maCayGiaPha" IS NULL;

ALTER TABLE "NGHENGHIEP" ADD COLUMN "maCayGiaPha" TEXT REFERENCES "CAYGIAPHA" ("maCayGiaPha") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "NGHENGHIEP_tenNgheNghiep_key";
CREATE UNIQUE INDEX "NGHENGHIEP_maCayGiaPha_tenNgheNghiep_key" ON "NGHENGHIEP"("maCayGiaPha", "tenNgheNghiep");
-- SQLite coi các NULL là khác nhau, nên mục chung cần chỉ mục duy nhất riêng.
CREATE UNIQUE INDEX "NGHENGHIEP_chung_tenNgheNghiep_key" ON "NGHENGHIEP"("tenNgheNghiep") WHERE "maCayGiaPha" IS NULL;

ALTER TABLE "LOAITHANHTICH" ADD COLUMN "maCayGiaPha" TEXT REFERENCES "CAYGIAPHA" ("maCayGiaPha") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "LOAITHANHTICH_tenLoaiThanhTich_key";
CREATE UNIQUE INDEX "LOAITHANHTICH_maCayGiaPha_tenLoaiThanhTich_key" ON "LOAITHANHTICH"("maCayGiaPha", "tenLoaiThanhTich");
-- SQLite coi các NULL là khác nhau, nên mục chung cần chỉ mục duy nhất riêng.
CREATE UNIQUE INDEX "LOAITHANHTICH_chung_tenLoaiThanhTich_key" ON "LOAITHANHTICH"("tenLoaiThanhTich") WHERE "maCayGiaPha" IS NULL;

ALTER TABLE "NGUYENNHANMAT" ADD COLUMN "maCayGiaPha" TEXT REFERENCES "CAYGIAPHA" ("maCayGiaPha") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "NGUYENNHANMAT_tenNguyenNhan_key";
CREATE UNIQUE INDEX "NGUYENNHANMAT_maCayGiaPha_tenNguyenNhan_key" ON "NGUYENNHANMAT"("maCayGiaPha", "tenNguyenNhan");
-- SQLite coi các NULL là khác nhau, nên mục chung cần chỉ mục duy nhất riêng.
CREATE UNIQUE INDEX "NGUYENNHANMAT_chung_tenNguyenNhan_key" ON "NGUYENNHANMAT"("tenNguyenNhan") WHERE "maCayGiaPha" IS NULL;

ALTER TABLE "DIADIEMMAITANG" ADD COLUMN "maCayGiaPha" TEXT REFERENCES "CAYGIAPHA" ("maCayGiaPha") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "DIADIEMMAITANG_tenDiaDiem_key";
CREATE UNIQUE INDEX "DIADIEMMAITANG_maCayGiaPha_tenDiaDiem_key" ON "DIADIEMMAITANG"("maCayGiaPha", "tenDiaDiem");
-- SQLite coi các NULL là khác nhau, nên mục chung cần chỉ mục duy nhất riêng.
CREATE UNIQUE INDEX "DIADIEMMAITANG_chung_tenDiaDiem_key" ON "DIADIEMMAITANG"("tenDiaDiem") WHERE "maCayGiaPha" IS NULL;

ALTER TABLE "MOCTUOIMUNGTHO" ADD COLUMN "maCayGiaPha" TEXT REFERENCES "CAYGIAPHA" ("maCayGiaPha") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "MOCTUOIMUNGTHO_tuoiMungTho_key";
CREATE UNIQUE INDEX "MOCTUOIMUNGTHO_maCayGiaPha_tuoiMungTho_key" ON "MOCTUOIMUNGTHO"("maCayGiaPha", "tuoiMungTho");
-- SQLite coi các NULL là khác nhau, nên mục chung cần chỉ mục duy nhất riêng.
CREATE UNIQUE INDEX "MOCTUOIMUNGTHO_chung_tuoiMungTho_key" ON "MOCTUOIMUNGTHO"("tuoiMungTho") WHERE "maCayGiaPha" IS NULL;

ALTER TABLE "LOAITHUCHI" ADD COLUMN "maCayGiaPha" TEXT REFERENCES "CAYGIAPHA" ("maCayGiaPha") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "LOAITHUCHI_tenLoaiThuChi_key";
CREATE UNIQUE INDEX "LOAITHUCHI_maCayGiaPha_tenLoaiThuChi_key" ON "LOAITHUCHI"("maCayGiaPha", "tenLoaiThuChi");
-- SQLite coi các NULL là khác nhau, nên mục chung cần chỉ mục duy nhất riêng.
CREATE UNIQUE INDEX "LOAITHUCHI_chung_tenLoaiThuChi_key" ON "LOAITHUCHI"("tenLoaiThuChi") WHERE "maCayGiaPha" IS NULL;

-- Chủ cây thuộc nhóm Thành viên nay mở được màn Danh mục; mục chung và tham số vẫn chỉ quản trị sửa được.
INSERT OR IGNORE INTO "PHANQUYEN" ("maNhomQuyen", "maChucNang")
SELECT n."maNhomQuyen", c."maChucNang" FROM "NHOMNGUOIDUNG" n, "CHUCNANG" c
WHERE n."maNhomQuyen" = 'NQ_MEMBER' AND c."maChucNang" = 'quy-dinh';
