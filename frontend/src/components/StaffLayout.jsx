import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { targetPath } from '../config/appTarget';
import { getDefaultRouteByRole, useAuth } from '../context/AuthContext';
import { getHueDateString, getHueMonthString, getRealtimeShift, parseDateYmd } from '../utils/format';
import { HeaderPhoneSearch } from './HeaderPhoneSearch';
import { NavDrawer, NavDropdown, WorkspaceLink } from './WorkspaceNav';
import StatusBanner from './StatusBanner';

const SHIFT_HOURS_BY_CODE = {
  CA_SANG: '07:00–12:00',
  CA_CHIEU: '12:00–17:00',
  CA_TOI: '17:00–22:00',
};

function extractSqlTimeHm(value) {
  if (!value) return '';
  const text = String(value);
  const iso = text.match(/T(\d{2}:\d{2})/);
  if (iso) return iso[1];
  const plain = text.match(/^(\d{2}:\d{2})/);
  return plain ? plain[1] : '';
}

function formatShiftHours(shift) {
  if (!shift) return '';
  const start = extractSqlTimeHm(shift.GioBatDau);
  const end = extractSqlTimeHm(shift.GioKetThuc);
  const range = start && end ? `${start}–${end}` : SHIFT_HOURS_BY_CODE[shift.MaCa] || '';
  if (!shift.LaCaQuaNgay) return range;
  const ymd = parseDateYmd(shift.NgayLamViec);
  const dayTag = ymd ? `${String(ymd.day).padStart(2, '0')}/${String(ymd.month).padStart(2, '0')}` : '';
  return [dayTag, range].filter(Boolean).join(' · ');
}

function useStaffQueue(owner) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    let latestRequest = 0;
    async function refresh(forceRefresh = false) {
      const request = ++latestRequest;
      const options = { signal: controller.signal, forceRefresh };
      const responses = await Promise.allSettled([
        api.get('/loyalty/bookings', { ...options, params: { status: 'Chờ xác nhận' } }),
        api.get('/deliveries', { ...options, params: { paged: 1, limit: 1, pendingCod: 1 } }),
        owner && api.get('/admin/dashboard', options),
      ]);
      if (controller.signal.aborted || request !== latestRequest) return;
      const [bookings, deliveries, dashboard] = responses.map((item) => item.value);
      setCounts((previous) => ({
        bookings: bookings?.filter((b) => b.TrangThaiDatLich === 'Chờ xác nhận').length ?? previous.bookings,
        cod: deliveries?.counts?.pendingCod ?? previous.cod,
        imports: dashboard?.SoPhieuNhapChoDuyet ?? previous.imports,
        incidents: dashboard?.SoSuCoChoDuyet ?? previous.incidents,
      }));
    }
    refresh(false);
    const force = () => refresh(true);
    window.addEventListener('evo:data-changed', force);
    if (owner) window.addEventListener('evo:owner-badges-updated', force);
    return () => {
      controller.abort();
      window.removeEventListener('evo:data-changed', force);
      window.removeEventListener('evo:owner-badges-updated', force);
    };
  }, [owner]);
  return counts;
}

export default function StaffLayout() {
  const { user, logout } = useAuth();
  const owner = user.VaiTro === 'Chủ tiệm';
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const searchInputRef = useRef(null);
  const [shift, setShift] = useState(null);
  const [attendance, setAttendance] = useState(null);
  const [ready, setReady] = useState(false);
  const [shiftLoadError, setShiftLoadError] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const counts = useStaffQueue(owner);
  const totalMobileBadge = (counts.bookings || 0) + (counts.cod || 0) +
    (owner ? (counts.imports || 0) + (counts.incidents || 0) : 0);
  const [current, setCurrent] = useState(() => getRealtimeShift());
  const route = useCallback((path) => navigate(targetPath(path)), [navigate]);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrent(getRealtimeShift()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function refresh(forceRefresh = false) {
      const options = { signal: controller.signal, forceRefresh, cacheTtlMs: 15_000 };
      const [cash, sessions] = await Promise.allSettled([
        api.get('/shifts/current', options),
        owner ? [] : api.get('/finance/attendance', { ...options, params: { month: getHueMonthString() } }),
      ]);
      if (controller.signal.aborted) return;
      setShiftLoadError(cash.status === 'rejected');
      if (cash.status === 'fulfilled') setShift(cash.value?.[0] ?? null);
      setAttendance(
        sessions.value?.find(
          (item) =>
            item.MaCa === current.maCa &&
            String(item.NgayLamViec).slice(0, 10) === getHueDateString() &&
            !item.GioRa
        ) || null
      );
      setReady(cash.status === 'fulfilled' && sessions.status === 'fulfilled');
    }
    refresh(false);
    const force = () => refresh(true);
    window.addEventListener('evo:data-changed', force);
    window.addEventListener('evo:shift-updated', force);
    return () => {
      controller.abort();
      window.removeEventListener('evo:data-changed', force);
      window.removeEventListener('evo:shift-updated', force);
    };
  }, [owner, pathname, current.maCa, current.dateStr, current.isOperatingHours]);

  const oldShift = Boolean(shift?.LaCaQuaNgay);
  const mismatchedShift = Boolean(shift) && (!current.isOperatingHours || shift.MaCa !== current.maCa);
  const openShiftHours = formatShiftHours(shift);
  let shiftLabel = 'Két mở · ' + (shift?.TenCa || current.tenCa);
  let shiftHoursText = openShiftHours || current.khungGio;
  let shiftTone = 'border-cyan-200 bg-cyan-50 text-cyan-ink';
  let shiftDot = 'bg-cyan-accent';
  if (shiftLoadError) {
    shiftLabel = 'Lỗi tải trạng thái ca';
    shiftHoursText = '';
    shiftTone = 'border-rose-200 bg-rose-50 text-danger-ink';
    shiftDot = 'bg-rose-600';
  } else if (oldShift) {
    shiftLabel = 'Ca cũ chưa chốt · ' + shift.TenCa;
    shiftHoursText = openShiftHours;
    shiftTone = 'border-amber-200 bg-amber-50 text-amber-ink';
    shiftDot = 'bg-amber-600';
  } else if (mismatchedShift) {
    shiftLabel = 'Lệch ca · ' + shift.TenCa;
    shiftHoursText = openShiftHours;
    shiftTone = 'border-amber-200 bg-amber-50 text-amber-ink';
    shiftDot = 'bg-amber-600';
  } else if (!shift && !current.isOperatingHours) {
    shiftLabel = 'Ngoài giờ mở cửa';
    shiftHoursText = current.khungGio;
    shiftTone = 'border-slate-200 bg-slate-100/90 text-slate-700';
    shiftDot = 'bg-slate-400';
  } else if (!shift) {
    shiftLabel = 'Két chưa mở · ' + current.tenCa;
    shiftHoursText = current.khungGio;
    shiftTone = 'border-amber-200 bg-amber-50 text-amber-ink';
    shiftDot = 'bg-amber-600';
  }

  const groups = [
    ...(owner ? [[null, [['Tổng quan', 'dashboard', (counts.imports || 0) + (counts.incidents || 0)]]]] : []),
    ['Vận hành', [['Đơn giặt & Đặt lịch Online', 'orders', counts.bookings], ['Giao nhận & Thu hồi COD', 'deliveries', counts.cod], ['Ca làm việc & Két tiền', 'shifts']]],
    ['Khách & B2B', [['Khách hàng & Điểm tích lũy', 'customers'], ['Khuyến mãi & Đánh giá', 'marketing'], ['Hợp đồng & Công nợ B2B', 'b2b']]],
    ['Kho & Ngoại lệ', [['Kho vật tư & NCC', 'inventory', counts.imports], ['Đồ quá hạn & Kệ 2hand', 'overdue'], ['Sự cố & Bồi thường', 'incidents', counts.incidents]]],
    owner
      ? ['Quản trị & Tài chính', [['Bảng giá dịch vụ', 'services'], ['Tài chính P&L & Lương', 'finance'], ['Nhân sự & Nhật ký', 'staff'], ['Phân tích chuyên sâu', 'analytics']]]
      : [null, [['Chấm công & Lương', 'my-attendance']]],
  ];

  const links = (items, pill = false, drawer = false) =>
    items.map(([label, path, count]) => (
      <WorkspaceLink
        key={path}
        to={targetPath('/app/' + path)}
        pill={pill}
        className={drawer ? 'min-h-11 justify-between' : ''}
      >
        <span>{label}</span>
        {count > 0 && (
          <span className="ml-2 rounded-full bg-rose-600 px-2 py-0.5 text-xs text-white tabular-nums">
            {count}
          </span>
        )}
      </WorkspaceLink>
    ));

  const drawerSections = groups.map(([heading, items]) => ({
    heading,
    content: links(items, false, true),
  }));

  async function checkIn() {
    setBusy(true);
    setError('');
    try {
      await api.post('/finance/attendance/check-in', { maCa: current.maCa });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-transparent text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Đến nội dung chính
      </a>
      <header className="sticky top-0 z-30 border-b border-sky-200/60 bg-white/85 shadow-sm shadow-sky-900/5 backdrop-blur-md">
        <div className="mx-auto max-w-[1440px] px-2.5 sm:px-5 lg:px-8">
          <div className="relative z-10 flex flex-wrap items-center gap-x-2 sm:gap-x-2.5 gap-y-2 py-2 sm:py-2.5">
            <NavDrawer
              title="EVO Laundry"
              subtitle="Huế Studio POS"
              homeTo={getDefaultRouteByRole(user.VaiTro)}
              homeLabel="Trang chủ"
              badgeCount={totalMobileBadge}
              userSummary={
                <div className="flex items-center justify-between gap-2 border-b border-border-soft bg-sky-50/60 px-4 py-2.5">
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-sm font-bold text-ink">{user.HoTen}</p>
                    <p className="text-xs font-semibold text-primary">{user.VaiTro}</p>
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="evo-btn-secondary shrink-0 px-2.5 py-1.5 text-xs text-danger-ink"
                  >
                    <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                    Đăng xuất
                  </button>
                </div>
              }
              sections={drawerSections}
            />
            <Link
              aria-label="EVO Laundry — Trang chủ"
              className="flex shrink-0 items-center gap-2 rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
              to={getDefaultRouteByRole(user.VaiTro)}
            >
              <span className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-cyan-ink text-white shadow-sm shadow-sky-900/20">
                <Sparkles aria-hidden="true" className="h-4 w-4" />
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-extrabold tracking-tight text-ink">EVO Laundry</span>
                <span className="hidden sm:block text-[11px] font-bold text-primary">Huế Studio POS</span>
              </span>
            </Link>
            <Link
              className="evo-btn-primary shrink-0 px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs"
              to={targetPath('/app/orders/new')}
            >
              + Lập đơn
            </Link>

            <div className="order-4 flex w-full items-center gap-2 lg:order-none lg:w-auto lg:flex-1 lg:justify-start">
              <HeaderPhoneSearch
                canSearchPhone
                openOrderRoute={route}
                inputRef={searchInputRef}
              />
              <Link
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold hover:brightness-95 focus-visible:outline-2 focus-visible:outline-primary ${shiftTone}`}
                to={targetPath('/app/shifts')}
                title={`${shiftLabel}${shiftHoursText ? ` (${shiftHoursText})` : ''}`}
              >
                <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${shiftDot}`} />
                <span className="max-w-[130px] truncate sm:max-w-none">
                  {shiftLabel}
                  {shiftHoursText && (
                    <span className="hidden sm:inline ml-1.5 whitespace-nowrap font-data">
                      ({shiftHoursText})
                    </span>
                  )}
                </span>
              </Link>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-2 rounded-full border border-border-subtle bg-surface-subtle p-0.5 sm:py-1 sm:pl-3 sm:pr-1">
              <div className="hidden sm:block min-w-0 text-right leading-tight" title={user.HoTen}>
                <p className="max-w-36 truncate text-xs font-bold text-ink">{user.HoTen}</p>
                <p className="text-[11px] font-semibold text-primary">{user.VaiTro}</p>
              </div>
              <button
                type="button"
                className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-rose-50 hover:text-danger-ink focus-visible:outline-2 focus-visible:outline-primary"
                onClick={logout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>
          <nav
            aria-label="Điều hướng nội bộ"
            className="hidden items-center gap-1 border-t border-border-soft py-2 lg:flex"
          >
            {groups.map(([label, items]) => {
              if (!label) return links(items, true);
              const groupCount = items.reduce((sum, [, , count]) => sum + (Number(count) > 0 ? Number(count) : 0), 0);
              return (
                <NavDropdown
                  key={label}
                  label={label}
                  activePaths={items.map(([, path]) => targetPath('/app/' + path))}
                  badgeCount={groupCount}
                >
                  {links(items)}
                </NavDropdown>
              );
            })}
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-screen-2xl space-y-4 bg-transparent p-3 sm:p-6">
        {!owner && ready && current.isOperatingHours && (!shift || (!attendance && shift.MaNhanVien !== user.MaNhanVien)) && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
            <span className="font-semibold text-amber-ink">{current.tenCa}</span>
            {!attendance && shift?.MaNhanVien !== user.MaNhanVien && (
              <button type="button" className="evo-btn-primary" disabled={busy} onClick={checkIn}>
                Chấm công vào ca
              </button>
            )}
            {!shift && (
              <Link className="evo-btn-secondary" to={targetPath('/app/shifts')}>
                Mở ca thu ngân
              </Link>
            )}
          </div>
        )}
        <StatusBanner type="error" message={error} onClose={() => setError('')} />
        <Outlet context={counts} />
      </main>
    </div>
  );
}
