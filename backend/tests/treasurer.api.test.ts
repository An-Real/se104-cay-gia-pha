import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import {
  createIsolatedTestServer,
  loginForToken,
  type TestServerContext,
} from './helpers/testDb.js';

/** Thủ quỹ của từng cây: tách việc giữ quỹ khỏi quyền sửa hồ sơ. */
let ctx: TestServerContext;
let admin = '';
let lan = '';
let hung = '';

const TREE = '/trees/CGP01';
const SHARE = `${TREE}/shares/thanhvien_hung`;
const receipt = { memberId: 'TV015', reasonId: 'LTC01', date: '2026-05-05', amount: 100_000 };
const disbursement = { memberId: 'TV015', reasonId: 'LTC06', date: '2026-05-06', amount: 50_000 };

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

test('Người được sửa hồ sơ xem được quỹ nhưng không ghi được phiếu', async () => {
  const invite = { tenDangNhap: 'thanhvien_hung', quyen: 'Sửa', maThanhVien: 'TV015' };
  assert.equal((await call('POST', `${TREE}/shares`, admin, { ...invite, quyen: 'Khác' })).status, 400);
  assert.equal((await call('POST', `${TREE}/shares`, admin, invite)).status, 201);
  assert.equal((await call('POST', '/invitations/CGP01/accept', hung)).status, 200);
  assert.equal((await editMember(hung)).status, 200);
  assert.equal((await call('GET', `${TREE}/fund/receipts`, hung)).status, 200);
  assert.deepEqual(await writeAll(hung), DENIED);
  const tree = await treeOf(hung);
  assert.deepEqual([tree.quyen, tree.thuocQuanLy, tree.xemQuy, tree.ghiQuy], ['Được biên tập', true, true, false]);
});

test('Thủ quỹ chỉ ghi được sổ quỹ, không sửa hồ sơ, thành tích, sự kiện, danh mục', async () => {
  assert.equal((await call('PUT', SHARE, admin, { quyen: 'Thủ quỹ' })).status, 200);
  assert.deepEqual(await writeAll(hung), ALLOWED);
  assert.equal((await editMember(hung)).status, 403);
  const achievement = { maThanhVien: 'TV015', maLoaiThanhTich: 'LTT01', ngayPhatSinh: '2024-05-05' };
  assert.equal((await call('POST', `${TREE}/achievements`, hung, achievement)).status, 403);
  assert.equal((await call('POST', `${TREE}/events/scan-longevity`, hung, { year: 2030 })).status, 403);
  const reason = { tenLoaiThuChi: 'Chi riêng', phanLoai: 'Chi', dinhMucChi: null };
  assert.equal((await call('POST', `${TREE}/catalogs/loaiThuChi`, hung, reason)).status, 403);
  assert.equal((await call('PUT', SHARE, hung, { quyen: 'Sửa' })).status, 403);
  const other = await call('POST', '/trees/CGP02/fund/receipts', hung, { ...receipt, memberId: 'TV021' });
  assert.equal(other.status, 403);
  const tree = await treeOf(hung);
  assert.deepEqual([tree.quyen, tree.thuocQuanLy, tree.ghiQuy], ['Thủ quỹ', false, true]);
});

test('Thủ quỹ không cần là người trong cây; phiếu ghi tên tài khoản, có gắn thì ghi tên trong cây', async () => {
  const outsider = await call('POST', '/auth/register', '', {
    tenDangNhap: 'ke_toan', matKhau: 'secret123', hoTenHienThi: 'Kế toán Hoa',
  });
  const hoa = outsider.data.token;
  const invite = { tenDangNhap: 'ke_toan', quyen: 'Thủ quỹ' };
  assert.equal((await call('POST', `${TREE}/shares`, admin, invite)).status, 201);
  assert.equal((await call('POST', `${TREE}/fund/receipts`, hoa, receipt)).status, 403, 'chưa đồng ý');
  assert.equal((await call('POST', '/invitations/CGP01/accept', hoa)).status, 200);
  assert.deepEqual(await writeAll(hoa), ALLOWED);
  const tree = await treeOf(hoa);
  assert.deepEqual([tree.xemQuy, tree.anThongTin, tree.toiLa], [true, false, null]);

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
  assert.equal((await call('PUT', SHARE, admin, { quyen: 'Xem' })).status, 200);
  assert.deepEqual(await writeAll(hung), DENIED);
});

test('Tài khoản quản trị gắn thẳng vào cây là thủ quỹ thì chỉ lo quỹ, thôi thủ quỹ thì không ghi được sổ', async () => {
  assert.deepEqual(await writeAll(admin), ALLOWED);
  assert.deepEqual(await writeAll(lan), ALLOWED);
  assert.equal((await editMember(lan)).status, 403, 'thủ quỹ thì không sửa hồ sơ');
  assert.equal((await call('DELETE', `${TREE}/shares/thuquy_lan`, admin)).status, 200);
  assert.deepEqual(await writeAll(lan), DENIED);
  assert.equal((await editMember(lan)).status, 200);
});

test('Sao lưu giữ đúng ai là thủ quỹ; file cũ thì người từng lập phiếu thành thủ quỹ', async () => {
  const treasurers = () =>
    ctx.prisma.chiaSeCay.findMany({ where: { quyen: 'Thủ quỹ' }, select: { tenDangNhap: true } });
  const file = (await call('GET', '/backup/export', admin)).data;
  assert.equal((await call('POST', '/backup/restore', admin, file)).status, 200);
  assert.deepEqual(await treasurers(), []);

  // File tạo khi thủ quỹ còn là ô đánh dấu bên cạnh quyền
  const flagged = structuredClone(file);
  for (const row of flagged.database.chiaSeCay) row.laThuQuy = row.tenDangNhap === 'thanhvien_hung' && row.maCayGiaPha === 'CGP01';
  assert.equal((await call('POST', '/backup/restore', admin, flagged)).status, 200);
  assert.deepEqual(await treasurers(), [{ tenDangNhap: 'thanhvien_hung' }]);

  const old = structuredClone(file);
  delete old.hasTreasurers;
  assert.equal((await call('POST', '/backup/restore', admin, old)).status, 200);
  assert.deepEqual(await treasurers(), [{ tenDangNhap: 'thuquy_lan' }]);
  const saved = await call('POST', '/backups', admin);
  assert.equal(saved.status, 201);
});
