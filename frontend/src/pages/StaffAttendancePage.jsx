import { useCallback, useEffect, useState } from 'react';
import { BadgeDollarSign, Clock, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import StatusBanner from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate, formatDateTime, getRealtimeShift } from '../utils/format';

const SHIFTS = [
  { id: 'CA_SANG', label: 'Ca sáng (07:00–12:00)' },
  { id: 'CA_CHIEU', label: 'Ca chiều (12:00–17:00)' },
  { id: 'CA_TOI', label: 'Ca tối (17:00–22:00)' },
];

function getCurrentMonth() {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default function StaffAttendancePage() {
  const { user } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);
  const [shiftId, setShiftId] = useState(() => getRealtimeShift().maCa || 'CA_SANG');
  const [note, setNote] = useState('');
  const [rows, setRows] = useState([]);
  const [slips, setSlips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [attRes, payRes] = await Promise.all([
        api.get(`/api/finance/attendance?thangNam=${encodeURIComponent(selectedMonth)}`, {
          skipCache: true,
        }),
        api.get(`/api/finance/payroll?thangNam=${encodeURIComponent(selectedMonth)}`, {
          skipCache: true,
        }),
      ]);
      setRows(Array.isArray(attRes) ? attRes : []);
      setSlips(payRes?.slips ?? []);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu chấm công.');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCheckIn = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/finance/attendance/check-in', { maCa: shiftId, ghiChu: note });
      setNote('');
      setSuccess('Chấm công vào ca thành công!');
      await loadData();
    } catch (err) {
      setError(err.message || 'Không thể chấm công vào ca.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async (maChamCong) => {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.post(`/api/finance/attendance/${maChamCong}/check-out`, {});
      setSuccess('Đã ghi nhận giờ ra ca!');
      await loadData();
    } catch (err) {
      setError(err.message || 'Không thể chấm công ra ca.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Chấm công & Phiếu lương cá nhân</h1>
          <p className="text-sm text-slate-600">
            {user?.HoTen} ({user?.VaiTro}) — Chấm công 3 ca và xem phiếu lương đã duyệt.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
          />
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && <StatusBanner type="error" message={error} onDismiss={() => setError('')} />}
      {success && <StatusBanner type="success" message={success} onDismiss={() => setSuccess('')} />}

      <form
        onSubmit={handleCheckIn}
        className="rounded-2xl border border-border-subtle bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-end gap-3"
      >
        <div className="flex-1">
          <label className="block text-xs font-bold text-slate-700 mb-1">Ca làm việc hôm nay</label>
          <select
            value={shiftId}
            onChange={(e) => setShiftId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            {SHIFTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú vào ca (nếu có)..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <LogIn className="h-4 w-4" />
          <span>Chấm công Vào ca</span>
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-border-subtle bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-extrabold text-ink">Lịch sử chấm công tháng {selectedMonth}</h2>
          </div>
          {rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Chưa có dữ liệu chấm công.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {rows.map((r) => (
                <div key={r.MaChamCong} className="p-4 flex items-center justify-between gap-3">
                  <div className="text-xs space-y-0.5">
                    <p className="font-bold text-sm text-ink">
                      {formatDate(r.NgayLamViec)} · {r.TenCa}
                    </p>
                    <p className="text-slate-600">
                      Vào: {formatDateTime(r.GioVao)} | Ra:{' '}
                      {r.GioRa ? formatDateTime(r.GioRa) : 'Chưa ra ca'}
                    </p>
                    <p className="text-slate-500">
                      Trạng thái: <strong>{r.TrangThaiCong}</strong>
                      {Number(r.SoPhutDiTre) > 0 ? ` (trễ ${r.SoPhutDiTre} phút)` : ''}
                    </p>
                  </div>
                  {!r.GioRa && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCheckOut(r.MaChamCong)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Ra ca</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border-subtle bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-extrabold text-ink flex items-center gap-2">
            <BadgeDollarSign className="h-4 w-4 text-emerald-600" />
            <span>Phiếu lương tháng {selectedMonth}</span>
          </h2>
          {slips.length === 0 ? (
            <p className="text-xs text-slate-500">
              Phiếu lương tháng này chưa được Chủ tiệm duyệt.
            </p>
          ) : (
            slips.map((s) => (
              <div key={s.MaBangLuong} className="space-y-1.5 text-xs tabular-nums">
                <p className="font-bold text-emerald-700">Trạng thái: {s.TrangThaiDuyet}</p>
                <div className="flex justify-between">
                  <span>Số ca / Lượt ship</span>
                  <strong>
                    {s.SoCaLam} ca · {s.SoLuotShipHoanThanh} ship
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Lương cơ bản + Theo ca</span>
                  <strong>{formatCurrency(Number(s.LuongCoBan) + Number(s.LuongTheoCa))}</strong>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Hoa hồng + Thưởng</span>
                  <strong>+{formatCurrency(Number(s.TienHoaHong) + Number(s.ThuongKhac))}</strong>
                </div>
                <div className="flex justify-between text-rose-700">
                  <span>Khấu trừ</span>
                  <strong>
                    -{formatCurrency(Number(s.KhauTruChenhLechKet) + Number(s.KhauTruKhac))}
                  </strong>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-primary">
                  <span>Thực lĩnh</span>
                  <span>{formatCurrency(s.TongThucLinh)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
