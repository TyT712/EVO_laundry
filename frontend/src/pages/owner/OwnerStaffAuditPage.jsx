import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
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
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'Nhân viên tại quầy':
        return 'bg-sky-100 text-sky-800 border-sky-200';
      case 'Nhân viên giao hàng':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Quản lý Nhân sự & Nhật ký Thao tác
          </h1>
          <p className="text-sm text-slate-500">
            Quản trị tài khoản 3 vai trò (Chủ tiệm, Nhân viên tại quầy, Nhân viên giao hàng) và truy vết lịch sử Trigger trong NHATKYTHAOTAC.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      {/* 2 Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
              activeTab === 'staff'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Users className="h-4 w-4" />
            Nhân sự 3 vai trò ({staff.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <History className="h-4 w-4" />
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Thêm nhân viên mới
          </button>
        )}
      </div>

      {/* TAB 1: NHÂN SỰ */}
      {activeTab === 'staff' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Mã NV</th>
                  <th className="px-4 py-3 font-semibold">Họ và tên</th>
                  <th className="px-4 py-3 font-semibold">Số điện thoại</th>
                  <th className="px-4 py-3 font-semibold">Số CCCD</th>
                  <th className="px-4 py-3 font-semibold">Tên đăng nhập</th>
                  <th className="px-4 py-3 font-semibold">Vai trò</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      {loading ? 'Đang tải danh sách nhân sự...' : 'Chưa có nhân viên nào.'}
                    </td>
                  </tr>
                ) : (
                  staff.map((nv) => {
                    const isWorking = nv.TrangThaiLamViec === 'Đang làm việc';
                    return (
                      <tr key={nv.MaNhanVien} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                          {nv.MaNhanVien}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {nv.HoTen}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{nv.SoDienThoai}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {nv.SoCCCD}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700">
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
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-rose-100 text-rose-700 border-rose-200'
                            }`}
                          >
                            {nv.TrangThaiLamViec}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={togglingId === nv.MaNhanVien}
                            onClick={() => handleToggleStaffStatus(nv)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                              isWorking
                                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {isWorking ? (
                              <>
                                <Lock className="h-3.5 w-3.5" />
                                Khóa tài khoản
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3.5 w-3.5" />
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
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Tìm theo nhân viên, hành động, mã đối tượng, chi tiết..."
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <span className="text-xs font-medium text-slate-500">
              Hiển thị {filteredLogs.length} / {auditLogs.length} bản ghi gần nhất
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">ID</th>
                    <th className="px-4 py-3 font-semibold">Thời điểm</th>
                    <th className="px-4 py-3 font-semibold">Người thực hiện</th>
                    <th className="px-4 py-3 font-semibold">Hành động</th>
                    <th className="px-4 py-3 font-semibold">Đối tượng</th>
                    <th className="px-4 py-3 font-semibold">Chi tiết thay đổi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        Không có bản ghi nhật ký nào khớp từ khóa.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr key={log.MaNhatKy} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">
                          #{log.MaNhatKy}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {formatDateTime(log.ThoiDiemThaoTac)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">
                            {log.TenNhanVien}
                          </p>
                          <span
                            className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getRoleBadge(
                              log.VaiTro
                            )}`}
                          >
                            {log.VaiTro}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-blue-700">
                          {log.HanhDong}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                          {log.DoiTuongTacDong}
                        </td>
                        <td className="px-4 py-3 text-xs sm:text-sm text-slate-600 max-w-md">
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
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Plus className="h-5 w-5 text-sky-600" />
                <h3 className="text-lg font-bold text-slate-900">
                  Thêm tài khoản nhân viên mới
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mã nhân viên (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={staffForm.maNhanVien}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, maNhanVien: e.target.value }))
                    }
                    placeholder="Để trống để tự sinh"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vai trò
                  </label>
                  <select
                    value={staffForm.vaiTro}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, vaiTro: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                  >
                    <option value="Nhân viên tại quầy">Nhân viên tại quầy</option>
                    <option value="Nhân viên giao hàng">Nhân viên giao hàng</option>
                    <option value="Chủ tiệm">Chủ tiệm</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên
                </label>
                <input
                  type="text"
                  required
                  value={staffForm.hoTen}
                  onChange={(e) =>
                    setStaffForm((p) => ({ ...p, hoTen: e.target.value }))
                  }
                  placeholder="Nguyễn Văn A"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    required
                    value={staffForm.soDienThoai}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, soDienThoai: e.target.value }))
                    }
                    placeholder="0912345678"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số CCCD
                  </label>
                  <input
                    type="text"
                    required
                    value={staffForm.soCCCD}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, soCCCD: e.target.value }))
                    }
                    placeholder="001200012345"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên đăng nhập
                  </label>
                  <input
                    type="text"
                    required
                    value={staffForm.tenDangNhap}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, tenDangNhap: e.target.value }))
                    }
                    placeholder="nv_quay02"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mật khẩu khởi tạo
                  </label>
                  <input
                    type="password"
                    required
                    value={staffForm.matKhau}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, matKhau: e.target.value }))
                    }
                    placeholder="••••••"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
                >
                  {creating ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
