import { Phone } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { APP_TARGET } from '../config/appTarget';
import { CustomerAuthProvider, useCustomerAuth } from '../context/CustomerAuthContext';
import { NavDrawer, WorkspaceLink } from './WorkspaceNav';

const STORE_PHONE = String(import.meta.env.VITE_STORE_PHONE || '0905123456').trim() || '0905123456';
const STORE_PHONE_HREF = `tel:${STORE_PHONE.replace(/[^+\d]/g, '') || '0905123456'}`;
const STORE_PHONE_DIGITS = STORE_PHONE.replace(/\D/g, '');
const STORE_PHONE_DISPLAY = STORE_PHONE_DIGITS.length === 10
  ? STORE_PHONE_DIGITS.replace(/(\d{4})(\d{3})(\d{3})/, '$1 $2 $3')
  : STORE_PHONE;

function CustomerShell() {
  const { token } = useCustomerAuth();
  const accountLabel = token ? (
    <>
      <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
      Tài khoản
      <span className="sr-only"> (đã đăng nhập)</span>
    </>
  ) : (
    'Tài khoản'
  );
  const links = [
    ['/prices', 'Bảng giá'], ['/track', 'Tra cứu đơn'], ['/2hand', 'Góc 2hand'], ['/book', 'Đặt lịch'],
    ['/account', accountLabel],
    ...(APP_TARGET === 'all' ? [['/login', 'Nhân viên']] : []),
  ].map(([to, label]) => <WorkspaceLink key={to} to={to}>{label}</WorkspaceLink>);
  return <div className="flex min-h-screen flex-col bg-transparent text-ink">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg">Đến nội dung chính</a>
    <header className="sticky top-0 z-30 border-b border-sky-200/50 bg-white/75 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link to="/" className="text-xl font-extrabold text-primary">EVO Laundry</Link>
        <nav aria-label="Cổng khách hàng" className="hidden items-center gap-1 lg:flex">{links}</nav>
        <NavDrawer>{links}</NavDrawer>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 space-y-5 bg-transparent p-4 sm:p-6"><Outlet /></main>
    <footer className="border-t border-sky-200/50 bg-white/75 px-4 py-5 text-center text-sm text-slate-600 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <span>EVO Laundry · 42 Lê Lợi, TP. Huế · <span className="whitespace-nowrap">07:00–22:00</span></span>
        <span aria-hidden="true" className="hidden text-slate-300 sm:inline">·</span>
        <a href={STORE_PHONE_HREF} className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-primary hover:underline">
          <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{STORE_PHONE_DISPLAY}</span>
        </a>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <Link to="/prices" className="whitespace-nowrap font-semibold text-primary hover:underline">Bảng giá dịch vụ</Link>
      </div>
    </footer>
  </div>;
}

export default function CustomerLayout() {
  return <CustomerAuthProvider><CustomerShell /></CustomerAuthProvider>;
}
