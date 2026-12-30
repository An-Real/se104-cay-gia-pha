import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_DIR = path.resolve(__dirname, '../..');

/**
 * CSDL mẫu dựng từ migration và seed, dùng lại giữa các tệp test cho đến khi một trong hai thay đổi.
 * Nhờ vậy test không phụ thuộc vào dữ liệu đang có trong dev.db.
 */
function getSeededTemplate(): string {
  const migrationsDir = path.join(BACKEND_DIR, 'prisma/migrations');
  const sources = [
    ...fs.readdirSync(migrationsDir).sort().map((name) => path.join(migrationsDir, name, 'migration.sql')),
    path.join(BACKEND_DIR, 'prisma/seed.ts'),
    path.join(__dirname, 'testAccounts.ts'),
  ].filter((file) => fs.existsSync(file));
  const hash = createHash('sha256');
  for (const file of sources) hash.update(fs.readFileSync(file));
  const template = path.join(os.tmpdir(), `qlcgp-template-${hash.digest('hex').slice(0, 16)}.db`);
  if (fs.existsSync(template)) return template;

  const building = `${template}.${process.pid}`;
  const env = { ...process.env, DATABASE_URL: `file:${building.replace(/\\/g, '/')}` };
  const run = (...args: string[]) => execFileSync(process.execPath, args, { cwd: BACKEND_DIR, env });
  run('node_modules/prisma/build/index.js', 'migrate', 'deploy');
  run('--import', 'tsx', 'prisma/seed.ts');
  run('--import', 'tsx', 'tests/helpers/testAccounts.ts');
  fs.renameSync(building, template);
  return template;
}

export interface TestServerContext {
  baseUrl: string;
  dbPath: string;
  prisma: typeof import('../../src/db/prisma.js')['prisma'];
  close: () => Promise<void>;
}

export async function createIsolatedTestServer(suiteName: string): Promise<TestServerContext> {
  const uniqueName = `qlcgp-${suiteName}-${process.pid}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.db`;
  const tempDbPath = path.join(os.tmpdir(), uniqueName);
  fs.copyFileSync(getSeededTemplate(), tempDbPath);

  process.env.DATABASE_URL = `file:${tempDbPath}`;

  const { createApp } = await import('../../src/app.js');
  const { prisma } = await import('../../src/db/prisma.js');

  const app = createApp();
  let server!: ReturnType<ReturnType<typeof createApp>['listen']>;
  const baseUrl = await new Promise<string>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as AddressInfo;
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });

  const close = async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
    for (const suffix of ['', '-journal', '-shm', '-wal']) {
      try {
        fs.unlinkSync(`${tempDbPath}${suffix}`);
      } catch {
        // ignore if already removed
      }
    }
  };

  return { baseUrl, dbPath: tempDbPath, prisma, close };
}

export async function loginForToken(
  baseUrl: string,
  tenDangNhap: string,
  matKhau: string
): Promise<{ token: string; body: any; status: number }> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenDangNhap, matKhau }),
  });
  const body = (await res.json()) as any;
  return {
    token: body?.data?.token ?? '',
    body,
    status: res.status,
  };
}

const TEMPLATE_COUNTS: Record<string, number> = { QQ: 4, NN: 15, LTT: 10, NNM: 12, DD: 3, MT: 4, LTC: 7 };

/** Mã trong CGP01 (cây thứ 1) hoặc CGP02 (cây thứ 2) ứng với một mã mẫu: seed chép lần lượt từng cây sau bộ mẫu. */
export function own(templateId: string, treeNumber = 1): string {
  const [, prefix, digits] = /^([A-Z]+)(\d+)$/.exec(templateId)!;
  return `${prefix}${String(Number(digits) + treeNumber * TEMPLATE_COUNTS[prefix]).padStart(2, '0')}`;
}

/** Mã trong một cây tạo lúc chạy test ứng với từng mã mẫu, khi cây chưa sửa danh mục. */
export async function copiedCodes(prisma: TestServerContext['prisma'], treeId: string) {
  const { giveTemplatesToTree, TREE_CATALOGS } = await import('../../src/utils/catalogs.js');
  const copied = await giveTemplatesToTree(prisma, treeId);
  return Object.fromEntries(TREE_CATALOGS.flatMap((catalog) => [...copied[catalog]])) as Record<string, string>;
}

/** Số hồ sơ, phiếu trỏ vào dòng mẫu hoặc danh mục của cây khác; luôn phải bằng 0. */
export async function foreignCatalogRefs(prisma: TestServerContext['prisma']): Promise<number> {
  const member = 'JOIN THANHVIEN t ON t.maThanhVien = r.maThanhVien';
  const checks = [
    ['THANHVIEN', 'QUEQUAN', 'maQueQuan', ''], ['THANHVIEN', 'NGHENGHIEP', 'maNgheNghiep', ''],
    ['GHINHANTHANHTICH', 'LOAITHANHTICH', 'maLoaiThanhTich', member],
    ['BAOCAOTHANHTICH', 'LOAITHANHTICH', 'maLoaiThanhTich', ''],
    ['KETTHUC', 'NGUYENNHANMAT', 'maNguyenNhan', member], ['KETTHUC', 'DIADIEMMAITANG', 'maDiaDiem', member],
    ['SUKIEN', 'MOCTUOIMUNGTHO', 'maMocTuoi', ''],
    ['PHIEUTHUQUY', 'LOAITHUCHI', 'maLoaiThuChi', ''], ['PHIEUCHIQUY', 'LOAITHUCHI', 'maLoaiThuChi', ''],
  ];
  let total = 0;
  for (const [table, catalog, column, join] of checks) {
    const [{ n }] = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT COUNT(*) AS n FROM ${table} r ${join} JOIN ${catalog} c ON c.${column} = r.${column}
       WHERE c.maCayGiaPha IS NOT ${join ? 't' : 'r'}.maCayGiaPha`
    );
    total += Number(n);
  }
  return total;
}
