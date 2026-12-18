import { useCallback, useEffect, useState } from 'react';
import { History, Plus, RefreshCw, Shield, Users } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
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

export default function OwnerStaffAuditPage() {
  const [tab, setTab] = useState('staff');
  const [staff, setStaff] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_STAFF);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'staff') {
        const list = await api.get('/admin/staff', { forceRefresh: true });
        setStaff(list || []);
      } else {
        const list = await api.get('/admin/audit-logs', { forceRefresh: true });
        setLogs(list || []);
      }
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: '', message: '' });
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
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (nv, nextStatus) => {
    setBanner({ type: '', message: '' });
    try {
      await api.patch(`/admin/staff/${nv.MaNhanVien}/status`, {
        trangThaiLamViec: nextStatus,
      });
      setBanner({ type: 'success', message: `Đã chuyển ${nv.HoTen} sang ${nextStatus}.` });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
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
              onClick={() => setCreateOpen(true)}
              className="evo-btn-primary px-3.5 py-2 text-xs"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Thêm nhân viên
            </button>
          )}
          <button type="button" onClick={loadData} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="flex gap-1.5 border-b border-border-subtle pb-2">
        <button
          type="button"
          onClick={() => setTab('staff')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            tab === 'staff' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Users aria-hidden="true" className="h-4 w-4" />
          Nhân sự ({staff.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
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
              {staff.map((nv) => (
                <tr key={nv.MaNhanVien} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-600">
                    {nv.MaNhanVien}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-ink">{nv.HoTen}</td>
                  <td className="px-3 py-2.5 text-xs tabular-nums">
                    <div>{nv.SoDienThoai}</div>
                    <div className="text-slate-500">{nv.SoCCCD}</div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-primary">{nv.TenDangNhap}</td>
                  <td className="px-3 py-2.5 text-xs font-semibold text-slate-700">{nv.VaiTro}</td>
                  <td className="px-3 py-2.5">
                    {nv.VaiTro === 'Chủ tiệm' ? (
                      <span className="inline-block rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-ink">
                        {nv.TrangThaiLamViec}
                      </span>
                    ) : (
                      <select
                        value={nv.TrangThaiLamViec}
                        onChange={(e) => handleStatusChange(nv, e.target.value)}
                        className="evo-input w-36 py-1 text-xs"
                      >
                        <option value="Đang làm việc">Đang làm việc</option>
                        <option value="Tạm khóa">Tạm khóa</option>
                        <option value="Đã nghỉ việc">Đã nghỉ việc</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="evo-card overflow-x-auto">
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
              {logs.map((l) => (
                <tr key={l.MaNhatKy}>
                  <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600 whitespace-nowrap">
                    {formatDateTime(l.ThoiDiemThaoTac)}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    <div className="font-semibold text-ink">{l.TenNhanVien}</div>
                    <div className="text-slate-500">{l.VaiTro}</div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs font-bold text-primary">
                    {l.HanhDong}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-700">
                    {l.DoiTuongTacDong}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-700 max-w-md break-words">
                    {l.ChiTietThayDoi}
                  </td>
                </tr>
              ))}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có nhật ký.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        title="Thêm nhân viên"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Họ tên *</label>
            <input
              type="text"
              required
              value={form.hoTen}
              onChange={(e) => setForm({ ...form, hoTen: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Số điện thoại *</label>
              <input
                type="tel"
                required
                value={form.soDienThoai}
                onChange={(e) => setForm({ ...form, soDienThoai: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Số CCCD *</label>
              <input
                type="text"
                required
                value={form.soCCCD}
                onChange={(e) => setForm({ ...form, soCCCD: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Tên đăng nhập *</label>
              <input
                type="text"
                required
                value={form.tenDangNhap}
                onChange={(e) => setForm({ ...form, tenDangNhap: e.target.value })}
                className="evo-input text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Mật khẩu *</label>
              <input
                type="password"
                required
                value={form.matKhau}
                onChange={(e) => setForm({ ...form, matKhau: e.target.value })}
                className="evo-input text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Vai trò *</label>
            <select
              value={form.vaiTro}
              onChange={(e) => setForm({ ...form, vaiTro: e.target.value })}
              className="evo-input text-sm"
            >
              <option value="Nhân viên tại quầy">Nhân viên tại quầy</option>
              <option value="Nhân viên giao hàng">Nhân viên giao hàng</option>
              <option value="Chủ tiệm">Chủ tiệm</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu...' : 'Thêm'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
