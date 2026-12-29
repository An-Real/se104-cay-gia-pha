import type { GenealogyDatabase } from '../types/models';

/** Khớp với TREE_CATALOGS ở backend/src/utils/catalogs.ts */
export const TREE_CATALOGS = [
  'queQuan',
  'ngheNghiep',
  'loaiThanhTich',
  'nguyenNhanMat',
  'diaDiemMaiTang',
  'mocTuoiMungTho',
  'loaiThuChi',
] as const;

export type TreeCatalogs = Pick<GenealogyDatabase, (typeof TREE_CATALOGS)[number]>;

/** Danh mục để chọn khi nhập liệu trong một cây: mục chung và mục riêng của cây đó. */
export function catalogsOf(db: GenealogyDatabase, treeId: string): TreeCatalogs {
  const usable = <T extends { maCayGiaPha: string | null }>(rows: T[]) =>
    rows.filter((row) => row.maCayGiaPha === null || row.maCayGiaPha === treeId);
  return {
    queQuan: usable(db.queQuan),
    ngheNghiep: usable(db.ngheNghiep),
    loaiThanhTich: usable(db.loaiThanhTich),
    nguyenNhanMat: usable(db.nguyenNhanMat),
    diaDiemMaiTang: usable(db.diaDiemMaiTang),
    mocTuoiMungTho: usable(db.mocTuoiMungTho),
    loaiThuChi: usable(db.loaiThuChi),
  };
}
