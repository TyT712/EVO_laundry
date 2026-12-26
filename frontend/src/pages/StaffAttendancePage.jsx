import { targetPath } from '../config/appTarget';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, LogIn, LogOut, RefreshCw, Wallet } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import StatusBanner from '../components/StatusBanner';
import { formatCurrency, formatDate, formatDateTime, getHueMonthString, getRealtimeShift } from '../utils/format';

const SHIFTS = [
  { maCa: 'CA_SANG', title: 'Ca sáng', hours: '07:00–12:00' },
  { maCa: 'CA_CHIEU', title: 'Ca chiều', hours: '12:00–17:00' },
  { maCa: 'CA_TOI', title: 'Ca tối', hours: '17:00–22:00' },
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
          <Clock aria-hidden="true" className="h-5 w-5 text-[#0369a1]" />
          <h1 className="text-xl font-extrabold text-ink">Chấm công & Phiếu lương</h1>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            aria-label="Chọn tháng"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="evo-input w-40 text-xs tabular-nums"
          />
          <button
            type="button"
            onClick={loadData}
            className="glass-card inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 hover:bg-white cursor-pointer transition-colors"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chấm công vào/ra ca */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
            Chấm công 3 ca
          </h2>

          {activeSession ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4">
              <div className="text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-emerald-700">{activeSession.TenCa}</span>
                  {activeSession.TrangThaiChotCa === 'Đang mở' && (
                    <span className="rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-primary">
                      Đang giữ két
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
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
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#059669] to-[#10b981] px-4 py-2 text-sm font-bold text-white shadow-sm shadow-emerald-900/15 hover:brightness-105 disabled:opacity-60 cursor-pointer transition-all"
                >
                  <LogOut aria-hidden="true" className="h-4 w-4" />
                  Tan ca
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div role="group" aria-label="Chọn ca làm việc" className="grid grid-cols-3 gap-2">
                {SHIFTS.map((s) => {
                  const selected = selectedShift === s.maCa;
                  return (
                    <button
                      key={s.maCa}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedShift(s.maCa)}
                      className={`rounded-2xl border px-2 py-2.5 text-center transition-all cursor-pointer ${
                        selected
                          ? 'border-[#0369a1] bg-sky-50 text-[#0369a1] shadow-xs ring-1 ring-[#0369a1]/25'
                          : 'border-sky-200/80 bg-white/80 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <span className="block text-xs font-extrabold">{s.title}</span>
                      <span className="mt-0.5 block font-mono text-[11px] font-semibold opacity-85">
                        {s.hours}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleCheckIn}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#059669] to-[#10b981] px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-emerald-900/15 hover:brightness-105 disabled:opacity-60 cursor-pointer transition-all"
              >
                <LogIn aria-hidden="true" className="h-4 w-4" />
                Vào ca
              </button>
            </div>
          )}
        </div>

        {/* Phiếu lương tháng */}
        <div className="glass-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-600">
              <Wallet aria-hidden="true" className="h-4 w-4 text-[#0369a1]" />
              Phiếu lương {month}
            </h2>
            {myPayroll && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  myPayroll.TrangThaiChiTra === 'Đã chi trả'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                {myPayroll.TrangThaiChiTra}
              </span>
            )}
          </div>

          {myPayroll ? (
            <div className="space-y-2 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Lương cơ bản</span>
                <span className="font-semibold text-ink">{formatCurrency(myPayroll.LuongCoBan)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Lương theo ca ({myPayroll.SoCaLam} ca)</span>
                <span className="font-semibold text-ink">{formatCurrency(myPayroll.LuongTheoCa)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Hoa hồng (
                  {myPayroll.VaiTro === 'Nhân viên giao hàng'
                    ? `${myPayroll.SoLuotShipHoanThanh} lượt`
                    : `${myPayroll.SoDonLapThanhToan} đơn`}
                  )
                </span>
                <span className="font-bold text-emerald-600">
                  +{formatCurrency(myPayroll.TienHoaHong)}
                </span>
              </div>
              {Number(myPayroll.KhauTruChenhLechKet) > 0 && (
                <div className="flex justify-between text-[#e11d48]">
                  <span>Khấu trừ thiếu két</span>
                  <span className="font-semibold">
                    -{formatCurrency(myPayroll.KhauTruChenhLechKet)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-sky-200/80 pt-2.5">
                <span className="font-extrabold text-ink">Thực lĩnh</span>
                <span className="text-xl font-extrabold text-[#0369a1]">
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

      {/* Lịch sử chấm công dạng thẻ từng ngày */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
          Lịch sử chấm công
        </h2>

        {loading && attendance.length === 0 && (
          <p role="status" className="py-4 text-center text-sm font-medium text-slate-600">
            Đang tải lịch sử chấm công…
          </p>
        )}

        {!loading && attendance.length === 0 && (
          <div className="glass-card rounded-3xl p-8 text-center text-sm font-medium text-slate-500">
            Chưa có bản ghi chấm công.
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {attendance.map((a) => (
            <article key={a.MaCaLamViec} className="glass-card rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-ink tabular-nums">
                  {formatDate(a.NgayLamViec)} · {a.TenCa}
                </p>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    a.TrangThaiCong === 'Đúng giờ'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : a.TrangThaiCong === 'Đi trễ'
                        ? 'border-amber-200 bg-amber-50 text-amber-700'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                  }`}
                >
                  {a.TrangThaiCong}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                <span>
                  {formatDateTime(a.GioVao)} — {a.GioRa ? formatDateTime(a.GioRa) : 'Chưa tan ca'}
                </span>
                {Number(a.SoPhutDiTre) > 0 && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 font-bold text-amber-700">
                    Trễ {a.SoPhutDiTre} phút
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
