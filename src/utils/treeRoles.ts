import type { QuyenChiaSe } from '../types/models';

/** Tên các vai trong một cây. Khác với nhóm quyền của hệ thống (Quản trị viên, Thành viên hệ thống, Khách). */
const ROLE_NAMES: Record<QuyenChiaSe, string> = { Xem: 'Khách', Sửa: 'Thành viên' };
const OWNER_NAME = 'Chủ cây';
export const TREASURER_NAME = 'Thủ quỹ';

/** Các vai để chọn khi mời, kèm việc được làm vì tên vai trùng với tên nhóm quyền. */
export const ROLE_OPTIONS: Array<[QuyenChiaSe, string]> = [
  ['Xem', `${ROLE_NAMES.Xem} (chỉ xem)`],
  ['Sửa', `${ROLE_NAMES.Sửa} (xem và sửa)`],
];

export const roleName = (quyen: QuyenChiaSe, laThuQuy: boolean) =>
  laThuQuy ? `${ROLE_NAMES[quyen]}, ${TREASURER_NAME}` : ROLE_NAMES[quyen];

/** Vai của người đang đăng nhập trên một cây của mình hoặc được mời vào. */
export const myRoleName = (tree: {
  laChuSoHuu?: boolean;
  thuocQuanLy?: boolean;
  laThuQuy?: boolean;
}) =>
  tree.laChuSoHuu
    ? OWNER_NAME
    : roleName(tree.thuocQuanLy ? 'Sửa' : 'Xem', Boolean(tree.laThuQuy));
