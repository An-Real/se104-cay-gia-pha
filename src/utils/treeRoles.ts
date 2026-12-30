import type { QuyenChiaSe } from '../types/models';

/** Vai mặc định khi mời: ít quyền nhất. */
export const DEFAULT_ROLE: QuyenChiaSe = 'Thành viên cây';

/** Các vai trong một cây, kèm việc được làm. Khác với nhóm quyền của hệ thống (Quản trị viên, Thành viên hệ thống, Khách). */
export const ROLE_OPTIONS: Array<[QuyenChiaSe, string]> = [
  [DEFAULT_ROLE, 'Thành viên cây (chỉ xem)'],
  ['Thủ quỹ cây', 'Thủ quỹ cây (xem, ghi thu chi)'],
  ['Quản trị viên cây', 'Quản trị viên cây (sửa, phân quyền)'],
];
