import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, Clock, LogIn, LogOut, RefreshCw, Wallet } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useApiData } from '../api/useApiData';
import StatusBanner from '../components/StatusBanner';
import { targetPath } from '../config/appTarget';
import { useAuth } from '../context/AuthContext';
import {
  STORE_TIMEZONE,
  formatCurrency,
  formatDate,
  formatDateTime,
  getHueMonthString,
  getRealtimeShift,
} from '../utils/format';

const SHIFTS = [
  { maCa: 'CA_SANG', title: 'Ca sáng', hours: '07:00–12:00' },
  { maCa: 'CA_CHIEU', title: 'Ca chiều', hours: '12:00–17:00' },
  { maCa: 'CA_TOI', title: 'Ca tối', hours: '17:00–22:00' },
];

function formatShiftClock(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: STORE_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

function useRetainedApiData(url, revision) {
  const query = useApiData(url, revision);
  const [saved, setSaved] = useState({ url: null, data: undefined });

  useEffect(() => {
    if (url && query.data !== undefined) {
      setSaved({ url, data: query.data });
    }
  }, [url, query.data]);

  const hasData = query.data !== undefined || (saved.url === url && saved.data !== undefined);
  const data = query.data !== undefined ? query.data : saved.url === url ? saved.data : undefined;

  return {
    data,
    hasData,
    loading: Boolean(query.loading),
    error: query.error || '',
  };
}

export default function StaffAttendancePage() {
  const { user } = useAuth();
  const isShipper = user?.VaiTro === 'Nhân viên giao hàng';

  const currentMonth = getHueMonthString();
  const realtimeShift = getRealtimeShift();

  const [month, setMonth] = useState(currentMonth);
  const [selectedShift, setSelectedShift] = useState(() => getRealtimeShift().maCa);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const attendanceUrl = '/finance/attendance?month=' + month;
  const payrollUrl = '/finance/payroll?month=' + month;
  const currentAttendanceUrl =
    month === currentMonth ? null : '/finance/attendance?month=' + currentMonth;

  const attendanceQuery = useRetainedApiData(attendanceUrl, revision);
  const payrollQuery = useRetainedApiData(payrollUrl, revision);
  const currentAttendanceQuery = useRetainedApiData(currentAttendanceUrl, revision);

  const effectiveCurrentAtt =
    month === currentMonth ? attendanceQuery : currentAttendanceQuery;

  const attendance = Array.isArray(attendanceQuery.data) ? attendanceQuery.data : [];
  const currentAttendance = Array.isArray(effectiveCurrentAtt.data)
    ? effectiveCurrentAtt.data
    : [];
  const payroll = Array.isArray(payrollQuery.data) ? payrollQuery.data : [];

  const isRefreshing =
    attendanceQuery.loading || payrollQuery.loading || effectiveCurrentAtt.loading;
  const loadError =
    attendanceQuery.error || payrollQuery.error || effectiveCurrentAtt.error || '';

  const activeSession = currentAttendance.find((a) => a.GioVao && !a.GioRa) || null;
  const myPayroll = payroll[0] || null;

  const handleRefresh = () => {
    setBanner({ type: '', message: '' });
    setRevision((value) => value + 1);
  };

  const handleCheckIn = async () => {
    if (busy) return;
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post('/finance/attendance/check-in', { maCa: selectedShift });
      setBanner({ type: 'success', message: 'Đã chấm công vào ca thành công.' });
      setRevision((value) => value + 1);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async (maCaLamViec) => {
    if (busy) return;
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/finance/attendance/${maCaLamViec}/check-out`, {});
      setBanner({ type: 'success', message: 'Đã chấm công ra ca thành công.' });
      setRevision((value) => value + 1);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Clock aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Chấm công & Phiếu lương</h1>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <input
            type="month"
            aria-label="Chọn tháng"
            value={month}
            onChange={(e) => { if (e.target.value) setMonth(e.target.value); }}
            className="evo-input min-h-11 flex-1 text-base tabular-nums sm:w-44 sm:flex-none sm:text-sm"
          />
          <button
            type="button"
            disabled={isRefreshing || busy}
            onClick={handleRefresh}
            className="evo-btn-secondary min-h-11 shrink-0 px-3.5 text-xs font-bold"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner
        type={banner.type || 'success'}
        message={banner.message}
        onClose={() => setBanner({ type: '', message: '' })}
      />

      {loadError && (
        <div className="space-y-2.5">
          <StatusBanner type="error" message={loadError} />
          <button
            type="button"
            disabled={isRefreshing}
            onClick={handleRefresh}
            className="evo-btn-secondary min-h-11 w-full sm:w-auto"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Thử lại
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chấm công vào/ra ca */}
        <section aria-label="Chấm công 3 ca" className="evo-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
              Chấm công 3 ca
            </h2>
            {realtimeShift.isOperatingHours && (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                <CalendarClock aria-hidden="true" className="h-3.5 w-3.5" />
                {realtimeShift.tenCa} ({realtimeShift.khungGio})
              </span>
            )}
          </div>

          {effectiveCurrentAtt.loading && !effectiveCurrentAtt.hasData ? (
            <div
              role="status"
              aria-label="Đang tải trạng thái chấm công"
              className="space-y-3 animate-pulse"
            >
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-16 rounded-2xl border border-border-subtle bg-surface-subtle"
                  />
                ))}
              </div>
              <div className="h-11 w-full rounded-2xl bg-slate-200/80" />
            </div>
          ) : activeSession ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4">
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-emerald-ink">{activeSession.TenCa}</span>
                  {activeSession.TrangThaiChotCa === 'Đang mở' && (
                    <span className="rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-primary">
                      Đang giữ két
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-600 tabular-nums">
                  Vào lúc {formatDateTime(activeSession.GioVao)}
                </div>
              </div>
              {activeSession.TrangThaiChotCa === 'Đang mở' ? (
                !isShipper ? (
                  <Link
                    to={targetPath('/app/shifts')}
                    className="evo-btn-primary min-h-11 px-4 py-2 text-sm"
                  >
                    Chốt ca
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                ) : (
                  <span className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-primary">
                    Liên hệ quầy để chốt ca giữ két
                  </span>
                )
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCheckOut(activeSession.MaCaLamViec)}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-ink to-emerald-500 px-4 py-2 text-sm font-bold text-white shadow-sm shadow-emerald-900/15 hover:brightness-105 disabled:opacity-60 cursor-pointer transition-[filter]"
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
                  const isCurrentShift =
                    realtimeShift.isOperatingHours && realtimeShift.maCa === s.maCa;
                  return (
                    <button
                      key={s.maCa}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedShift(s.maCa)}
                      className={`flex min-h-11 flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center transition-all cursor-pointer ${
                        selected
                          ? 'border-primary bg-sky-50 text-primary shadow-xs ring-1 ring-primary/25'
                          : 'border-border-subtle bg-white/85 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <span className="block text-xs font-extrabold">{s.title}</span>
                      <span className="mt-0.5 block font-mono text-[11px] font-semibold opacity-85">
                        {s.hours}
                      </span>
                      {isCurrentShift && (
                        <span className="mt-1 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                          Ca hiện tại
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleCheckIn}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-ink to-emerald-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-emerald-900/15 hover:brightness-105 disabled:opacity-60 cursor-pointer transition-[filter]"
              >
                <LogIn aria-hidden="true" className="h-4 w-4" />
                Vào ca
              </button>
            </div>
          )}
        </section>

        {/* Phiếu lương tháng */}
        <section aria-label="Phiếu lương tháng" className="evo-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-600">
              <Wallet aria-hidden="true" className="h-4 w-4 text-primary" />
              Phiếu lương {month}
            </h2>
            {myPayroll && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  myPayroll.TrangThaiChiTra === 'Đã chi trả'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-ink'
                    : 'border-amber-200 bg-amber-50 text-amber-ink'
                }`}
              >
                {myPayroll.TrangThaiChiTra}
              </span>
            )}
          </div>

          {payrollQuery.loading && !payrollQuery.hasData ? (
            <div
              role="status"
              aria-label="Đang tải phiếu lương"
              className="space-y-2.5 py-1 animate-pulse"
            >
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center justify-between gap-3">
                  <div className="h-4 w-32 rounded bg-slate-200/80" />
                  <div className="h-4 w-24 rounded bg-slate-200" />
                </div>
              ))}
              <div className="mt-2 flex items-center justify-between border-t border-border-subtle pt-3">
                <div className="h-5 w-20 rounded bg-slate-200" />
                <div className="h-6 w-28 rounded bg-slate-200" />
              </div>
            </div>
          ) : myPayroll ? (
            <div className="space-y-2 text-sm tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Lương cơ bản</span>
                <span className="font-semibold text-ink">{formatCurrency(myPayroll.LuongCoBan)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Lương theo ca ({myPayroll.SoCaLam} ca)</span>
                <span className="font-semibold text-ink">{formatCurrency(myPayroll.LuongTheoCa)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">
                  Hoa hồng (
                  {myPayroll.VaiTro === 'Nhân viên giao hàng'
                    ? `${myPayroll.SoLuotShipHoanThanh} lượt`
                    : `${myPayroll.SoDonLapThanhToan} đơn`}
                  )
                </span>
                <span className="font-bold text-emerald-ink">
                  +{formatCurrency(myPayroll.TienHoaHong)}
                </span>
              </div>
              {Number(myPayroll.KhauTruChenhLechKet) > 0 && (
                <div className="flex items-center justify-between gap-2 text-danger-ink">
                  <span>Khấu trừ thiếu két</span>
                  <span className="font-semibold">
                    -{formatCurrency(myPayroll.KhauTruChenhLechKet)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-2 border-t border-border-subtle pt-2.5">
                <span className="font-extrabold text-ink">Thực lĩnh</span>
                <span className="text-xl font-extrabold text-primary">
                  {formatCurrency(
                    myPayroll.TrangThaiChiTra === 'Đã chi trả'
                      ? myPayroll.SoTienDaChiTra
                      : myPayroll.TongThucLinh
                  )}
                </span>
              </div>
            </div>
          ) : (
            <p className="py-4 text-sm text-slate-600">
              Chưa có dữ liệu lương tháng {month}.
            </p>
          )}
        </section>
      </div>

      {/* Lịch sử chấm công dạng thẻ từng ngày */}
      <section aria-label="Lịch sử chấm công" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
            Lịch sử chấm công
          </h2>
          {attendanceQuery.hasData && (
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {attendance.length} ca
            </span>
          )}
        </div>

        {attendanceQuery.loading && !attendanceQuery.hasData && (
          <div
            role="status"
            aria-label="Đang tải lịch sử chấm công"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="evo-card rounded-2xl p-4 space-y-2.5 animate-pulse">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-4 w-36 rounded bg-slate-200" />
                  <div className="h-5 w-20 rounded-full bg-slate-200/80" />
                </div>
                <div className="h-3.5 w-28 rounded bg-slate-200/70" />
              </div>
            ))}
          </div>
        )}

        {!attendanceQuery.loading && attendanceQuery.hasData && attendance.length === 0 && (
          <div className="evo-card rounded-3xl p-8 text-center space-y-1.5">
            <p className="text-sm font-bold text-ink">Chưa có bản ghi chấm công</p>
            <p className="text-xs text-slate-600">
              Các ca làm việc đã chấm công trong tháng {month} sẽ hiển thị tại đây.
            </p>
          </div>
        )}

        {attendance.length > 0 && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {attendance.map((a) => {
              const startClock = formatShiftClock(a.GioVao) || '—';
              const endClock = a.GioRa ? formatShiftClock(a.GioRa) : 'Chưa tan ca';
              const crossDay =
                a.GioRa && formatDate(a.GioRa) !== formatDate(a.NgayLamViec);

              return (
                <article key={a.MaCaLamViec} className="evo-card rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 text-sm font-extrabold text-ink tabular-nums">
                      {formatDate(a.NgayLamViec)} · {a.TenCa}
                    </p>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        a.TrangThaiCong === 'Đúng giờ'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-ink'
                          : a.TrangThaiCong === 'Đi trễ'
                            ? 'border-amber-200 bg-amber-50 text-amber-ink'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {a.TrangThaiCong}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                    <span className="font-mono font-semibold text-slate-700">
                      {startClock} — {endClock}
                      {crossDay ? ` (${formatDate(a.GioRa)})` : ''}
                    </span>
                    {Number(a.SoPhutDiTre) > 0 && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 font-bold text-amber-ink">
                        Trễ {a.SoPhutDiTre} phút
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
