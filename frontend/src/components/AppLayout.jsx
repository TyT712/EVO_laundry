import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  Clock,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  PackagePlus,
  PlusCircle,
  Search,
  Sparkles,
  Tags,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  formatCurrency,
  getOrderStatusBadge,
  getPaymentStatusBadge,
  getRealtimeShift,
} from '../utils/format';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentShift, setCurrentShift] = useState(null);
  const [realtimeShift, setRealtimeShift] = useState(() => getRealtimeShift());

  useEffect(() => {
    const tick = setInterval(() => {
      setRealtimeShift(getRealtimeShift());
    }, 15000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const canSearchPhone =
    user?.VaiTro === 'Chủ tiệm' || user?.VaiTro === 'Nhân viên tại quầy';
  const [phoneQuery, setPhoneQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const loadCurrentShift = async () => {
    if (!canSearchPhone) return;
    try {
      const data = await api.get('/api/shifts/current');
      const activeShift = Array.isArray(data) ? data[0] ?? null : data ?? null;
      setCurrentShift(activeShift);
    } catch {
      setCurrentShift(null);
    }
  };

  useEffect(() => {
    loadCurrentShift();
    const handleShiftRefresh = () => loadCurrentShift();
    window.addEventListener('evo:shift-updated', handleShiftRefresh);
    return () => window.removeEventListener('evo:shift-updated', handleShiftRefresh);
  }, [user?.MaNhanVien]);

  useEffect(() => {
    const trimmed = phoneQuery.trim();
    if (!canSearchPhone || trimmed.length < 3) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const list = await api.get(
          `/api/orders/search-phone?sdt=${encodeURIComponent(trimmed)}`
        );
        setSearchResults(Array.isArray(list) ? list : []);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [phoneQuery, canSearchPhone]);

  const ownerNav = [
    { to: '/owner', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    { to: '/owner/customers', label: 'Khách hàng', icon: Users },
    { to: '/owner/services', label: 'Bảng giá', icon: Tags },
    { to: '/owner/inventory', label: 'Kho & NCC', icon: Boxes },
    { to: '/owner/incidents', label: 'Sự cố & Quá hạn', icon: AlertTriangle },
    { to: '/owner/shifts', label: 'Đối soát ca', icon: Wallet },
    { to: '/owner/staff', label: 'Nhân sự & Nhật ký', icon: Users },
  ];

  const posNav = [
    { to: '/pos', label: 'Đơn giặt', icon: ClipboardList, end: true },
    { to: '/pos/new', label: 'Lập đơn mới', icon: PlusCircle },
    { to: '/pos/customers', label: 'Khách hàng', icon: Users },
    { to: '/pos/shifts', label: 'Mở & Chốt ca', icon: Clock },
    { to: '/pos/inventory', label: 'Vật tư', icon: PackagePlus },
  ];

  const shipperNav = [
    { to: '/shipper', label: 'Chuyến giao nhận', icon: Truck, end: true },
  ];

  const isOwner = user?.VaiTro === 'Chủ tiệm';
  const activeSpace = location.pathname.startsWith('/pos')
    ? 'pos'
    : location.pathname.startsWith('/shipper')
    ? 'shipper'
    : 'owner';

  const currentNavItems = isOwner
    ? activeSpace === 'pos'
      ? posNav
      : activeSpace === 'shipper'
      ? shipperNav
      : ownerNav
    : user?.VaiTro === 'Nhân viên tại quầy'
    ? posNav
    : shipperNav;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isShiftMismatch =
    Boolean(currentShift) &&
    realtimeShift.isOperatingHours &&
    currentShift.MaCa !== realtimeShift.maCa;

  const logoTarget = isOwner
    ? activeSpace === 'pos'
      ? '/pos'
      : activeSpace === 'shipper'
      ? '/shipper'
      : '/owner'
    : user?.VaiTro === 'Nhân viên tại quầy'
    ? '/pos'
    : '/shipper';

  return (
    <div className="min-h-screen bg-[#EEF4FA] text-[#0F172A] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#0369A1] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>

      {/* Floating Pill Header kính mờ trên nền xanh băng #EEF4FA */}
      <div className="sticky top-0 z-30 pt-3 px-4 sm:px-6 lg:px-8">
        <header className="mx-auto max-w-[1440px] rounded-2xl border border-[#D8E4F0] bg-white/95 backdrop-blur-md shadow-sm shadow-sky-900/5 px-4 sm:px-5">
          {/* Hàng trên: Thương hiệu + Chuyển phân hệ + Tra cứu SĐT + Ca & Tài khoản */}
          <div className="flex h-15 items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Mở menu điều hướng"
                className="lg:hidden rounded-xl border border-slate-300 p-2 text-slate-700 hover:bg-[#EEF4FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] cursor-pointer"
              >
                <Menu aria-hidden="true" className="h-5 w-5" />
              </button>

              <NavLink
                to={logoTarget}
                className="flex items-center gap-2.5 shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]"
              >
                <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0369A1] to-[#0E7490] text-white shadow-sm shadow-sky-900/20">
                  <Sparkles aria-hidden="true" className="h-4 w-4" />
                </div>
                <div className="hidden sm:block">
                  <p className="text-sm font-extrabold tracking-tight text-[#0F172A] leading-none">
                    EVO Laundry
                  </p>
                  <p className="mt-0.5 text-xs font-bold tracking-wide text-[#0369A1]">
                    Huế Studio POS
                  </p>
                </div>
              </NavLink>

              {/* Bộ chuyển phân hệ cho Chủ tiệm */}
              {isOwner && (
                <div className="hidden md:inline-flex items-center rounded-xl bg-[#EEF4FA] p-0.5 border border-[#D8E4F0]">
                  {[
                    { id: 'owner', label: 'Quản trị', to: '/owner' },
                    { id: 'pos', label: 'Quầy POS', to: '/pos' },
                    { id: 'shipper', label: 'Giao nhận', to: '/shipper' },
                  ].map((sp) => (
                    <Link
                      key={sp.id}
                      to={sp.to}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        activeSpace === sp.id
                          ? 'bg-white text-[#0369A1] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {sp.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Thanh tra cứu SĐT toàn cục + Ca hiện tại + User */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              {canSearchPhone && (
                <div className="relative w-40 sm:w-56 md:w-64">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
                  />
                  <input
                    type="search"
                    name="quickSearchPhone"
                    inputMode="tel"
                    autoComplete="off"
                    aria-label="Tra cứu nhanh đơn giặt theo số điện thoại khách hàng"
                    value={phoneQuery}
                    onChange={(e) => {
                      setPhoneQuery(e.target.value);
                      if (!e.target.value.trim()) setSearchOpen(false);
                    }}
                    onFocus={() => {
                      if (searchResults.length > 0) setSearchOpen(true);
                    }}
                    placeholder="Tra cứu SĐT khách…"
                    className="w-full rounded-xl border border-slate-300 bg-[#F5F9FD] pl-9 pr-8 py-1.5 text-sm text-[#0F172A] placeholder:text-slate-500 focus:border-[#0369A1] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]/30"
                  />
                  {phoneQuery && (
                    <button
                      type="button"
                      aria-label="Xóa tìm kiếm"
                      onClick={() => {
                        setPhoneQuery('');
                        setSearchResults([]);
                        setSearchOpen(false);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X aria-hidden="true" className="h-4 w-4" />
                    </button>
                  )}

                  {searchOpen && phoneQuery.trim().length >= 3 && (
                    <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-96 overflow-y-auto overscroll-contain rounded-2xl border border-[#D8E4F0] bg-white shadow-xl shadow-sky-900/10 z-50 p-2">
                      <div className="flex items-center justify-between px-2 py-1 text-xs font-medium text-slate-600">
                        <span aria-live="polite">
                          {searching
                            ? 'Đang tìm đơn theo SĐT…'
                            : `Tìm thấy ${searchResults.length} đơn`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSearchOpen(false)}
                          className="text-[#0369A1] font-semibold hover:underline cursor-pointer"
                        >
                          Đóng
                        </button>
                      </div>
                      {!searching && searchResults.length === 0 && (
                        <p className="px-3 py-4 text-center text-sm text-slate-600">
                          Không có đơn nào khớp với SĐT &ldquo;{phoneQuery}&rdquo;.
                        </p>
                      )}
                      <div className="divide-y divide-slate-100">
                        {searchResults.map((order) => (
                          <button
                            key={order.MaDonGiat}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/pos?order=${encodeURIComponent(order.MaDonGiat)}`);
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-sky-50/70 rounded-xl transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-sm text-[#0369A1] font-data">
                                {order.MaDonGiat}
                              </span>
                              <span className="font-semibold text-sm text-[#0F172A] font-data">
                                {formatCurrency(order.TongTienThanhToan)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600">
                              {order.TenKhachHang} • {order.SoDienThoaiKhach || 'Khách vãng lai'}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${getOrderStatusBadge(
                                  order.TrangThaiDon
                                )}`}
                              >
                                {order.TrangThaiDon}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${getPaymentStatusBadge(
                                  order.TrangThaiThanhToan
                                )}`}
                              >
                                {order.TrangThaiThanhToan}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {canSearchPhone && (
                <Link
                  to="/pos/shifts"
                  title={
                    isShiftMismatch
                      ? `Đang mở ca khác khung giờ (${currentShift.TenCa} - ${currentShift.MaCaLamViec}). Bấm để chốt/mở ca đúng giờ.`
                      : currentShift
                      ? `Ca đang mở: ${currentShift.TenCa} (${currentShift.MaCaLamViec})`
                      : 'Chưa mở ca thu ngân — bấm để mở ca'
                  }
                  className={`hidden sm:inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isShiftMismatch
                      ? 'border-amber-300 bg-amber-50 text-[#B45309] hover:bg-amber-100'
                      : !realtimeShift.isOperatingHours
                      ? 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : currentShift
                      ? 'border-cyan-300 bg-cyan-50 text-[#0E7490] hover:bg-cyan-100'
                      : 'border-amber-300 bg-amber-50 text-[#B45309] hover:bg-amber-100'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isShiftMismatch
                        ? 'bg-amber-600'
                        : !realtimeShift.isOperatingHours
                        ? 'bg-slate-500'
                        : currentShift
                        ? 'bg-[#06B6D4]'
                        : 'bg-amber-600'
                    }`}
                  />
                  {isShiftMismatch ? (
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
                  {realtimeShift.isOperatingHours && !currentShift && (
                    <span className="rounded-full bg-amber-200/80 px-1.5 py-0.2 text-xs font-bold text-amber-950">
                      Chưa mở
                    </span>
                  )}
                </Link>
              )}

              <div className="hidden sm:flex items-center gap-2 rounded-full border border-[#D8E4F0] bg-[#F5F9FD] pl-3 pr-1.5 py-1">
                <div className="text-right leading-tight">
                  <p className="text-xs font-bold text-[#0F172A]">{user?.HoTen}</p>
                  <p className="text-xs font-semibold text-[#0369A1]">{user?.VaiTro}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                  className="rounded-full p-1.5 text-slate-600 hover:bg-rose-50 hover:text-[#BE123C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 transition-colors cursor-pointer"
                >
                  <LogOut aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Hàng điều hướng ngang tinh gọn dạng Pill */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden lg:flex items-center gap-1.5 py-2 border-t border-[#E6EFF8] overflow-x-auto"
          >
            {currentNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-[#0369A1] text-white shadow-xs shadow-sky-900/20'
                        : 'text-slate-700 hover:bg-[#EEF4FA] hover:text-[#0369A1]'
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
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </header>
      </div>

      {/* Mobile Drawer sáng tinh khiết */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
          className="fixed inset-0 z-50 lg:hidden flex overscroll-contain"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white text-[#0F172A] h-full shadow-2xl flex flex-col border-r border-[#D8E4F0]">
            <div className="flex h-16 items-center justify-between px-4 border-b border-[#E6EFF8]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#0369A1] to-[#0E7490] text-white">
                  <Sparkles aria-hidden="true" className="h-4 w-4" />
                </div>
                <span className="text-sm font-extrabold text-[#0F172A]">EVO Laundry</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Đóng menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-[#EEF4FA] hover:text-slate-800 cursor-pointer"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            {isOwner && (
              <div className="grid grid-cols-3 gap-1 p-3 border-b border-[#E6EFF8]">
                {[
                  { id: 'owner', label: 'Quản trị', to: '/owner' },
                  { id: 'pos', label: 'POS', to: '/pos' },
                  { id: 'shipper', label: 'Ship', to: '/shipper' },
                ].map((sp) => (
                  <Link
                    key={sp.id}
                    to={sp.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`rounded-lg py-1.5 text-center text-xs font-semibold ${
                      activeSpace === sp.id
                        ? 'bg-[#0369A1] text-white'
                        : 'bg-[#EEF4FA] text-slate-700'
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
                  to="/pos/shifts"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold ${
                    isShiftMismatch || (realtimeShift.isOperatingHours && !currentShift)
                      ? 'border-amber-300 bg-amber-50 text-[#B45309]'
                      : 'border-cyan-300 bg-cyan-50 text-[#0E7490]'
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
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                        isActive
                          ? 'bg-[#0369A1] text-white'
                          : 'text-slate-700 hover:bg-[#EEF4FA] hover:text-[#0369A1]'
                      }`
                    }
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[#E6EFF8] flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] truncate">{user?.HoTen}</p>
                <p className="text-xs font-semibold text-[#0369A1]">{user?.VaiTro}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-rose-100 cursor-pointer"
              >
                <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                Thoát
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Nội dung chính trên nền xanh băng #EEF4FA */}
      <main id="main-content" className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-5">
        <Outlet />
      </main>
    </div>
  );
}
