import { Router, type Request } from 'express';
import {
  requireAuth,
  requireSharedRules,
  requireTreeAccess,
  requireWritePermission,
} from '../middleware/auth.middleware.js';
import { treeScope } from '../middleware/treeScope.js';
import { listViewableTrees } from '../services/access.service.js';
import { listAchievementTypes } from '../services/achievement.service.js';
import { listDeathCatalogs } from '../services/death.service.js';
import { listParams, updateParams } from '../services/params.service.js';
import { deleteCatalogItem, listSettings, saveCatalogItem } from '../services/settings.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendOk } from '../utils/response.js';

export const settingsRouter = Router();

/** Cây công khai của người khác đang mở, nếu có. */
const openTreeOf = (req: Request) =>
  typeof req.query.tree === 'string' ? req.query.tree.trim() : undefined;

const viewableTreeIds = async (req: Request) =>
  (await listViewableTrees(req.auth!, openTreeOf(req))).keys();

// Settings & dynamic catalogs (MH08)
settingsRouter.get(
  '/settings',
  requireAuth,
  asyncHandler(async (req, res) => {
    sendOk(res, 'Đã tải danh mục và tham số.', await listSettings(req.auth!, openTreeOf(req)));
  })
);

settingsRouter.get(
  '/settings/death-catalogs',
  requireAuth,
  asyncHandler(async (req, res) => {
    sendOk(res, 'Đã tải danh mục kết thúc.', await listDeathCatalogs(await viewableTreeIds(req)));
  })
);

settingsRouter.get(
  '/settings/achievement-types',
  requireAuth,
  asyncHandler(async (req, res) => {
    sendOk(res, 'Đã tải loại thành tích.', await listAchievementTypes(await viewableTreeIds(req)));
  })
);

settingsRouter.get(
  '/settings/params',
  requireAuth,
  asyncHandler(async (_req, res) => {
    sendOk(res, 'Đã tải tham số.', await listParams());
  })
);

settingsRouter.post(
  '/settings/catalogs/:catalog',
  requireAuth,
  requireSharedRules,
  asyncHandler(async (req, res) => {
    sendOk(res, 'Đã thêm vào danh mục.', await saveCatalogItem(null, String(req.params.catalog), req.body), 201);
  })
);

settingsRouter.put(
  '/settings/catalogs/:catalog/:id',
  requireAuth,
  requireSharedRules,
  asyncHandler(async (req, res) => {
    sendOk(
      res,
      'Đã lưu danh mục.',
      await saveCatalogItem(null, String(req.params.catalog), req.body, String(req.params.id))
    );
  })
);

settingsRouter.delete(
  '/settings/catalogs/:catalog/:id',
  requireAuth,
  requireSharedRules,
  asyncHandler(async (req, res) => {
    sendOk(
      res,
      'Đã xóa khỏi danh mục.',
      await deleteCatalogItem(null, String(req.params.catalog), String(req.params.id))
    );
  })
);

// Mục riêng của một cây: chủ cây và quản trị viên cây thêm, sửa, xóa
const treeCatalogWrite = [requireAuth, requireWritePermission('quy-dinh'), treeScope, requireTreeAccess];

settingsRouter.post(
  '/trees/:treeId/catalogs/:catalog',
  ...treeCatalogWrite,
  asyncHandler(async (req, res) => {
    const saved = await saveCatalogItem(res.locals.treeId, String(req.params.catalog), req.body);
    sendOk(res, 'Đã thêm vào danh mục riêng của cây.', saved, 201);
  })
);

settingsRouter.put(
  '/trees/:treeId/catalogs/:catalog/:id',
  ...treeCatalogWrite,
  asyncHandler(async (req, res) => {
    const { catalog, id } = req.params;
    const saved = await saveCatalogItem(res.locals.treeId, String(catalog), req.body, String(id));
    sendOk(res, 'Đã lưu danh mục riêng của cây.', saved);
  })
);

settingsRouter.delete(
  '/trees/:treeId/catalogs/:catalog/:id',
  ...treeCatalogWrite,
  asyncHandler(async (req, res) => {
    const removed = await deleteCatalogItem(
      res.locals.treeId,
      String(req.params.catalog),
      String(req.params.id)
    );
    sendOk(res, 'Đã xóa khỏi danh mục riêng của cây.', removed);
  })
);

settingsRouter.put(
  '/settings/params',
  requireAuth,
  requireSharedRules,
  asyncHandler(async (req, res) => {
    sendOk(res, 'Đã cập nhật tham số.', await updateParams(req.body, req.auth!.tenDangNhap));
  })
);
