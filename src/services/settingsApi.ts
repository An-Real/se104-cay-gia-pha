import type { GenealogyDatabase, ThamSo } from '../types/models';
import type { CatalogKey } from '../store/GenealogyContext';
import { requestJson } from './memberApi';

export type SettingsData = Pick<GenealogyDatabase, 'loaiQuanHe' | 'queQuan' | 'ngheNghiep' | 'loaiThanhTich' | 'nguyenNhanMat' | 'diaDiemMaiTang' | 'mocTuoiMungTho' | 'loaiThuChi' | 'thamSo'>;
/** `openTreeId`: cây công khai của người khác đang mở, nếu có. */
export const fetchSettingsApi = (openTreeId: string | null, signal?: AbortSignal) =>
  requestJson<SettingsData>(`/settings${openTreeId ? `?tree=${encodeURIComponent(openTreeId)}` : ''}`, { signal });
/** `treeId` là cây sở hữu mục, null là bộ mẫu (hoặc loại quan hệ dùng chung). */
const catalogPath = (treeId: string | null, catalog: CatalogKey, id?: string) =>
  `${treeId ? `/trees/${encodeURIComponent(treeId)}` : '/settings'}/catalogs/${catalog}${id ? `/${encodeURIComponent(id)}` : ''}`;
export const saveCatalogApi = (treeId: string | null, catalog: CatalogKey, payload: Record<string, unknown>, id?: string) =>
  requestJson<Record<string, unknown>>(catalogPath(treeId, catalog, id), { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
export const deleteCatalogApi = (treeId: string | null, catalog: CatalogKey, id: string) =>
  requestJson(catalogPath(treeId, catalog, id), { method: 'DELETE' });
export const updateParamsApi = (values: Partial<Record<ThamSo['tenThamSo'], number>>) =>
  requestJson<ThamSo[]>('/settings/params', { method: 'PUT', body: JSON.stringify(values) });
