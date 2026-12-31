import { nextCode } from './codeGen.js';

type Row = Record<string, unknown>;

interface TreeCatalog {
  id: string;
  prefix: string;
  /** Hai mục cùng giá trị ở cột này là một: tên, riêng mốc mừng thọ là tuổi. */
  key: string;
  /** Bảng và cột trỏ tới danh mục này. */
  usedBy: readonly (readonly [table: string, column: string])[];
}

/**
 * Danh mục mỗi cây có một bộ riêng. Dòng để trống maCayGiaPha là mẫu của quản trị viên, chỉ để chép ra
 * khi tạo cây. LOAIQUANHE không nằm ở đây vì đời và xưng hô tính theo đó nên mọi cây dùng chung.
 */
const TREE_CATALOG_CONFIG = {
  queQuan: { id: 'maQueQuan', prefix: 'QQ', key: 'tenQueQuan', usedBy: [['thanhVien', 'maQueQuan']] },
  ngheNghiep: { id: 'maNgheNghiep', prefix: 'NN', key: 'tenNgheNghiep', usedBy: [['thanhVien', 'maNgheNghiep']] },
  loaiThanhTich: {
    id: 'maLoaiThanhTich',
    prefix: 'LTT',
    key: 'tenLoaiThanhTich',
    usedBy: [['ghiNhanThanhTich', 'maLoaiThanhTich'], ['baoCaoThanhTich', 'maLoaiThanhTich']],
  },
  nguyenNhanMat: { id: 'maNguyenNhan', prefix: 'NNM', key: 'tenNguyenNhan', usedBy: [['ketThuc', 'maNguyenNhan']] },
  diaDiemMaiTang: { id: 'maDiaDiem', prefix: 'DD', key: 'tenDiaDiem', usedBy: [['ketThuc', 'maDiaDiem']] },
  mocTuoiMungTho: { id: 'maMocTuoi', prefix: 'MT', key: 'tuoiMungTho', usedBy: [['suKien', 'maMocTuoi']] },
  loaiThuChi: {
    id: 'maLoaiThuChi',
    prefix: 'LTC',
    key: 'tenLoaiThuChi',
    usedBy: [['phieuThuQuy', 'maLoaiThuChi'], ['phieuChiQuy', 'maLoaiThuChi']],
  },
} as const satisfies Record<string, TreeCatalog>;

export type TreeCatalogKey = keyof typeof TREE_CATALOG_CONFIG;
export const TREE_CATALOGS = Object.keys(TREE_CATALOG_CONFIG) as TreeCatalogKey[];
export const isTreeCatalog = (key: string): key is TreeCatalogKey => key in TREE_CATALOG_CONFIG;

/** Danh mục dùng được trong một cây: chỉ mục của chính cây đó. */
export const usableIn = (treeId: string) => ({ maCayGiaPha: treeId });

/** Mục của các cây này; dòng mẫu chỉ quản trị viên cần thấy. */
export const visibleIn = (treeIds: Iterable<string>, withTemplates = false) => {
  const own = { maCayGiaPha: { in: [...treeIds] } };
  return withTemplates ? { OR: [own, { maCayGiaPha: null }] } : own;
};

/** Cây sở hữu mục này; null là dòng mẫu. */
export const ownerOf = (row: Row) => (row.maCayGiaPha as string | null | undefined) ?? null;

export const foldName = (value: unknown) =>
  String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');

const dropAccents = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

/**
 * Hai tên là một khi giống hệt, hoặc khi một bên gõ không dấu ("Bac si" và "Bác sĩ").
 * Hai tên đều có dấu mà khác dấu ("Hòa An" và "Hóa An") là hai tên khác nhau.
 */
export function isSameName(a: unknown, b: unknown) {
  const [first, second] = [foldName(a), foldName(b)];
  if (first === second) return true;
  const [plainFirst, plainSecond] = [dropAccents(first), dropAccents(second)];
  return plainFirst === plainSecond && (first === plainFirst || second === plainSecond);
}

/** Xếp theo số trong mã, để LTT99 đứng trước LTT100. */
export const sortByCode = <T extends object>(rows: T[], id: keyof T): T[] =>
  [...rows].sort((a, b) => String(a[id]).localeCompare(String(b[id]), 'en', { numeric: true }));

/**
 * Chép dòng mẫu cho một cây. Mẫu nào cây đã có thì không chép và trỏ về mục của cây.
 * `rows` là toàn bộ danh mục, để cấp mã không trùng.
 */
function copyTemplates(catalog: TreeCatalogKey, rows: Row[], treeId: string) {
  const { id, prefix, key } = TREE_CATALOG_CONFIG[catalog];
  const ownIds = new Map(
    rows.filter((row) => ownerOf(row) === treeId).map((row) => [foldName(row[key]), String(row[id])])
  );
  const codes = rows.map((row) => String(row[id]));
  const copies: Row[] = [];
  /** Mã mẫu → mã của cây */
  const idMap = new Map<string, string>();
  for (const template of sortByCode(rows.filter((row) => ownerOf(row) === null), id)) {
    let own = ownIds.get(foldName(template[key]));
    if (!own) {
      own = nextCode(prefix, codes);
      codes.push(own);
      copies.push({ ...template, [id]: own, maCayGiaPha: treeId });
    }
    idMap.set(String(template[id]), own);
  }
  return { copies, idMap };
}

type CatalogTable = {
  findMany(): Promise<Row[]>;
  createMany(args: { data: Row[] }): Promise<unknown>;
};

/** Chép cả bộ mẫu vào một cây; trả về mã của cây ứng với từng mã mẫu. Gọi trong giao dịch tạo cây. */
export async function giveTemplatesToTree(db: unknown, treeId: string) {
  const ownIds = {} as Record<TreeCatalogKey, Map<string, string>>;
  for (const catalog of TREE_CATALOGS) {
    const table = (db as Record<string, CatalogTable>)[catalog];
    const { copies, idMap } = copyTemplates(catalog, await table.findMany(), treeId);
    if (copies.length > 0) await table.createMany({ data: copies });
    ownIds[catalog] = idMap;
  }
  return ownIds;
}

/**
 * Dữ liệu lưu khi các cây còn dùng chung mục: cho mỗi cây một bộ riêng rồi đổi mã trong hồ sơ và phiếu,
 * theo đúng quy tắc của migration own_tree_catalogs.
 */
export function splitSharedCatalogs(snapshot: Record<string, Row[]>): Record<string, Row[]> {
  const result = { ...snapshot };
  const treeOfMember = new Map(snapshot.thanhVien.map((row) => [row.maThanhVien, row.maCayGiaPha]));
  const treeOf = (row: Row) => String(row.maCayGiaPha ?? treeOfMember.get(row.maThanhVien));
  for (const catalog of TREE_CATALOGS) {
    const idMaps = new Map<string, Map<string, string>>();
    for (const tree of snapshot.cayGiaPha) {
      const treeId = String(tree.maCayGiaPha);
      const { copies, idMap } = copyTemplates(catalog, result[catalog], treeId);
      result[catalog] = [...result[catalog], ...copies];
      idMaps.set(treeId, idMap);
    }
    for (const [table, column] of TREE_CATALOG_CONFIG[catalog].usedBy) {
      result[table] = result[table].map((row) => {
        const own = idMaps.get(treeOf(row))?.get(String(row[column]));
        return own ? { ...row, [column]: own } : row;
      });
    }
  }
  // Loại mẫu và loại riêng cùng tên nay là một nên số liệu báo cáo đã lưu của chúng cộng lại
  const totals = new Map<string, Row>();
  for (const row of result.baoCaoThanhTich) {
    const key = JSON.stringify([row.maCayGiaPha, row.nam, row.maLoaiThanhTich]);
    const soLuong = Number(totals.get(key)?.soLuong ?? 0) + Number(row.soLuong);
    totals.set(key, { ...row, soLuong });
  }
  return { ...result, baoCaoThanhTich: [...totals.values()] };
}
