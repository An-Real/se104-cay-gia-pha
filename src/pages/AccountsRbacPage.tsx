import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { useGenealogy } from '../store/GenealogyContext';
import type { ChucNang, ScreenId, TrangThaiTaiKhoan } from '../types/models';
import { foldText, formatDateVN } from '../utils/format';
import {
  checkNewPassword,
  collectErrors,
  requireText,
  type FieldErrors,
} from '../utils/validate';
import {
  createAccountApi,
  getRolesMatrixApi,
  listAccountsApi,
  deleteAccountApi,
  updateAccountApi,
  updateAccountStatusApi,
  updateRolePermissionsApi,
  type ApiAccount,
  type RoleWithPermissions,
} from '../services/authApi';
import { useUnsaved } from '../hooks/useUnsaved';
import { useEntryState } from '../hooks/useEntryState';
import { usePaged } from '../hooks/usePaged';
import { BackupPanel } from '../components/BackupPanel';
import { DeleteButton, FeedbackDialog, ModalDialog } from '../components/ui/Dialog';
import { Field, HeritageForm } from '../components/ui/Field';
import { Pager } from '../components/ui/Pager';
import { FeedbackBanner, HeritageCard, PageHeader, StatusBadge } from '../components/ui/Primitives';
import {
  AddButton,
  EditButton,
  FormActions,
  IconButton,
  ResetFilterButton,
} from '../components/ui/actions';

const GUEST_BLOCKED = new Set<ScreenId>([
  'tiep-nhan',
  'thanh-tich',
  'ket-thuc',
  'quy-dinh',
  'tai-khoan',
]);

/** Tạm ẩn khối sao lưu và khôi phục; máy chủ vẫn tự sao lưu mỗi ngày. Đổi thành true để hiện lại. */
const SHOW_BACKUP: boolean = false;

const accountId = (tk: ApiAccount) => tk.tenDangNhap;

export const AccountsRbacPage: React.FC = () => {
  const { db, currentUser, refreshDatabase, syncRolePermissions } = useGenealogy();

  const [accounts, setAccounts] = useState<ApiAccount[]>([]);
  const [listQuery, setListQuery] = useEntryState('tai-khoan-tim', '');
  const [filterNhomQuyen, setFilterNhomQuyen] = useEntryState('tai-khoan-nhom-quyen', 'all');
  const [filterTrangThai, setFilterTrangThai] = useEntryState('tai-khoan-trang-thai', 'all');
  const filtering =
    Boolean(listQuery.trim()) || filterNhomQuyen !== 'all' || filterTrangThai !== 'all';
  const matchedAccounts = useMemo(() => {
    const query = foldText(listQuery);
    return accounts.filter(
      (tk) =>
        (!query ||
          [tk.tenDangNhap, tk.hoTenHienThi].some((text) => foldText(text ?? '').includes(query))) &&
        (filterNhomQuyen === 'all' || tk.maNhomQuyen === filterNhomQuyen) &&
        (filterTrangThai === 'all' || tk.trangThai === filterTrangThai)
    );
  }, [accounts, listQuery, filterNhomQuyen, filterTrangThai]);
  const resetFilters = () => {
    setListQuery('');
    setFilterNhomQuyen('all');
    setFilterTrangThai('all');
  };
  const paged = usePaged(
    'tai-khoan',
    matchedAccounts,
    accountId,
    `${listQuery}|${filterNhomQuyen}|${filterTrangThai}`
  );
  const [roles, setRoles] = useState<RoleWithPermissions[]>([]);
  const [functionsList, setFunctionsList] = useState<ChucNang[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);
  const [updatingStatusUser, setUpdatingStatusUser] = useState<string | null>(null);
  const [updatingPermKey, setUpdatingPermKey] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [tenDangNhap, setTenDangNhap] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [hoTenHienThi, setHoTenHienThi] = useState('');
  const [maNhomQuyen, setMaNhomQuyen] = useState('NQ_MEMBER');
  const [trangThai, setTrangThai] = useState<TrangThaiTaiKhoan>('Kích hoạt');
  const unsaved = useUnsaved<HTMLFormElement>([
    tenDangNhap,
    matKhau,
    hoTenHienThi,
    maNhomQuyen,
    trangThai,
  ]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [modalError, setModalError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const [accRes, roleRes] = await Promise.all([listAccountsApi(), getRolesMatrixApi()]);
    if (!accRes.ok) {
      setLoadError(accRes.message);
      setLoading(false);
      return;
    }
    if (!roleRes.ok) {
      setLoadError(roleRes.message);
      setLoading(false);
      return;
    }
    setAccounts(accRes.data ?? []);
    setRoles(roleRes.data?.roles ?? []);
    setFunctionsList(roleRes.data?.functions ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setIsEdit(false);
    setTenDangNhap('');
    setMatKhau('');
    setHoTenHienThi('');
    setMaNhomQuyen(
      roles.find((r) => r.maNhomQuyen === 'NQ_MEMBER')?.maNhomQuyen ??
        roles[0]?.maNhomQuyen ??
        'NQ_MEMBER'
    );
    setTrangThai('Kích hoạt');
    setModalError(null);
    setErrors({});
    setFeedback(null);
    unsaved.settle();
    setModalOpen(true);
  };

  const openEditModal = (tk: ApiAccount) => {
    setIsEdit(true);
    setTenDangNhap(tk.tenDangNhap);
    setMatKhau('');
    setHoTenHienThi(tk.hoTenHienThi ?? '');
    setMaNhomQuyen(tk.maNhomQuyen);
    setTrangThai(tk.trangThai);
    setModalError(null);
    setErrors({});
    setFeedback(null);
    unsaved.settle();
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingAccount) return;
    const problems = collectErrors({
      tenDangNhap: requireText(tenDangNhap, 'tên đăng nhập'),
      matKhau: isEdit && !matKhau ? undefined : checkNewPassword(matKhau),
    });
    setErrors(problems);
    setModalError(null);
    if (Object.keys(problems).length > 0) return;
    setSavingAccount(true);
    try {
      const res = isEdit
        ? await updateAccountApi(tenDangNhap, {
            ...(matKhau ? { matKhau } : {}),
            maNhomQuyen,
            trangThai,
            hoTenHienThi,
          })
        : await createAccountApi({
            tenDangNhap,
            matKhau,
            maNhomQuyen,
            trangThai,
            hoTenHienThi,
          });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setModalError(res.message);
        return;
      }
      setModalOpen(false);
      setFeedback({ type: 'success', message: res.message });
      await loadData();
      // Bộ lọc đang che mất tài khoản vừa thêm thì bỏ lọc để thấy ngay
      if (!isEdit) resetFilters();
      paged.reveal(res.data?.tenDangNhap ?? tenDangNhap);
      void refreshDatabase();
    } finally {
      setSavingAccount(false);
    }
  };

  const handleToggleStatus = async (tk: ApiAccount) => {
    if (updatingStatusUser) return;
    const nextStatus: TrangThaiTaiKhoan = tk.trangThai === 'Kích hoạt' ? 'Khóa' : 'Kích hoạt';
    setUpdatingStatusUser(tk.tenDangNhap);
    setFeedback(null);
    try {
      const res = await updateAccountStatusApi(tk.tenDangNhap, nextStatus);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.message });
        return;
      }
      setFeedback({ type: 'success', message: res.message });
      setAccounts((prev) =>
        prev.map((row) =>
          row.tenDangNhap === tk.tenDangNhap ? (res.data ?? { ...row, trangThai: nextStatus }) : row
        )
      );
      void refreshDatabase();
    } finally {
      setUpdatingStatusUser(null);
    }
  };

  const handleDelete = async (tk: ApiAccount) => {
    setFeedback(null);
    const res = await deleteAccountApi(tk.tenDangNhap);
    setFeedback({ type: res.ok ? 'success' : 'error', message: res.message });
    if (!res.ok) return;
    await loadData();
    void refreshDatabase();
  };

  const handleTogglePermission = async (role: RoleWithPermissions, maChucNang: ScreenId) => {
    const key = `${role.maNhomQuyen}:${maChucNang}`;
    if (updatingPermKey === key) return;

    const prevPermissions = role.permissions;
    const has = prevPermissions.includes(maChucNang);
    const nextPermissions = has
      ? prevPermissions.filter((p) => p !== maChucNang)
      : [...prevPermissions, maChucNang];

    setUpdatingPermKey(key);
    setFeedback(null);
    setRoles((prev) =>
      prev.map((r) =>
        r.maNhomQuyen === role.maNhomQuyen ? { ...r, permissions: nextPermissions } : r
      )
    );

    try {
      const res = await updateRolePermissionsApi(role.maNhomQuyen, nextPermissions);
      if (!res.ok || !res.data) {
        setRoles((prev) =>
          prev.map((r) =>
            r.maNhomQuyen === role.maNhomQuyen ? { ...r, permissions: prevPermissions } : r
          )
        );
        setFeedback({ type: 'error', message: res.message });
        return;
      }
      const savedPermissions = res.data.permissions;
      setRoles((prev) =>
        prev.map((r) =>
          r.maNhomQuyen === role.maNhomQuyen ? { ...r, permissions: savedPermissions } : r
        )
      );
      syncRolePermissions(role.maNhomQuyen, savedPermissions);
      void refreshDatabase();
    } finally {
      setUpdatingPermKey(null);
    }
  };

  const roleOptions = roles.length > 0 ? roles : db.nhomNguoiDung;

  return (
    <div>
      <PageHeader
        title={SHOW_BACKUP ? 'Tài khoản, phân quyền và sao lưu' : 'Tài khoản và phân quyền'}
        actions={<AddButton onClick={openCreateModal}>Thêm tài khoản</AddButton>}
      />

      {feedback && (
        <FeedbackDialog
          type={feedback.type}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      {loadError && (
        <FeedbackBanner
          type="error"
          message={loadError}
          onRetry={() => void loadData()}
          onClose={() => setLoadError(null)}
        />
      )}

      <HeritageCard
        className="no-print mb-6"
        title="Bộ lọc tài khoản"
        headerRight={<ResetFilterButton onClick={resetFilters} />}
      >
        <div className="grid grid-cols-2 gap-4 sm:flex sm:flex-wrap">
          <Field label="Tên đăng nhập hoặc tên hiển thị" className="col-span-2 sm:w-72">
            <input
              type="search"
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              placeholder="Ví dụ: khanh linh"
              className="heritage-input"
            />
          </Field>
          <Field label="Nhóm quyền" className="min-w-0 sm:w-52">
            <select
              value={filterNhomQuyen}
              onChange={(e) => setFilterNhomQuyen(e.target.value)}
              className="heritage-input"
            >
              <option value="all">Tất cả</option>
              {roleOptions
                .filter((n) => n.maNhomQuyen !== 'NQ_GUEST')
                .map((n) => (
                  <option key={n.maNhomQuyen} value={n.maNhomQuyen}>
                    {n.tenNhomQuyen}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Trạng thái" className="min-w-0 sm:w-44">
            <select
              value={filterTrangThai}
              onChange={(e) => setFilterTrangThai(e.target.value)}
              className="heritage-input"
            >
              <option value="all">Tất cả</option>
              <option value="Kích hoạt">Kích hoạt</option>
              <option value="Khóa">Khóa</option>
            </select>
          </Field>
        </div>
      </HeritageCard>

      <HeritageCard
        className="mb-6"
        title="Danh sách tài khoản"
        badge={
          filtering
            ? `${matchedAccounts.length}/${accounts.length} tài khoản`
            : `${accounts.length} tài khoản`
        }
        bodyClassName="p-0"
      >
        <div className="table-scroll">
          <table className="archival-table">
            <thead>
              <tr>
                <th>Tên đăng nhập</th>
                <th>Nhóm quyền</th>
                <th>Ngày tạo</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && accounts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="cell-empty">
                    Đang tải danh sách tài khoản...
                  </td>
                </tr>
              ) : matchedAccounts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="cell-empty">
                    {accounts.length > 0
                      ? 'Không có tài khoản nào khớp với bộ lọc đang chọn.'
                      : loadError
                        ? 'Chưa tải được danh sách tài khoản.'
                        : 'Chưa có tài khoản nào.'}
                  </td>
                </tr>
              ) : (
                paged.rows.map((tk) => {
                  const roleName =
                    tk.nhomNguoiDung?.tenNhomQuyen ??
                    roles.find((n) => n.maNhomQuyen === tk.maNhomQuyen)?.tenNhomQuyen ??
                    tk.maNhomQuyen;
                  return (
                    <tr key={tk.tenDangNhap}>
                      <td>
                        <div className="font-bold text-strong">{tk.tenDangNhap}</div>
                        <div className="text-sm text-muted">{tk.hoTenHienThi}</div>
                      </td>
                      <td>
                        <StatusBadge variant="neutral">{roleName}</StatusBadge>
                      </td>
                      <td className="text-normal">{formatDateVN(tk.ngayTao)}</td>
                      <td>
                        <StatusBadge variant={tk.trangThai === 'Kích hoạt' ? 'success' : 'neutral'}>
                          {tk.trangThai}
                        </StatusBadge>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <EditButton
                            iconOnly
                            what={`tài khoản ${tk.tenDangNhap}`}
                            onClick={() => openEditModal(tk)}
                          />
                          {tk.tenDangNhap !== 'admin' && (
                            <IconButton
                              icon={tk.trangThai === 'Kích hoạt' ? Lock : LockOpen}
                              label={`${tk.trangThai === 'Kích hoạt' ? 'Khóa' : 'Mở khóa'} tài khoản ${tk.tenDangNhap}`}
                              disabled={updatingStatusUser === tk.tenDangNhap}
                              onClick={() => void handleToggleStatus(tk)}
                            />
                          )}
                          {tk.tenDangNhap !== 'admin' &&
                            tk.tenDangNhap !== currentUser?.tenDangNhap && (
                              <DeleteButton
                                iconOnly
                                what={`tài khoản ${tk.tenDangNhap}`}
                                consequence="Người dùng này không đăng nhập được nữa và phải tạo lại tài khoản nếu cần. Hồ sơ trong cây gia phả vẫn được giữ. Nếu chỉ muốn tạm ngưng, hãy dùng nút Khóa."
                                onConfirm={() => void handleDelete(tk)}
                              />
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pager {...paged.pager} />
      </HeritageCard>

      {/* Permission Matrix + Backup & Restore */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <HeritageCard
          className={SHOW_BACKUP ? 'xl:col-span-8' : 'xl:col-span-12'}
          title="Phân quyền chức năng"
          help="Đánh dấu để cho phép, bỏ đánh dấu để chặn từng màn hình; thay đổi được lưu ngay."
          bodyClassName="p-0"
        >
          <div className="table-scroll">
            <table className="archival-table">
              <thead>
                <tr>
                  <th>Chức năng</th>
                  {roles.map((r) => (
                    <th key={r.maNhomQuyen} className="text-center">
                      {r.tenNhomQuyen}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && roles.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(roles.length + 1, 2)} className="cell-empty">
                      Đang tải bảng phân quyền...
                    </td>
                  </tr>
                ) : (
                  functionsList.map((cn) => (
                    <tr key={cn.maChucNang}>
                      <td>
                        <div className="font-medium text-strong">{cn.tenChucNang}</div>
                      </td>
                      {roles.map((role) => {
                        const checked = role.permissions.includes(cn.maChucNang);
                        const permKey = `${role.maNhomQuyen}:${cn.maChucNang}`;
                        return (
                          <td key={role.maNhomQuyen} className="text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={
                                updatingPermKey === permKey ||
                                (role.maNhomQuyen === 'NQ_GUEST' &&
                                  !checked &&
                                  GUEST_BLOCKED.has(cn.maChucNang))
                              }
                              title={
                                role.maNhomQuyen === 'NQ_GUEST' && GUEST_BLOCKED.has(cn.maChucNang)
                                  ? 'Nhóm Khách chỉ được xem'
                                  : undefined
                              }
                              aria-label={`${cn.tenChucNang}: ${role.tenNhomQuyen}`}
                              onChange={() => void handleTogglePermission(role, cn.maChucNang)}
                              className="h-4 w-4 cursor-pointer accent-action-fill disabled:cursor-wait disabled:opacity-50"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </HeritageCard>

        {SHOW_BACKUP && <BackupPanel onRestored={() => void loadData()} />}
      </div>

      {/* Create / Edit Account Modal Dialog */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isEdit ? `Sửa tài khoản ${tenDangNhap}` : 'Thêm tài khoản'}
        maxWidthClass="max-w-xl"
      >
        {modalError && (
          <FeedbackBanner type="error" message={modalError} onClose={() => setModalError(null)} />
        )}
        <HeritageForm
          errors={errors}
          unsaved={unsaved}
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <Field
              label="Tên đăng nhập"
              required
              error={errors.tenDangNhap}
              hint="Chữ không dấu, số, dấu chấm, gạch."
            >
              <input
                type="text"
                readOnly={isEdit}
                maxLength={50}
                value={tenDangNhap}
                onChange={(e) => setTenDangNhap(e.target.value)}
                placeholder="Ví dụ: nguyenminhan"
                className="heritage-input"
              />
            </Field>

            <Field
              label={isEdit ? 'Mật khẩu mới' : 'Mật khẩu'}
              required={!isEdit}
              error={errors.matKhau}
              hint={isEdit ? 'Để trống nếu giữ nguyên.' : 'Ít nhất 6 ký tự.'}
            >
              <input
                type="password"
                autoComplete="new-password"
                maxLength={72}
                value={matKhau}
                onChange={(e) => setMatKhau(e.target.value)}
                className="heritage-input"
              />
            </Field>
          </div>

          <Field
            label="Tên hiển thị"
            error={errors.hoTenHienThi}
            hint={isEdit ? 'Để trống nếu giữ nguyên.' : 'Để trống: lấy tên đăng nhập.'}
          >
            <input
              type="text"
              maxLength={100}
              value={hoTenHienThi}
              onChange={(e) => setHoTenHienThi(e.target.value)}
              className="heritage-input"
            />
          </Field>

          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <Field label="Nhóm quyền" required error={errors.maNhomQuyen}>
              <select
                value={maNhomQuyen}
                onChange={(e) => setMaNhomQuyen(e.target.value)}
                className="heritage-input"
              >
                {roleOptions.map((n) => (
                  <option key={n.maNhomQuyen} value={n.maNhomQuyen}>
                    {n.tenNhomQuyen}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Trạng thái" required error={errors.trangThai}>
              <select
                value={trangThai}
                onChange={(e) => setTrangThai(e.target.value as TrangThaiTaiKhoan)}
                className="heritage-input"
              >
                <option value="Kích hoạt">Kích hoạt</option>
                <option value="Khóa">Khóa</option>
              </select>
            </Field>
          </div>

          <FormActions onCancel={() => setModalOpen(false)} saving={savingAccount} />
        </HeritageForm>
      </ModalDialog>
    </div>
  );
};
