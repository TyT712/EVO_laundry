import { useCallback, useEffect, useState } from 'react';
import { Clock, Lock, Play } from 'lucide-react';
import { api } from '../../api/client';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import { EmptyState, PageLoader } from '../../components/PageState';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDate,
  formatTime,
  getRealtimeShift,
  getShiftStatusBadge,
} from '../../utils/format';

export default function PosShiftsPage() {
  const [catalog, setCatalog] = useState([]);
  const [currentShift, setCurrentShift] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: 'info', message: '' });

  const [selectedMaCa, setSelectedMaCa] = useState(() => getRealtimeShift().maCa);
  const [closeOpen, setCloseOpen] = useState(false);
  const [actualCash, setActualCash] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cat, cur, list] = await Promise.all([
        api.get('/api/shifts/catalog'),
        api.get('/api/shifts/current', { forceRefresh: true }),
        api.get('/api/shifts?paged=1&limit=20', { forceRefresh: true }),
      ]);
      setCatalog(cat || []);
      const openSh = Array.isArray(cur) ? cur[0] ?? null : cur ?? null;
      setCurrentShift(openSh);
      setShifts(list?.items || []);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenShift = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/api/shifts/open', { maCa: selectedMaCa });
      window.dispatchEvent(new Event('evo:shift-updated'));
      await loadData();
      setBanner({ type: 'success', message: 'Đã mở ca làm việc.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (!currentShift) return;
    setBusy(true);
    try {
      await api.post(`/api/shifts/${currentShift.MaCaLamViec}/close`, {
        soTienThucNhan: Number(actualCash || 0),
        ghiChu: closeNote.trim() || null,
      });
      setCloseOpen(false);
      setActualCash('');
      setCloseNote('');
      window.dispatchEvent(new Event('evo:shift-updated'));
      await loadData();
      setBanner({ type: 'success', message: 'Đã chốt ca và bàn giao két.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoader label="Đang tải ca làm việc…" />;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold tracking-tight text-ink">Ca làm việc</h1>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'info', message: '' })}
      />

      {currentShift ? (
        <section className="rounded-2xl border border-emerald-300 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-ink">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-ink">
                    {currentShift.TenCa} · {formatDate(currentShift.NgayLamViec)}
                  </span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getShiftStatusBadge(currentShift.TrangThaiChotCa)}`}>
                    {currentShift.TrangThaiChotCa}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {currentShift.TenNhanVienTrucCa} · Vào ca {formatTime(currentShift.GioVao)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActualCash(String(currentShift.DoanhThuTienMatTinhToan || 0));
                setCloseOpen(true);
              }}
              className="evo-btn-primary"
            >
              <Lock className="h-4 w-4" />
              Chốt ca
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-surface-subtle p-3.5">
              <p className="text-xs text-slate-500">Tiền mặt sổ sách</p>
              <p className="mt-1 text-lg font-extrabold text-ink tabular-nums">
                {formatCurrency(currentShift.DoanhThuTienMatTinhToan)}
              </p>
            </div>
            <div className="rounded-xl bg-surface-subtle p-3.5">
              <p className="text-xs text-slate-500">Chuyển khoản</p>
              <p className="mt-1 text-lg font-extrabold text-primary tabular-nums">
                {formatCurrency(currentShift.DoanhThuChuyenKhoan)}
              </p>
            </div>
            <div className="rounded-xl bg-surface-subtle p-3.5">
              <p className="text-xs text-slate-500">Số đơn đã thu</p>
              <p className="mt-1 text-lg font-extrabold text-ink tabular-nums">
                {currentShift.TongSoDonThuTien}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <form
          onSubmit={handleOpenShift}
          className="rounded-2xl border border-border-subtle bg-white p-5 flex flex-wrap items-end gap-3"
        >
          <div className="min-w-[220px]">
            <label htmlFor="maCa" className="block text-xs font-semibold text-slate-700 mb-1">
              Khung ca
            </label>
            <select
              id="maCa"
              value={selectedMaCa}
              onChange={(e) => setSelectedMaCa(e.target.value)}
              className="evo-input"
            >
              {catalog.map((c) => (
                <option key={c.MaCa} value={c.MaCa}>
                  {c.TenCa} ({formatTime(c.GioBatDau)}–{formatTime(c.GioKetThuc)})
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={busy} className="evo-btn-gradient">
            <Play className="h-4 w-4" />
            Mở ca két
          </button>
        </form>
      )}

      <div className="rounded-2xl border border-border-subtle bg-white overflow-hidden">
        {shifts.length === 0 ? (
          <EmptyState title="Chưa có lịch sử ca" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border-soft text-sm">
              <thead className="bg-surface-subtle text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left">Ngày</th>
                  <th className="px-4 py-3 text-left">Ca</th>
                  <th className="px-4 py-3 text-left">Nhân viên</th>
                  <th className="px-4 py-3 text-right">Theo sổ</th>
                  <th className="px-4 py-3 text-right">Thực nhận</th>
                  <th className="px-4 py-3 text-right">Chênh lệch</th>
                  <th className="px-4 py-3 text-left">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {shifts.map((s) => (
                  <tr key={s.MaCaLamViec} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 text-xs tabular-nums">{formatDate(s.NgayLamViec)}</td>
                    <td className="px-4 py-3 font-semibold">{s.TenCa}</td>
                    <td className="px-4 py-3 text-slate-700">{s.TenNhanVienTrucCa}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatCurrency(s.SoTienTheoSo)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {s.SoTienThucNhan === null ? '—' : formatCurrency(s.SoTienThucNhan)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold tabular-nums ${
                        Number(s.ChenhLechKet) < 0 ? 'text-danger-ink' : 'text-slate-700'
                      }`}
                    >
                      {s.ChenhLechKet === null ? '—' : formatCurrency(s.ChenhLechKet)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getShiftStatusBadge(s.TrangThaiChotCa)}`}>
                        {s.TrangThaiChotCa}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={closeOpen} onClose={() => setCloseOpen(false)} title="Chốt ca" maxWidth="max-w-md">
        <form onSubmit={handleCloseShift} className="space-y-4">
          <div className="flex justify-between rounded-xl bg-surface-subtle px-4 py-3 text-sm">
            <span className="text-slate-600">Tiền mặt theo sổ</span>
            <span className="font-bold tabular-nums">
              {formatCurrency(currentShift?.DoanhThuTienMatTinhToan)}
            </span>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tiền mặt thực nhận *
            </label>
            <MoneyInput value={actualCash} onChange={setActualCash} required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
            <input
              type="text"
              value={closeNote}
              onChange={(e) => setCloseNote(e.target.value)}
              className="evo-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCloseOpen(false)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Xác nhận chốt ca
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
