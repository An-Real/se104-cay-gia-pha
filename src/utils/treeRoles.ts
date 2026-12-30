import type { CayGiaPha, QuyenChiaSe } from '../types/models';

/** Tên các vai trong một cây. Khác với nhóm quyền của hệ thống (Quản trị viên, Thành viên hệ thống, Khách). */
export const ROLE_NAMES: Record<QuyenChiaSe, string> = {
  Xem: 'Khách',
  Sửa: 'Thành viên',
  'Thủ quỹ': 'Thủ quỹ',
};

/** Các vai để chọn khi mời, kèm việc được làm vì tên vai trùng với tên nhóm quyền. */
export const ROLE_OPTIONS: Array<[QuyenChiaSe, string]> = [
  ['Xem', `${ROLE_NAMES.Xem} (chỉ xem)`],
  ['Sửa', `${ROLE_NAMES.Sửa} (sửa hồ sơ)`],
  ['Thủ quỹ', `${ROLE_NAMES['Thủ quỹ']} (sửa hồ sơ, lập phiếu)`],
];

/** Vai của người đang đăng nhập trên một cây được mời vào. */
export const myRoleName = (tree: Pick<CayGiaPha, 'quyen'>) =>
  tree.quyen === 'Thủ quỹ'
    ? ROLE_NAMES['Thủ quỹ']
    : ROLE_NAMES[tree.quyen === 'Được biên tập' ? 'Sửa' : 'Xem'];
