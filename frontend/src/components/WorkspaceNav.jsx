import { useEffect, useRef } from 'react';
import { NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { ChevronDown, Menu, X } from 'lucide-react';

export function NavDropdown({ label, children }) {
  const ref = useRef(null);
  const { pathname, search } = useLocation();
  useEffect(() => { ref.current.open = false; }, [pathname, search]);
  useEffect(() => {
    const close = (event) => { if (!ref.current.contains(event.target)) ref.current.open = false; };
    document.addEventListener('pointerdown', close);
    document.addEventListener('focusin', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', close);
    };
  }, []);
  return <details ref={ref} className="group relative" onKeyDown={(event) => {
    if (event.key === 'Escape' && ref.current.open) {
      event.preventDefault();
      ref.current.open = false;
      ref.current.querySelector('summary').focus();
    }
  }}>
    <summary className="flex cursor-pointer list-none items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-canvas hover:text-primary focus-visible:outline-2 focus-visible:outline-primary group-open:bg-primary-soft group-open:text-primary [&::-webkit-details-marker]:hidden">
      {label}<ChevronDown className="transition-transform group-open:rotate-180" size={15} aria-hidden="true" />
    </summary>
    <div className="absolute left-0 top-full z-40 mt-1 grid min-w-64 gap-1 rounded-2xl border border-border-subtle bg-white/95 p-2 shadow-lg shadow-sky-900/10 backdrop-blur-md">{children}</div>
  </details>;
}

export function NavDrawer({ children }) {
  const ref = useRef(null);
  const { pathname, search } = useLocation();
  useEffect(() => { ref.current.close(); }, [pathname, search]);
  return <div className="lg:hidden">
    <button type="button" aria-label="Mở menu" aria-haspopup="dialog" className="evo-btn-secondary" onClick={() => ref.current.showModal()}><Menu size={20} /></button>
    <dialog ref={ref} aria-label="Menu điều hướng" className="evo-drawer lg:hidden" onClick={(event) => {
      if (event.target === ref.current) ref.current.close();
    }}>
      <div className="h-full w-72 max-w-[85vw] overflow-y-auto bg-white p-4">
        <button type="button" autoFocus aria-label="Đóng menu" className="evo-btn-secondary mb-4" onClick={() => ref.current.close()}><X size={20} /></button>
        <nav className="grid gap-2" onClick={(event) => { if (event.target.closest('a')) ref.current.close(); }}>{children}</nav>
      </div>
    </dialog>
  </div>;
}

export function WorkspaceLink({ to, end, pill = false, children }) {
  return <NavLink end={end} to={to} className={({ isActive }) =>
    (pill ? 'rounded-full text-xs ' : 'rounded-lg text-sm ') +
    'inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-primary ' +
    (isActive ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-canvas hover:text-primary')
  }>{children}</NavLink>;
}

export function useWorkspaceTab(tabs) {
  const [params, setParams] = useSearchParams();
  const value = params.get('tab');
  const tab = tabs.some(([id]) => id === value) ? value : tabs[0][0];
  const select = (id) => setParams((current) => {
    const next = new URLSearchParams(current);
    next.set('tab', id);
    next.delete('status');
    next.delete('order');
    return next;
  });
  return [tab, select];
}

export function WorkspaceTabs({ tabs, tab, select }) {
  return <div role="group" aria-label="Chọn nội dung" className="flex flex-wrap gap-2">
    {tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} className={tab === id ? 'evo-btn-primary' : 'evo-btn-secondary'} onClick={() => select(id)}>{label}</button>)}
  </div>;
}
