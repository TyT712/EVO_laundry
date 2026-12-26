import { CalendarClock, Download, History, LogOut, Truck, Wallet } from 'lucide-react';
import { NavLink, Outlet, useNavigate, useOutletContext } from 'react-router-dom';
import { targetPath } from '../config/appTarget';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useApiData } from '../api/useApiData';
import { getHueDateString, getHueMonthString, getRealtimeShift } from '../utils/format';
import { useAuth } from '../context/AuthContext';

const tabs = [
  { path: '/shipper', label: 'Nhiệm vụ', icon: Truck, end: true },
  { path: '/shipper/cod', label: 'Tiền COD', icon: Wallet },
  { path: '/shipper/history', label: 'Lịch sử', icon: History },
  { path: '/shipper/profile', label: 'Cá nhân', icon: CalendarClock },
];

function getInitials(name) {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ShipperMobileLayout() {
  const { user, logout } = useAuth();
  const { installPrompt, setInstallPrompt } = useOutletContext();
  const navigate = useNavigate();
  const [revision, setRevision] = useState(0);
  const { pathname } = useLocation();
  const { data } = useApiData('/finance/attendance?month=' + getHueMonthString(), revision);
  const current = data?.find((row) => row.MaCa === getRealtimeShift().maCa && String(row.NgayLamViec).slice(0, 10) === getHueDateString() && !row.GioRa);
  useEffect(() => {
    const refresh = () => setRevision((value) => value + 1);
    window.addEventListener('evo:data-changed', refresh);
    return () => window.removeEventListener('evo:data-changed', refresh);
  }, [pathname]);

  async function installApp() {
    setInstallPrompt(null);
    try {
      await installPrompt.prompt();
    } catch (error) {
      console.warn('Không thể mở hộp thoại cài EVO Shipper', error);
    }
  }

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  const initials = getInitials(user?.HoTen);
  const shiftTone = current
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : data
      ? 'border-amber-200 bg-amber-50 text-amber-700'
      : 'border-sky-200 bg-white/80 text-slate-700';

  return (
    <div className="font-shipper min-h-screen bg-transparent text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-white"
      >
        Chuyển đến nội dung chính
      </a>
      <header className="sticky top-0 z-30 border-b border-sky-200/70 bg-white/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2.5 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative shrink-0">
              <div
                aria-hidden="true"
                className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-[#0369a1] to-[#0ea5e9] text-xs font-extrabold tracking-tight text-white shadow-sm shadow-sky-900/15"
              >
                {initials}
              </div>
              <span
                aria-hidden="true"
                className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full ring-2 ring-white ${
                  current ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-[#059669] to-[#10b981] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
                <Truck aria-hidden="true" className="size-3.5" />
                EVO Shipper
              </span>
              <p className="mt-0.5 truncate text-sm font-bold text-ink" title={user?.HoTen}>
                {user?.HoTen}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <NavLink
              to={targetPath('/shipper/profile')}
              className={`inline-flex min-h-[38px] items-center rounded-full border px-3 py-1.5 text-xs font-bold transition-colors hover:brightness-95 focus-visible:outline-2 focus-visible:outline-primary ${shiftTone}`}
            >
              {current ? 'Đã vào ca' : data ? 'Chưa vào ca' : 'Chấm công'}
            </NavLink>
            {installPrompt && (
              <button
                type="button"
                onClick={installApp}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer transition-colors"
              >
                <Download aria-hidden="true" className="size-4" />
                Cài app
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-sky-200/80 bg-white/85 text-slate-600 hover:bg-rose-50 hover:text-[#e11d48] cursor-pointer transition-colors"
            >
              <LogOut aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl bg-transparent px-3 sm:px-4 pt-4 pb-24">
        <Outlet />
      </main>

      <nav
        aria-label="Điều hướng giao nhận"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-sky-200/70 bg-white/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1 px-2.5 py-1 sm:px-4">
          {tabs.map(({ path, label, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={targetPath(path)}
              end={end}
              className={({ isActive }) =>
                `my-0.5 flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl px-2 text-xs transition-colors ${
                  isActive
                    ? 'bg-[#ecfdf5] font-extrabold text-[#047857]'
                    : 'font-semibold text-slate-600 hover:bg-sky-50/70 hover:text-slate-900'
                }`
              }
            >
              <Icon aria-hidden="true" className="size-5" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
