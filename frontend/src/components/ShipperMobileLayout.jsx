import { useEffect, useState } from 'react';
import { CalendarClock, Download, History, LogOut, Truck, Wallet, X } from 'lucide-react';
import { NavLink, Outlet, useNavigate, useOutletContext } from 'react-router-dom';
import { useApiData } from '../api/useApiData';
import Modal from './Modal';
import { targetPath } from '../config/appTarget';
import { useAuth } from '../context/AuthContext';
import { getHueMonthString } from '../utils/format';

const tabs = [
  { path: '/shipper', label: 'Nhiệm vụ', icon: Truck, end: true },
  { path: '/shipper/cod', label: 'Tiền COD', icon: Wallet },
  { path: '/shipper/history', label: 'Lịch sử', icon: History },
  { path: '/shipper/profile', label: 'Cá nhân', icon: CalendarClock },
];

function getGraphemes(text) {
  const value = String(text ?? '');
  if (!value) return [];
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(value), (item) => item.segment);
  }
  return Array.from(value);
}

function getInitials(name) {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) {
    return getGraphemes(parts[0]).slice(0, 2).join('').toLocaleUpperCase('vi-VN');
  }
  const secondLast = getGraphemes(parts[parts.length - 2])[0] ?? '';
  const last = getGraphemes(parts[parts.length - 1])[0] ?? '';
  return (secondLast + last).toLocaleUpperCase('vi-VN') || 'NV';
}

export default function ShipperMobileLayout() {
  const { user, logout } = useAuth();
  const outletCtx = useOutletContext() || {};
  const { installPrompt = null, setInstallPrompt } = outletCtx;
  const navigate = useNavigate();
  const [revision, setRevision] = useState(0);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(false);

  const { data } = useApiData('/finance/attendance?month=' + getHueMonthString(), revision);
  const current = Array.isArray(data)
    ? data.find((row) => row.GioVao && !row.GioRa)
    : null;

  useEffect(() => {
    const refresh = () => setRevision((value) => value + 1);
    window.addEventListener('evo:data-changed', refresh);
    return () => window.removeEventListener('evo:data-changed', refresh);
  }, []);

  async function installApp() {
    const promptEvent = installPrompt;
    setInstallPrompt?.(null);
    if (!promptEvent) return;
    try {
      await promptEvent.prompt();
    } catch (error) {
      console.warn('Không thể mở hộp thoại cài EVO Shipper', error);
    }
  }

  function handleLogout() {
    setConfirmLogout(false);
    logout();
    navigate('/login', { replace: true });
  }

  const initials = getInitials(user?.HoTen);
  const shiftTone = current
    ? 'border-emerald-200 bg-emerald-50 text-emerald-ink'
    : data
      ? 'border-amber-200 bg-amber-50 text-amber-ink'
      : 'border-sky-200 bg-white/85 text-slate-700';

  return (
    <div className="font-shipper min-h-screen bg-transparent text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-white"
      >
        Chuyển đến nội dung chính
      </a>

      <header className="sticky top-0 z-30 border-b border-sky-200/70 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="relative shrink-0">
              <div
                aria-hidden="true"
                className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-primary to-cyan-ink text-xs font-extrabold tracking-tight text-white shadow-sm shadow-sky-900/15"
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
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-emerald-ink to-emerald-500 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
                <Truck aria-hidden="true" className="size-3.5" />
                EVO Shipper
              </span>
              <p
                dir="auto"
                className="mt-0.5 truncate text-sm font-bold text-ink"
                title={user?.HoTen}
              >
                {user?.HoTen || 'Nhân viên giao hàng'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <NavLink
              to={targetPath('/shipper/profile')}
              title={current ? `Đang trong ${current.TenCa || 'ca làm việc'}` : 'Đi tới chấm công'}
              className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold transition-colors hover:brightness-95 focus-visible:outline-2 focus-visible:outline-primary ${shiftTone}`}
            >
              {current ? 'Đã vào ca' : data ? 'Chưa vào ca' : 'Chấm công'}
            </NavLink>
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-sky-200/80 bg-white/85 text-slate-600 hover:bg-rose-50 hover:text-danger-ink cursor-pointer transition-colors"
            >
              <LogOut aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      </header>

      {installPrompt && !installDismissed && (
        <div className="mx-auto max-w-2xl px-3 pt-3 sm:px-4">
          <div className="evo-card flex items-center justify-between gap-2.5 border-emerald-200/90 bg-emerald-50/90 px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-emerald-ink">Cài đặt EVO Shipper</p>
              <p className="text-xs text-slate-600 break-words">
                Thêm ra màn hình chính để mở nhanh khi đi giao nhận.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={installApp}
                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-ink px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:brightness-105 cursor-pointer transition-[filter]"
              >
                <Download aria-hidden="true" className="size-3.5" />
                Cài app
              </button>
              <button
                type="button"
                onClick={() => setInstallDismissed(true)}
                aria-label="Ẩn gợi ý cài ứng dụng"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-emerald-100/70 hover:text-slate-900 cursor-pointer transition-colors"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-2xl bg-transparent px-3 pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-4"
      >
        <Outlet context={{ installPrompt, setInstallPrompt }} />
      </main>

      <nav
        aria-label="Điều hướng giao nhận"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-sky-200/70 bg-white/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1 px-2 py-1 sm:px-4">
          {tabs.map(({ path, label, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={targetPath(path)}
              end={end}
              className={({ isActive }) =>
                `my-0.5 flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl px-1.5 text-[11px] min-[360px]:text-xs whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-emerald-50 font-extrabold text-emerald-ink'
                    : 'font-semibold text-slate-600 hover:bg-sky-50/70 hover:text-slate-900'
                }`
              }
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              <span className="whitespace-nowrap">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <Modal
        open={confirmLogout}
        title="Đăng xuất tài khoản?"
        maxWidth="max-w-sm"
        onClose={() => setConfirmLogout(false)}
        footer={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmLogout(false)}
              className="evo-btn-secondary min-h-11 flex-1"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="evo-btn-danger min-h-11 flex-1"
            >
              Đăng xuất
            </button>
          </div>
        }
      >
        <div className="space-y-3 p-5 text-sm text-slate-700">
          {user?.HoTen && (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2.5">
              <p className="text-xs font-semibold text-slate-500">Tài khoản hiện tại</p>
              <p
                dir="auto"
                className="mt-0.5 font-bold text-ink break-words [overflow-wrap:anywhere]"
              >
                {user.HoTen}
              </p>
            </div>
          )}
          <p className="leading-relaxed">
            {current
              ? `Bạn đang chấm công trong ${current.TenCa || 'ca làm việc hiện tại'}. Bạn vẫn muốn đăng xuất khỏi thiết bị này?`
              : 'Bạn sẽ cần đăng nhập lại để tiếp tục nhận và cập nhật lượt giao nhận.'}
          </p>
        </div>
      </Modal>
    </div>
  );
}
