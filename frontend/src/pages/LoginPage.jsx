import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, LogIn, Sparkles, User, Zap } from 'lucide-react';
import { getDefaultRouteByRole, useAuth } from '../context/AuthContext';

const QUICK_ACCOUNTS = [
  {
    label: 'Chủ tiệm',
    username: 'chutiem',
    password: '123456',
    badge: 'bg-sky-50 text-[#0284C7] border-sky-200',
  },
  {
    label: 'Nhân viên quầy',
    username: 'nvquay01',
    password: '123456',
    badge: 'bg-cyan-50 text-[#0891B2] border-cyan-200',
  },
  {
    label: 'Giao hàng',
    username: 'shipper01',
    password: '123456',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [tenDangNhap, setTenDangNhap] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!tenDangNhap.trim() || !matKhau) {
      setError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      const profile = await login(tenDangNhap.trim(), matKhau);
      navigate(getDefaultRouteByRole(profile?.VaiTro), { replace: true });
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickFill = (acc) => {
    setTenDangNhap(acc.username);
    setMatKhau(acc.password);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#EEF4FA] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="text-center mb-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0284C7] to-[#06B6D4] text-white shadow-lg shadow-sky-600/25">
            <Sparkles aria-hidden="true" className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
            EVO Laundry POS
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Hệ thống Quản lý Vận hành Cửa hàng Giặt Sấy
          </p>
        </div>

        <div className="rounded-2xl border border-[#D8E4F0] bg-white p-6 sm:p-8 shadow-sm shadow-sky-900/5">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                aria-live="polite"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-[#E11D48]"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="tenDangNhap"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                Tên đăng nhập
              </label>
              <div className="relative">
                <User aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="tenDangNhap"
                  name="tenDangNhap"
                  type="text"
                  autoComplete="username"
                  spellCheck={false}
                  value={tenDangNhap}
                  onChange={(e) => setTenDangNhap(e.target.value)}
                  placeholder="Nhập tên đăng nhập…"
                  className="w-full rounded-xl border border-[#D8E4F0] bg-[#F5F9FD] pl-10 pr-4 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/25"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="matKhau"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <Lock aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="matKhau"
                  name="matKhau"
                  type="password"
                  autoComplete="current-password"
                  value={matKhau}
                  onChange={(e) => setMatKhau(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#D8E4F0] bg-[#F5F9FD] pl-10 pr-4 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/25"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#06B6D4] px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-sky-600/25 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/50 disabled:opacity-60 cursor-pointer transition-all"
            >
              <LogIn aria-hidden="true" className="h-4 w-4" />
              {submitting ? 'Đang đăng nhập…' : 'Đăng nhập hệ thống'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E6EFF8]">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-3">
              <Zap aria-hidden="true" className="h-3.5 w-3.5 text-[#06B6D4]" />
              <span>Điền nhanh tài khoản mẫu (Demo / Kiểm thử)</span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {QUICK_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  onClick={() => handleQuickFill(acc)}
                  className="flex items-center justify-between rounded-xl border border-[#D8E4F0] bg-[#F5F9FD] px-3.5 py-2 text-left hover:border-[#0284C7]/50 hover:bg-sky-50/70 transition-colors cursor-pointer"
                >
                  <div>
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${acc.badge}`}
                    >
                      {acc.label}
                    </span>
                  </div>
                  <span className="font-data text-xs text-slate-600">
                    {acc.username} / {acc.password}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
