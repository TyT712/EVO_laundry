import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Lock,
  RefreshCw,
  Search,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../../api/client';
import ConfirmDialog from '../../components/ConfirmDialog';
import Modal from '../../components/Modal';
import { formatDateTime } from '../../utils/format';

export default function OwnerStaffAuditPage() {
  const [activeTab, setActiveTab] = useState('staff');
  const [staff, setStaff] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [logSearch, setLogSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [togglingId, setTogglingId] = useState('');
  const [confirmStaff, setConfirmStaff] = useState(null);

  // Modal thêm nhân viên
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [staffForm, setStaffForm] = useState({
    maNhanVien: '',
    hoTen: '',
    soDienThoai: '',
    soCCCD: '',
    tenDangNhap: '',
    matKhau: '',
    vaiTro: 'Nhân viên tại quầy',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [staffList, logList] = await Promise.all([
        api.get('/api/admin/staff'),
        api.get('/api/admin/audit-logs'),
      ]);
      setStaff(Array.isArray(staffList) ? staffList : []);
      setAuditLogs(Array.isArray(logList) ? logList : []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách nhân sự & nhật ký thao tác.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    if (
      !staffForm.hoTen.trim() ||
      !staffForm.soDienThoai.trim() ||
      !staffForm.soCCCD.trim() ||
      !staffForm.tenDangNhap.trim() ||
      !staffForm.matKhau
    ) {
      setError('Vui lòng nhập đầy đủ họ tên, SĐT, CCCD, tên đăng nhập và mật khẩu.');
      return;
    }

    setCreating(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/admin/staff', {
        maNhanVien: staffForm.maNhanVien.trim() || undefined,
        hoTen: staffForm.hoTen.trim(),
        soDienThoai: staffForm.soDienThoai.trim(),
        soCCCD: staffForm.soCCCD.trim(),
        tenDangNhap: staffForm.tenDangNhap.trim(),
        matKhau: staffForm.matKhau,
        vaiTro: staffForm.vaiTro,
      });
      setSuccess(`Đã tạo tài khoản nhân viên "${staffForm.hoTen.trim()}".`);
      setCreateOpen(false);
      setStaffForm({
        maNhanVien: '',
        hoTen: '',
        soDienThoai: '',
        soCCCD: '',
        tenDangNhap: '',
        matKhau: '',
        vaiTro: 'Nhân viên tại quầy',
      });
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStaffStatus = async (member) => {
    if (!member) return;
    const nextStatus =
      member.TrangThaiLamViec === 'Đang làm việc'
        ? 'Đã nghỉ/Khóa'
        : 'Đang làm việc';

    setTogglingId(member.MaNhanVien);
    setError('');
    setSuccess('');
    try {
      await api.patch(
        `/api/admin/staff/${encodeURIComponent(member.MaNhanVien)}/status`,
        { trangThaiLamViec: nextStatus }
      );
      setSuccess(
        `Đã chuyển trạng thái tài khoản "${member.HoTen}" thành "${nextStatus}".`
      );
      setConfirmStaff(null);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingId('');
    }
  };

  const filteredLogs = useMemo(() => {
    const kw = logSearch.trim().toLowerCase();
    if (!kw) return auditLogs;
    return auditLogs.filter(
      (l) =>
        String(l.TenNhanVien || '').toLowerCase().includes(kw) ||
        String(l.VaiTro || '').toLowerCase().includes(kw) ||
        String(l.HanhDong || '').toLowerCase().includes(kw) ||
        String(l.DoiTuongTacDong || '').toLowerCase().includes(kw) ||
        String(l.ChiTietThayDoi || '').toLowerCase().includes(kw)
    );
  }, [auditLogs, logSearch]);

  const getRoleBadge = (role) => {
    switch (role) {
      case 'Chủ tiệm':
        return 'bg-purple-50 text-purple-800 border-purple-200';
      case 'Nhân viên tại quầy':
        return 'bg-sky-50 text-primary border-sky-200';
      case 'Nhân viên giao hàng':
        return 'bg-amber-50 text-amber-ink border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Quản lý Nhân sự & Nhật ký Thao tác
          </h1>
          <p className="text-sm text-slate-600">
            Quản trị tài khoản 3 vai trò (Chủ tiệm, Nhân viên tại quầy, Nhân viên giao hàng) và truy vết lịch sử Trigger trong NHATKYTHAOTAC.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="evo-btn-secondary px-3.5 py-2 text-sm"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Làm mới
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-danger-ink"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-ink flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {success}
        </div>
      )}

      {/* 2 Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={activeTab === 'staff'}
            onClick={() => setActiveTab('staff')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              activeTab === 'staff'
                ? 'bg-primary text-white shadow-xs'
                : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
            }`}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Nhân sự 3 vai trò ({staff.length})
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'audit'}
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              activeTab === 'audit'
                ? 'bg-primary text-white shadow-xs'
                : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
            }`}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            Nhật ký thao tác ({auditLogs.length})
          </button>
        </div>

        {activeTab === 'staff' && (
          <button
            type="button"
            onClick={() => {
              setCreateOpen(true);
              setError('');
            }}
            className="evo-btn-primary px-4 py-2 text-sm"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Thêm nhân viên mới
          </button>
        )}
      </div>

      {/* TAB 1: NHÂN SỰ */}
      {activeTab === 'staff' && (
        <div className="evo-card overflow-hidden">
          <div
            tabIndex={0}
            role="region"
            aria-label="Bảng danh sách nhân sự"
            className="overflow-x-auto"
          >
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mã NV</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Họ và tên</th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Số điện thoại</th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Số CCCD</th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Tên đăng nhập</th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Vai trò</th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {staff.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-600">
                      {loading ? 'Đang tải danh sách nhân sự…' : 'Chưa có nhân viên nào.'}
                    </td>
                  </tr>
                ) : (
                  staff.map((nv) => {
                    const isWorking = nv.TrangThaiLamViec === 'Đang làm việc';
                    return (
                      <tr key={nv.MaNhanVien} className="hover:bg-surface-subtle">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                          {nv.MaNhanVien}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {nv.HoTen}
                        </td>
                        <td className="px-4 py-3 text-slate-700 tabular-nums">{nv.SoDienThoai}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {nv.SoCCCD}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">
                          {nv.TenDangNhap}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getRoleBadge(
                              nv.VaiTro
                            )}`}
                          >
                            {nv.VaiTro}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              isWorking
                                ? 'bg-emerald-50 text-emerald-ink border-emerald-200'
                                : 'bg-rose-50 text-danger-ink border-rose-200'
                            }`}
                          >
                            {nv.TrangThaiLamViec}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={togglingId === nv.MaNhanVien}
                            onClick={() => setConfirmStaff(nv)}
                            className={`inline-flex items-center gap-1 min-h-[32px] rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                              isWorking
                                ? 'border-rose-200 bg-rose-50 text-danger-ink hover:bg-rose-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-ink hover:bg-emerald-100'
                            }`}
                          >
                            {isWorking ? (
                              <>
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                Khóa tài khoản
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                                Mở khóa
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: NHẬT KÝ THAO TÁC */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-96">
              <label htmlFor="audit-log-search" className="sr-only">
                Tìm kiếm nhật ký thao tác
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="audit-log-search"
                name="logSearch"
                type="search"
                autoComplete="off"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Tìm theo nhân viên, hành động, mã đối tượng, chi tiết…"
                className="evo-input pl-9 pr-3"
              />
            </div>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              Hiển thị {filteredLogs.length} / {auditLogs.length} bản ghi gần nhất
            </span>
          </div>

          <div className="evo-card overflow-hidden">
            <div
              tabIndex={0}
              role="region"
              aria-label="Bảng nhật ký thao tác hệ thống"
              className="overflow-x-auto"
            >
              <table className="w-full min-w-[880px] text-left text-sm">
                <thead className="bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">ID</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Thời điểm</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Người thực hiện</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Hành động</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Đối tượng</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Chi tiết thay đổi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-600">
                        Không có bản ghi nhật ký nào khớp từ khóa.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr key={log.MaNhatKy} className="hover:bg-surface-subtle">
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          #{log.MaNhatKy}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDateTime(log.ThoiDiemThaoTac)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">
                            {log.TenNhanVien}
                          </p>
                          <span
                            className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${getRoleBadge(
                              log.VaiTro
                            )}`}
                          >
                            {log.VaiTro}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-primary">
                          {log.HanhDong}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                          {log.DoiTuongTacDong}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-700 max-w-md">
                          {log.ChiTietThayDoi || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL THÊM NHÂN VIÊN MỚI */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Thêm tài khoản nhân viên mới"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateStaff} className="p-5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="staff-new-id"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mã nhân viên (tùy chọn)
              </label>
              <input
                id="staff-new-id"
                name="maNhanVien"
                type="text"
                autoComplete="off"
                value={staffForm.maNhanVien}
                onChange={(e) =>
                  setStaffForm((p) => ({ ...p, maNhanVien: e.target.value }))
                }
                placeholder="Để trống để tự sinh"
                className="evo-input"
              />
            </div>
            <div>
              <label
                htmlFor="staff-new-role"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Vai trò
              </label>
              <select
                id="staff-new-role"
                name="vaiTro"
                value={staffForm.vaiTro}
                onChange={(e) =>
                  setStaffForm((p) => ({ ...p, vaiTro: e.target.value }))
                }
                className="evo-input font-medium"
              >
                <option value="Nhân viên tại quầy">Nhân viên tại quầy</option>
                <option value="Nhân viên giao hàng">Nhân viên giao hàng</option>
                <option value="Chủ tiệm">Chủ tiệm</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="staff-new-name"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Họ và tên
            </label>
            <input
              id="staff-new-name"
              name="hoTen"
              type="text"
              required
              autoComplete="off"
              value={staffForm.hoTen}
              onChange={(e) =>
                setStaffForm((p) => ({ ...p, hoTen: e.target.value }))
              }
              placeholder="Nguyễn Văn A"
              className="evo-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="staff-new-phone"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Số điện thoại
              </label>
              <input
                id="staff-new-phone"
                name="soDienThoai"
                type="tel"
                required
                autoComplete="off"
                value={staffForm.soDienThoai}
                onChange={(e) =>
                  setStaffForm((p) => ({ ...p, soDienThoai: e.target.value }))
                }
                placeholder="0912345678"
                className="evo-input"
              />
            </div>
            <div>
              <label
                htmlFor="staff-new-cccd"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Số CCCD
              </label>
              <input
                id="staff-new-cccd"
                name="soCCCD"
                type="text"
                required
                autoComplete="off"
                value={staffForm.soCCCD}
                onChange={(e) =>
                  setStaffForm((p) => ({ ...p, soCCCD: e.target.value }))
                }
                placeholder="001200012345"
                className="evo-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="staff-new-username"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Tên đăng nhập
              </label>
              <input
                id="staff-new-username"
                name="tenDangNhap"
                type="text"
                required
                autoComplete="off"
                value={staffForm.tenDangNhap}
                onChange={(e) =>
                  setStaffForm((p) => ({ ...p, tenDangNhap: e.target.value }))
                }
                placeholder="nv_quay02"
                className="evo-input"
              />
            </div>
            <div>
              <label
                htmlFor="staff-new-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mật khẩu khởi tạo
              </label>
              <input
                id="staff-new-password"
                name="matKhau"
                type="password"
                required
                autoComplete="off"
                value={staffForm.matKhau}
                onChange={(e) =>
                  setStaffForm((p) => ({ ...p, matKhau: e.target.value }))
                }
                placeholder="••••••"
                className="evo-input"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-soft">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={creating}
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              {creating ? 'Đang tạo…' : 'Tạo tài khoản'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmStaff)}
        onClose={() => setConfirmStaff(null)}
        onConfirm={() => handleToggleStaffStatus(confirmStaff)}
        title={
          confirmStaff?.TrangThaiLamViec === 'Đang làm việc'
            ? 'Khóa tài khoản nhân viên'
            : 'Mở khóa tài khoản nhân viên'
        }
        description={
          confirmStaff?.TrangThaiLamViec === 'Đang làm việc'
            ? 'Nhân viên bị khóa sẽ không thể đăng nhập và thao tác trên hệ thống nữa.'
            : 'Tài khoản nhân viên sẽ được kích hoạt trở lại để đăng nhập làm việc.'
        }
        variant={
          confirmStaff?.TrangThaiLamViec === 'Đang làm việc' ? 'danger' : 'primary'
        }
        confirmLabel={
          confirmStaff?.TrangThaiLamViec === 'Đang làm việc'
            ? 'Xác nhận khóa'
            : 'Xác nhận mở khóa'
        }
        loading={Boolean(confirmStaff && togglingId === confirmStaff.MaNhanVien)}
        details={
          confirmStaff
            ? [
                {
                  label: 'Mã NV / Họ tên',
                  value: `${confirmStaff.MaNhanVien} • ${confirmStaff.HoTen}`,
                },
                {
                  label: 'Tên đăng nhập / Vai trò',
                  value: `${confirmStaff.TenDangNhap} (${confirmStaff.VaiTro})`,
                },
              ]
            : []
        }
      />
    </div>
  );
}
