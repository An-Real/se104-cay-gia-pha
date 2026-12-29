/** Cột tiền trong CSDL là BIGINT (Prisma trả về bigint); API luôn trả số nguyên JSON. */
export const MAX_VOUCHER_AMOUNT = 999_999_999_999;
/** Định mức và tham số vẫn là cột INTEGER 32-bit. */
export const MAX_QUOTA_AMOUNT = 2_000_000_000;

export function toMoney(value: bigint | number | null | undefined): number {
  return Number(value ?? 0);
}

/** Kèm tên người lập phiếu khi đọc phiếu thu, phiếu chi. */
export const WITH_RECORDER = {
  thuQuy: { select: { hoTen: true } },
  taiKhoanLap: { select: { tenDangNhap: true, hoTenHienThi: true } },
} as const;

type WithRecorder = {
  thuQuy?: { hoTen: string } | null;
  taiKhoanLap?: { tenDangNhap: string; hoTenHienThi: string | null } | null;
};

/** Tên thủ quỹ để hiện trên phiếu: tên trong cây nếu có gắn, không thì tên tài khoản. */
function withRecorderName<T extends WithRecorder>({ thuQuy, taiKhoanLap, ...row }: T) {
  return {
    ...row,
    tenThuQuy: thuQuy?.hoTen ?? taiKhoanLap?.hoTenHienThi ?? taiKhoanLap?.tenDangNhap ?? '',
  };
}

export function receiptToJson<T extends { soTienThu: bigint } & WithRecorder>(row: T) {
  return { ...withRecorderName(row), soTienThu: toMoney(row.soTienThu) };
}

export function disbursementToJson<T extends { soTienChi: bigint } & WithRecorder>(row: T) {
  return { ...withRecorderName(row), soTienChi: toMoney(row.soTienChi) };
}

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')} đ`;
}
