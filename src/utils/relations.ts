import type { LoaiQuanHe } from '../types/models';

// Khớp với backend/src/utils/relations.ts
function words(name: string): string[] {
  return name
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
}

/** Con ruột và Thủy tổ (không có quan hệ): ngày phát sinh luôn là ngày sinh. Con nuôi thì nhập tay. */
export function eventFollowsBirth(relationCode: string | null): boolean {
  return relationCode === null || relationCode === 'LQH01';
}

export function isChildRelation(rel: LoaiQuanHe): boolean {
  return rel.maLoaiQuanHe === 'LQH01' || words(rel.tenLoaiQuanHe).includes('con');
}

export function isSpouseRelation(rel: LoaiQuanHe): boolean {
  if (rel.maLoaiQuanHe === 'LQH02') return true;
  const parts = words(rel.tenLoaiQuanHe);
  return ['vợ', 'chồng', 'vo', 'chong'].some((word) => parts.includes(word));
}
