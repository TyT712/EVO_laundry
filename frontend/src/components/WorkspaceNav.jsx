import { useEffect, useId, useRef } from 'react';
import { NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { ChevronDown, Home, Menu, Sparkles, X } from 'lucide-react';

function pathMatches(pathname, target) {
  if (!target) return false;
  if (pathname === target) return true;
  return pathname.startsWith(`${target}/`);
}

export function NavDropdown({ label, activePaths = [], badgeCount = 0, children }) {
  const ref = useRef(null);
  const { pathname, search } = useLocation();
  const isChildActive = activePaths.some((p) => pathMatches(pathname, p));

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname, search]);

  useEffect(() => {
    const close = (event) => {
      if (ref.current && !ref.current.contains(event.target)) ref.current.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('focusin', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', close);
    };
  }, []);

  return (
    <details
      ref={ref}
      className="group relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && ref.current?.open) {
          event.preventDefault();
          ref.current.open = false;
          ref.current.querySelector('summary')?.focus();
        }
      }}
    >
      <summary
        className={`flex cursor-pointer list-none items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary group-open:bg-primary-soft group-open:text-primary [&::-webkit-details-marker]:hidden ${
          isChildActive
            ? 'bg-primary-soft text-primary font-bold'
            : 'text-muted-foreground hover:bg-canvas hover:text-primary'
        }`}
      >
        {label}
        {badgeCount > 0 && (
          <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white tabular-nums">
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
        <ChevronDown className="transition-transform group-open:rotate-180" size={15} aria-hidden="true" />
      </summary>
      <div className="absolute left-0 top-full z-40 mt-1 grid min-w-64 gap-1 rounded-2xl border border-border-subtle bg-white/95 p-2 shadow-lg shadow-sky-900/10 backdrop-blur-md">
        {children}
      </div>
    </details>
  );
}

export function NavDrawer({
  title = 'EVO Laundry',
  subtitle = 'Huế Studio POS',
  homeTo,
  homeLabel = 'Trang chủ',
  userSummary = null,
  sections = null,
  badgeCount = 0,
  children,
}) {
  const ref = useRef(null);
  const badgeDescriptionId = useId();
  const { pathname, search } = useLocation();
  useEffect(() => {
    ref.current?.close();
  }, [pathname, search]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label="Mở menu"
        aria-describedby={badgeCount > 0 ? badgeDescriptionId : undefined}
        aria-haspopup="dialog"
        className="evo-btn-secondary relative min-h-11 min-w-11 px-2.5 py-2"
        onClick={() => ref.current?.showModal()}
      >
        <Menu size={20} aria-hidden="true" />
        {badgeCount > 0 && (
          <span className="absolute -right-1 -top-1 rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white tabular-nums ring-2 ring-white">
            <span aria-hidden="true">{badgeCount > 99 ? '99+' : badgeCount}</span>
            <span id={badgeDescriptionId} className="sr-only">{badgeCount} thông báo</span>
          </span>
        )}
      </button>
      <dialog
        ref={ref}
        aria-label="Menu điều hướng"
        className="evo-drawer lg:hidden"
        onClick={(event) => {
          if (event.target === ref.current) ref.current.close();
        }}
      >
        <div className="flex h-full w-76 max-w-[85vw] flex-col overflow-y-auto bg-white shadow-2xl">
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-surface-subtle px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary to-cyan-ink text-white shadow-xs">
                <Sparkles aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-extrabold text-ink">{title}</p>
                {subtitle && <p className="truncate text-[11px] font-semibold text-primary">{subtitle}</p>}
              </div>
            </div>
            <button
              type="button"
              autoFocus
              aria-label="Đóng menu"
              className="evo-btn-secondary min-h-11 min-w-11 shrink-0 p-2"
              onClick={() => ref.current?.close()}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          {userSummary}
          <nav
            aria-label="Điều hướng di động"
            className="flex-1 space-y-4 overflow-y-auto p-4"
            onClick={(event) => {
              if (event.target.closest('a')) ref.current?.close();
            }}
          >
            {homeTo && (
              <div className="grid gap-1">
                <WorkspaceLink to={homeTo} end className="min-h-11">
                  <Home size={16} aria-hidden="true" />
                  {homeLabel}
                </WorkspaceLink>
              </div>
            )}
            {Array.isArray(sections) ? (
              sections.map((section, idx) => (
                <div key={section.heading || `section-${idx}`} className="space-y-1">
                  {section.heading && (
                    <p className="px-3 pt-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      {section.heading}
                    </p>
                  )}
                  <div className="grid gap-1">{section.content}</div>
                </div>
              ))
            ) : (
              <div className="grid gap-1.5">{children}</div>
            )}
          </nav>
        </div>
      </dialog>
    </div>
  );
}

export function WorkspaceLink({ to, end, pill = false, className = '', children }) {
  return (
    <NavLink
      end={end}
      to={to}
      className={({ isActive }) =>
        (pill ? 'rounded-full text-xs ' : 'rounded-lg text-sm ') +
        'inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-primary ' +
        (isActive ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-canvas hover:text-primary') +
        (className ? ` ${className}` : '')
      }
    >
      {children}
    </NavLink>
  );
}

export function useWorkspaceTab(tabs) {
  const [params, setParams] = useSearchParams();
  const value = params.get('tab');
  const tab = tabs.some(([id]) => id === value) ? value : tabs[0][0];
  const select = (id) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('tab', id);
      next.delete('status');
      next.delete('order');
      return next;
    });
  return [tab, select];
}

export function WorkspaceTabs({ tabs, tab, select }) {
  return (
    <div role="group" aria-label="Chọn nội dung" className="flex flex-wrap gap-2">
      {tabs.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={tab === id}
          className={`min-h-11 ${tab === id ? 'evo-btn-primary' : 'evo-btn-secondary'}`}
          onClick={() => select(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
