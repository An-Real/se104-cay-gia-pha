import React, { useEffect, useRef, useState } from 'react';
import { type CatalogKey, useGenealogy } from '../store/GenealogyContext';
import type { ThamSo } from '../types/models';
import { formatDateVN, formatVND } from '../utils/format';
import { isRewardReason } from '../utils/fundReasons';
import { focusFirstField, revealForm } from '../utils/revealForm';
import { TREE_CATALOGS } from '../utils/catalogs';
import { guardUnsaved } from '../utils/unsaved';
import { useUnsaved } from '../hooks/useUnsaved';
import { useEntryState } from '../hooks/useEntryState';
import { usePaged } from '../hooks/usePaged';
import { PrintSheet } from '../components/ui/PrintSheet';
import {
  checkInteger,
  checkMoney,
  collectErrors,
  requireChoice,
  requireText,
  type FieldErrors,
} from '../utils/validate';
import { deleteCatalogApi, saveCatalogApi, updateParamsApi } from '../services/settingsApi';
import { DeleteButton, FeedbackDialog } from '../components/ui/Dialog';
import { Field, HeritageForm, MoneyField } from '../components/ui/Field';
import { Pager } from '../components/ui/Pager';
import {
  FieldGroup,
  HeritageCard,
  PageHeader,
  SegmentedControl,
  StatusBadge,
  TabList,
} from '../components/ui/Primitives';
import { EditButton, FormActions, PrintButton } from '../components/ui/actions';

const rowId = (row: { id: string }) => row.id;

/** Khớp với MAX_QUOTA_AMOUNT ở backend/src/utils/money.ts */
const MAX_QUOTA = 2_000_000_000;

interface CatalogExtra {
  column: string;
  label: string;
  money?: boolean;
  /** Không có giới hạn số nghĩa là cột chọn Thu hoặc Chi. */
  range?: { min: number; max: number };
  format: (value: string | number) => string;
}

type CatalogRow = Record<string, string | number | null>;

/** Khoản thu không có định mức; khen thưởng theo định mức của từng loại thành tích. */
const takesQuota = (phanLoai: string, tenLoaiThuChi: string) =>
  phanLoai === 'Chi' && !isRewardReason({ phanLoai, tenLoaiThuChi });

function formatQuota(row: CatalogRow): string {
  if (row.phanLoai !== 'Chi') return '—';
  if (!takesQuota('Chi', String(row.tenLoaiThuChi))) return 'Theo loại thành tích';
  return row.dinhMucChi === null ? 'Không giới hạn' : formatVND(Number(row.dinhMucChi));
}

interface CatalogMeta {
  key: CatalogKey;
  label: string;
  /** Tên ngắn trên nút chọn, để các nút vừa một hàng. */
  tab?: string;
  idColumn: string;
  nameColumn: string;
  nameLabel: string;
  extra?: CatalogExtra;
  /** Có thêm cột định mức chi, được để trống. */
  hasQuota?: boolean;
}

const CATALOGS: CatalogMeta[] = [
  {
    key: 'loaiThanhTich',
    label: 'Loại thành tích và định mức thưởng',
    tab: 'Thành tích',
    idColumn: 'maLoaiThanhTich',
    nameColumn: 'tenLoaiThanhTich',
    nameLabel: 'Tên loại thành tích',
    extra: {
      column: 'dinhMucKhenThuong',
      label: 'Định mức thưởng (đ)',
      money: true,
      range: { min: 0, max: MAX_QUOTA },
      format: (value) => formatVND(Number(value)),
    },
  },
  {
    key: 'queQuan',
    label: 'Quê quán',
    idColumn: 'maQueQuan',
    nameColumn: 'tenQueQuan',
    nameLabel: 'Tên quê quán',
  },
  {
    key: 'ngheNghiep',
    label: 'Nghề nghiệp',
    idColumn: 'maNgheNghiep',
    nameColumn: 'tenNgheNghiep',
    nameLabel: 'Tên nghề nghiệp',
  },
  {
    key: 'loaiQuanHe',
    label: 'Loại quan hệ',
    tab: 'Quan hệ',
    idColumn: 'maLoaiQuanHe',
    nameColumn: 'tenLoaiQuanHe',
    nameLabel: 'Tên loại quan hệ',
  },
  {
    key: 'nguyenNhanMat',
    label: 'Nguyên nhân mất',
    tab: 'Lý do mất',
    idColumn: 'maNguyenNhan',
    nameColumn: 'tenNguyenNhan',
    nameLabel: 'Tên nguyên nhân',
  },
  {
    key: 'diaDiemMaiTang',
    label: 'Địa điểm mai táng',
    tab: 'Mai táng',
    idColumn: 'maDiaDiem',
    nameColumn: 'tenDiaDiem',
    nameLabel: 'Tên địa điểm',
  },
  {
    key: 'mocTuoiMungTho',
    label: 'Mốc tuổi mừng thọ',
    tab: 'Mừng thọ',
    idColumn: 'maMocTuoi',
    nameColumn: 'danhHieuMungTho',
    nameLabel: 'Danh hiệu mừng thọ',
    extra: {
      column: 'tuoiMungTho',
      label: 'Mốc tuổi',
      range: { min: 1, max: 150 },
      format: (value) => `${value} tuổi`,
    },
  },
  {
    key: 'loaiThuChi',
    label: 'Nội dung thu, lý do chi',
    tab: 'Thu chi',
    idColumn: 'maLoaiThuChi',
    nameColumn: 'tenLoaiThuChi',
    nameLabel: 'Tên khoản thu hoặc chi',
    extra: { column: 'phanLoai', label: 'Phân loại', format: String },
    hasQuota: true,
  },
];

/** Mỗi cây có một bộ riêng; Loại quan hệ thì dùng chung, vì đời và xưng hô tính theo đó. */
const hasTreeItems = (key: CatalogKey) => (TREE_CATALOGS as readonly string[]).includes(key);

type Tab = 'danh-muc' | 'quy-dinh';
/** Quản trị viên xem danh mục của cây đang mở, hoặc bộ mẫu để chép ra khi tạo cây. */
type Scope = 'cay' | 'mau';

interface RowDraft {
  name: string;
  extra: string;
  quota: string;
}

const EMPTY_DRAFT: RowDraft = { name: '', extra: '', quota: '' };

function checkDraft(
  { nameColumn, nameLabel, extra, hasQuota }: CatalogMeta,
  draft: RowDraft
): FieldErrors {
  const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase('vi') + text.slice(1);
  const checks: Record<string, string | undefined> = {
    [nameColumn]: requireText(draft.name, lowerFirst(nameLabel)),
  };
  if (extra) {
    const label = lowerFirst(extra.label.replace(' (đ)', ''));
    if (!extra.range) checks[extra.column] = requireChoice(draft.extra, label);
    else if (extra.money) checks[extra.column] = checkMoney(draft.extra, label, extra.range);
    else checks[extra.column] = checkInteger(draft.extra, label, extra.range);
  }
  if (hasQuota && draft.quota && takesQuota(draft.extra, draft.name)) {
    checks.dinhMucChi = checkMoney(draft.quota, 'định mức chi', { min: 0, max: MAX_QUOTA });
  }
  return collectErrors(checks);
}

const toPayload = (
  { nameColumn, extra, hasQuota }: CatalogMeta,
  draft: RowDraft
): Record<string, unknown> => ({
  [nameColumn]: draft.name.trim(),
  ...(extra && { [extra.column]: extra.range ? Number(draft.extra) : draft.extra }),
  ...(hasQuota && {
    dinhMucChi: draft.quota && takesQuota(draft.extra, draft.name) ? Number(draft.quota) : null,
  }),
});

/** Ô nhập số có nhãn, tách hàng nghìn khi là số tiền. */
const NumberField: React.FC<
  Omit<React.ComponentProps<typeof Field>, 'children'> & {
    money: boolean;
    range: { min: number; max: number };
    value: string;
    onChange: (value: string) => void;
    inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
  }
> = ({ money, range, value, onChange, inputProps, ...field }) =>
  money ? (
    <MoneyField {...field} inputProps={inputProps} value={value} onChange={onChange} />
  ) : (
    <Field {...field}>
      <input
        {...inputProps}
        type="number"
        min={range.min}
        max={range.max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="heritage-input"
      />
    </Field>
  );

const formatParam = (param: ThamSo, value: number) =>
  param.donVi === 'đ' ? formatVND(value) : `${value.toLocaleString('vi-VN')} ${param.donVi}`;

/** Hàng tiêu đề và các hàng tham số dùng chung cột */
const PARAM_COLUMNS = 'gap-x-5 gap-y-2 px-5 py-3 md:grid-cols-[1.8fr_1fr_1.2fr_1.3fr]';

/** Các tham số trong một form: ô để trống nghĩa là giữ nguyên giá trị hiện tại. */
const ParamsForm: React.FC<{
  onSubmit: () => void;
  onSaved: (params: ThamSo[], message: string) => void;
  onFailed: (message: string) => void;
}> = ({ onSubmit, onSaved, onFailed }) => {
  const { db } = useGenealogy();
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const unsaved = useUnsaved<HTMLFormElement>(Object.entries(values).filter(([, value]) => value));

  const reset = () => {
    setValues({});
    setErrors({});
    unsaved.settle();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    onSubmit();
    const changed = db.thamSo.filter((param) => values[param.tenThamSo]);
    const problems =
      changed.length === 0
        ? { [db.thamSo[0].tenThamSo]: 'Vui lòng nhập giá trị mới cho ít nhất một tham số.' }
        : collectErrors(
            Object.fromEntries(
              changed.map((param) => {
                const value = values[param.tenThamSo];
                const range = { min: param.toiThieu, max: param.toiDa };
                const problem =
                  (param.donVi === 'đ'
                    ? checkMoney(value, 'giá trị mới', range)
                    : checkInteger(value, 'giá trị mới', {
                        ...range,
                        format: (n) => formatParam(param, n),
                      })) ??
                  (Number(value) === param.giaTri
                    ? 'Giá trị mới đang trùng với giá trị hiện tại.'
                    : undefined);
                return [param.tenThamSo, problem];
              })
            )
          );
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;

    setSaving(true);
    const res = await updateParamsApi(
      Object.fromEntries(changed.map((param) => [param.tenThamSo, Number(values[param.tenThamSo])]))
    );
    setSaving(false);
    if (res.ok && res.data) {
      const summary = changed.map(
        (param) => `“${param.nhan}” thành ${formatParam(param, Number(values[param.tenThamSo]))}`
      );
      reset();
      onSaved(res.data, `Đã đổi ${summary.join('; ')}, áp dụng từ hôm nay.`);
      return;
    }
    setErrors(res.fieldErrors ?? {});
    if (!res.fieldErrors) onFailed(res.message);
  };

  return (
    <HeritageForm errors={errors} unsaved={unsaved} onSubmit={handleSubmit}>
      <div
        className={`${PARAM_COLUMNS} hidden bg-raised text-sm font-semibold text-strong md:grid`}
      >
        <div>Tham số</div>
        <div>Hiện tại</div>
        <div>Áp dụng từ</div>
        <div>Giá trị mới</div>
      </div>
      <div className="divide-y divide-line">
        {db.thamSo.map((param) => (
          <div key={param.tenThamSo} className={`${PARAM_COLUMNS} grid grid-cols-2 md:items-start`}>
            <div className="max-md:col-span-2">
              <div className="text-sm font-semibold text-strong">{param.nhan}</div>
            </div>
            <div>
              <div className="text-sm text-muted md:hidden">Hiện tại</div>
              <div className="text-base font-bold tabular-nums text-strong">
                {formatParam(param, param.giaTri)}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted md:hidden">Áp dụng từ</div>
              <div className="text-sm font-semibold text-strong">
                {formatDateVN(param.ngayApDung)}
              </div>
              {param.giaTriCu !== null && (
                <p className="field-hint">
                  Trước đó: {formatParam(param, param.giaTriCu)}
                  {param.nguoiCapNhat && `, người sửa: ${param.nguoiCapNhat}`}
                </p>
              )}
            </div>
            <NumberField
              className="max-md:col-span-2 md:[&_.heritage-label]:sr-only"
              label={`Giá trị mới (${param.donVi})`}
              error={errors[param.tenThamSo]}
              hint={`${param.toiThieu} – ${formatParam(param, param.toiDa)}`}
              inputProps={{ 'aria-label': `${param.nhan}: giá trị mới` }}
              money={param.donVi === 'đ'}
              range={{ min: param.toiThieu, max: param.toiDa }}
              value={values[param.tenThamSo] ?? ''}
              onChange={(value) => setValues((prev) => ({ ...prev, [param.tenThamSo]: value }))}
            />
          </div>
        ))}
      </div>
      <div className="px-5 pb-4">
        <FormActions
          onCancel={reset}
          saving={saving}
          note={<p className="field-hint !mt-0">Để trống ô giá trị mới nếu giữ nguyên.</p>}
        />
      </div>
    </HeritageForm>
  );
};

/** Người không sửa được tham số vẫn cần biết quy định đang áp dụng. */
const ParamsTable: React.FC = () => {
  const { db } = useGenealogy();
  return (
    <div className="table-scroll">
      <table className="archival-table">
        <thead>
          <tr>
            <th>Tham số</th>
            <th className="w-44 text-right">Hiện tại</th>
            <th className="w-44">Áp dụng từ</th>
          </tr>
        </thead>
        <tbody>
          {db.thamSo.map((param) => (
            <tr key={param.tenThamSo}>
              <td className="cell-text font-medium text-strong">{param.nhan}</td>
              <td className="whitespace-nowrap text-right font-semibold text-strong">
                {formatParam(param, param.giaTri)}
              </td>
              <td>{formatDateVN(param.ngayApDung)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const RulesSettingsPage: React.FC = () => {
  const { db, activeTree, canWrite, canEditSharedRules, refreshSettings, replaceSettingsLocal } =
    useGenealogy();
  const treeId = activeTree?.maCayGiaPha ?? null;
  const managesTree = Boolean(activeTree?.thuocQuanLy) && canWrite('quy-dinh');

  const [tab, setTab] = useEntryState<Tab>('danh-muc-quy-dinh', 'danh-muc');
  const [chosenScope, setChosenScope] = useEntryState<Scope>('danh-muc-cua', 'cay');
  const scope: Scope =
    canEditSharedRules && !treeId ? 'mau' : canEditSharedRules ? chosenScope : 'cay';
  const inTemplates = scope === 'mau';
  const catalogs = inTemplates ? CATALOGS : CATALOGS.filter((c) => hasTreeItems(c.key));

  const [chosenKey, setChosenKey] = useEntryState<CatalogKey>('danh-muc-dang-mo', 'loaiThanhTich');
  const catalog = catalogs.find((c) => c.key === chosenKey) ?? catalogs[0];
  const activeKey = catalog.key;
  const { extra } = catalog;

  const canEdit = inTemplates || managesTree;
  const owner = inTemplates ? null : treeId;
  /** Mẫu mới chỉ dùng cho cây tạo sau, hay thêm luôn vào các cây đang có. */
  const [toAllTrees, setToAllTrees] = useState(false);

  const [draft, setDraft] = useState<RowDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const formRef = useRef<HTMLDivElement>(null);
  const unsaved = useUnsaved<HTMLFormElement>(draft);

  const reload = async (signal?: AbortSignal) => {
    const problem = await refreshSettings(signal);
    if (problem) setFeedback({ type: 'error', message: problem });
  };
  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    return () => controller.abort();
  }, []);

  const rows = (db[activeKey] as unknown as CatalogRow[])
    .filter((row) => (row.maCayGiaPha ?? null) === owner && (inTemplates || treeId !== null))
    .map((row) => ({
      id: String(row[catalog.idColumn]),
      name: String(row[catalog.nameColumn]),
      extra: extra ? row[extra.column]! : '',
      quota: catalog.hasQuota ? (row.dinhMucChi ?? '') : '',
      quotaText: catalog.hasQuota ? formatQuota(row) : '',
    }));
  const paged = usePaged('danh-muc', rows, rowId, `${scope} ${treeId} ${activeKey}`);
  /** Loại quan hệ nằm cạnh bộ mẫu nhưng mọi cây dùng chung, sửa là đổi ở mọi cây. */
  const sharedByAll = !hasTreeItems(activeKey);
  const ownerText = sharedByAll
    ? 'Dùng chung cho mọi cây gia phả'
    : inTemplates
      ? 'Bộ mẫu, chép sang mỗi cây khi tạo'
      : `Cây ${activeTree?.tenCayGiaPha ?? ''}`;

  const resetForm = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setToAllTrees(false);
    setErrors({});
    unsaved.settle();
  };

  // Mục đang sửa là của cây vừa rời
  useEffect(resetForm, [treeId]);

  const handleSelectCatalog = (key: CatalogKey) =>
    guardUnsaved(() => {
      setChosenKey(key);
      resetForm();
      setFeedback(null);
    }, unsaved.ref.current);

  const handleSelectScope = (next: Scope) =>
    guardUnsaved(() => {
      setChosenScope(next);
      resetForm();
      setFeedback(null);
    }, unsaved.ref.current);

  const handleSelectTab = (next: Tab) =>
    guardUnsaved(() => {
      setTab(next);
      resetForm();
      setFeedback(null);
    });

  const startEdit = (row: (typeof rows)[number]) =>
    guardUnsaved(() => {
      setEditingId(row.id);
      setDraft({ name: row.name, extra: String(row.extra), quota: String(row.quota) });
      setErrors({});
      setFeedback(null);
      unsaved.settle();
      revealForm(formRef.current);
    }, unsaved.ref.current);

  const offersAllTrees = inTemplates && !sharedByAll && !editingId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFeedback(null);
    const problems = checkDraft(catalog, draft);
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    setSaving(true);
    const res = await saveCatalogApi(
      owner,
      activeKey,
      {
        ...toPayload(catalog, draft),
        ...(offersAllTrees && toAllTrees && { themVaoCacCay: true }),
      },
      editingId ?? undefined
    );
    setSaving(false);
    if (!res.ok) {
      setErrors(res.fieldErrors ?? {});
      if (!res.fieldErrors) setFeedback({ type: 'error', message: res.message });
      return;
    }
    await reload();
    const savedId = res.data?.[catalog.idColumn];
    if (savedId) paged.reveal(String(savedId));
    resetForm();
    focusFirstField(formRef.current);
    setFeedback({ type: 'success', message: res.message });
  };

  const handleDelete = async ({ id }: (typeof rows)[number]) => {
    setFeedback(null);
    const res = await deleteCatalogApi(owner, activeKey, id);
    if (res.ok) {
      await reload();
      if (editingId === id) resetForm();
    }
    setFeedback({ type: res.ok ? 'success' : 'error', message: res.message });
  };

  return (
    <div>
      <PrintSheet title={`DANH MỤC ${catalog.label.toLocaleUpperCase('vi')}`} subtitle={ownerText}>
        <table className="print-table">
          <thead>
            <tr>
              <th style={{ width: '10%' }}>STT</th>
              <th style={{ width: '20%' }}>Mã</th>
              <th>{catalog.nameLabel}</th>
              {extra && <th>{extra.label}</th>}
              {catalog.hasQuota && <th>Định mức chi</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td style={{ textAlign: 'center' }}>{index + 1}</td>
                <td>{row.id}</td>
                <td>{row.name}</td>
                {extra && <td className="print-money">{extra.format(row.extra)}</td>}
                {catalog.hasQuota && <td className="print-money">{row.quotaText}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </PrintSheet>
      <PageHeader
        title="Danh mục và quy định"
        actions={
          // Vẫn giữ chỗ ở tab Quy định để hai thẻ không nhảy vị trí khi bấm qua lại
          <span className={tab === 'danh-muc' ? '' : 'invisible'}>
            <PrintButton title="In danh mục đang chọn" onClick={() => window.print()} />
          </span>
        }
      />

      {feedback && (
        <FeedbackDialog
          type={feedback.type}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      <div className="mb-6 border-b border-line">
        <TabList
          id="danh-muc-quy-dinh"
          label="Danh mục và quy định"
          tabs={[
            ['danh-muc', 'Danh mục'],
            ['quy-dinh', 'Quy định'],
          ]}
          value={tab}
          onChange={handleSelectTab}
        />
      </div>

      <div
        role="tabpanel"
        id="danh-muc-quy-dinh-panel"
        aria-labelledby={`danh-muc-quy-dinh-${tab}`}
      >
        {tab === 'quy-dinh' ? (
          <HeritageCard
            title="Tham số vận hành"
            help="Áp dụng cho mọi cây, do quản trị viên sửa. Giá trị mới có hiệu lực từ ngày lưu. Phiếu và hồ sơ đã lập trước đó không bị tính lại."
            bodyClassName="p-0"
          >
            {canEditSharedRules ? (
              <ParamsForm
                onSubmit={() => setFeedback(null)}
                onSaved={(thamSo, message) => {
                  replaceSettingsLocal({ thamSo });
                  setFeedback({ type: 'success', message });
                }}
                onFailed={(message) => setFeedback({ type: 'error', message })}
              />
            ) : (
              <ParamsTable />
            )}
          </HeritageCard>
        ) : (
          <HeritageCard
            title={
              inTemplates
                ? 'Bộ mẫu'
                : `Danh mục của ${activeTree ? `cây “${activeTree.tenCayGiaPha}”` : 'cây'}`
            }
            help={
              inTemplates
                ? 'Tạo cây thì bộ mẫu được chép sang cây đó. Sửa hoặc xóa mẫu không làm đổi các cây đang có. Riêng Loại quan hệ dùng chung nên sửa là đổi ở mọi cây.'
                : 'Mỗi cây có một bộ riêng, có sẵn từ bộ mẫu khi tạo cây. Chủ cây và quản trị viên cây sửa được, cây khác không bị ảnh hưởng. Mục đang được hồ sơ hoặc phiếu dùng thì không xóa được, nhưng vẫn đổi được tên.'
            }
            headerRight={
              canEditSharedRules &&
              treeId && (
                <SegmentedControl
                  label="Đang xem danh mục của"
                  options={[
                    ['cay', 'Cây đang mở'],
                    ['mau', 'Bộ mẫu'],
                  ]}
                  value={scope}
                  onChange={handleSelectScope}
                />
              )
            }
          >
            <div className="mb-4 flex flex-wrap gap-2">
              {catalogs.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  title={item.tab && item.label}
                  aria-pressed={item.key === activeKey}
                  onClick={() => handleSelectCatalog(item.key)}
                  className={`frame px-3 py-1.5 text-sm font-semibold ${
                    item.key === activeKey
                      ? 'frame-fill bg-action-fill text-on-fill'
                      : 'frame-line-strong bg-field text-normal hover:frame-line-strong hover:bg-raised hover:text-strong'
                  }`}
                >
                  {item.tab ?? item.label}
                </button>
              ))}
            </div>

            {canEdit ? (
              <div ref={formRef} className="mb-5 scroll-mt-20">
                <HeritageForm errors={errors} unsaved={unsaved} onSubmit={handleSubmit}>
                  <FieldGroup
                    title={
                      editingId
                        ? `Sửa mục ${editingId} của danh mục ${catalog.label}`
                        : `Thêm mục vào danh mục ${catalog.label}`
                    }
                    className="space-y-4"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <Field
                        className="min-w-0 flex-1"
                        label={catalog.nameLabel}
                        required
                        error={errors[catalog.nameColumn]}
                      >
                        <input
                          type="text"
                          maxLength={100}
                          value={draft.name}
                          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                          className="heritage-input"
                        />
                      </Field>
                      {extra?.range && (
                        <NumberField
                          className="w-full shrink-0 sm:w-52"
                          label={extra.label}
                          required
                          error={errors[extra.column]}
                          money={extra.money ?? false}
                          range={extra.range}
                          value={draft.extra}
                          onChange={(value) => setDraft((d) => ({ ...d, extra: value }))}
                        />
                      )}
                      {extra && !extra.range && (
                        <Field
                          className="w-full shrink-0 sm:w-52"
                          label={extra.label}
                          required
                          error={errors[extra.column]}
                        >
                          <select
                            value={draft.extra}
                            onChange={(e) => setDraft((d) => ({ ...d, extra: e.target.value }))}
                            className="heritage-input"
                          >
                            <option value="">— Chọn —</option>
                            <option value="Thu">Thu</option>
                            <option value="Chi">Chi</option>
                          </select>
                        </Field>
                      )}
                      {offersAllTrees && (
                        <Field className="w-full shrink-0 sm:w-60" label="Áp dụng cho">
                          <select
                            value={toAllTrees ? 'tat-ca' : 'cay-sau'}
                            onChange={(e) => setToAllTrees(e.target.value === 'tat-ca')}
                            className="heritage-input"
                          >
                            <option value="cay-sau">Chỉ cây tạo sau này</option>
                            <option value="tat-ca">Cả các cây đang có</option>
                          </select>
                        </Field>
                      )}
                      {catalog.hasQuota && takesQuota(draft.extra, draft.name) && (
                        <MoneyField
                          className="w-full shrink-0 sm:w-52"
                          label="Định mức chi (đ)"
                          hint="Để trống nếu không giới hạn"
                          error={errors.dinhMucChi}
                          value={draft.quota}
                          onChange={(value) => setDraft((d) => ({ ...d, quota: value }))}
                        />
                      )}
                    </div>
                    <FormActions onCancel={resetForm} saving={saving} />
                  </FieldGroup>
                </HeritageForm>
              </div>
            ) : (
              <p className="mb-4 text-sm text-muted">
                {activeTree
                  ? 'Chỉ chủ cây và quản trị viên cây sửa được danh mục này.'
                  : 'Tạo cây gia phả thì cây có sẵn bộ danh mục để sửa.'}
              </p>
            )}

            <div className="rounded-control border border-line">
              <div className="table-scroll">
                <table className="archival-table">
                  <thead>
                    <tr>
                      <th className="w-24">Mã</th>
                      <th>{catalog.nameLabel}</th>
                      {extra && (
                        <th className={extra.range ? 'w-52 text-right' : 'w-28'}>{extra.label}</th>
                      )}
                      {catalog.hasQuota && <th className="w-48 text-right">Định mức chi</th>}
                      {canEdit && <th className="w-36 text-right">Thao tác</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {paged.rows.map((row) => (
                      <tr key={row.id}>
                        <td className="font-semibold text-muted">{row.id}</td>
                        <td className="cell-text font-medium text-strong">{row.name}</td>
                        {extra && (
                          <td
                            className={
                              extra.range
                                ? 'whitespace-nowrap text-right font-semibold text-strong'
                                : ''
                            }
                          >
                            {extra.range ? (
                              extra.format(row.extra)
                            ) : (
                              <StatusBadge variant={row.extra === 'Thu' ? 'success' : 'neutral'}>
                                {row.extra}
                              </StatusBadge>
                            )}
                          </td>
                        )}
                        {catalog.hasQuota && (
                          <td className="whitespace-nowrap text-right font-semibold text-strong">
                            {row.quotaText}
                          </td>
                        )}
                        {canEdit && (
                          <td className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <EditButton
                                iconOnly
                                what={`mục ${row.name}`}
                                onClick={() => startEdit(row)}
                              />
                              <DeleteButton
                                iconOnly
                                what={`mục ${row.id}, ${row.name}`}
                                consequence={
                                  inTemplates && !sharedByAll
                                    ? `Mẫu này bị xóa khỏi danh mục “${catalog.label}”, cây tạo sau sẽ không có. Các cây đang có vẫn giữ mục của mình.`
                                    : `Mục này bị xóa khỏi danh mục “${catalog.label}” của ${sharedByAll ? 'mọi cây gia phả' : `cây “${activeTree?.tenCayGiaPha}”`}, không lấy lại được. Mục đang được dùng trong hồ sơ hoặc phiếu thì không xóa được.`
                                }
                                onConfirm={() => void handleDelete(row)}
                              />
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager {...paged.pager} />
            </div>
          </HeritageCard>
        )}
      </div>
    </div>
  );
};
