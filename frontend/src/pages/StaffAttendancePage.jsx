import { targetPath } from '../config/appTarget';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, LogIn, LogOut, RefreshCw, Wallet } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import StatusBanner from '../components/StatusBanner';
import { formatCurrency, formatDate, formatDateTime, getHueMonthString, getRealtimeShift } from '../utils/format';

const SHIFTS = [
  { maCa: 'CA_SANG', label: 'Ca sáng (07:00–12:00)' },
  { maCa: 'CA_CHIEU', label: 'Ca chiều (12:00–17:00)' },
  { maCa: 'CA_TOI', label: 'Ca tối (17:00–22:00)' },
];

export default function StaffAttendancePage() {
  const [month, setMonth] = useState(getHueMonthString);
  const [selectedShift, setSelectedShift] = useState(() => getRealtimeShift().maCa);
  const [attendance, setAttendance] = useState([]);
  const [currentAttendance, setCurrentAttendance] = useState([]);
  const [payroll, setPayroll] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const currentMonth = getHueMonthString();
      const [attRes, payRes, currentRes] = await Promise.all([
        api.get('/finance/attendance', { params: { month }, forceRefresh: true }),
        api.get('/finance/payroll', { params: { month }, forceRefresh: true }),
        month === currentMonth ? null : api.get('/finance/attendance', { params: { month: currentMonth }, forceRefresh: true }),
      ]);
      setAttendance(attRes || []);
      setCurrentAttendance(currentRes ?? attRes ?? []);
      setPayroll(payRes || []);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeSession = currentAttendance.find((a) => a.GioVao && !a.GioRa);

  const handleCheckIn = async () => {
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post('/finance/attendance/check-in', { maCa: selectedShift });
      setBanner({ type: 'success', message: 'Đã chấm công vào ca.' });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async (maCaLamViec) => {
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/finance/attendance/${maCaLamViec}/check-out`, {});
      setBanner({ type: 'success', message: 'Đã chấm công ra ca.' });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const myPayroll = payroll[0] || null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Chấm công & Phiếu lương</h1>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="evo-input w-40 text-xs tabular-nums"
          />
          <button type="button" onClick={loadData} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chấm công vào/ra ca */}
        <div className="evo-card p-5 space-y-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-600">
            Chấm công 3 ca
          </h2>

          {activeSession ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4">
              <div className="text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-emerald-ink">{activeSession.TenCa}</span>
                  {activeSession.TrangThaiChotCa === 'Đang mở' && (
                    <span className="rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-primary">
                      Đang giữ két
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-600 tabular-nums">
                  Vào lúc {formatDateTime(activeSession.GioVao)}
                </div>
              </div>
              {activeSession.TrangThaiChotCa === 'Đang mở' ? (
                <Link to={targetPath('/app/shifts')} className="evo-btn-primary px-4 py-2 text-sm">
                  Chốt ca
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCheckOut(activeSession.MaCaLamViec)}
                  className="evo-btn-primary px-4 py-2 text-sm"
                >
                  <LogOut aria-hidden="true" className="h-4 w-4" />
                  Ra ca
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedShift}
                onChange={(e) => setSelectedShift(e.target.value)}
                className="evo-input flex-1 text-sm"
              >
                {SHIFTS.map((s) => (
                  <option key={s.maCa} value={s.maCa}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={handleCheckIn}
                className="evo-btn-primary px-4 py-2 text-sm"
              >
                <LogIn aria-hidden="true" className="h-4 w-4" />
                Vào ca
              </button>
            </div>
          )}
        </div>

        {/* Phiếu lương tháng */}
        <div className="evo-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wide text-slate-600">
              <Wallet aria-hidden="true" className="h-4 w-4 text-primary" />
              Phiếu lương {month}
            </h2>
            {myPayroll && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  myPayroll.TrangThaiChiTra === 'Đã chi trả'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                    : 'border-amber-300 bg-amber-50 text-amber-ink'
                }`}
              >
                {myPayroll.TrangThaiChiTra}
              </span>
            )}
          </div>

          {myPayroll ? (
            <div className="space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Lương cơ bản</span>
                <span className="font-semibold">{formatCurrency(myPayroll.LuongCoBan)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Lương theo ca ({myPayroll.SoCaLam} ca)</span>
                <span className="font-semibold">{formatCurrency(myPayroll.LuongTheoCa)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Hoa hồng (
                  {myPayroll.VaiTro === 'Nhân viên giao hàng'
                    ? `${myPayroll.SoLuotShipHoanThanh} lượt`
                    : `${myPayroll.SoDonLapThanhToan} đơn`}
                  )
                </span>
                <span className="font-semibold text-emerald-ink">
                  +{formatCurrency(myPayroll.TienHoaHong)}
                </span>
              </div>
              {Number(myPayroll.KhauTruChenhLechKet) > 0 && (
                <div className="flex justify-between text-danger-ink">
                  <span>Khấu trừ thiếu két</span>
                  <span className="font-semibold">
                    -{formatCurrency(myPayroll.KhauTruChenhLechKet)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-border-subtle pt-2 text-base font-extrabold text-primary">
                <span>Thực lĩnh</span>
                <span>
                  {formatCurrency(
                    myPayroll.TrangThaiChiTra === 'Đã chi trả'
                      ? myPayroll.SoTienDaChiTra
                      : myPayroll.TongThucLinh
                  )}
                </span>
              </div>
            </div>
          ) : (
            <p className="py-4 text-sm text-slate-500">Chưa có dữ liệu lương tháng {month}.</p>
          )}
        </div>
      </div>

      {/* Lịch sử chấm công */}
      <div className="evo-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Ngày</th>
              <th className="px-3 py-2.5">Ca</th>
              <th className="px-3 py-2.5">Giờ vào</th>
              <th className="px-3 py-2.5">Giờ ra</th>
              <th className="px-3 py-2.5 text-right">Đi trễ</th>
              <th className="px-3 py-2.5">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {attendance.map((a) => (
              <tr key={a.MaCaLamViec}>
                <td className="px-3 py-2.5 font-medium tabular-nums">
                  {formatDate(a.NgayLamViec)}
                </td>
                <td className="px-3 py-2.5 font-semibold text-ink">{a.TenCa}</td>
                <td className="px-3 py-2.5 text-xs tabular-nums">{formatDateTime(a.GioVao)}</td>
                <td className="px-3 py-2.5 text-xs tabular-nums">
                  {a.GioRa ? formatDateTime(a.GioRa) : '—'}
                </td>
                <td className="px-3 py-2.5 text-right text-xs tabular-nums">
                  {Number(a.SoPhutDiTre) > 0 ? (
                    <span className="font-bold text-amber-ink">{a.SoPhutDiTre} phút</span>
                  ) : (
                    '0'
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                      a.TrangThaiCong === 'Đúng giờ'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                        : a.TrangThaiCong === 'Đi trễ'
                        ? 'border-amber-300 bg-amber-50 text-amber-ink'
                        : 'border-slate-300 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {a.TrangThaiCong}
                  </span>
                </td>
              </tr>
            ))}
            {!loading && attendance.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                  Chưa có bản ghi chấm công.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
