-- Thủ quỹ là một vai riêng, chỉ ghi sổ quỹ và không sửa hồ sơ, thay cho ô đánh dấu bên cạnh quyền.
UPDATE "CHIASECAY" SET "quyen" = 'Thủ quỹ' WHERE "laThuQuy";
ALTER TABLE "CHIASECAY" DROP COLUMN "laThuQuy";

-- Phiếu ghi tài khoản lập phiếu; thủ quỹ không còn bắt buộc là một thành viên trong cây.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PHIEUCHIQUY" (
    "maPhieuChi" TEXT NOT NULL PRIMARY KEY,
    "maCayGiaPha" TEXT NOT NULL,
    "maThanhVienNhan" TEXT NOT NULL,
    "maLoaiThuChi" TEXT NOT NULL,
    "ngayChi" TEXT NOT NULL,
    "soTienChi" BIGINT NOT NULL,
    "maThuQuy" TEXT,
    "nguoiLap" TEXT,
    "ghiChu" TEXT NOT NULL DEFAULT '',
    "maGhiNhan" TEXT,
    CONSTRAINT "CK_PHIEUCHIQUY_soTienChi" CHECK ("soTienChi" > 0),
    CONSTRAINT "PHIEUCHIQUY_maCayGiaPha_fkey" FOREIGN KEY ("maCayGiaPha") REFERENCES "CAYGIAPHA" ("maCayGiaPha") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PHIEUCHIQUY_maThanhVienNhan_fkey" FOREIGN KEY ("maThanhVienNhan") REFERENCES "THANHVIEN" ("maThanhVien") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PHIEUCHIQUY_maLoaiThuChi_fkey" FOREIGN KEY ("maLoaiThuChi") REFERENCES "LOAITHUCHI" ("maLoaiThuChi") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PHIEUCHIQUY_maThuQuy_fkey" FOREIGN KEY ("maThuQuy") REFERENCES "THANHVIEN" ("maThanhVien") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PHIEUCHIQUY_nguoiLap_fkey" FOREIGN KEY ("nguoiLap") REFERENCES "TAIKHOAN" ("tenDangNhap") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PHIEUCHIQUY_maGhiNhan_fkey" FOREIGN KEY ("maGhiNhan") REFERENCES "GHINHANTHANHTICH" ("maGhiNhan") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_PHIEUCHIQUY" ("maGhiNhan", "ghiChu", "maCayGiaPha", "maLoaiThuChi", "maPhieuChi", "maThanhVienNhan", "maThuQuy", "ngayChi", "soTienChi") SELECT "maGhiNhan", "ghiChu", "maCayGiaPha", "maLoaiThuChi", "maPhieuChi", "maThanhVienNhan", "maThuQuy", "ngayChi", "soTienChi" FROM "PHIEUCHIQUY";
DROP TABLE "PHIEUCHIQUY";
ALTER TABLE "new_PHIEUCHIQUY" RENAME TO "PHIEUCHIQUY";
CREATE UNIQUE INDEX "PHIEUCHIQUY_maGhiNhan_key" ON "PHIEUCHIQUY"("maGhiNhan");
CREATE INDEX "PHIEUCHIQUY_maCayGiaPha_idx" ON "PHIEUCHIQUY"("maCayGiaPha");
CREATE TABLE "new_PHIEUTHUQUY" (
    "maPhieuThu" TEXT NOT NULL PRIMARY KEY,
    "maCayGiaPha" TEXT NOT NULL,
    "maThanhVienDong" TEXT NOT NULL,
    "maLoaiThuChi" TEXT NOT NULL,
    "ngayThu" TEXT NOT NULL,
    "soTienThu" BIGINT NOT NULL,
    "maThuQuy" TEXT,
    "nguoiLap" TEXT,
    "ghiChu" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "CK_PHIEUTHUQUY_soTienThu" CHECK ("soTienThu" > 0),
    CONSTRAINT "PHIEUTHUQUY_maCayGiaPha_fkey" FOREIGN KEY ("maCayGiaPha") REFERENCES "CAYGIAPHA" ("maCayGiaPha") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PHIEUTHUQUY_maThanhVienDong_fkey" FOREIGN KEY ("maThanhVienDong") REFERENCES "THANHVIEN" ("maThanhVien") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PHIEUTHUQUY_maLoaiThuChi_fkey" FOREIGN KEY ("maLoaiThuChi") REFERENCES "LOAITHUCHI" ("maLoaiThuChi") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PHIEUTHUQUY_maThuQuy_fkey" FOREIGN KEY ("maThuQuy") REFERENCES "THANHVIEN" ("maThanhVien") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PHIEUTHUQUY_nguoiLap_fkey" FOREIGN KEY ("nguoiLap") REFERENCES "TAIKHOAN" ("tenDangNhap") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_PHIEUTHUQUY" ("ghiChu", "maCayGiaPha", "maLoaiThuChi", "maPhieuThu", "maThanhVienDong", "maThuQuy", "ngayThu", "soTienThu") SELECT "ghiChu", "maCayGiaPha", "maLoaiThuChi", "maPhieuThu", "maThanhVienDong", "maThuQuy", "ngayThu", "soTienThu" FROM "PHIEUTHUQUY";
DROP TABLE "PHIEUTHUQUY";
ALTER TABLE "new_PHIEUTHUQUY" RENAME TO "PHIEUTHUQUY";
CREATE INDEX "PHIEUTHUQUY_maCayGiaPha_idx" ON "PHIEUTHUQUY"("maCayGiaPha");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
