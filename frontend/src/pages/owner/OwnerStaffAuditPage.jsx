import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, History, Plus, RefreshCw, Search, Shield, Users } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../../api/client';
import ConfirmModal from '../../components/ConfirmModal';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { formatDateTime } from '../../utils/format';

const EMPTY_STAFF = {
  hoTen: '',
  soDienThoai: '',
  soCCCD: '',
  tenDangNhap: '',
  matKhau: '',
  vaiTro: 'Nhân viên tại quầy',
};

const AUDIT_PAGE_SIZE = 15;

export default function OwnerStaffAuditPage() {
  const cachedStaff = peekGetCacheData('/admin/staff');
  const cachedLogs = peekGetCacheData('/admin/audit-logs');

  const [tab, setTab] = useState('staff');
  const [staff, setStaff] = useState(() => (Array.isArray(cachedStaff) ? cachedStaff : []));
  const [logs, setLogs] = useState(() => (Array.isArray(cachedLogs) ? cachedLogs : []));
  const [loading, setLoading] = useState(() => !Array.isArray(cachedStaff));
  const [saving, setSaving] = useState(false);
  const [busyStaffId, setBusyStaffId] = useState('');
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState(EMPTY_STAFF);

  const [statusConfirm, setStatusConfirm] = useState(null); // { nv, nextStatus }
  const [statusError, setStatusError] = useState('');

  // Audit log filters & pagination
  const [auditSearch, setAuditSearch] = useState('');
  const [auditAction, setAuditAction] = useState('ALL');
  const [auditPage, setAuditPage] = useState(1);

  const loadData = useCallback(
    async (force = false) => {
      const targetUrl = tab === 'staff' ? '/admin/staff' : '/admin/audit-logs';
      const cached = !force ? peekGetCacheData(targetUrl) : undefined;
      if (Array.isArray(cached)) {
        if (tab === 'staff') setStaff(cached);
        else setLogs(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }
      try {
        if (tab === 'staff') {
          const list = await api.get('/admin/staff', { forceRefresh: force });
          setStaff(Array.isArray(list) ? list : []);
        } else {
          const list = await api.get('/admin/audit-logs', { forceRefresh: force });
          setLogs(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        setLoading(false);
      }
    },
    [tab]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const auditActions = useMemo(() => {
    const set = new Set(logs.map((l) => l.HanhDong).filter(Boolean));
    return Array.from(set).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (auditAction !== 'ALL' && l.HanhDong !== auditAction) return false;
      if (!q) return true;
      return (
        String(l.TenNhanVien || '').toLowerCase().includes(q) ||
        String(l.HanhDong || '').toLowerCase().includes(q) ||
        String(l.DoiTuongTacDong || '').toLowerCase().includes(q) ||
        String(l.ChiTietThayDoi || '').toLowerCase().includes(q)
      );
    });
  }, [logs, auditAction, auditSearch]);

  const auditTotalPages = Math.max(1, Math.ceil(filteredLogs.length / AUDIT_PAGE_SIZE));
  const safeAuditPage = Math.min(auditPage, auditTotalPages);
  const pagedLogs = useMemo(() => {
    const start = (safeAuditPage - 1) * AUDIT_PAGE_SIZE;
    return filteredLogs.slice(start, start + AUDIT_PAGE_SIZE);
  }, [filteredLogs, safeAuditPage]);

  useEffect(() => {
    setAuditPage(1);
  }, [auditSearch, auditAction]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setCreateError('');
    try {
      await api.post('/admin/staff', {
        hoTen: form.hoTen.trim(),
        soDienThoai: form.soDienThoai.trim(),
        soCCCD: form.soCCCD.trim(),
        tenDangNhap: form.tenDangNhap.trim(),
        matKhau: form.matKhau,
        vaiTro: form.vaiTro,
      });
      setCreateOpen(false);
      setForm(EMPTY_STAFF);
      setBanner({ type: 'success', message: 'Đã thêm nhân viên mới.' });
      await loadData(true);
    } catch (err) {
      setCreateError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusConfirm) return;
    const { nv, nextStatus } = statusConfirm;
    setBusyStaffId(nv.MaNhanVien);
    setStatusError('');
    try {
      await api.patch(`/admin/staff/${nv.MaNhanVien}/status`, {
        trangThaiLamViec: nextStatus,
      });
      setStatusConfirm(null);
      setBanner({ type: 'success', message: `Đã chuyển ${nv.HoTen} sang ${nextStatus}.` });
      await loadData(true);
    } catch (err) {
      setStatusError(getErrorMessage(err));
    } finally {
      setBusyStaffId('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Shield aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Nhân sự & Nhật ký</h1>
        </div>
        <div className="flex items-center gap-2">
          {tab === 'staff' && (
            <button
              type="button"
              onClick={() => {
                setCreateError('');
                setCreateOpen(true);
              }}
              className="evo-btn-primary px-3.5 py-2 text-xs"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Thêm nhân viên
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => loadData(true)}
            className="evo-btn-secondary px-3 py-2 text-xs"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: '', message: '' })}
      />

      <div role="group" aria-label="Chọn mục quản trị nhân sự" className="flex gap-1.5 border-b border-border-subtle pb-2">
        <button
          type="button"
          aria-pressed={tab === 'staff'}
          onClick={() => setTab('staff')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            tab === 'staff' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Users aria-hidden="true" className="h-4 w-4" />
          Nhân sự ({staff.length})
        </button>
        <button
          type="button"
          aria-pressed={tab === 'audit'}
          onClick={() => setTab('audit')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            tab === 'audit' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <History aria-hidden="true" className="h-4 w-4" />
          Nhật ký thao tác
        </button>
      </div>

      {tab === 'staff' ? (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã NV</th>
                <th className="px-3 py-2.5">Họ tên</th>
                <th className="px-3 py-2.5">SĐT / CCCD</th>
                <th className="px-3 py-2.5">Tài khoản</th>
                <th className="px-3 py-2.5">Vai trò</th>
                <th className="px-3 py-2.5">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading && staff.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                    Đang tải danh sách nhân sự…
                  </td>
                </tr>
              )}
              {staff.map((nv) => (
                <tr key={nv.MaNhanVien} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
                    {nv.MaNhanVien}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-ink">{nv.HoTen}</td>
                  <td className="px-3 py-2.5 text-xs tabular-nums whitespace-nowrap">
                    <div>{nv.SoDienThoai}</div>
                    <div className="text-slate-500">{nv.SoCCCD}</div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-primary whitespace-nowrap">{nv.TenDangNhap}</td>
                  <td className="px-3 py-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap">{nv.VaiTro}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {nv.VaiTro === 'Chủ tiệm' ? (
                      <span className="inline-block rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-ink">
                        {nv.TrangThaiLamViec}
                      </span>
                    ) : (
                      <select
                        aria-label={`Trạng thái làm việc của ${nv.HoTen}`}
                        disabled={busyStaffId === nv.MaNhanVien}
                        value={nv.TrangThaiLamViec}
                        onChange={(e) => {
                          const nextStatus = e.target.value;
                          if (nextStatus === nv.TrangThaiLamViec) return;
                          setStatusError('');
                          setStatusConfirm({ nv, nextStatus });
                        }}
                        className="evo-input w-36 py-1 text-base sm:text-xs"
                      >
                        <option value="Đang làm việc">Đang làm việc</option>
                        <option value="Tạm khóa">Tạm khóa</option>
                        <option value="Đã nghỉ việc">Đã nghỉ việc</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && staff.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có dữ liệu nhân sự.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="evo-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  aria-label="Tìm trong nhật ký thao tác"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Tìm nhân viên, đối tượng, chi tiết…"
                  className="evo-input py-1.5 pl-9 text-base sm:text-xs"
                />
              </div>
              <select
                aria-label="Lọc theo hành động"
                value={auditAction}
                onChange={(e) => setAuditAction(e.target.value)}
                className="evo-input w-auto min-w-44 py-1.5 text-base sm:text-xs"
              >
                <option value="ALL">Tất cả hành động ({logs.length})</option>
                {auditActions.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              Hiển thị <strong className="text-ink">{filteredLogs.length}</strong> bản ghi
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Thời điểm</th>
                  <th className="px-3 py-2.5">Nhân viên</th>
                  <th className="px-3 py-2.5">Hành động</th>
                  <th className="px-3 py-2.5">Đối tượng</th>
                  <th className="px-3 py-2.5">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {loading && logs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-500">
                      Đang tải nhật ký thao tác…
                    </td>
                  </tr>
                )}
                {pagedLogs.map((l) => (
                  <tr key={l.MaNhatKy} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateTime(l.ThoiDiemThaoTac)}
                    </td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                      <div className="font-semibold text-ink">{l.TenNhanVien}</div>
                      <div className="text-slate-500">{l.VaiTro}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs font-bold text-primary whitespace-nowrap">
                      {l.HanhDong}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {l.DoiTuongTacDong}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-700 max-w-md break-words">
                      {l.ChiTietThayDoi}
                    </td>
                  </tr>
                ))}
                {!loading && pagedLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-500">
                      Không có bản ghi nhật ký phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {filteredLogs.length > AUDIT_PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface-subtle/50 px-4 py-2.5 text-xs text-slate-600">
              <span className="tabular-nums">
                Trang <strong className="text-ink">{safeAuditPage}</strong> / {auditTotalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeAuditPage <= 1}
                  onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                  className="evo-btn-secondary px-2.5 py-1 text-xs disabled:opacity-45"
                >
                  <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
                  Trước
                </button>
                <button
                  type="button"
                  disabled={safeAuditPage >= auditTotalPages}
                  onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}
                  className="evo-btn-secondary px-2.5 py-1 text-xs disabled:opacity-45"
                >
                  Sau
                  <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(statusConfirm)}
        title="Xác nhận thay đổi trạng thái nhân sự"
        message={
          statusConfirm
            ? `Chuyển trạng thái của nhân viên ${statusConfirm.nv.HoTen} (${statusConfirm.nv.MaNhanVien}) từ "${statusConfirm.nv.TrangThaiLamViec}" sang "${statusConfirm.nextStatus}"?${
                statusConfirm.nextStatus !== 'Đang làm việc'
                  ? ' Tài khoản sẽ bị chặn đăng nhập ngay lập tức.'
                  : ''
              }`
            : ''
        }
        confirmLabel="Xác nhận đổi trạng thái"
        danger={statusConfirm?.nextStatus !== 'Đang làm việc'}
        busy={Boolean(busyStaffId)}
        error={statusError}
        onConfirm={handleConfirmStatusChange}
        onClose={() => {
          setStatusError('');
          setStatusConfirm(null);
        }}
      />

      <Modal
        open={createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        closeDisabled={saving}
        title="Thêm nhân viên"
        error={createError}
        onClearError={() => setCreateError('')}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label htmlFor="stf-name" className="mb-1 block text-xs font-bold text-slate-700">
              Họ tên *
            </label>
            <input
              id="stf-name"
              type="text"
              required
              maxLength={100}
              value={form.hoTen}
              onChange={(e) => setForm({ ...form, hoTen: e.target.value })}
              className="evo-input text-base sm:text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="stf-phone" className="mb-1 block text-xs font-bold text-slate-700">
                Số điện thoại *
              </label>
              <input
                id="stf-phone"
                type="tel"
                required
                maxLength={15}
                value={form.soDienThoai}
                onChange={(e) => setForm({ ...form, soDienThoai: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="stf-cccd" className="mb-1 block text-xs font-bold text-slate-700">
                Số CCCD *
              </label>
              <input
                id="stf-cccd"
                type="text"
                required
                maxLength={20}
                value={form.soCCCD}
                onChange={(e) => setForm({ ...form, soCCCD: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="stf-user" className="mb-1 block text-xs font-bold text-slate-700">
                Tên đăng nhập *
              </label>
              <input
                id="stf-user"
                type="text"
                required
                maxLength={50}
                value={form.tenDangNhap}
                onChange={(e) => setForm({ ...form, tenDangNhap: e.target.value })}
                className="evo-input text-base sm:text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="stf-pass" className="mb-1 block text-xs font-bold text-slate-700">
                Mật khẩu *
              </label>
              <input
                id="stf-pass"
                type="password"
                required
                minLength={6}
                maxLength={100}
                value={form.matKhau}
                onChange={(e) => setForm({ ...form, matKhau: e.target.value })}
                className="evo-input text-base sm:text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="stf-role" className="mb-1 block text-xs font-bold text-slate-700">
              Vai trò *
            </label>
            <select
              id="stf-role"
              value={form.vaiTro}
              onChange={(e) => setForm({ ...form, vaiTro: e.target.value })}
              className="evo-input text-base sm:text-sm"
            >
              <option value="Nhân viên tại quầy">Nhân viên tại quầy</option>
              <option value="Nhân viên giao hàng">Nhân viên giao hàng</option>
              <option value="Chủ tiệm">Chủ tiệm</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setCreateOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu…' : 'Thêm'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
