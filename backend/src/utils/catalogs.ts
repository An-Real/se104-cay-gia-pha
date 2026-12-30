/** Các danh mục mà mỗi cây có thêm mục riêng. LOAIQUANHE chỉ có mục chung vì đời và xưng hô tính theo đó. */
export const TREE_CATALOGS = [
  'queQuan',
  'ngheNghiep',
  'loaiThanhTich',
  'nguyenNhanMat',
  'diaDiemMaiTang',
  'mocTuoiMungTho',
  'loaiThuChi',
] as const;

/** Danh mục dùng được trong một cây: mục chung và mục riêng của chính cây đó. */
export const usableIn = (treeId: string) => ({
  OR: [{ maCayGiaPha: null }, { maCayGiaPha: treeId }],
});

/** Mục chung và mục riêng của các cây này. */
export const visibleIn = (treeIds: Iterable<string>) => ({
  OR: [{ maCayGiaPha: null }, { maCayGiaPha: { in: [...treeIds] } }],
});

/** Hai mốc trùng tuổi (quản trị thêm mốc chung sau khi cây đã có mốc riêng) thì mốc riêng đứng trước. */
export const MILESTONE_ORDER = [
  { tuoiMungTho: 'asc' as const },
  { maCayGiaPha: { sort: 'desc' as const, nulls: 'last' as const } },
];
