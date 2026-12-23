import { APP_TARGET, POS_URL, posPath, targetPath } from '../config/appTarget';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Boxes,
  Building2,
  Clock,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  PackagePlus,
  PlusCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tags,
  TrendingUp,
  Truck,
  UserRound,
  Wallet,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getRealtimeShift } from '../utils/format';
import { HeaderPhoneSearch } from './HeaderPhoneSearch';
import { MobileNavDrawer, OwnerNavBadge } from './MobileNavDrawer';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isOwner = user?.VaiTro === 'Chủ tiệm';
  const [ownerBadges, setOwnerBadges] = useState(null);

  useEffect(() => {
    if (!isOwner) return;

    let latestRequest = 0;
    const refreshBadges = async (forceRefresh) => {
      const request = ++latestRequest;
      try {
        const dashboard = await api.get('/admin/dashboard', { forceRefresh });
        if (request === latestRequest) setOwnerBadges(dashboard);
      } catch {
        // Keep the last confirmed counts when a refresh fails.
      }
    };

    const handleBadgesUpdated = () => refreshBadges(true);
    const handleWindowFocus = () => refreshBadges(false);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshBadges(false);
    };
    refreshBadges(false);
    window.addEventListener('evo:owner-badges-updated', handleBadgesUpdated);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      latestRequest += 1;
      window.removeEventListener('evo:owner-badges-updated', handleBadgesUpdated);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isOwner, user?.MaNhanVien]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentShift, setCurrentShift] = useState(null);
  const [shiftLoadError, setShiftLoadError] = useState(false);
  const [realtimeShift, setRealtimeShift] = useState(() => getRealtimeShift());

  const hamburgerRef = useRef(null);

  useEffect(() => {
    const tick = setInterval(() => {
      setRealtimeShift(getRealtimeShift());
    }, 15000);
    return () => clearInterval(tick);
  }, []);

  const canSearchPhone = (APP_TARGET !== 'owner' || Boolean(POS_URL)) &&
    (user?.VaiTro === 'Chủ tiệm' || user?.VaiTro === 'Nhân viên tại quầy');

  const loadCurrentShift = async () => {
    if (!canSearchPhone) return;
    try {
      const data = await api.get('/shifts/current');
      const activeShift = Array.isArray(data) ? data[0] ?? null : data ?? null;
      setCurrentShift(activeShift);
      setShiftLoadError(false);
    } catch {
      // R08: Không tự đổi sang "Chưa mở ca" khi API lỗi — giữ nguyên trạng thái trước và báo lỗi tải ca
      setShiftLoadError(true);
    }
  };

  useEffect(() => {
    loadCurrentShift();
    const handleShiftRefresh = () => loadCurrentShift();
    window.addEventListener('evo:shift-updated', handleShiftRefresh);
    return () => window.removeEventListener('evo:shift-updated', handleShiftRefresh);
  }, [user?.MaNhanVien]);

  const ownerNav = [
    { to: '/owner', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    { to: '/owner/customers', label: 'Khách hàng', icon: UserRound },
    { to: '/owner/services', label: 'Bảng giá', icon: Tags },
    {
      to: '/owner/inventory', label: 'Kho & NCC', icon: Boxes,
      count: ownerBadges?.SoPhieuNhapChoDuyet, badgeLabel: 'phiếu nhập',
    },
    {
      to: '/owner/incidents', label: 'Sự cố & Quá hạn', icon: AlertTriangle,
      count: ownerBadges?.SoSuCoChoDuyet, badgeLabel: 'sự cố',
    },
    { to: '/owner/loyalty', label: 'Ưu đãi & Đặt lịch', icon: Award },
    { to: '/owner/b2b', label: 'Hợp đồng B2B', icon: Building2 },
    { to: '/owner/shifts', label: 'Đối soát ca', icon: Wallet },
    { to: '/owner/finance', label: 'P&L & Lương', icon: TrendingUp },
    { to: '/owner/staff', label: 'Nhân sự & Nhật ký', icon: ShieldCheck },
  ];

  const posNav = [
    { to: '/pos', label: 'Đơn giặt', icon: ClipboardList, end: true },
    { to: '/pos/new', label: 'Lập đơn mới', icon: PlusCircle },
    { to: '/pos/deliveries', label: 'Giao nhận & COD', icon: Truck },
    { to: '/pos/customers', label: 'Khách hàng', icon: UserRound },
    { to: '/pos/shifts', label: 'Ca làm việc', icon: Clock },
    { to: '/pos/inventory', label: 'Vật tư', icon: PackagePlus },
    { to: '/pos/clearance', label: 'Đồ quá hạn', icon: ShoppingBag },
    { to: '/pos/loyalty', label: 'Ưu đãi & Đặt lịch', icon: Award },
    { to: '/pos/b2b', label: 'B2B', icon: Building2 },
    ...(!isOwner ? [{ to: '/pos/attendance', label: 'Chấm công & Lương', icon: Clock }] : []),
  ];

  const shipperNav = [
    { to: '/shipper', label: 'Lịch giao nhận', icon: Truck, end: true },
    { to: '/shipper/attendance', label: 'Chấm công & Lương', icon: Clock },
  ];

  const activeSpace = APP_TARGET === 'all'
    ? (location.pathname.startsWith('/pos') ? 'pos' : 'owner')
    : APP_TARGET;

  const currentNavItems = isOwner
    ? activeSpace === 'pos'
      ? posNav
      : ownerNav
    : user?.VaiTro === 'Nhân viên tại quầy'
    ? posNav
    : shipperNav;

  const openPos = (path) => {
    const destination = posPath(path);
    if (APP_TARGET === 'owner' && POS_URL) {
      window.location.assign(destination);
    } else {
      navigate(destination);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isOverdueShift = Boolean(currentShift?.LaCaQuaNgay);

  const isShiftMismatch =
    Boolean(currentShift) &&
    !isOverdueShift &&
    realtimeShift.isOperatingHours &&
    currentShift.MaCa !== realtimeShift.maCa;

  const logoTarget = isOwner
    ? activeSpace === 'pos'
      ? '/pos'
      : '/owner'
    : user?.VaiTro === 'Nhân viên tại quầy'
    ? '/pos'
    : '/shipper';

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>

      {/* Floating Pill Header kính mờ trên nền xanh băng */}
      <div className="sticky top-0 z-30 bg-canvas pt-3 px-3 sm:px-6 lg:px-8">
        <header className="mx-auto max-w-[1440px] rounded-2xl border border-border-subtle bg-white/95 backdrop-blur-md shadow-sm shadow-sky-900/5 px-3 sm:px-5">
          {/* Hàng trên: Thương hiệu + Chuyển phân hệ + Tra cứu SĐT + Ca & Tài khoản */}
          <div className="flex h-15 items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              <button
                ref={hamburgerRef}
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Mở menu điều hướng"
                aria-expanded={mobileMenuOpen}
                aria-controls={mobileMenuOpen ? 'mobile-nav-drawer' : undefined}
                className="lg:hidden evo-icon-btn border border-slate-300 text-slate-700 hover:bg-canvas"
              >
                <Menu aria-hidden="true" className="h-5 w-5" />
              </button>

              <NavLink
                to={targetPath(logoTarget)}
                aria-label="EVO Laundry — Trang chủ"
                className="flex items-center gap-2.5 shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-cyan-ink text-white shadow-sm shadow-sky-900/20">
                  <Sparkles aria-hidden="true" className="h-4 w-4" />
                </div>
                <div className="hidden xl:block">
                  <p className="text-sm font-extrabold tracking-tight text-ink leading-none">
                    EVO Laundry
                  </p>
                  <p className="mt-0.5 text-xs font-bold tracking-wide text-primary">
                    Huế Studio POS
                  </p>
                </div>
              </NavLink>

              {/* Bộ chuyển phân hệ cho Chủ tiệm */}
              {isOwner && APP_TARGET === 'all' && (
                <div className="hidden lg:inline-flex items-center rounded-xl bg-canvas p-0.5 border border-border-subtle">
                  {[
                    { id: 'owner', label: 'Quản trị', to: '/owner' },
                    { id: 'pos', label: 'Quầy POS', to: '/pos' },
                  ].map((sp) => (
                    <Link
                      key={sp.id}
                      to={targetPath(sp.to)}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        activeSpace === sp.id
                          ? 'bg-white text-primary shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {sp.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Thanh tra cứu SĐT toàn cục + Ca hiện tại + User (ưu tiên đủ độ rộng trên mobile 375px - P2) */}
            <div className="flex flex-1 md:flex-initial items-center justify-end gap-2 sm:gap-2.5 min-w-0">
              <HeaderPhoneSearch
                canSearchPhone={canSearchPhone}
                showPosHint={isOwner && activeSpace !== 'pos'}
                openPos={openPos}
              />

              {canSearchPhone && (
                <Link
                  to={posPath('/pos/shifts')}
                  title={
                    shiftLoadError
                      ? 'Không thể tải trạng thái ca hiện tại từ máy chủ. Bấm để kiểm tra tại trang Mở & Chốt ca.'
                      : isOverdueShift
                      ? `Ca cũ ngày trước chưa chốt (${currentShift.TenCa} - ${currentShift.MaCaLamViec}). Bấm để chốt ca trước khi thu tiền.`
                      : isShiftMismatch
                      ? `Đang mở ca khác khung giờ (${currentShift.TenCa} - ${currentShift.MaCaLamViec}). Bấm để chốt/mở ca đúng giờ.`
                      : currentShift
                      ? `Ca đang mở: ${currentShift.TenCa} (${currentShift.MaCaLamViec})`
                      : 'Chưa mở ca thu ngân — bấm để mở ca'
                  }
                  className={`hidden md:inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    shiftLoadError
                      ? 'border-rose-300 bg-rose-50 text-danger-ink hover:bg-rose-100'
                      : isOverdueShift || isShiftMismatch
                      ? 'border-amber-300 bg-amber-50 text-amber-ink hover:bg-amber-100'
                      : !realtimeShift.isOperatingHours
                      ? 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : currentShift
                      ? 'border-cyan-300 bg-cyan-50 text-cyan-ink hover:bg-cyan-100'
                      : 'border-amber-300 bg-amber-50 text-amber-ink hover:bg-amber-100'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      shiftLoadError
                        ? 'bg-danger-ink'
                        : isOverdueShift || isShiftMismatch
                        ? 'bg-amber-600'
                        : !realtimeShift.isOperatingHours
                        ? 'bg-slate-500'
                        : currentShift
                        ? 'bg-cyan-accent'
                        : 'bg-amber-600'
                    }`}
                  />
                  {shiftLoadError ? (
                    <span className="font-data">Lỗi tải trạng thái ca</span>
                  ) : isOverdueShift ? (
                    <span className="font-data">
                      Ca cũ chưa chốt
                      <span className="hidden xl:inline"> ({currentShift.TenCa})</span>
                    </span>
                  ) : isShiftMismatch ? (
                    <span className="font-data">
                      Đang mở: {currentShift.TenCa}
                      <span className="hidden xl:inline"> ({realtimeShift.timeText})</span>
                    </span>
                  ) : (
                    <span className="font-data">
                      {realtimeShift.tenCa}
                      <span className="hidden xl:inline"> ({realtimeShift.khungGio})</span> •{' '}
                      {realtimeShift.timeText}
                    </span>
                  )}
                  {!shiftLoadError && realtimeShift.isOperatingHours && !currentShift && (
                    <span className="rounded-full bg-amber-200/80 px-1.5 py-0.5 text-xs font-bold text-amber-950">
                      Chưa mở
                    </span>
                  )}
                </Link>
              )}

              <div className="hidden md:flex items-center gap-2 rounded-full border border-border-subtle bg-surface-subtle pl-3 pr-1.5 py-1">
                <div className="text-right leading-tight">
                  <p className="text-xs font-bold text-ink">{user?.HoTen}</p>
                  <p className="hidden lg:block text-xs font-semibold text-primary">
                    {user?.VaiTro}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                  className="rounded-full p-1.5 text-slate-600 hover:bg-rose-50 hover:text-danger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 transition-colors cursor-pointer"
                >
                  <LogOut aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Hàng điều hướng ngang tinh gọn dạng Pill */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden lg:flex items-center gap-1 py-2 border-t border-border-soft overflow-x-auto"
          >
            {currentNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={targetPath(item.to)}
                  end={item.end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-full px-2.5 xl:px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-primary text-white shadow-xs shadow-sky-900/20'
                        : 'text-slate-700 hover:bg-canvas hover:text-primary'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isActive ? 'text-sky-100' : 'text-slate-500'
                        }`}
                      />
                      <span>{item.label}</span>
                      <OwnerNavBadge count={item.count} label={item.badgeLabel} />
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </header>
      </div>

      {/* Mobile Drawer sáng tinh khiết */}
      <MobileNavDrawer
        mobileMenuOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        hamburgerRef={hamburgerRef}
        isOwner={isOwner}
        activeSpace={activeSpace}
        canSearchPhone={canSearchPhone}
        currentShift={currentShift}
        realtimeShift={realtimeShift}
        isShiftMismatch={isShiftMismatch}
        currentNavItems={currentNavItems}
        user={user}
        handleLogout={handleLogout}
      />

      {/* Nội dung chính trên nền xanh băng */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-5 focus:outline-none"
      >
        <Outlet />
      </main>
    </div>
  );
}
