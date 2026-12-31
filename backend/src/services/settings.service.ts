import { prisma } from '../db/prisma.js';
import { AppError, fieldError } from '../utils/errors.js';
import type { AuthContext } from '../middleware/auth.middleware.js';
import { foldName, isSameName, isTreeCatalog, ownerOf, sortByCode, TREE_CATALOGS } from '../utils/catalogs.js';
import { nextCode } from '../utils/codeGen.js';
import { isCondolenceReason, isRewardReason } from '../utils/fundReasons.js';
import { writeLock } from '../utils/lock.js';
import { formatVnd, MAX_QUOTA_AMOUNT } from '../utils/money.js';
import { CORE_CHILD_RELATION, CORE_SPOUSE_RELATION, relationKind } from '../utils/relations.js';
import { titleText } from '../utils/text.js';
import { canEditSharedRules, canViewFund, listViewableTrees } from './access.service.js';
import { listParams } from './params.service.js';

const catalogConfig = {
  loaiQuanHe: { model: 'loaiQuanHe', id: 'maLoaiQuanHe', name: 'tenLoaiQuanHe', prefix: 'LQH' },
  queQuan: { model: 'queQuan', id: 'maQueQuan', name: 'tenQueQuan', prefix: 'QQ' },
  ngheNghiep: { model: 'ngheNghiep', id: 'maNgheNghiep', name: 'tenNgheNghiep', prefix: 'NN' },
  loaiThanhTich: { model: 'loaiThanhTich', id: 'maLoaiThanhTich', name: 'tenLoaiThanhTich', prefix: 'LTT' },
  nguyenNhanMat: { model: 'nguyenNhanMat', id: 'maNguyenNhan', name: 'tenNguyenNhan', prefix: 'NNM' },
  diaDiemMaiTang: { model: 'diaDiemMaiTang', id: 'maDiaDiem', name: 'tenDiaDiem', prefix: 'DD' },
  mocTuoiMungTho: { model: 'mocTuoiMungTho', id: 'maMocTuoi', name: 'danhHieuMungTho', prefix: 'MT' },
  loaiThuChi: { model: 'loaiThuChi', id: 'maLoaiThuChi', name: 'tenLoaiThuChi', prefix: 'LTC' },
} as const;
const MAX_CATALOG_NAME = 100;
export type CatalogKey = keyof typeof catalogConfig;
type Delegate = {
  findMany(args?: Record<string, unknown>): Promise<Record<string, unknown>[]>;
  findUnique(args: Record<string, unknown>): Promise<Record<string, unknown> | null>;
  createMany(args: { data: Record<string, unknown>[] }): Promise<unknown>;
  create(args: Record<string, unknown>): Promise<Record<string, unknown>>;
  update(args: Record<string, unknown>): Promise<Record<string, unknown>>;
  delete(args: Record<string, unknown>): Promise<Record<string, unknown>>;
};

function getCatalog(catalog: string) {
  const config = catalogConfig[catalog as CatalogKey];
  if (!config) throw new AppError('Danh mục không hợp lệ.', 404, { code: 'CATALOG_NOT_FOUND' });
  const delegate = (prisma as unknown as Record<string, Delegate>)[config.model];
  return { config, delegate };
}

function validatedData(catalog: CatalogKey, payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new AppError('Dữ liệu danh mục không hợp lệ.');
  const input = payload as Record<string, unknown>;
  const config = catalogConfig[catalog];
  const name = titleText('Tên', MAX_CATALOG_NAME).safeParse(input[config.name] ?? '');
  if (!name.success) throw fieldError(config.name, name.error.issues[0].message);
  const data: Record<string, unknown> = { [config.name]: name.data };
  if (catalog === 'loaiThanhTich') {
    const amount = input.dinhMucKhenThuong;
    if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 0 || amount > MAX_QUOTA_AMOUNT) {
      throw fieldError(
        'dinhMucKhenThuong',
        `Định mức thưởng phải là số nguyên từ 0 đến ${formatVnd(MAX_QUOTA_AMOUNT)}.`
      );
    }
    data.dinhMucKhenThuong = amount;
  }
  if (catalog === 'mocTuoiMungTho') {
    const age = input.tuoiMungTho;
    if (typeof age !== 'number' || !Number.isSafeInteger(age) || age < 1 || age > 150) {
      throw fieldError('tuoiMungTho', 'Mốc tuổi mừng thọ phải là số nguyên từ 1 đến 150.');
    }
    data.tuoiMungTho = age;
  }
  if (catalog === 'loaiThuChi') {
    if (input.phanLoai !== 'Thu' && input.phanLoai !== 'Chi') throw fieldError('phanLoai', 'Vui lòng chọn Thu hoặc Chi.');
    data.phanLoai = input.phanLoai;
    const quota = input.dinhMucChi;
    if (quota !== undefined) {
      const valid = typeof quota === 'number' && Number.isSafeInteger(quota) && quota >= 0 && quota <= MAX_QUOTA_AMOUNT;
      if (quota !== null && !valid) {
        throw fieldError(
          'dinhMucChi',
          `Định mức chi phải để trống hoặc là số nguyên từ 0 đến ${formatVnd(MAX_QUOTA_AMOUNT)}.`
        );
      }
      data.dinhMucChi = quota;
    }
  }
  return data;
}

/** Danh mục của các cây được xem, khoản thu chi chỉ trả cho người được xem quỹ; quản trị viên có thêm bộ mẫu. */
export async function listSettings(auth: AuthContext, openTreeId?: string) {
  const access = await listViewableTrees(auth, openTreeId);
  const seesTemplates = canEditSharedRules(auth);
  const entries = await Promise.all(Object.entries(catalogConfig).map(async ([key, config]) => {
    const rows = await (prisma as unknown as Record<string, Delegate>)[config.model].findMany();
    return [key, sortByCode(rows, config.id).filter((row) => {
      if (!isTreeCatalog(key)) return true;
      const owner = ownerOf(row);
      if (owner === null) return seesTemplates;
      return access.has(owner) && (key !== 'loaiThuChi' || canViewFund(access.get(owner)));
    })] as const;
  }));
  return { ...Object.fromEntries(entries), thamSo: await listParams() };
}

/** Mục của cây khác và dòng mẫu coi như không tồn tại. */
function assertScope(row: Record<string, unknown> | null | undefined, treeId: string | null) {
  if (!row || ownerOf(row) !== treeId) throw new AppError('Không tìm thấy mục danh mục.', 404);
}

function assertTreeCatalog(catalog: string, treeId: string | null) {
  if (treeId === null || isTreeCatalog(catalog)) return;
  throw new AppError('Danh mục này dùng chung cho mọi cây, do quản trị viên quản lý.', 403, {
    code: 'CATALOG_SHARED_ONLY',
  });
}

/** Đời, xưng hô và báo cáo đều phụ thuộc loại quan hệ là Con hay Vợ/Chồng, nên bản chất đó phải rõ và không đổi. */
function assertRelationName(id: string, name: string, current?: string) {
  const next = relationKind({ maLoaiQuanHe: id, tenLoaiQuanHe: name });
  if (!next) {
    throw fieldError(
      'tenLoaiQuanHe',
      'Tên loại quan hệ phải cho biết là quan hệ Con hoặc quan hệ Vợ/Chồng (ví dụ "Con nuôi", "Vợ kế").',
      'INVALID_RELATION_NAME'
    );
  }
  if (current !== undefined) {
    const previous = relationKind({ maLoaiQuanHe: id, tenLoaiQuanHe: current });
    if (previous && previous !== next) {
      throw fieldError(
        'tenLoaiQuanHe',
        'Không thể đổi loại quan hệ giữa Con và Vợ/Chồng.',
        'RELATION_KIND_LOCKED',
        409
      );
    }
  }
}

/** Cách tính định mức của khen thưởng và phúng viếng nhận biết theo tên, nên đổi tên không được làm mất cách tính. */
function assertFundReasonName(name: string, current: string) {
  for (const [matches, phrase] of [
    [isRewardReason, 'khen thưởng'],
    [isCondolenceReason, 'phúng viếng'],
  ] as const) {
    const before = matches({ maLoaiThuChi: '', tenLoaiThuChi: current });
    if (before && !matches({ maLoaiThuChi: '', tenLoaiThuChi: name })) {
      throw fieldError(
        'tenLoaiThuChi',
        `Khoản chi này có cách tính định mức riêng nên tên phải giữ cụm từ "${phrase}".`,
        'FUND_REASON_LOCKED',
        409
      );
    }
  }
}

/** Khoản thu không có định mức; khen thưởng theo định mức của từng loại thành tích. */
function assertExpenseQuota(name: string, phanLoai: unknown, quota: unknown) {
  if (quota === null || quota === undefined) return;
  if (phanLoai === 'Thu') throw fieldError('dinhMucChi', 'Khoản thu không có định mức chi.');
  if (isRewardReason({ maLoaiThuChi: '', tenLoaiThuChi: name })) {
    throw fieldError(
      'dinhMucChi',
      'Định mức khen thưởng đặt theo từng loại thành tích, không đặt ở khoản chi này.'
    );
  }
}

/** `treeId` là cây sở hữu mục, null là bộ mẫu (hoặc loại quan hệ dùng chung). */
export function saveCatalogItem(
  treeId: string | null,
  catalog: string,
  payload: unknown,
  id?: string
) {
  return writeLock(() => writeCatalogItem(treeId, catalog, payload, id));
}

async function writeCatalogItem(
  treeId: string | null,
  catalog: string,
  payload: unknown,
  id?: string
) {
  const { config, delegate } = getCatalog(catalog);
  assertTreeCatalog(catalog, treeId);
  const data = validatedData(catalog as CatalogKey, payload);
  const name = String(data[config.name]);
  const all = await delegate.findMany();
  const existing = id ? all.find((row) => row[config.id] === id) : undefined;
  if (id) assertScope(existing, treeId);

  const others = all.filter((row) => row !== existing && ownerOf(row) === treeId);
  const renamed = !existing || foldName(existing[config.name]) !== foldName(name);
  const sameName = others.find((row) => isSameName(row[config.name], name));
  if (renamed && sameName) {
    const taken = String(sameName[config.name]);
    const message =
      foldName(taken) === foldName(name)
        ? `"${name}" đã có trong danh mục.`
        : `"${name}" trùng với "${taken}" đã có trong danh mục.`;
    throw fieldError(config.name, message, 'CATALOG_DUPLICATE', 409);
  }
  const sameAge =
    catalog === 'mocTuoiMungTho' && existing?.tuoiMungTho !== data.tuoiMungTho
      ? others.find((row) => row.tuoiMungTho === data.tuoiMungTho)
      : undefined;
  if (sameAge) {
    throw fieldError(
      'tuoiMungTho',
      `Mốc ${data.tuoiMungTho} tuổi đã có trong danh mục.`,
      'CATALOG_DUPLICATE',
      409
    );
  }

  const code = id ?? nextCode(config.prefix, all.map((row) => String(row[config.id])));
  if (catalog === 'loaiQuanHe') {
    assertRelationName(code, name, existing ? String(existing[config.name]) : undefined);
  }
  if (catalog === 'loaiThuChi' && existing) {
    assertFundReasonName(name, String(existing[config.name]));
  }
  if (catalog === 'loaiThuChi') {
    const quota = data.dinhMucChi === undefined ? existing?.dinhMucChi : data.dinhMucChi;
    assertExpenseQuota(name, data.phanLoai, quota);
  }
  if (catalog === 'loaiThuChi' && existing && existing.phanLoai !== data.phanLoai) {
    const [receipts, disbursements] = await Promise.all([
      prisma.phieuThuQuy.count({ where: { maLoaiThuChi: code } }),
      prisma.phieuChiQuy.count({ where: { maLoaiThuChi: code } }),
    ]);
    if (receipts + disbursements > 0) {
      throw fieldError(
        'phanLoai',
        'Loại thu chi đã có phiếu, không thể đổi giữa Thu và Chi.',
        'CATALOG_IN_USE',
        409
      );
    }
  }

  if (existing) return delegate.update({ where: { [config.id]: code }, data });
  return delegate.create({
    data: { [config.id]: code, ...data, ...(treeId !== null && { maCayGiaPha: treeId }) },
  });
}

/** Thêm vào bộ mẫu và vào mọi cây đang có; cây đã có mục trùng tên hoặc trùng mốc tuổi thì giữ nguyên. */
export function addTemplateToAllTrees(catalog: string, payload: unknown) {
  return writeLock(async () => {
    if (!isTreeCatalog(catalog)) {
      throw new AppError('Danh mục này không có bộ riêng cho từng cây.', 400);
    }
    const template = await writeCatalogItem(null, catalog, payload);
    const { config, delegate } = getCatalog(catalog);
    const [all, trees] = await Promise.all([
      delegate.findMany(),
      prisma.cayGiaPha.findMany({ select: { maCayGiaPha: true }, orderBy: { maCayGiaPha: 'asc' } }),
    ]);
    const owners = new Set(
      all
        .filter(
          (row) =>
            isSameName(row[config.name], template[config.name]) ||
            (catalog === 'mocTuoiMungTho' && row.tuoiMungTho === template.tuoiMungTho)
        )
        .map(ownerOf)
    );
    const missing = trees.filter((tree) => !owners.has(tree.maCayGiaPha));
    const codes = all.map((row) => String(row[config.id]));
    const copies = missing.map(({ maCayGiaPha }) => {
      const code = nextCode(config.prefix, codes);
      codes.push(code);
      return { ...template, [config.id]: code, maCayGiaPha };
    });
    if (copies.length > 0) await delegate.createMany({ data: copies });
    return { template, added: missing.length, skipped: trees.length - missing.length };
  });
}

export function deleteCatalogItem(treeId: string | null, catalog: string, id: string) {
  return writeLock(() => removeCatalogItem(treeId, catalog, id));
}

async function removeCatalogItem(treeId: string | null, catalog: string, id: string) {
  const { config, delegate } = getCatalog(catalog);
  assertTreeCatalog(catalog, treeId);
  assertScope(await delegate.findUnique({ where: { [config.id]: id } }), treeId);
  if (catalog === 'loaiQuanHe' && (id === CORE_CHILD_RELATION || id === CORE_SPOUSE_RELATION)) {
    throw new AppError('Đây là loại quan hệ gốc của hệ thống, không thể xóa.', 409, {
      code: 'CATALOG_CORE_ITEM',
    });
  }
  try {
    if (catalog === 'loaiThanhTich') {
      // Số liệu báo cáo chỉ là bản tính sẵn, không phải hồ sơ đang dùng loại thành tích này
      const [, removed] = await prisma.$transaction([
        prisma.baoCaoThanhTich.deleteMany({ where: { maLoaiThanhTich: id } }),
        prisma.loaiThanhTich.delete({ where: { maLoaiThanhTich: id } }),
      ]);
      return removed;
    }
    return await delegate.delete({ where: { [config.id]: id } });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2003') {
      throw new AppError('Không thể xóa mục này vì đang được dùng trong hồ sơ hoặc phiếu.', 409, { code: 'CATALOG_IN_USE' });
    }
    throw error;
  }
}

/** Danh mục của một cây, để xuất kèm khi tải dữ liệu của cây. */
export async function listTreeCatalogs(treeId: string) {
  const db = prisma as unknown as Record<string, Delegate>;
  const entries = await Promise.all(
    TREE_CATALOGS.map(async (key) => [key, await db[key].findMany({ where: { maCayGiaPha: treeId } })] as const)
  );
  return Object.fromEntries(entries);
}
