import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { TREE_CATALOGS } from '../src/utils/catalogs.js';
import {
  createIsolatedTestServer,
  loginForToken,
  type TestServerContext, foreignCatalogRefs, own } from './helpers/testDb.js';

const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qlcgp-integrity-'));
process.env.BACKUP_DIR = backupDir;

let ctx: TestServerContext;
let admin = '';
let member = '';

type Reply = { status: number; ok: boolean; message: string; data: any };

async function call(method: string, url: string, body?: unknown, token = admin): Promise<Reply> {
  const res = await fetch(`${ctx.baseUrl}/api${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, ...((await res.json()) as Omit<Reply, 'status'>) };
}

function assertFieldError(reply: Reply, status: number, field: string, pattern: RegExp) {
  assert.equal(reply.status, status, reply.message);
  assert.match(reply.data.fieldErrors[field]?.[0] ?? '', pattern);
}

const TREE = '/trees/CGP01';
const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

before(async () => {
  ctx = await createIsolatedTestServer('integrity');
  admin = (await loginForToken(ctx.baseUrl, 'admin', '123456')).token;
  member = (await loginForToken(ctx.baseUrl, 'thanhvien_hung', '123456')).token;
});

after(async () => {
  await ctx.close();
  fs.rmSync(backupDir, { recursive: true, force: true });
});

test('F12: mã mới nối tiếp kiểu mã đang dùng và không trùng khi lập đồng thời', async () => {
  const receipt = { memberId: 'TV015', reasonId: own('LTC01'), date: today, amount: 1000 };
  const created = await Promise.all(
    Array.from({ length: 5 }, () => call('POST', `${TREE}/fund/receipts`, receipt))
  );
  assert.deepEqual(
    created.map((r) => r.data.maPhieuThu).sort(),
    ['PT006', 'PT007', 'PT008', 'PT009', 'PT010']
  );
  for (const { data } of created) {
    assert.equal((await call('DELETE', `${TREE}/fund/receipts/${data.maPhieuThu}`)).status, 200);
  }

  const achievement = { maThanhVien: 'TV015', maLoaiThanhTich: own('LTT01'), ngayPhatSinh: '2024-01-01' };
  const recorded = await call('POST', `${TREE}/achievements`, achievement);
  assert.equal(recorded.data.maGhiNhan, 'TT009');
  assert.equal((await call('DELETE', `${TREE}/achievements/TT009`)).status, 200);

  const type = { tenLoaiThanhTich: 'Vận động viên', dinhMucKhenThuong: 300_000 };
  const added = await call('POST', '/settings/catalogs/loaiThanhTich', type);
  assert.equal(added.data.maLoaiThanhTich, 'LTT31');
  assert.equal((await call('DELETE', '/settings/catalogs/loaiThanhTich/LTT31')).status, 200);
});

test('F03: tham số có ngày áp dụng, giá trị trước đó, người sửa; giới hạn dùng chung; không xóa được', async () => {
  const paramOf = async (name: string) =>
    (await call('GET', '/settings/params')).data.find((row: any) => row.tenThamSo === name);
  const original = await paramOf('SoNgayNhacGioTruoc');
  assert.equal(original.ngayApDung, '2025-01-01');
  assert.deepEqual([original.toiThieu, original.toiDa], [1, 90]);

  assert.equal((await call('PUT', '/settings/params', { SoNgayNhacGioTruoc: 14 }, member)).status, 403);
  for (const value of [0, 91, 1.5, -1, '', null]) {
    const reply = await call('PUT', '/settings/params', { SoNgayNhacGioTruoc: value });
    assertFieldError(reply, 400, 'SoNgayNhacGioTruoc', /từ 1 đến 90 ngày/);
  }
  assert.equal((await call('PUT', '/settings/params', { SoNgayNhacGioTruoc: 14 })).status, 200);
  const changed = await paramOf('SoNgayNhacGioTruoc');
  assert.deepEqual(
    [changed.giaTri, changed.giaTriCu, changed.ngayApDung, changed.nguoiCapNhat],
    [14, original.giaTri, today, 'admin']
  );
  // Tham số không đổi giá trị thì giữ nguyên ngày áp dụng
  assert.equal((await paramOf('TuoiKetHonToiThieu')).ngayApDung, '2025-01-01');
  assert.equal((await call('DELETE', '/settings/params')).status, 404);
  await call('PUT', '/settings/params', { SoNgayNhacGioTruoc: original.giaTri });
});

test('F05: tuổi tối thiểu làm cha mẹ lấy từ bảng tham số', async () => {
  const child = {
    hoTen: 'Con Thử', gioiTinh: 'Nam', maQueQuan: own('QQ01'), maNgheNghiep: own('NN01'), maLoaiQuanHe: 'LQH01',
  };
  const birth = (day: string) => ({ ngayGioSinh: `${day}T08:00`, ngayPhatSinh: day });
  const add = (body: object) => call('POST', `${TREE}/members`, { ...child, ...body });

  assertFieldError(await add({ maThanhVienCu: 'TV001', ...birth('2020-01-05') }), 400, 'ngayGioSinh', /mất/);
  assertFieldError(await add({ maThanhVienCu: 'TV015', ...birth('2004-09-05') }), 400, 'ngayGioSinh', /16 tuổi/);
  assertFieldError(await add({ maThanhVienCu: 'TV018', ...birth('2025-09-05') }), 400, 'ngayGioSinh', /2 tuổi/);
  const husband = { maThanhVienCu: 'TV018', maLoaiQuanHe: 'LQH02', ngayGioSinh: '2024-01-05T00:00', ngayPhatSinh: '2024-02-05' };
  assertFieldError(await add(husband), 400, 'ngayPhatSinh', /tối thiểu 16 tuổi/);

  await call('PUT', '/settings/params', { TuoiLamChaMeToiThieu: 25 });
  assertFieldError(await add({ maThanhVienCu: 'TV015', ...birth('2025-01-05') }), 400, 'ngayGioSinh', /25 tuổi/);
  await call('PUT', '/settings/params', { TuoiLamChaMeToiThieu: 16 });
  const ok = await add({ maThanhVienCu: 'TV015', ...birth('2025-01-05') });
  assert.equal(ok.status, 201, ok.message);
  assert.equal((await call('DELETE', `/members/${ok.data.maThanhVien}`)).status, 200);
});

test('F11: họ tên không nhận số, ký hiệu, thẻ; vẫn nhận tên các dân tộc', async () => {
  const save = (hoTen: string) => call('PUT', '/members/TV018', { hoTen });
  for (const name of ['Nguyen 123 @#$%', '<b>x</b>', '---', 'A'.repeat(101)]) {
    assert.equal((await save(name)).data.fieldErrors.hoTen.length > 0, true, name);
  }
  for (const name of ['Nguyễn Thị Ánh', "H'Hen Niê", 'Tôn-Nữ', 'Nguyễn Bảo Châu']) {
    assert.equal((await save(name)).status, 200, name);
  }
  const tree = await call('POST', '/trees', { tenCayGiaPha: '###' });
  assertFieldError(tree, 400, 'tenCayGiaPha', /chữ cái/);
  const account = { tenDangNhap: 'thu_ten', matKhau: 'secret12', maNhomQuyen: 'NQ_GUEST', hoTenHienThi: '@@@' };
  assertFieldError(await call('POST', '/accounts', account), 400, 'hoTenHienThi', /chữ cái/);
});

test('F29: mật khẩu chỉ có khoảng trắng bị chặn khi tạo tài khoản và khi đổi mật khẩu', async () => {
  const blank = '      ';
  const account = { tenDangNhap: 'thu_mk', matKhau: blank, maNhomQuyen: 'NQ_GUEST' };
  assertFieldError(await call('POST', '/accounts', account), 400, 'matKhau', /khoảng trắng/);
  assertFieldError(await call('PUT', '/accounts/khach_xem', { matKhau: blank }), 400, 'matKhau', /khoảng trắng/);
  const change = { matKhauCu: '123456', matKhauMoi: blank };
  assertFieldError(await call('PUT', '/auth/change-password', change), 400, 'matKhauMoi', /khoảng trắng/);
});

test('F06: ngày mất không mâu thuẫn dữ liệu sau đó; sửa và xóa hồ sơ kết thúc kéo theo lễ giỗ', async () => {
  const death = {
    maThanhVien: 'TV012', ngayGioMat: '2012-01-01T00:00', maNguyenNhan: own('NNM01'), maDiaDiem: own('DD01'), maNguoiChuTri: 'TV009',
  };
  const blocked = await call('POST', `${TREE}/deaths`, death);
  assertFieldError(blocked, 400, 'ngayGioMat', /Nguyễn Bảo Châu.*(thành tích|phiếu)/);

  const created = await call('POST', `${TREE}/deaths`, { ...death, ngayGioMat: `${today}T00:00` });
  assert.equal(created.status, 201, created.message);
  const { maKetThuc } = created.data.death;
  const url = `${TREE}/deaths/${maKetThuc}`;
  assert.equal((await call('PUT', url, death, member)).status, 403);

  const updated = await call('PUT', url, { ...death, ngayGioMat: '2026-06-01T08:00', maDiaDiem: own('DD02') });
  assert.equal(updated.status, 200, updated.message);
  assert.equal(updated.data.death.maDiaDiem, own('DD02'));
  assert.equal(updated.data.event.maSuKien, created.data.event.maSuKien);
  assert.notDeepEqual(
    [updated.data.event.ngayAmLich, updated.data.event.thangAmLich],
    [created.data.event.ngayAmLich, created.data.event.thangAmLich]
  );

  const late = { maThanhVien: 'TV012', maLoaiThanhTich: own('LTT01'), ngayPhatSinh: '2026-06-02' };
  assertFieldError(await call('POST', `${TREE}/achievements`, late), 400, 'ngayPhatSinh', /mất/);

  const removed = await call('DELETE', url);
  assert.equal(removed.status, 200);
  assert.equal(removed.data.member.trangThai, 'Còn sống');
  assert.equal(await ctx.prisma.suKien.count({ where: { maNhanVatChinh: 'TV012', loaiSuKien: 'Giỗ' } }), 0);
  assert.equal((await call('DELETE', url)).status, 404);
});

test('F07: mỗi thành tích chỉ được thưởng một lần, thành tích đã thưởng không xóa được', async () => {
  const seeded = await ctx.prisma.phieuChiQuy.findMany({ where: { maGhiNhan: { not: null } }, orderBy: { maPhieuChi: 'asc' } });
  assert.deepEqual(seeded.map((r) => [r.maPhieuChi, r.maGhiNhan]), [['PC001', 'TT002'], ['PC002', 'TT003'], ['PC004', 'TT007']]);

  const url = `${TREE}/fund/disbursements`;
  const reward = { memberId: 'TV015', reasonId: own('LTC04'), date: today, amount: 100_000 };
  assertFieldError(await call('POST', url, { ...reward, achievementId: 'TT002' }), 409, 'achievementId', /PC001/);
  assertFieldError(await call('POST', url, { ...reward, achievementId: 'TT003' }), 400, 'achievementId', /không phải của người nhận/);

  const both = await Promise.all([1, 2].map(() => call('POST', url, { ...reward, achievementId: 'TT001' })));
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  const paid = both.find((r) => r.status === 201)!;
  assert.equal(paid.data.maPhieuChi, 'PC006');

  const blocked = await call('DELETE', `${TREE}/achievements/TT001`);
  assert.equal(blocked.status, 409);
  assert.match(blocked.message, /PC006/);
  const moved = { maThanhVien: 'TV016', maLoaiThanhTich: own('LTT02'), ngayPhatSinh: '2022-04-15' };
  assert.equal((await call('PUT', `${TREE}/achievements/TT001`, moved)).status, 409);

  assert.equal((await call('DELETE', `${url}/PC006`)).status, 200);
  await assert.rejects(
    ctx.prisma.phieuChiQuy.update({ where: { maPhieuChi: 'PC003' }, data: { maGhiNhan: 'TT002' } }),
    /Unique constraint/
  );
});

test('F21: ngày phiếu không trước ngày sinh; sổ quỹ không âm ở bất kỳ ngày nào', async () => {
  const receipts = `${TREE}/fund/receipts`;
  const disbursements = `${TREE}/fund/disbursements`;
  const base = { memberId: 'TV009', reasonId: own('LTC01'), amount: 1000 };
  assertFieldError(await call('POST', receipts, { ...base, date: '1800-01-01' }), 400, 'date', /ngày sinh/);
  assertFieldError(await call('POST', receipts, { ...base, date: '2025-02-31' }), 400, 'date', /lịch/);

  const spend = { memberId: 'TV009', reasonId: own('LTC06') };
  // Trước khoản thu đầu tiên (05/02/2025) quỹ chưa có tiền
  assertFieldError(await call('POST', disbursements, { ...spend, date: '2025-01-01', amount: 1000 }), 409, 'amount', /còn chi được 0/);
  // Ngày 10/02/2025 quỹ còn 13 triệu, dù hiện nay còn nhiều hơn
  assert.equal((await call('POST', disbursements, { ...spend, date: '2025-02-10', amount: 13_000_001 })).status, 409);
  const ok = await call('POST', disbursements, { ...spend, date: '2025-02-10', amount: 13_000_000 });
  assert.equal(ok.status, 201, ok.message);
  // PT001 (15 triệu) đã chi hết trong tháng 2/2025 nên không xóa được dù tổng quỹ hiện nay vẫn đủ
  const blocked = await call('DELETE', `${receipts}/PT001`);
  assert.equal(blocked.status, 409);
  assert.match(blocked.message, /05\/02\/2025/);
  assert.equal((await call('DELETE', `${disbursements}/${ok.data.maPhieuChi}`)).status, 200);
});

test('F22: mỗi người chỉ có một lễ giỗ', async () => {
  const event = {
    tenSuKien: 'Giỗ trùng cụ Tổ', loaiSuKien: 'Giỗ', maNhanVatChinh: 'TV001', maNguoiChuTri: 'TV003', ngayDienRa: '2026-07-01',
  };
  assertFieldError(await call('POST', `${TREE}/events`, event), 409, 'maNhanVatChinh', /đã có lễ giỗ/);
});

test('F19: khoảng năm báo cáo rộng ra số liệu, sai thì nêu rõ ô và lý do', async () => {
  const report = (from: string, to: string) =>
    call('GET', `${TREE}/reports/demographics?fromYear=${from}&toYear=${to}`);
  const wide = await report('1900', '2026');
  assert.equal(wide.status, 200);
  assert.equal(wide.data.length, 127);
  assertFieldError(await report('', '2026'), 400, 'fromYear', /Vui lòng nhập năm/);
  assertFieldError(await report('2020.5', '2026'), 400, 'fromYear', /số nguyên/);
  assertFieldError(await report('2020', '2999'), 400, 'toYear', /số nguyên/);
  assertFieldError(await report('1800', '2026'), 400, 'fromYear', /tối đa 200 năm/);
});

test('F25: đổi tên khoản chi có định mức không được làm mất định mức', async () => {
  const url = `${TREE}/catalogs/loaiThuChi/${own('LTC04')}`;
  assertFieldError(await call('PUT', url, { tenLoaiThuChi: 'Chi khác', phanLoai: 'Chi' }), 409, 'tenLoaiThuChi', /khen thưởng/);
});

test('F09: lỗi kiểm tra dữ liệu luôn là tiếng Việt và nêu đúng ô', async () => {
  const english = /[a-z]+ (must|is|are|be|field)\b|Required|Invalid|Expected/;
  const replies = [
    await call('POST', `${TREE}/members`, {}),
    await call('POST', `${TREE}/deaths`, {}),
    await call('POST', `${TREE}/achievements`, { noiDungThanhTich: 'x'.repeat(3000) }),
    await call('POST', `${TREE}/fund/receipts`, { note: 'x'.repeat(1500), amount: '5' }),
    await call('POST', `${TREE}/events`, { tenSuKien: '   ', loaiSuKien: 'x', ngayDienRa: '31/02/2025' }),
    await call('POST', '/accounts', { tenDangNhap: 'có dấu cách', matKhau: '123' }),
    await call('POST', '/trees', { tenCayGiaPha: '   ' }),
    await call('GET', `${TREE}/members?q=${'x'.repeat(101)}&namSinhTu=0100`),
  ];
  for (const reply of replies) {
    assert.equal(reply.status, 400);
    const messages = Object.values(reply.data.fieldErrors as Record<string, string[]>).flat();
    assert.ok(messages.length > 0);
    for (const message of [reply.message, ...messages]) assert.doesNotMatch(message, english);
  }
});

test('Khôi phục được bản sao lưu tạo trước khi có ngày áp dụng và khóa ngoại thành tích', async () => {
  const file = (await call('GET', '/backup/export')).data;
  const old = structuredClone(file);
  old.database.thamSo = old.database.thamSo
    .filter((row: any) => !row.tenThamSo.startsWith('Tuoi'))
    .map(({ tenThamSo, giaTri, moTa }: any) => ({ tenThamSo, giaTri, moTa }));
  for (const row of old.database.phieuChiQuy) delete row.maGhiNhan;
  // Danh mục chưa có mục riêng của từng cây, nhóm Thành viên chưa mở được màn Danh mục
  // Mọi cây dùng chung một bộ
  delete old.hasOwnCatalogs;
  const templateOf = new Map<string, string>();
  for (const templateId of TREE_CATALOGS.flatMap((table) =>
    old.database[table].filter((row: any) => !row.maCayGiaPha).map((row: any) => Object.values(row)[0])
  )) {
    for (const treeNumber of [1, 2]) templateOf.set(own(templateId, treeNumber), templateId);
  }
  for (const table of TREE_CATALOGS) {
    old.database[table] = old.database[table]
      .filter((row: any) => !row.maCayGiaPha)
      .map(({ maCayGiaPha: _tree, ...row }: any) => row);
  }
  const usedBy = ['thanhVien', 'ghiNhanThanhTich', 'ketThuc', 'baoCaoThanhTich', 'suKien', 'phieuThuQuy', 'phieuChiQuy'];
  for (const row of usedBy.flatMap((table) => old.database[table])) {
    for (const [column, value] of Object.entries(row)) row[column] = templateOf.get(value as string) ?? value;
  }
  // Lúc đó phúng viếng và thăm hỏi còn chung một khoản chi
  old.database.loaiThuChi = old.database.loaiThuChi
    .filter((row: any) => row.maLoaiThuChi !== 'LTC07')
    .map(({ dinhMucChi: _quota, ...row }: any) =>
      row.maLoaiThuChi === 'LTC05' ? { ...row, tenLoaiThuChi: 'Phúng viếng & thăm hỏi hiếu hỷ' } : row
    );
  const memberGrant = { maNhomQuyen: 'NQ_MEMBER', maChucNang: 'quy-dinh' };
  old.database.phanQuyen = old.database.phanQuyen.filter(
    (row: any) => row.maNhomQuyen !== 'NQ_MEMBER' || row.maChucNang !== 'quy-dinh'
  );
  const oldRoleNames: Record<string, string> = {
    NQ_ADMIN: 'Quản trị hệ thống',
    NQ_MEMBER: 'Thành viên dòng họ',
    NQ_GUEST: 'Khách tra cứu',
  };
  for (const row of old.database.nhomNguoiDung) {
    row.tenNhomQuyen = oldRoleNames[row.maNhomQuyen] ?? row.tenNhomQuyen;
  }
  const voucher = { ...old.database.phieuChiQuy[0], maLoaiThuChi: 'LTC05', ngayChi: '2026-01-10' };
  old.database.phieuChiQuy.push(
    { ...voucher, maPhieuChi: 'PC901', maThanhVienNhan: 'TV015' },
    { ...voucher, maPhieuChi: 'PC902', maThanhVienNhan: 'TV005' },
    { ...voucher, maPhieuChi: 'PC903', maThanhVienNhan: 'TV005', ngayChi: '2018-01-10' }
  );
  old.database.thamSo.push({ tenThamSo: 'DinhMucPhungVieng', giaTri: 1_500_000, moTa: '' });
  // File cũ còn loại cây và giới hạn số cây: hai mục này đã bỏ nên khôi phục thì bỏ qua
  for (const row of old.database.cayGiaPha) row.loaiCay = 'Họ Nội';
  old.database.thamSo.push({ tenThamSo: 'SoCayGiaPhaToiDa', giaTri: 5, moTa: '' });

  assert.equal((await call('POST', '/backup/restore', old)).status, 200);
  assert.equal(await ctx.prisma.phanQuyen.count({ where: memberGrant }), 1);
  const roles = await ctx.prisma.nhomNguoiDung.findMany({
    where: { maNhomQuyen: { in: Object.keys(oldRoleNames) } },
    orderBy: { maNhomQuyen: 'asc' },
  });
  assert.deepEqual(
    roles.map((row) => row.tenNhomQuyen),
    ['Quản trị viên', 'Khách', 'Thành viên hệ thống']
  );
  const relinked = await ctx.prisma.phieuChiQuy.findUniqueOrThrow({
    where: { maPhieuChi: 'PC001' },
  });
  assert.equal(relinked.maGhiNhan, 'TT002');
  // Định mức phúng viếng còn nằm trong tham số thì chuyển sang khoản chi phúng viếng
  const quotas = async () =>
    (await ctx.prisma.loaiThuChi.findMany({
      where: { dinhMucChi: { not: null }, maCayGiaPha: null },
    })).map(
      (row) => [row.maLoaiThuChi, row.dinhMucChi]
    );
  assert.deepEqual(await quotas(), [['LTC05', 1_500_000], ['LTC07', 1_500_000]]);
  const moved = await ctx.prisma.phieuChiQuy.findMany({
    where: { maPhieuChi: { startsWith: 'PC90' } },
    include: { loaiThuChi: true },
    orderBy: { maPhieuChi: 'asc' },
  });
  assert.deepEqual(
    moved.map((row) => row.loaiThuChi.tenLoaiThuChi),
    ['Thăm hỏi, hiếu hỷ', 'Phúng viếng', 'Thăm hỏi, hiếu hỷ']
  );
  // Mỗi cây được chép một bộ riêng, hồ sơ và phiếu trỏ về bộ của cây mình
  assert.ok(moved.every((row) => row.loaiThuChi.maCayGiaPha === 'CGP01'));
  assert.equal(await foreignCatalogRefs(ctx.prisma), 0);
  assert.equal(await ctx.prisma.thamSo.count({ where: { tenThamSo: 'DinhMucPhungVieng' } }), 0);
  assert.equal(await ctx.prisma.thamSo.count({ where: { tenThamSo: 'SoCayGiaPhaToiDa' } }), 0);
  const params = (await call('GET', '/settings/params')).data;
  assert.deepEqual(
    params.map((row: any) => [row.tenThamSo, row.giaTri, row.ngayApDung]),
    [
      ['SoNgayNhacGioTruoc', 7, '2025-01-01'],
      ['TuoiLamChaMeToiThieu', 16, '2025-01-01'],
      ['TuoiKetHonToiThieu', 16, '2025-01-01'],
    ]
  );
  assert.equal((await call('POST', '/backup/restore', file)).status, 200);
  assert.deepEqual(await quotas(), [['LTC05', 2_000_000], ['LTC07', 2_000_000]]);
  const linked = await ctx.prisma.phieuChiQuy.findUniqueOrThrow({ where: { maPhieuChi: 'PC001' } });
  assert.equal(linked.maGhiNhan, 'TT002');
});
