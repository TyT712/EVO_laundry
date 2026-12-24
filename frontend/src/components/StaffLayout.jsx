import { useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { targetPath } from '../config/appTarget';
import { getDefaultRouteByRole, useAuth } from '../context/AuthContext';
import { getHueDateString, getHueMonthString, getRealtimeShift } from '../utils/format';
import { HeaderPhoneSearch } from './HeaderPhoneSearch';
import { NavDrawer, NavDropdown, WorkspaceLink } from './WorkspaceNav';
import StatusBanner from './StatusBanner';

function useStaffQueue(owner) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, forceRefresh: true };
    async function refresh() {
      const responses = await Promise.allSettled([
        api.get('/loyalty/bookings', { ...options, params: { status: 'Chờ xác nhận' } }),
        api.get('/deliveries', { ...options, params: { paged: 1, limit: 1, pendingCod: 1 } }),
        owner && api.get('/admin/dashboard', options),
      ]);
      if (controller.signal.aborted) return;
      const [bookings, deliveries, dashboard] = responses.map((item) => item.value);
      setCounts({ bookings: bookings?.filter((b) => b.TrangThaiDatLich === 'Chờ xác nhận').length, cod: deliveries?.counts?.pendingCod,
        imports: dashboard?.SoPhieuNhapChoDuyet, incidents: dashboard?.SoSuCoChoDuyet });
    }
    refresh();
    window.addEventListener('evo:data-changed', refresh);
    return () => { controller.abort(); window.removeEventListener('evo:data-changed', refresh); };
  }, [owner]);
  return counts;
}

export default function StaffLayout() {
  const { user, logout } = useAuth();
  const owner = user.VaiTro === 'Chủ tiệm';
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [shift, setShift] = useState(null);
  const [attendance, setAttendance] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const counts = useStaffQueue(owner);
  const current = getRealtimeShift();
  const route = useCallback((path) => navigate(targetPath(path)), [navigate]);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, forceRefresh: true };
    async function refresh() {
      const [cash, sessions] = await Promise.allSettled([
        api.get('/shifts/current', options),
        owner ? [] : api.get('/finance/attendance', { ...options, params: { month: getHueMonthString() } }),
      ]);
      if (controller.signal.aborted) return;
      setShift(cash.value?.find((item) => item.TrangThaiChotCa === 'Đang mở') || cash.value?.[0] || null);
      setAttendance(sessions.value?.find((item) => item.MaCa === current.maCa && String(item.NgayLamViec).slice(0, 10) === getHueDateString() && !item.GioRa) || null);
      setReady(cash.status === 'fulfilled' && sessions.status === 'fulfilled');
    }
    refresh();
    window.addEventListener('evo:data-changed', refresh);
    return () => { controller.abort(); window.removeEventListener('evo:data-changed', refresh); };
  }, [owner, pathname, current.maCa]);

  const groups = [
    ...(owner ? [[null, [['Tổng quan', 'dashboard', (counts.imports || 0) + (counts.incidents || 0)]]]] : []),
    ['Vận hành', [['Đơn giặt & Đặt lịch Online', 'orders', counts.bookings], ['Giao nhận & Thu hồi COD', 'deliveries', counts.cod], ['Ca làm việc & Két tiền', 'shifts']]],
    ['Khách & B2B', [['Khách hàng & Điểm tích lũy', 'customers'], ['Khuyến mãi & Đánh giá', 'marketing'], ['Hợp đồng & Công nợ B2B', 'b2b']]],
    ['Kho & Ngoại lệ', [['Kho vật tư & NCC', 'inventory', counts.imports], ['Đồ quá hạn & Kệ 2hand', 'overdue'], ['Sự cố & Bồi thường', 'incidents', counts.incidents]]],
    owner ? ['Quản trị & Tài chính', [['Bảng giá dịch vụ', 'services'], ['Tài chính P&L & Lương', 'finance'], ['Nhân sự & Nhật ký', 'staff']]]
      : [null, [['Chấm công & Lương', 'my-attendance']]],
  ];
  const links = (items) => items.map(([label, path, count]) => <WorkspaceLink key={path} to={targetPath('/app/' + path)}>
    {label}{count > 0 && <span className="ml-2 rounded-full bg-rose-600 px-2 py-0.5 text-xs text-white">{count}</span>}
  </WorkspaceLink>);

  async function checkIn() {
    setBusy(true);
    setError('');
    try { await api.post('/finance/attendance/check-in', { maCa: current.maCa }); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <div className="min-h-screen bg-canvas text-ink">
    <a href="#main-content" className="sr-only focus:not-sr-only">Đến nội dung chính</a>
    <header className="sticky top-0 z-30 border-b border-border-subtle bg-white">
      <div className="mx-auto max-w-screen-2xl px-3 py-2 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <NavDrawer>{groups.flatMap(([, items]) => links(items))}</NavDrawer>
          <Link className="font-extrabold text-primary" to={getDefaultRouteByRole(user.VaiTro)}>EVO Laundry</Link>
          <Link className="evo-btn-primary" to={targetPath('/app/orders/new')}>+ Lập đơn mới</Link>
          <Link className="evo-btn-secondary text-xs" to={targetPath('/app/shifts')}>{shift ? 'Két mở · ' + shift.TenCa : 'Két chưa mở'}</Link>
          <div className="order-last w-full sm:order-none sm:w-auto sm:flex-1"><HeaderPhoneSearch canSearchPhone openOrderRoute={route} /></div>
          <span className="hidden text-sm font-medium xl:inline">{user.HoTen}</span>
          <button type="button" className="evo-btn-secondary" onClick={logout}>Đăng xuất</button>
        </div>
        <nav aria-label="Điều hướng nội bộ" className="mt-2 hidden items-center gap-2 lg:flex">
          {groups.map(([label, items]) => label ? <NavDropdown key={label} label={label}>{links(items)}</NavDropdown> : links(items))}
        </nav>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-screen-2xl space-y-4 p-3 sm:p-6">
      {!owner && ready && current.isOperatingHours && (!shift || (!attendance && shift.MaNhanVien !== user.MaNhanVien)) &&
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <span className="font-semibold">{current.tenCa}</span>
          {!attendance && shift?.MaNhanVien !== user.MaNhanVien && <button className="evo-btn-primary" disabled={busy} onClick={checkIn}>Chấm công vào ca</button>}
          {!shift && <Link className="evo-btn-secondary" to={targetPath('/app/shifts')}>Mở ca thu ngân</Link>}
        </div>}
      <StatusBanner type="error" message={error} />
      <Outlet context={counts} />
    </main>
  </div>;
}
