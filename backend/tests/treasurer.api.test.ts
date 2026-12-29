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

test('Mời làm thủ quỹ phải chọn người đó là ai trong cây', async () => {
  const invite = { tenDangNhap: 'thanhvien_hung', quyen: 'Sửa', laThuQuy: true };
  const rejected = await call('POST', `${TREE}/shares`, admin, invite);
  assert.equal(rejected.status, 400);
  assert.match(rejected.message, /Thủ quỹ phải là một người trong cây/);
  const wrongType = await call('POST', `${TREE}/shares`, admin, { ...invite, laThuQuy: 'có' });
  assert.equal(wrongType.status, 400);
  const ok = await call('POST', `${TREE}/shares`, admin, {
    ...invite,
    laThuQuy: false,
    maThanhVien: 'TV015',
  });
  assert.equal(ok.status, 201);
  assert.equal((await call('POST', '/invitations/CGP01/accept', hung)).status, 200);
});

test('Người được sửa mà không là thủ quỹ: nhập hồ sơ được, xem quỹ được, không ghi được phiếu', async () => {
  assert.equal((await editMember(hung)).status, 200);
  assert.equal((await call('GET', `${TREE}/fund/receipts`, hung)).status, 200);
  assert.deepEqual(await writeAll(hung), DENIED);
  const tree = await treeOf(hung);
  assert.deepEqual([tree.thuocQuanLy, tree.xemQuy, tree.ghiQuy, tree.laThuQuy], [true, true, false, false]);
});

test('Sửa kèm thủ quỹ làm được cả hai; chỉ xem kèm thủ quỹ thì chỉ ghi được sổ quỹ', async () => {
  assert.equal((await call('PUT', SHARE, admin, { laThuQuy: true })).status, 200);
  assert.deepEqual(await writeAll(hung), ALLOWED);
  assert.equal((await editMember(hung)).status, 200);

  assert.equal((await call('PUT', SHARE, admin, { quyen: 'Xem' })).status, 200);
  assert.deepEqual(await writeAll(hung), ALLOWED);
  assert.equal((await editMember(hung)).status, 403);
  const tree = await treeOf(hung);
  assert.deepEqual([tree.thuocQuanLy, tree.ghiQuy, tree.laThuQuy], [false, true, true]);

  // Phiếu ghi đúng tên người lập
  const created = await call('POST', `${TREE}/fund/receipts`, hung, receipt);
  assert.equal(created.data.maThuQuy, 'TV015');
  await call('DELETE', `${TREE}/fund/receipts/${created.data.maPhieuThu}`, hung);
});

test('Thủ quỹ không đổi được quyền, định mức, và chỉ là thủ quỹ của cây đó', async () => {
  assert.equal((await call('PUT', SHARE, hung, { quyen: 'Sửa' })).status, 403);
  const reason = { tenLoaiThuChi: 'Chi riêng', phanLoai: 'Chi', dinhMucChi: null };
  assert.equal((await call('POST', `${TREE}/catalogs/loaiThuChi`, hung, reason)).status, 403);
  const other = await call('POST', '/trees/CGP02/fund/receipts', hung, { ...receipt, memberId: 'TV021' });
  assert.equal(other.status, 403);
});

test('Không bỏ được người gắn khi còn là thủ quỹ; thôi thủ quỹ thì hết ghi được sổ', async () => {
  assert.equal((await call('PUT', SHARE, admin, { maThanhVien: null })).status, 400);
  assert.equal((await call('PUT', SHARE, admin, { laThuQuy: false })).status, 200);
  assert.deepEqual(await writeAll(hung), DENIED);
  assert.equal((await call('PUT', SHARE, admin, { maThanhVien: null })).status, 200);
  assert.equal((await call('PUT', SHARE, admin, { laThuQuy: true })).status, 400);
});

test('Tài khoản quản trị gắn thẳng vào cây cũng phải là thủ quỹ mới ghi được sổ quỹ', async () => {
  assert.deepEqual(await writeAll(admin), ALLOWED);
  assert.deepEqual(await writeAll(lan), ALLOWED);
  assert.equal((await call('DELETE', `${TREE}/shares/thuquy_lan`, admin)).status, 200);
  assert.deepEqual(await writeAll(lan), DENIED);
  assert.equal((await editMember(lan)).status, 200);
});

test('Sao lưu giữ đúng ai là thủ quỹ; file cũ thì người từng lập phiếu thành thủ quỹ', async () => {
  const treasurers = () =>
    ctx.prisma.chiaSeCay.findMany({ where: { laThuQuy: true }, select: { tenDangNhap: true } });
  const file = (await call('GET', '/backup/export', admin)).data;
  assert.equal((await call('POST', '/backup/restore', admin, file)).status, 200);
  assert.deepEqual(await treasurers(), []);

  const old = structuredClone(file);
  delete old.hasTreasurers;
  for (const row of old.database.chiaSeCay) delete row.laThuQuy;
  assert.equal((await call('POST', '/backup/restore', admin, old)).status, 200);
  assert.deepEqual(await treasurers(), [{ tenDangNhap: 'thuquy_lan' }]);
  const saved = await call('POST', '/backups', admin);
  assert.equal(saved.status, 201);
});
