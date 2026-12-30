import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import {
  createIsolatedTestServer,
  loginForToken,
  type TestServerContext, own } from './helpers/testDb.js';

/** Ba vai trong một cây: thành viên cây, thủ quỹ cây, quản trị viên cây. */
let ctx: TestServerContext;
let admin = '';
let lan = '';
let hung = '';

const TREE = '/trees/CGP01';
const SHARE = `${TREE}/shares/thanhvien_hung`;
const receipt = { memberId: 'TV015', reasonId: own('LTC01'), date: '2026-05-05', amount: 100_000 };
const disbursement = { memberId: 'TV015', reasonId: own('LTC06'), date: '2026-05-06', amount: 50_000 };

type Reply = { status: number; message: string; data: any };

async function call(method: string, url: string, token: string, body?: unknown): Promise<Reply> {
  const res = await fetch(`${ctx.baseUrl}/api${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, ...((await res.json()) as Omit<Reply, 'status'>) };
}

/** Thử đủ sáu thao tác ghi sổ quỹ; trả về các mã HTTP nhận được. */
async function writeAll(token: string) {
  const statuses: number[] = [];
  for (const [path, body, code, sample] of [
    ['receipts', receipt, 'maPhieuThu', 'PT001'],
    ['disbursements', disbursement, 'maPhieuChi', 'PC003'],
  ] as const) {
    const created = await call('POST', `${TREE}/fund/${path}`, token, body);
    const id = created.data?.[code] ?? sample;
    const edited = await call('PUT', `${TREE}/fund/${path}/${id}`, token, { ...body, note: 'Sửa' });
    const deleted = await call('DELETE', `${TREE}/fund/${path}/${id}`, token);
    statuses.push(created.status, edited.status, deleted.status);
  }
  return statuses;
}

const ALLOWED = [201, 200, 200, 201, 200, 200];
const DENIED = Array(6).fill(403);
const editMember = (token: string) => call('PUT', '/members/TV015', token, { diaChi: 'Hà Nội' });
/** Việc của người quản lý cây: hồ sơ, thành tích, sự kiện, danh mục, mời người, thông tin cây. Trả về các mã HTTP. */
async function manageAll(token: string) {
  const achievement = { maThanhVien: 'TV015', maLoaiThanhTich: own('LTT01'), ngayPhatSinh: '2024-05-05' };
  const reason = { tenLoaiThuChi: 'Chi riêng', phanLoai: 'Chi', dinhMucChi: null };
  const tree = await ctx.prisma.cayGiaPha.findUniqueOrThrow({ where: { maCayGiaPha: 'CGP01' } });
  const { tenCayGiaPha, loaiCay, moTaLoiBat, congKhai } = tree;
  const replies: Reply[] = [await editMember(token)];
  const added = await call('POST', `${TREE}/achievements`, token, achievement);
  replies.push(added, await call('DELETE', `${TREE}/achievements/${added.data?.maGhiNhan ?? 'TT001'}`, token));
  const item = await call('POST', `${TREE}/catalogs/loaiThuChi`, token, reason);
  replies.push(item, await call('DELETE', `${TREE}/catalogs/loaiThuChi/${item.data?.maLoaiThuChi ?? own('LTC01')}`, token));
  replies.push(await call('POST', `${TREE}/events/scan-longevity`, token, { year: 2030 }));
  const guestShare = { tenDangNhap: 'nguoi_moi', quyen: 'Thành viên cây' };
  await call('POST', '/auth/register', '', { tenDangNhap: 'nguoi_moi', matKhau: 'secret123', hoTenHienThi: 'Người Mới' });
  replies.push(await call('POST', `${TREE}/shares`, token, guestShare));
  replies.push(await call('GET', `${TREE}/shares`, token));
  replies.push(await call('PUT', TREE, token, { tenCayGiaPha, loaiCay, moTaLoiBat, congKhai }));
  await ctx.prisma.chiaSeCay.deleteMany({ where: { tenDangNhap: 'nguoi_moi' } });
  return replies.map((reply) => reply.status);
}

const treeOf = async (token: string) =>
  (await call('GET', '/bootstrap', token)).data.database.cayGiaPha.find(
    (row: any) => row.maCayGiaPha === 'CGP01'
  );

before(async () => {
  ctx = await createIsolatedTestServer('treasurer');
  [admin, lan, hung] = await Promise.all(
    ['admin', 'thuquy_lan', 'thanhvien_hung'].map(
      async (user) => (await loginForToken(ctx.baseUrl, user, '123456')).token
    )
  );
});

after(async () => {
  await ctx.close();
});

test('Thành viên cây gắn với người trong họ xem được quỹ, không sửa được gì', async () => {
  const invite = { tenDangNhap: 'thanhvien_hung', quyen: 'Thành viên cây', maThanhVien: 'TV015' };
  for (const quyen of ['Khác', 'Xem', 'Sửa', 'Thủ quỹ', 'Chủ sở hữu']) {
    assert.equal((await call('POST', `${TREE}/shares`, admin, { ...invite, quyen })).status, 400, quyen);
  }
  assert.equal((await call('POST', `${TREE}/shares`, admin, invite)).status, 201);
  assert.equal((await call('POST', '/invitations/CGP01/accept', hung)).status, 200);
  assert.deepEqual(await manageAll(hung), Array(9).fill(403));
  assert.equal((await call('GET', `${TREE}/fund/receipts`, hung)).status, 200);
  assert.deepEqual(await writeAll(hung), DENIED);
  const tree = await treeOf(hung);
  assert.deepEqual([tree.quyen, tree.thuocQuanLy, tree.xemQuy, tree.ghiQuy], ['Thành viên cây', false, true, false]);
});

test('Thủ quỹ cây chỉ thêm việc ghi sổ quỹ so với thành viên cây', async () => {
  assert.equal((await call('PUT', SHARE, admin, { quyen: 'Thủ quỹ cây' })).status, 200);
  assert.deepEqual(await writeAll(hung), ALLOWED);
  assert.deepEqual(await manageAll(hung), Array(9).fill(403));
  const other = await call('POST', '/trees/CGP02/fund/receipts', hung, { ...receipt, memberId: 'TV021' });
  assert.equal(other.status, 403);
  const tree = await treeOf(hung);
  assert.deepEqual([tree.quyen, tree.thuocQuanLy, tree.ghiQuy], ['Thủ quỹ cây', false, true]);
});

test('Quản trị viên cây làm được mọi việc của chủ cây, trừ xóa cây và gỡ chủ cây', async () => {
  assert.equal((await call('PUT', SHARE, admin, { quyen: 'Quản trị viên cây' })).status, 200);
  assert.deepEqual(await writeAll(hung), ALLOWED);
  assert.deepEqual(await manageAll(hung), [200, 201, 200, 201, 200, 200, 201, 200, 200]);
  const tree = await treeOf(hung);
  assert.deepEqual([tree.quyen, tree.thuocQuanLy, tree.laChuSoHuu, tree.ghiQuy], ['Quản trị viên cây', true, false, true]);

  // Không đụng được chủ cây, không xóa được cây, không sang được cây khác
  const invite = { tenDangNhap: 'admin', quyen: 'Thành viên cây' };
  assert.equal((await call('POST', `${TREE}/shares`, hung, invite)).status, 400);
  assert.equal((await call('PUT', `${TREE}/shares/admin`, hung, { quyen: 'Thành viên cây' })).status, 404);
  assert.equal((await call('DELETE', `${TREE}/shares/admin`, hung)).status, 404);
  assert.equal((await call('DELETE', TREE, hung)).status, 403);
  assert.equal((await call('GET', '/trees/CGP02/shares', hung)).status, 403);

  // Phân quyền cho người khác, kể cả lên quản trị viên cây; không tự đổi vai hay tự gỡ mình
  const lanShare = `${TREE}/shares/thuquy_lan`;
  assert.equal((await call('PUT', lanShare, hung, { quyen: 'Quản trị viên cây' })).status, 200);
  assert.equal((await editMember(lan)).status, 200);
  assert.equal((await call('PUT', lanShare, hung, { quyen: 'Thủ quỹ cây' })).status, 200);
  assert.equal((await call('PUT', SHARE, hung, { quyen: 'Thành viên cây' })).status, 400);
  assert.equal((await call('DELETE', SHARE, hung)).status, 400);

  // "Bạn là ai trong cây" của quản trị viên cây không đổi liên kết của chủ cây
  const ownerIs = (await treeOf(admin)).toiLa;
  assert.equal((await call('PUT', `${TREE}/me`, hung, { maThanhVien: null })).status, 200);
  assert.equal((await call('PUT', `${TREE}/me`, hung, { maThanhVien: 'TV015' })).status, 200);
  assert.deepEqual([(await treeOf(admin)).toiLa, (await treeOf(hung)).toiLa], [ownerIs, 'TV015']);
  assert.equal((await call('PUT', SHARE, admin, { quyen: 'Thủ quỹ cây' })).status, 200);
});

test('Thủ quỹ không cần là người trong cây; phiếu ghi tên tài khoản, có gắn thì ghi tên trong cây', async () => {
  const outsider = await call('POST', '/auth/register', '', {
    tenDangNhap: 'ke_toan', matKhau: 'secret123', hoTenHienThi: 'Kế toán Hoa',
  });
  const hoa = outsider.data.token;
  const invite = { tenDangNhap: 'ke_toan', quyen: 'Thủ quỹ cây' };
  assert.equal((await call('POST', `${TREE}/shares`, admin, invite)).status, 201);
  assert.equal((await call('POST', `${TREE}/fund/receipts`, hoa, receipt)).status, 403, 'chưa đồng ý');
  assert.equal((await call('POST', '/invitations/CGP01/accept', hoa)).status, 200);
  assert.deepEqual(await writeAll(hoa), ALLOWED);
  const tree = await treeOf(hoa);
  assert.deepEqual([tree.xemQuy, tree.anThongTin, tree.toiLa], [true, true, null]);

  const byHoa = (await call('POST', `${TREE}/fund/receipts`, hoa, receipt)).data;
  assert.deepEqual([byHoa.nguoiLap, byHoa.maThuQuy, byHoa.tenThuQuy], ['ke_toan', null, 'Kế toán Hoa']);
  // Người khác sửa phiếu thì tên người lập giữ nguyên
  const edited = await call('PUT', `${TREE}/fund/receipts/${byHoa.maPhieuThu}`, admin, { ...receipt, note: 'x' });
  assert.equal(edited.data.tenThuQuy, 'Kế toán Hoa');
  const byHung = (await call('POST', `${TREE}/fund/receipts`, hung, receipt)).data;
  assert.deepEqual([byHung.nguoiLap, byHung.maThuQuy], ['thanhvien_hung', 'TV015']);
  const list = (await call('GET', '/bootstrap', hung)).data.database.phieuThuQuy;
  const nameOf = (id: string) => list.find((row: any) => row.maPhieuThu === id).tenThuQuy;
  assert.equal(nameOf(byHoa.maPhieuThu), 'Kế toán Hoa');
  assert.ok(nameOf('PT001'), 'phiếu cũ vẫn có tên thủ quỹ');
  assert.ok(!JSON.stringify(list).includes('taiKhoanLap'));

  // Đã lập phiếu thì chỉ khóa được tài khoản, không xóa
  assert.equal((await call('DELETE', '/accounts/ke_toan', admin)).status, 409);
  for (const id of [byHoa.maPhieuThu, byHung.maPhieuThu]) {
    assert.equal((await call('DELETE', `${TREE}/fund/receipts/${id}`, admin)).status, 200);
  }
  assert.equal((await call('DELETE', '/accounts/ke_toan', admin)).status, 200);
});

test('Đổi lại thành chỉ xem thì hết ghi được sổ', async () => {
  assert.equal((await call('PUT', SHARE, admin, { quyen: 'Thành viên cây' })).status, 200);
  assert.deepEqual(await writeAll(hung), DENIED);
});

test('Tài khoản quản trị gắn thẳng vào cây thôi làm thủ quỹ thì không ghi được sổ quỹ', async () => {
  assert.deepEqual(await writeAll(admin), ALLOWED);
  assert.deepEqual(await writeAll(lan), ALLOWED);
  assert.equal((await editMember(lan)).status, 403);
  assert.equal((await call('DELETE', `${TREE}/shares/thuquy_lan`, admin)).status, 200);
  assert.deepEqual(await writeAll(lan), DENIED);
  assert.equal((await editMember(lan)).status, 403);
  assert.equal((await treeOf(lan)).quyen, 'Thành viên cây');
});

test('Sao lưu giữ đúng ai là thủ quỹ; file cũ thì người từng lập phiếu thành thủ quỹ', async () => {
  const treasurers = () =>
    ctx.prisma.chiaSeCay.findMany({ where: { quyen: 'Thủ quỹ cây' }, select: { tenDangNhap: true } });
  const file = (await call('GET', '/backup/export', admin)).data;
  assert.equal((await call('POST', '/backup/restore', admin, file)).status, 200);
  assert.deepEqual(await treasurers(), []);

  // File tạo khi thủ quỹ còn là ô đánh dấu bên cạnh quyền
  const flagged = structuredClone(file);
  for (const row of flagged.database.chiaSeCay) row.laThuQuy = row.tenDangNhap === 'thanhvien_hung' && row.maCayGiaPha === 'CGP01';
  assert.equal((await call('POST', '/backup/restore', admin, flagged)).status, 200);
  assert.deepEqual(await treasurers(), [{ tenDangNhap: 'thanhvien_hung' }]);

  // File tạo khi vai còn tên cũ: Xem và Sửa thành thành viên cây, không ai tự lên quản trị viên cây
  const renamed = structuredClone(file);
  const oldRoles = ['Xem', 'Sửa', 'Thủ quỹ'];
  const shares = ['thanhvien_hung', 'thuquy_lan', 'khach_xem'].map((tenDangNhap, i) => ({
    maCayGiaPha: 'CGP02', tenDangNhap, quyen: oldRoles[i], trangThai: 'Đã đồng ý', maThanhVien: null, ngayMoi: '2026-12-26',
  }));
  renamed.database.chiaSeCay = shares;
  assert.equal((await call('POST', '/backup/restore', admin, renamed)).status, 200);
  for (const [i, quyen] of ['Thành viên cây', 'Thành viên cây', 'Thủ quỹ cây'].entries()) {
    const where = { maCayGiaPha_tenDangNhap: { maCayGiaPha: 'CGP02', tenDangNhap: shares[i].tenDangNhap } };
    assert.equal((await ctx.prisma.chiaSeCay.findUniqueOrThrow({ where })).quyen, quyen);
  }

  const old = structuredClone(file);
  delete old.hasTreasurers;
  assert.equal((await call('POST', '/backup/restore', admin, old)).status, 200);
  assert.deepEqual(await treasurers(), [{ tenDangNhap: 'thuquy_lan' }]);
  const saved = await call('POST', '/backups', admin);
  assert.equal(saved.status, 201);
});
