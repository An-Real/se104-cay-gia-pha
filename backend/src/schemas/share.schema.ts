import { z } from 'zod';

const QUYEN = ['Thành viên cây', 'Thủ quỹ cây', 'Quản trị viên cây'] as const;
const quyen = z.enum(QUYEN, { errorMap: () => ({ message: 'Hãy chọn vai Thành viên cây, Thủ quỹ cây hoặc Quản trị viên cây.' }) });

/** Bỏ trống nghĩa là người này không thuộc dòng họ. */
const memberId = z
  .string()
  .trim()
  .nullable()
  .transform((value) => value || null);

export const shareInputSchema = z.object({
  tenDangNhap: z
    .string({ required_error: 'Vui lòng nhập tên đăng nhập.' })
    .trim()
    .min(1, 'Vui lòng nhập tên đăng nhập.')
    .max(50, 'Tên đăng nhập tối đa 50 ký tự.'),
  quyen,
  maThanhVien: memberId.optional(),
});

export const shareUpdateSchema = z.object({
  quyen: quyen.optional(),
  maThanhVien: memberId.optional(),
});

export const myMemberSchema = z.object({ maThanhVien: memberId });

export const publicSearchSchema = z.object({
  q: z.string().trim().max(100, 'Từ khóa tối đa 100 ký tự.').default(''),
});

export type ShareRole = (typeof QUYEN)[number];
export type ShareInput = z.infer<typeof shareInputSchema>;
export type ShareUpdate = z.infer<typeof shareUpdateSchema>;
