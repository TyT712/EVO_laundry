import { Link, Outlet } from 'react-router-dom';
import { APP_TARGET } from '../config/appTarget';
import { CustomerAuthProvider, useCustomerAuth } from '../context/CustomerAuthContext';
import { NavDrawer, WorkspaceLink } from './WorkspaceNav';

function CustomerShell() {
  const { token } = useCustomerAuth();
  const links = [
    ['/prices', 'Bảng giá'], ['/track', 'Tra cứu đơn'], ['/2hand', 'Góc 2hand'], ['/book', 'Đặt lịch'],
    ['/account', token ? 'Tài khoản · Đã đăng nhập' : 'Tài khoản OTP'],
    ...(APP_TARGET === 'all' ? [['/login', 'Nhân viên']] : []),
  ].map(([to, label]) => <WorkspaceLink key={to} to={to}>{label}</WorkspaceLink>);
  return <div className="min-h-screen bg-transparent text-ink">
    <a href="#main-content" className="sr-only focus:not-sr-only">Đến nội dung chính</a>
    <header className="sticky top-0 z-30 border-b border-sky-200/50 bg-white/75 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link to="/" className="text-xl font-extrabold text-primary">EVO Laundry</Link>
        <nav aria-label="Cổng khách hàng" className="hidden items-center gap-1 lg:flex">{links}</nav>
        <NavDrawer>{links}</NavDrawer>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl space-y-5 bg-transparent p-4 sm:p-6"><Outlet /></main>
    <footer className="border-t border-sky-200/50 bg-white/75 backdrop-blur-md p-5 text-center text-sm text-slate-600">EVO Laundry · 42 Lê Lợi, TP. Huế · 07:00–22:00</footer>
  </div>;
}

export default function CustomerLayout() {
  return <CustomerAuthProvider><CustomerShell /></CustomerAuthProvider>;
}
