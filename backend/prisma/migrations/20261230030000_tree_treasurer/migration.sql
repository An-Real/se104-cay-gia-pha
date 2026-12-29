-- Thủ quỹ của từng cây: ngoài chủ cây, chỉ thủ quỹ lập, sửa, xóa được phiếu thu chi.
ALTER TABLE "CHIASECAY" ADD COLUMN "laThuQuy" BOOLEAN NOT NULL DEFAULT false;

-- Tài khoản quản trị gắn thẳng vào cây (không qua lời mời) và từng lập phiếu ở đó tiếp tục làm thủ quỹ.
INSERT OR IGNORE INTO "CHIASECAY" ("maCayGiaPha", "tenDangNhap", "quyen", "trangThai", "maThanhVien", "laThuQuy", "ngayMoi")
SELECT m."maCayGiaPha", a."tenDangNhap", 'Sửa', 'Đã đồng ý', a."maThanhVien", true, a."ngayTao"
FROM "TAIKHOAN" a
JOIN "THANHVIEN" m ON m."maThanhVien" = a."maThanhVien"
JOIN "CAYGIAPHA" t ON t."maCayGiaPha" = m."maCayGiaPha"
WHERE a."maNhomQuyen" NOT IN ('NQ_MEMBER', 'NQ_GUEST')
  AND t."nguoiTao" <> a."tenDangNhap"
  AND (
    EXISTS (SELECT 1 FROM "PHIEUTHUQUY" p WHERE p."maCayGiaPha" = m."maCayGiaPha" AND p."maThuQuy" = m."maThanhVien")
    OR EXISTS (SELECT 1 FROM "PHIEUCHIQUY" p WHERE p."maCayGiaPha" = m."maCayGiaPha" AND p."maThuQuy" = m."maThanhVien")
  );
