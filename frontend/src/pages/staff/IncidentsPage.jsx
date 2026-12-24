import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function IncidentsPage() {
  const { user } = useAuth();
  const owner = user.VaiTro === 'Chủ tiệm';
  const [params, setParams] = useSearchParams();
  const pending = params.get('status') === 'pending';
  const [create, setCreate] = useState(false);
  const [createError, setCreateError] = useState('');
  async function createIncident(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setCreateError('');
    try {
      await api.post('/incidents', { ...values, mucTienBoiThuong: Number(values.mucTienBoiThuong) });
      setCreate(false);
      await loadIncidents();
    } catch (error) { setCreateError(error.message); }
    finally { setSaving(false); }
  }
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [target, setTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('Đã duyệt');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.get('/incidents', { forceRefresh: true });
      setIncidents(list || []);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      await api.patch(`/incidents/${target.MaSuCo}`, {
        trangThaiMoi: nextStatus,
        mucTienBoiThuong: Number(amount || 0),
      });
      setTarget(null);
      setBanner({ type: 'success', message: `Đã cập nhật sự cố ${target.MaSuCo} → ${nextStatus}.` });
      await loadIncidents();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <AlertTriangle aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Sự cố & Bồi thường</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="evo-btn-primary" onClick={() => { setCreateError(''); setCreate(true); }}>Lập sự cố</button>
          <button type="button" onClick={loadIncidents} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="flex gap-2">
        <button className="evo-btn-secondary" aria-pressed={!pending} onClick={() => setParams({})}>Tất cả</button>
        <button className="evo-btn-secondary" aria-pressed={pending} onClick={() => setParams({ tab: 'incidents', status: 'pending' })}>Chờ duyệt</button>
      </div>
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã sự cố</th>
                <th className="px-3 py-2.5">Đơn / Khách hàng</th>
                <th className="px-3 py-2.5">Hạng mục & Nguyên nhân</th>
                <th className="px-3 py-2.5 text-right">Bồi thường</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {incidents.filter((sc) => !pending || sc.TrangThaiXuLy === 'Chờ duyệt').map((sc) => (
                <tr key={sc.MaSuCo} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5">
                    <div className="font-mono text-xs font-bold text-primary">{sc.MaSuCo}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {formatDateTime(sc.ThoiDiemGhiNhan)}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-mono text-xs font-semibold">{sc.MaDonGiat}</div>
                    <div className="text-xs text-slate-600">{sc.TenKhachHang}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    <div className="font-semibold text-ink">{sc.HangMucHuHong}</div>
                    <div className="text-slate-500">{sc.MoTaNguyenNhan}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                    <div>{formatCurrency(sc.MucTienBoiThuong)}</div>
                    <div className="text-[11px] font-normal text-slate-500">
                      Trần: {formatCurrency(Number(sc.TongTienDichVu || 0) * 10)}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        sc.TrangThaiXuLy === 'Đã bồi thường'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                          : sc.TrangThaiXuLy === 'Đã duyệt'
                          ? 'border-sky-300 bg-sky-50 text-primary'
                          : sc.TrangThaiXuLy === 'Chờ duyệt'
                          ? 'border-amber-300 bg-amber-50 text-amber-ink'
                          : 'border-rose-300 bg-rose-50 text-danger-ink'
                      }`}
                    >
                      {sc.TrangThaiXuLy}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {owner && (sc.TrangThaiXuLy === 'Chờ duyệt' || sc.TrangThaiXuLy === 'Đã duyệt') && (
                      <button
                        type="button"
                        onClick={() => {
                          setTarget(sc);
                          setNextStatus(
                            sc.TrangThaiXuLy === 'Chờ duyệt' ? 'Đã duyệt' : 'Đã bồi thường'
                          );
                          setAmount(String(sc.MucTienBoiThuong || 0));
                        }}
                        className="evo-btn-primary px-2.5 py-1 text-xs"
                      >
                        Xử lý
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && incidents.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có hồ sơ sự cố.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      <Modal open={create} title="Lập sự cố" closeDisabled={saving} onClose={() => setCreate(false)}>
        <form className="space-y-3 p-5" onSubmit={createIncident}>
          <StatusBanner type="error" message={createError} />
          <label className="block">Mã đơn giặt<input className="evo-input" name="maDonGiat" required maxLength={20} defaultValue={params.get('order') || ''} /></label>
          <label className="block">Hạng mục hư hỏng<input className="evo-input" name="hangMucHuHong" required maxLength={100} /></label>
          <label className="block">Nguyên nhân<textarea className="evo-input" name="moTaNguyenNhan" required maxLength={500} /></label>
          <label className="block">Bồi thường đề xuất<input className="evo-input" name="mucTienBoiThuong" type="number" min="0" defaultValue="0" /></label>
          <button className="evo-btn-primary" disabled={saving}>Lưu sự cố</button>
        </form>
      </Modal>

      <Modal
        open={Boolean(target)}
        onClose={() => !saving && setTarget(null)}
        title={target ? `Xử lý sự cố ${target.MaSuCo}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdate} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Trạng thái mới</label>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="evo-input text-sm"
            >
              <option value="Đã duyệt">Đã duyệt</option>
              <option value="Đã bồi thường">Đã bồi thường</option>
              <option value="Từ chối">Từ chối</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Mức bồi thường (tối đa {formatCurrency(Number(target?.TongTienDichVu || 0) * 10)})
            </label>
            <input
              type="number"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="evo-input text-sm tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setTarget(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu...' : 'Xác nhận'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
