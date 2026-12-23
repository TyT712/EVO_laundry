import { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { LogOut, Sparkles, X } from 'lucide-react';
import { APP_TARGET, posPath, targetPath } from '../config/appTarget';

export function OwnerNavBadge({ count, label }) {
  if (!(count > 0)) return null;
  return (
    <>
      <span className="sr-only">{count} {label} chờ duyệt</span>
      <span
        aria-hidden="true"
        className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold leading-none text-white shadow-xs"
      >
        {count > 99 ? '99+' : count}
      </span>
    </>
  );
}

export function MobileNavDrawer({
  mobileMenuOpen,
  onClose,
  hamburgerRef,
  isOwner,
  activeSpace,
  canSearchPhone,
  currentShift,
  realtimeShift,
  isShiftMismatch,
  currentNavItems,
  user,
  handleLogout,
}) {
  const drawerRef = useRef(null);
  const drawerAsideRef = useRef(null);
  const drawerOutsideRef = useRef(false);

  useEffect(() => {
    const drawerEl = drawerRef.current;
    if (!mobileMenuOpen || !drawerEl) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!drawerEl.open) {
      drawerEl.showModal();
    }
    return () => {
      document.body.style.overflow = prevOverflow;
      if (drawerEl.open) {
        drawerEl.close();
      }
      if (
        hamburgerRef.current instanceof HTMLElement &&
        (!document.activeElement || document.activeElement === document.body)
      ) {
        hamburgerRef.current.focus();
      }
    };
  }, [mobileMenuOpen, hamburgerRef]);

  if (!mobileMenuOpen) return null;

  return (
    <dialog
      ref={drawerRef}
      id="mobile-nav-drawer"
      aria-label="Menu điều hướng"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        const rect = drawerAsideRef.current?.getBoundingClientRect();
        drawerOutsideRef.current = Boolean(
          rect &&
            (e.clientX < rect.left ||
              e.clientX > rect.right ||
              e.clientY < rect.top ||
              e.clientY > rect.bottom)
        );
      }}
      onPointerUp={(e) => {
        const wasOutside = drawerOutsideRef.current;
        drawerOutsideRef.current = false;
        const rect = drawerAsideRef.current?.getBoundingClientRect();
        const isOutside = Boolean(
          rect &&
            (e.clientX < rect.left ||
              e.clientX > rect.right ||
              e.clientY < rect.top ||
              e.clientY > rect.bottom)
        );
        if (wasOutside && isOutside) {
          onClose();
        }
      }}
      className="evo-drawer lg:hidden"
    >
      <aside
        ref={drawerAsideRef}
        className="relative z-10 w-72 max-w-[85vw] bg-white text-ink h-full shadow-2xl flex flex-col border-r border-border-subtle"
      >
        <div className="flex h-16 items-center justify-between px-4 border-b border-border-soft">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-cyan-ink text-white">
              <Sparkles aria-hidden="true" className="h-4 w-4" />
            </div>
            <span className="text-sm font-extrabold text-ink">EVO Laundry</span>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label="Đóng menu"
            className="rounded-lg p-2 text-slate-600 hover:bg-canvas hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {isOwner && APP_TARGET === 'all' && (
          <div className="grid grid-cols-2 gap-1 p-3 border-b border-border-soft">
            {[
              { id: 'owner', label: 'Quản trị', to: '/owner' },
              { id: 'pos', label: 'Quầy POS', to: '/pos' },
            ].map((sp) => (
              <Link
                key={sp.id}
                to={targetPath(sp.to)}
                onClick={onClose}
                className={`rounded-lg py-1.5 text-center text-xs font-semibold ${
                  activeSpace === sp.id
                    ? 'bg-primary text-white'
                    : 'bg-canvas text-slate-700'
                }`}
              >
                {sp.label}
              </Link>
            ))}
          </div>
        )}

        {canSearchPhone && (
          <div className="px-3 pt-3">
            <Link
              to={posPath('/pos/shifts')}
              onClick={onClose}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold ${
                isShiftMismatch || (realtimeShift.isOperatingHours && !currentShift)
                  ? 'border-amber-300 bg-amber-50 text-amber-ink'
                  : 'border-cyan-300 bg-cyan-50 text-cyan-ink'
              }`}
            >
              <span>
                {isShiftMismatch
                  ? `Đang mở: ${currentShift.TenCa}`
                  : `${realtimeShift.tenCa} (${realtimeShift.timeText})`}
              </span>
              <span>{currentShift ? 'Chi tiết' : 'Chưa mở'}</span>
            </Link>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-1">
          {currentNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={targetPath(item.to)}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-primary text-white'
                      : 'text-slate-700 hover:bg-canvas hover:text-primary'
                  }`
                }
              >
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
                <OwnerNavBadge count={item.count} label={item.badgeLabel} />
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-border-soft flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold text-ink truncate">{user?.HoTen}</p>
            <p className="text-xs font-semibold text-primary">{user?.VaiTro}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-danger-ink hover:bg-rose-100 cursor-pointer"
          >
            <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
            Thoát
          </button>
        </div>
      </aside>
    </dialog>
  );
}
