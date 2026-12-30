import { PrismaClient } from '@prisma/client';

/**
 * Chạy sau seed khi dựng CSDL mẫu cho test. Dữ liệu mẫu chỉ có 5 tài khoản để trình bày, còn test cần thêm
 * một tài khoản nhóm Khách, một quản trị viên thứ hai, một lời mời đang chờ và hai cây cùng chủ.
 */
const prisma = new PrismaClient();

async function main() {
  const { matKhauHash } = await prisma.taiKhoan.findUniqueOrThrow({ where: { tenDangNhap: 'admin' } });
  await prisma.taiKhoan.create({
    data: {
      tenDangNhap: 'khach_xem', matKhauHash, maNhomQuyen: 'NQ_GUEST', ngayTao: '2025-01-10',
      hoTenHienThi: 'Khách tra cứu công khai',
    },
  });
  await prisma.taiKhoan.update({ where: { tenDangNhap: 'thuquy_lan' }, data: { maNhomQuyen: 'NQ_ADMIN' } });
  await prisma.cayGiaPha.update({ where: { maCayGiaPha: 'CGP02' }, data: { nguoiTao: 'admin' } });
  await prisma.chiaSeCay.deleteMany({ where: { tenDangNhap: { not: 'thuquy_lan' } } });
  await prisma.chiaSeCay.create({
    data: { maCayGiaPha: 'CGP02', tenDangNhap: 'thanhvien_hung', quyen: 'Thành viên cây', ngayMoi: '2026-12-26' },
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
