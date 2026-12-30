import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createIsolatedTestServer, loginForToken, type TestServerContext } from './helpers/testDb.js';

let ctx: TestServerContext;
let admin = '';
let le = '';
let vu = '';
let leTree = '';
let vuTree = '';
let leMember = '';

type Reply = { status: number; ok: boolean; message: string; data: any };

async function call(method: string, url: string, token: string, body?: unknown): Promise<Reply> {
  const res = await fetch(`${ctx.baseUrl}/api${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, ...((await res.json()) as Omit<Reply, 'status'>) };
}

/** Một mục mẫu của từng danh mục; thêm danh mục riêng mới thì thêm vào đây. */
const SAMPLES: Record<string, Record<string, unknown>> = {
  queQuan: { tenQueQuan: 'Thanh Hóa' },
  ngheNghiep: { tenNgheNghiep: 'Nghề đúc đồng' },
  loaiThanhTich: { tenLoaiThanhTich: 'Giải thưởng họ Lê', dinhMucKhenThuong: 700_000 },
  nguyenNhanMat: { tenNguyenNhan: 'Hy sinh ở chiến trường' },
  diaDiemMaiTang: { tenDiaDiem: 'Nghĩa trang gia tộc' },
  mocTuoiMungTho: { danhHieuMungTho: 'Lục tuần họ Lê', tuoiMungTho: 61 },
  loaiThuChi: { tenLoaiThuChi: 'Phúng viếng họ Lê', phanLoai: 'Chi', dinhMucChi: 3_000_000 },
};
const ID_COLUMN: Record<string, string> = {
  queQuan: 'maQueQuan', ngheNghiep: 'maNgheNghiep', loaiThanhTich: 'maLoaiThanhTich',
  nguyenNhanMat: 'maNguyenNhan', diaDiemMaiTang: 'maDiaDiem', mocTuoiMungTho: 'maMocTuoi',
  loaiThuChi: 'maLoaiThuChi',
};
const own: Record<string, string> = {};
const catalogUrl = (tree: string, catalog: string, id = '') =>
  `/trees/${tree}/catalogs/${catalog}${id && `/${id}`}`;
const person = (hoTen: string, extra = {}) => ({
  hoTen, gioiTinh: 'Nam', ngayGioSinh: '1950-01-02T08:00', ngayPhatSinh: '1950-01-02',
  diaChi: '', maQueQuan: 'QQ01', maNgheNghiep: 'NN01', ...extra,
});

async function newOwner(tenDangNhap: string, tenCayGiaPha: string) {
  const created = await call('POST', '/auth/register', '', {
    tenDangNhap, matKhau: 'secret123', hoTenHienThi: tenCayGiaPha,
  });
  const { token } = created.data;
  const tree = await call('POST', '/trees', token, { tenCayGiaPha, loaiCay: 'Họ Nội' });
  return [token, tree.data.maCayGiaPha] as const;
}

before(async () => {
  ctx = await createIsolatedTestServer('tree-catalogs');
  admin = (await loginForToken(ctx.baseUrl, 'admin', '123456')).token;
  [le, leTree] = await newOwner('chu_le', 'Họ Lê');
  [vu, vuTree] = await newOwner('chu_vu', 'Họ Vũ');
});

after(async () => {
  await ctx.close();
});

test('Chủ cây thêm được mục riêng ở cả 7 danh mục; cây khác không thấy, không sửa được', async () => {
  for (const [catalog, body] of Object.entries(SAMPLES)) {
    const added = await call('POST', catalogUrl(leTree, catalog), le, body);
    assert.equal(added.status, 201, `${catalog}: ${added.message}`);
    assert.equal(added.data.maCayGiaPha, leTree, catalog);
    const id = (own[catalog] = added.data[ID_COLUMN[catalog]]);

    assert.equal((await call('POST', catalogUrl(leTree, catalog), vu, body)).status, 403, catalog);
    assert.equal((await call('PUT', catalogUrl(leTree, catalog, id), admin, body)).status, 403, catalog);
    // Đi đường khác tới cùng mục đó: qua cây của mình, hoặc qua danh mục chung
    assert.equal((await call('PUT', catalogUrl(vuTree, catalog, id), vu, body)).status, 404, catalog);
    assert.equal((await call('DELETE', catalogUrl(vuTree, catalog, id), vu)).status, 404, catalog);
    assert.equal((await call('DELETE', `/settings/catalogs/${catalog}/${id}`, admin)).status, 404, catalog);

    const seenBy = async (token: string, url: string) => {
      const { data } = await call('GET', url, token);
      return (data.database ?? data)[catalog].some((row: any) => row[ID_COLUMN[catalog]] === id);
    };
    for (const url of ['/settings', '/bootstrap']) {
      assert.equal(await seenBy(le, url), true, `${catalog} ${url}`);
      assert.equal(await seenBy(vu, url), false, `${catalog} ${url}`);
      assert.equal(await seenBy(vu, `${url}?tree=${leTree}`), false, `${catalog} ${url} cây riêng tư`);
      assert.equal(await seenBy(admin, url), false, `${catalog} ${url}`);
    }
    assert.equal((await call('PUT', catalogUrl(leTree, catalog, id), le, body)).status, 200, catalog);
  }
});

test('Chủ cây không đụng được mục chung, tham số và loại quan hệ; thủ quỹ cũng vậy, quản trị viên cây sửa được mục riêng', async () => {
  const name = { tenQueQuan: 'Đổi tên' };
  for (const [method, url] of [
    ['PUT', catalogUrl(leTree, 'queQuan', 'QQ01')], ['DELETE', catalogUrl(leTree, 'queQuan', 'QQ01')],
    ['POST', '/settings/catalogs/queQuan'], ['PUT', '/settings/catalogs/queQuan/QQ01'],
    ['DELETE', '/settings/catalogs/queQuan/QQ04'],
  ]) {
    assert.equal((await call(method, url, le, method === 'DELETE' ? undefined : name)).status, 403, `${method} ${url}`);
  }
  assert.equal((await call('POST', catalogUrl(leTree, 'loaiQuanHe'), le, { tenLoaiQuanHe: 'Con nuôi' })).status, 403);
  assert.equal((await call('PUT', '/settings/params', le, { SoNgayNhacGioTruoc: 9 })).status, 403);
  assert.equal((await call('POST', catalogUrl('CGP99', 'queQuan'), le, name)).status, 404);

  await call('POST', `/trees/${leTree}/shares`, le, { tenDangNhap: 'chu_vu', quyen: 'Thủ quỹ cây' });
  await call('POST', `/invitations/${leTree}/accept`, vu);
  assert.equal((await call('POST', catalogUrl(leTree, 'queQuan'), vu, name)).status, 403);
  await call('PUT', `/trees/${leTree}/shares/chu_vu`, le, { quyen: 'Quản trị viên cây' });
  assert.equal((await call('PUT', catalogUrl(leTree, 'queQuan', 'QQ01'), vu, name)).status, 403);
  const added = await call('POST', catalogUrl(leTree, 'queQuan'), vu, name);
  assert.equal(added.status, 201);
  assert.equal((await call('DELETE', catalogUrl(leTree, 'queQuan', added.data.maQueQuan), vu)).status, 200);
  await call('DELETE', `/trees/${leTree}/shares/chu_vu`, le);
});

test('Không trùng tên trong cùng cây và với mục chung; hai cây khác nhau thì được', async () => {
  const add = (tree: string, token: string, catalog: string, body: object) =>
    call('POST', catalogUrl(tree, catalog), token, body);
  assert.equal((await add(leTree, le, 'diaDiemMaiTang', { tenDiaDiem: ' nghĩa  trang GIA TỘC ' })).status, 409);
  const shared = await add(leTree, le, 'queQuan', { tenQueQuan: 'hà nội' });
  assert.equal(shared.status, 409);
  assert.match(shared.message, /danh mục chung/);
  const { tuoiMungTho } = await ctx.prisma.mocTuoiMungTho.findFirstOrThrow({ where: { maCayGiaPha: null } });
  assert.equal((await add(leTree, le, 'mocTuoiMungTho', { danhHieuMungTho: 'Mốc khác', tuoiMungTho })).status, 409);

  const other = await add(vuTree, vu, 'diaDiemMaiTang', SAMPLES.diaDiemMaiTang);
  assert.equal(other.status, 201, other.message);
  assert.notEqual(other.data.maDiaDiem, own.diaDiemMaiTang);

  // Quản trị thêm mục chung trùng tên với mục riêng: không bị vướng, và mục riêng vẫn sửa được
  const common = await call('POST', '/settings/catalogs/loaiThanhTich', admin, SAMPLES.loaiThanhTich);
  assert.equal(common.status, 201, common.message);
  const quota = { ...SAMPLES.loaiThanhTich, dinhMucKhenThuong: 800_000 };
  assert.equal((await call('PUT', catalogUrl(leTree, 'loaiThanhTich', own.loaiThanhTich), le, quota)).status, 200);
  assert.equal((await call('DELETE', `/settings/catalogs/loaiThanhTich/${common.data.maLoaiThanhTich}`, admin)).status, 200);

  // Hai mục chung trùng tên bị chính CSDL chặn, dù SQLite coi các NULL là khác nhau
  await assert.rejects(ctx.prisma.queQuan.create({ data: { maQueQuan: 'QQ99', tenQueQuan: 'Hà Nội' } }));
});

test('Máy chủ từ chối dùng mục của cây khác ở mọi loại hồ sơ, và nhận mục của chính cây đó', async () => {
  const wrongOrigin = await call('POST', `/trees/${vuTree}/members`, vu, person('Vũ Văn Tổ', { maQueQuan: own.queQuan }));
  assert.equal(wrongOrigin.status, 400);
  const wrongJob = await call('POST', `/trees/${vuTree}/members`, vu, person('Vũ Văn Tổ', { maNgheNghiep: own.ngheNghiep }));
  assert.equal(wrongJob.status, 400);

  const make = async (tree: string, token: string, hoTen: string, extra = {}) => {
    const reply = await call('POST', `/trees/${tree}/members`, token, person(hoTen, extra));
    assert.equal(reply.status, 201, reply.message);
    const id = reply.data.maThanhVien ?? reply.data.member.maThanhVien;
    assert.equal((await call('PUT', `/trees/${tree}/me`, token, { maThanhVien: id })).status, 200);
    return id as string;
  };
  leMember = await make(leTree, le, 'Lê Văn Tổ', { maQueQuan: own.queQuan, maNgheNghiep: own.ngheNghiep });
  const vuMember = await make(vuTree, vu, 'Vũ Văn Tổ');
  assert.equal((await call('PUT', `/members/${vuMember}`, vu, { maQueQuan: own.queQuan })).status, 400);

  /** Cùng một hồ sơ, gửi cho cây Vũ (phải bị chặn đúng ô) rồi cho cây Lê (phải được). */
  const check = async (path: string, field: string, body: (id: string) => object) => {
    const refused = await call('POST', `/trees/${vuTree}${path}`, vu, body(vuMember));
    assert.equal(refused.status, 400, `${path}: ${refused.message}`);
    assert.ok(refused.data.fieldErrors[field], path);
    const accepted = await call('POST', `/trees/${leTree}${path}`, le, body(leMember));
    assert.equal(accepted.status, 201, `${path}: ${accepted.message}`);
    return accepted.data;
  };
  await check('/achievements', 'maLoaiThanhTich', (id) => ({
    maThanhVien: id, maLoaiThanhTich: own.loaiThanhTich, ngayPhatSinh: '2020-05-01', noiDungThanhTich: 'Giải nhất',
  }));
  const income = await call('POST', catalogUrl(leTree, 'loaiThuChi'), le, { tenLoaiThuChi: 'Tiền ruộng họ', phanLoai: 'Thu' });
  await check('/fund/receipts', 'reasonId', (id) => ({
    memberId: id, reasonId: income.data.maLoaiThuChi, date: '2020-01-01', amount: 9_000_000,
  }));

  // Mốc 61 tuổi chỉ có ở cây Lê: năm 2011 cây Vũ không có ai tới mốc
  const candidates = async (tree: string, token: string) =>
    (await call('GET', `/trees/${tree}/events/upcoming?year=2011`, token)).data.longevityCandidates.length;
  assert.equal(await candidates(leTree, le), 1);
  assert.equal(await candidates(vuTree, vu), 0);
  await check('/events', 'ngayDienRa', (id) => ({
    tenSuKien: 'Lễ mừng thọ', loaiSuKien: 'Mừng thọ', maNhanVatChinh: id, maNguoiChuTri: id,
    ngayDienRa: '2011-02-06', diaDiem: '', ghiChu: '',
  }));

  const report = async (tree: string, token: string) =>
    (await call('GET', `/trees/${tree}/reports/achievements?fromYear=2020&toYear=2020`, token)).data
      .find((row: any) => row.maLoaiThanhTich === own.loaiThanhTich)?.soLuong;
  assert.equal(await report(leTree, le), 1);
  assert.equal(await report(vuTree, vu), undefined);
});

test('Hồ sơ mất: nguyên nhân, nơi an táng của cây khác bị từ chối', async () => {
  const heir = async (tree: string, token: string, elder: string) => {
    const reply = await call('POST', `/trees/${tree}/members`, token, person('Con trai trưởng', {
      ngayGioSinh: '1980-01-02T08:00', ngayPhatSinh: '1980-01-02', maThanhVienCu: elder, maLoaiQuanHe: 'LQH01',
    }));
    assert.equal(reply.status, 201, reply.message);
    return reply.data.maThanhVien ?? reply.data.member.maThanhVien;
  };
  const vuMember = (await ctx.prisma.thanhVien.findFirstOrThrow({ where: { maCayGiaPha: vuTree } })).maThanhVien;
  const details = {
    ngayGioMat: '2022-03-03T08:00', maNguyenNhan: own.nguyenNhanMat, maDiaDiem: own.diaDiemMaiTang, diaDiemCung: '',
  };
  const vuHeir = await heir(vuTree, vu, vuMember);
  for (const [change, field] of [[{ maNguyenNhan: 'NNM01' }, 'maDiaDiem'], [{ maDiaDiem: 'DD01' }, 'maNguyenNhan']] as const) {
    const refused = await call('POST', `/trees/${vuTree}/deaths`, vu, {
      ...details, ...change, maThanhVien: vuMember, maNguoiChuTri: vuHeir,
    });
    assert.equal(refused.status, 400, refused.message);
    assert.ok(refused.data.fieldErrors[field], refused.message);
  }
  const accepted = await call('POST', `/trees/${leTree}/deaths`, le, {
    ...details, maThanhVien: leMember, maNguoiChuTri: await heir(leTree, le, leMember),
  });
  assert.equal(accepted.status, 201, accepted.message);
});

test('Phúng viếng: mục riêng có định mức riêng, nhưng chia sang mục khác không vượt được định mức', async () => {
  const pay = (reasonId: string, amount: number) =>
    call('POST', `/trees/${leTree}/fund/disbursements`, le, { memberId: leMember, reasonId, date: '2022-03-04', amount });
  const foreign = await call('POST', `/trees/${vuTree}/fund/disbursements`, vu, {
    memberId: leMember, reasonId: own.loaiThuChi, date: '2022-03-04', amount: 1000,
  });
  assert.equal(foreign.status, 400);

  assert.equal((await pay(own.loaiThuChi, 3_000_001)).status, 400);
  assert.equal((await pay(own.loaiThuChi, 2_500_000)).status, 201);
  // Khoản chung còn định mức 2 triệu nhưng tổng đã chi cho người này là 2,5 triệu
  assert.equal((await pay('LTC05', 1_000)).status, 400);
  assert.equal((await pay(own.loaiThuChi, 500_001)).status, 400);
  assert.equal((await pay(own.loaiThuChi, 500_000)).status, 201);
  // Không né được cách tính bằng cách đổi tên khoản đã dùng
  const renamed = { tenLoaiThuChi: 'Khoản khác', phanLoai: 'Chi', dinhMucChi: null };
  assert.equal((await call('PUT', catalogUrl(leTree, 'loaiThuChi', own.loaiThuChi), le, renamed)).status, 409);
});

test('Mục đang dùng không xóa được; mục riêng hết dùng thì xóa được dù báo cáo cũ còn số liệu', async () => {
  for (const catalog of Object.keys(SAMPLES)) {
    const reply = await call('DELETE', catalogUrl(leTree, catalog, own[catalog]), le);
    assert.equal(reply.status, 409, catalog);
  }
  assert.ok((await ctx.prisma.baoCaoThanhTich.count({ where: { maLoaiThanhTich: own.loaiThanhTich } })) > 0);
  const [item] = (await call('GET', `/trees/${leTree}/achievements`, le)).data;
  assert.equal((await call('DELETE', `/trees/${leTree}/achievements/${item.maGhiNhan}`, le)).status, 200);
  assert.equal((await call('DELETE', catalogUrl(leTree, 'loaiThanhTich', own.loaiThanhTich), le)).status, 200);
});

test('Cây công khai: người lạ thấy tên quê quán riêng, không thấy khoản thu chi riêng', async () => {
  const publish = (congKhai: boolean) =>
    call('PUT', `/trees/${leTree}`, le, { tenCayGiaPha: 'Họ Lê', loaiCay: 'Họ Nội', congKhai });
  await publish(true);
  for (const url of ['/bootstrap', '/settings']) {
    const { data } = await call('GET', `${url}?tree=${leTree}`, vu);
    const database = data.database ?? data;
    assert.ok(database.queQuan.some((row: any) => row.maQueQuan === own.queQuan), url);
    assert.ok(!database.loaiThuChi.some((row: any) => row.maCayGiaPha === leTree), url);
  }
  await publish(false);
});

test('Sao lưu, khôi phục và xuất cây giữ mục riêng; xóa cây thì mục riêng mất theo, mục chung còn nguyên', async () => {
  const exported = (await call('GET', `/trees/${leTree}/export`, le)).data.danhMucRieng;
  assert.deepEqual(exported.queQuan.map((row: any) => row.maQueQuan), [own.queQuan]);
  assert.equal(exported.loaiThuChi.length, 2);

  const file = (await call('GET', '/backup/export', admin)).data;
  const restored = await call('POST', '/backup/restore', admin, file);
  assert.equal(restored.status, 200, restored.message);
  const saved = await ctx.prisma.queQuan.findUniqueOrThrow({ where: { maQueQuan: own.queQuan } });
  assert.equal(saved.maCayGiaPha, leTree);
  // Mục riêng trỏ tới cây không có trong file thì cả file bị từ chối, dữ liệu giữ nguyên
  const broken = structuredClone(file);
  broken.database.queQuan.push({ maQueQuan: 'QQ90', tenQueQuan: 'Lạc cây', maCayGiaPha: 'CGP99' });
  assert.equal((await call('POST', '/backup/restore', admin, broken)).status, 400);

  const [owner, tree] = await newOwner('chu_tam', 'Họ Tạm');
  const type = await call('POST', catalogUrl(tree, 'loaiThanhTich'), owner, SAMPLES.loaiThanhTich);
  await call('POST', catalogUrl(tree, 'queQuan'), owner, SAMPLES.queQuan);
  // Báo cáo cũ còn số liệu của loại thành tích riêng
  await ctx.prisma.baoCaoThanhTich.create({
    data: { maCayGiaPha: tree, nam: 2020, maLoaiThanhTich: type.data.maLoaiThanhTich, soLuong: 1 },
  });
  const shared = () => ctx.prisma.queQuan.count({ where: { maCayGiaPha: null } });
  const before = await shared();
  assert.equal((await call('DELETE', `/trees/${tree}`, owner)).status, 200);
  assert.equal(await ctx.prisma.queQuan.count({ where: { maCayGiaPha: tree } }), 0);
  assert.equal(await ctx.prisma.loaiThanhTich.count({ where: { maCayGiaPha: tree } }), 0);
  assert.equal(await shared(), before);
});
