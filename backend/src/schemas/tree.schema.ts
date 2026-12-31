import { z } from 'zod';
import { MAX_NAME_LENGTH, titleText } from '../utils/text.js';

export const treeBodySchema = z.object({
  tenCayGiaPha: titleText('Tên cây gia phả', MAX_NAME_LENGTH),
  moTaLoiBat: z.string().trim().max(2000, 'Lời bạt tối đa 2000 ký tự.').default(''),
  /** Không gửi lên thì giữ nguyên; cây mới mặc định riêng tư. */
  congKhai: z.boolean().optional(),
});

export type TreeBody = z.infer<typeof treeBodySchema>;
