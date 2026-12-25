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

  return (
    <div className="min-h-screen bg-transparent text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-white"
      >
        Chuyển đến nội dung chính
      </a>
      <header className="sticky top-0 z-30 border-b border-sky-200/50 bg-white/75 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white">
              <Truck aria-hidden="true" className="size-4" />
              EVO Shipper
            </span>
            <p className="mt-0.5 truncate text-sm font-semibold" title={user?.HoTen}>{user?.HoTen}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <NavLink to={targetPath('/shipper/profile')} className="evo-btn-secondary px-2 text-xs">{current ? 'Đã vào ca' : data ? 'Chưa vào ca' : 'Chấm công'}</NavLink>
            {installPrompt && (
              <button type="button" onClick={installApp} className="evo-btn-secondary min-h-[44px] px-2 text-xs text-emerald-ink">
                <Download aria-hidden="true" className="size-4" />
                Cài app
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="evo-btn-secondary min-h-[44px] min-w-[44px]"
            >
              <LogOut aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl bg-transparent px-3 sm:px-4 pt-4 pb-24">
        <Outlet />
      </main>

      <nav aria-label="Điều hướng giao nhận" className="fixed bottom-0 inset-x-0 z-30 border-t border-sky-200/50 bg-white/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1 px-3 sm:px-4">
          {tabs.map(({ path, label, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={targetPath(path)}
              end={end}
              className={({ isActive }) => `my-1 flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold ${
                isActive ? 'bg-emerald-50 text-emerald-ink' : 'text-slate-600 hover:bg-slate-100'
              }`}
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
