import { APP_TARGET, POS_URL, posPath, targetPath } from '../config/appTarget';
import { useEffect, useId, useRef, useState } from 'react';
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
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tags,
  TrendingUp,
  Truck,
  UserRound,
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

function OwnerNavBadge({ count, label }) {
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

  const drawerRef = useRef(null);
  const drawerAsideRef = useRef(null);
  const drawerOutsideRef = useRef(false);
  const hamburgerRef = useRef(null);

  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const listboxId = useId();
  const [activeIdx, setActiveIdx] = useState(-1);

  useEffect(() => {
    const tick = setInterval(() => {
      setRealtimeShift(getRealtimeShift());
    }, 15000);
    return () => clearInterval(tick);
  }, []);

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
  }, [mobileMenuOpen]);

  const canSearchPhone = (APP_TARGET !== 'owner' || Boolean(POS_URL)) &&
    (user?.VaiTro === 'Chủ tiệm' || user?.VaiTro === 'Nhân viên tại quầy');
  const [phoneQuery, setPhoneQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (!searchOpen) return undefined;
    const onDocClick = (e) => {
      if (!searchRef.current?.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    const onDocKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onDocKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onDocKeyDown);
    };
  }, [searchOpen]);

  useEffect(() => {
    setActiveIdx(-1);
  }, [searchResults]);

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

  useEffect(() => {
    const trimmed = phoneQuery.trim();
    if (!canSearchPhone || trimmed.length < 3) {
      setSearchResults([]);
      setSearchTotal(0);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get(
          `/orders/search-phone?sdt=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal }
        );
        const items = Array.isArray(res)
          ? res.slice(0, 8)
          : Array.isArray(res?.items)
          ? res.items.slice(0, 8)
          : [];
        const total = Array.isArray(res) ? res.length : Number(res?.total ?? items.length);
        setSearchResults(items);
        setSearchTotal(total);
        setSearchOpen(true);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setSearchResults([]);
        setSearchTotal(0);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [phoneQuery, canSearchPhone]);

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
              {canSearchPhone && (
                <div ref={searchRef} className="relative flex-1 min-w-0 sm:flex-initial sm:w-56 lg:w-64">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
                  />
                  <input
                    ref={searchInputRef}
                    type="search"
                    name="quickSearchPhone"
                    inputMode="tel"
                    autoComplete="off"
                    role="combobox"
                    aria-expanded={Boolean(searchOpen && phoneQuery.trim().length >= 3)}
                    aria-controls={
                      searchOpen && phoneQuery.trim().length >= 3 ? listboxId : undefined
                    }
                    aria-autocomplete="list"
                    aria-activedescendant={
                      activeIdx >= 0 ? `${listboxId}-opt-${activeIdx}` : undefined
                    }
                    aria-label="Tra cứu nhanh đơn giặt theo số điện thoại khách hàng"
                    value={phoneQuery}
                    onChange={(e) => {
                      setPhoneQuery(e.target.value);
                      if (!e.target.value.trim()) setSearchOpen(false);
                    }}
                    onFocus={() => {
                      if (phoneQuery.trim().length >= 3) setSearchOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (!searchOpen || searchResults.length === 0) {
                        if (e.key === 'Escape') setSearchOpen(false);
                        return;
                      }
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActiveIdx((i) => (i + 1) % searchResults.length);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setActiveIdx((i) =>
                          i <= 0 ? searchResults.length - 1 : i - 1
                        );
                      } else if (e.key === 'Enter' && activeIdx >= 0) {
                        e.preventDefault();
                        const chosen = searchResults[activeIdx];
                        if (chosen) {
                          setSearchOpen(false);
                          openPos(`/pos?order=${encodeURIComponent(chosen.MaDonGiat)}`);
                        }
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setSearchOpen(false);
                      }
                    }}
                    placeholder="Tra cứu SĐT khách…"
                    className={`w-full min-h-[40px] rounded-xl border border-slate-300 bg-surface-subtle pl-8 sm:pl-9 ${
                      phoneQuery ? 'pr-8' : 'pr-3'
                    } py-2 text-sm text-ink placeholder:text-slate-500 focus:border-primary focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30`}
                  />
                  {phoneQuery && (
                    <button
                      type="button"
                      aria-label="Xóa tìm kiếm"
                      onClick={() => {
                        setPhoneQuery('');
                        setSearchResults([]);
                        setSearchTotal(0);
                        setSearchOpen(false);
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X aria-hidden="true" className="h-4 w-4" />
                    </button>
                  )}

                  {searchOpen && phoneQuery.trim().length >= 3 && (
                    <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-96 overflow-y-auto overscroll-contain rounded-2xl border border-border-subtle bg-white shadow-xl shadow-sky-900/10 z-50 p-2">
                      <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs font-medium text-slate-600">
                        <div className="flex items-center gap-2 min-w-0">
                          <span aria-live="polite">
                            {searching
                              ? 'Đang tìm đơn theo SĐT…'
                              : `Tìm thấy ${searchTotal} đơn`}
                          </span>
                          {isOwner && activeSpace !== 'pos' && searchResults.length > 0 && (
                            <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-primary">
                              Mở ở Quầy POS
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSearchOpen(false)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg text-primary font-semibold hover:bg-sky-50 hover:underline cursor-pointer shrink-0"
                        >
                          Đóng
                        </button>
                      </div>
                      {!searching && searchResults.length === 0 && (
                        <div className="px-3 py-4 text-center space-y-2.5">
                          <p className="text-sm text-slate-600">
                            Không có đơn nào khớp với SĐT &ldquo;{phoneQuery}&rdquo;.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              const cleanedPhone = phoneQuery.trim();
                              setSearchOpen(false);
                              openPos(`/pos/new?phone=${encodeURIComponent(cleanedPhone)}`);
                            }}
                            className="evo-btn-primary min-h-[36px] px-3.5 py-1.5 text-xs"
                          >
                            <PlusCircle aria-hidden="true" className="h-3.5 w-3.5" />
                            Tạo đơn mới cho SĐT này
                          </button>
                        </div>
                      )}
                      <div
                        id={listboxId}
                        role="listbox"
                        aria-label="Kết quả tìm kiếm đơn theo SĐT"
                        className="divide-y divide-slate-100"
                      >
                        {searchResults.map((order, idx) => (
                          <button
                            key={order.MaDonGiat}
                            id={`${listboxId}-opt-${idx}`}
                            role="option"
                            aria-selected={idx === activeIdx}
                            type="button"
                            onMouseEnter={() => setActiveIdx(idx)}
                            onClick={() => {
                              setSearchOpen(false);
                              openPos(`/pos?order=${encodeURIComponent(order.MaDonGiat)}`);
                            }}
                            className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                              idx === activeIdx
                                ? 'bg-sky-50 ring-1 ring-inset ring-primary/40'
                                : 'hover:bg-sky-50/70'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-sm text-primary font-data">
                                {order.MaDonGiat}
                              </span>
                              <span className="font-semibold text-sm text-ink font-data">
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
                      {!searching && searchTotal > searchResults.length && (
                        <div className="mt-1.5 border-t border-border-soft pt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = phoneQuery.trim();
                              setSearchOpen(false);
                              openPos(`/pos?search=${encodeURIComponent(trimmed)}`);
                            }}
                            className="w-full rounded-xl px-3 py-2 text-center text-xs font-semibold text-primary hover:bg-sky-50 cursor-pointer"
                          >
                            +{searchTotal - searchResults.length} đơn khác — Xem tất cả trong Đơn giặt
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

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
      {mobileMenuOpen && (
        <dialog
          ref={drawerRef}
          id="mobile-nav-drawer"
          aria-label="Menu điều hướng"
          onCancel={(e) => {
            e.preventDefault();
            setMobileMenuOpen(false);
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
              setMobileMenuOpen(false);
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
                onClick={() => setMobileMenuOpen(false)}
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
                    onClick={() => setMobileMenuOpen(false)}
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
                  onClick={() => setMobileMenuOpen(false)}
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
                    onClick={() => setMobileMenuOpen(false)}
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
      )}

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
