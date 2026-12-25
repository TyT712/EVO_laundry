import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, LogIn, Sparkles, User, Zap } from 'lucide-react';
import { getDefaultRouteByRole, useAuth } from '../context/AuthContext';
import { APP_TARGET, CUSTOMER_PORTAL_URL, TARGET_META, isRoleAllowedForTarget } from '../config/appTarget';

const { title, subtitle, allowedRoles } = TARGET_META[APP_TARGET];
const portalLinkClass = 'inline-flex items-center justify-center gap-1.5 text-xs font-bold text-primary hover:underline';
const SHOW_DEMO_ACCOUNTS =
  import.meta.env.DEV && String(import.meta.env.VITE_ENABLE_DEMO_LOGIN || '').toLowerCase() === 'true';

const QUICK_ACCOUNTS = [
  {
    label: 'Chủ tiệm',
    role: 'Chủ tiệm',
    username: 'chutiem',
    password: import.meta.env.VITE_DEMO_PASSWORD || '123456',
    badge: 'bg-sky-50 text-primary border-sky-300',
  },
  {
    label: 'Nhân viên quầy',
    role: 'Nhân viên tại quầy',
    username: 'nvquay01',
    password: import.meta.env.VITE_DEMO_PASSWORD || '123456',
    badge: 'bg-cyan-50 text-cyan-ink border-cyan-300',
  },
  {
    label: 'Giao hàng',
    role: 'Nhân viên giao hàng',
    username: 'shipper01',
    password: import.meta.env.VITE_DEMO_PASSWORD || '123456',
    badge: 'bg-emerald-50 text-emerald-ink border-emerald-300',
  },
];

export default function LoginPage() {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();

  const [tenDangNhap, setTenDangNhap] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      if (!isRoleAllowedForTarget(profile?.VaiTro)) {
        logout();
        setError(`Cổng này yêu cầu vai trò ${allowedRoles.join(' hoặc ')}.`);
        return;
      }
      const requested = state?.returnTo;
      const destination = typeof requested === 'string' && requested.startsWith('/') && !requested.startsWith('//') && !requested.includes('\\')
        ? requested
        : getDefaultRouteByRole(profile?.VaiTro);
      navigate(destination, { replace: true });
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
    <div className="min-h-screen bg-transparent flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="text-center mb-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-cyan-ink text-white shadow-lg shadow-sky-900/20">
            <Sparkles aria-hidden="true" className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            {APP_TARGET === 'all' ? 'EVO Laundry' : title}
          </h1>
          {APP_TARGET !== 'all' && <p className="mt-2 text-sm text-slate-600">{subtitle}</p>}
        </div>

        <div className="rounded-2xl border border-sky-200/70 bg-white/86 backdrop-blur-sm p-6 sm:p-8 shadow-sm shadow-sky-900/5">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                aria-live="polite"
                className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-danger-ink"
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
                <User aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  id="tenDangNhap"
                  name="tenDangNhap"
                  type="text"
                  required
                  aria-required="true"
                  aria-invalid={Boolean(error)}
                  autoComplete="username"
                  spellCheck={false}
                  value={tenDangNhap}
                  onChange={(e) => setTenDangNhap(e.target.value)}
                  placeholder="Nhập tên đăng nhập…"
                  className="evo-input pl-10 pr-4 py-2.5"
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
                <Lock aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  id="matKhau"
                  name="matKhau"
                  type={showPassword ? 'text' : 'password'}
                  required
                  aria-required="true"
                  aria-invalid={Boolean(error)}
                  autoComplete="current-password"
                  value={matKhau}
                  onChange={(e) => setMatKhau(e.target.value)}
                  placeholder="••••••••"
                  className="evo-input pl-10 pr-12 py-2.5"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  aria-pressed={showPassword}
                  className="evo-icon-btn absolute right-1 top-1/2 -translate-y-1/2"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Eye aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="evo-btn-gradient w-full py-3"
            >
              <LogIn aria-hidden="true" className="h-4 w-4" />
              {submitting ? 'Đang đăng nhập…' : 'Đăng nhập hệ thống'}
            </button>
          </form>

          {(APP_TARGET === 'all' || CUSTOMER_PORTAL_URL) && (
            <div className="mt-5 pt-4 border-t border-border-soft text-center">
              {APP_TARGET === 'all' ? (
                <Link to={'/'} className={portalLinkClass}>Cổng Khách hàng →</Link>
              ) : (
                <a href={CUSTOMER_PORTAL_URL} className={portalLinkClass}>Cổng Khách hàng →</a>
              )}
            </div>
          )}

          {SHOW_DEMO_ACCOUNTS && (
            <div className="mt-6 pt-5 border-t border-border-soft">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-3">
                <Zap aria-hidden="true" className="h-3.5 w-3.5 text-cyan-ink" />
                <span>Đăng nhập nhanh (Chỉ bật trong chế độ Demo)</span>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {QUICK_ACCOUNTS.filter((acc) => isRoleAllowedForTarget(acc.role)).map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => handleQuickFill(acc)}
                    className="flex items-center justify-between min-h-[44px] rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2 text-left hover:border-primary/60 hover:bg-sky-50/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <div>
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${acc.badge}`}
                      >
                        {acc.label}
                      </span>
                    </div>
                    <span className="font-data text-xs text-slate-700">
                      {acc.username} • Điền nhanh
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
