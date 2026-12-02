import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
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
  formatTime,
  getOrderStatusBadge,
  getPaymentStatusBadge,
} from '../utils/format';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentShift, setCurrentShift] = useState(null);

  // Global Quick Search SĐT (cho Chủ tiệm & Nhân viên tại quầy)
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
    { to: '/owner', label: 'Tổng quan & Tài chính', icon: LayoutDashboard, end: true },
    { to: '/owner/customers', label: 'Quản lý khách hàng', icon: Users },
    { to: '/owner/services', label: 'Bảng giá dịch vụ', icon: Tags },
    { to: '/owner/inventory', label: 'Duyệt kho & NCC', icon: Boxes },
    { to: '/owner/incidents', label: 'Sự cố & Đồ quá hạn', icon: AlertTriangle },
    { to: '/owner/shifts', label: 'Đối soát ca', icon: Wallet },
    { to: '/owner/staff', label: 'Nhân sự & Nhật ký', icon: Users },
  ];

  const posNav = [
    { to: '/pos', label: 'Quản lý đơn giặt', icon: ClipboardList, end: true },
    { to: '/pos/new', label: 'Lập đơn mới', icon: PlusCircle },
    { to: '/pos/customers', label: 'Khách hàng', icon: Users },
    { to: '/pos/shifts', label: 'Mở & Chốt ca', icon: Clock },
    { to: '/pos/inventory', label: 'Vật tư tiêu hao', icon: PackagePlus },
  ];

  const shipperNav = [
    { to: '/shipper', label: 'Đơn giao nhận của tôi', icon: Truck, end: true },
  ];

  const navGroups = [];
  if (user?.VaiTro === 'Chủ tiệm') {
    navGroups.push({ title: 'Quản trị Chủ tiệm', items: ownerNav });
    navGroups.push({ title: 'Nghiệp vụ Quầy POS', items: posNav });
    navGroups.push({ title: 'Vận chuyển', items: shipperNav });
  } else if (user?.VaiTro === 'Nhân viên tại quầy') {
    navGroups.push({ title: 'Quầy POS EVO Laundry', items: posNav });
  } else if (user?.VaiTro === 'Nhân viên giao hàng') {
    navGroups.push({ title: 'Giao nhận Shipper', items: shipperNav });
  }

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-600 to-blue-700 text-white shadow-sm">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <p className="text-base font-bold tracking-tight text-slate-900">EVO Laundry</p>
          <p className="text-xs font-medium text-sky-600">Quản lý Giặt Sấy POS</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.title}>
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-4 bg-slate-50/70">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{user?.HoTen}</p>
            <p className="truncate text-xs text-slate-500">
              {user?.VaiTro} • {user?.MaNhanVien}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Đăng xuất"
            aria-label="Đăng xuất"
            className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 transition-colors cursor-pointer"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-sky-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>

      {/* Sidebar Desktop */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Sidebar Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full bg-white shadow-xl z-10 overscroll-contain">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Đóng menu"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Mở menu"
                className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              >
                <Menu aria-hidden="true" className="h-5 w-5" />
              </button>

              {canSearchPhone && (
                <div className="relative w-64 sm:w-80 md:w-96">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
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
                    placeholder="Tra cứu nhanh SĐT khách (VD: 0988)…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/25"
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
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 rounded"
                    >
                      <X aria-hidden="true" className="h-4 w-4" />
                    </button>
                  )}

                  {searchOpen && phoneQuery.trim().length >= 3 && (
                    <div className="absolute left-0 right-0 mt-1.5 max-h-96 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white shadow-xl z-50 p-2">
                      <div className="flex items-center justify-between px-2 py-1 text-xs font-medium text-slate-500">
                        <span aria-live="polite">
                          {searching
                            ? 'Đang tìm đơn theo SĐT…'
                            : `Tìm thấy ${searchResults.length} đơn`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSearchOpen(false)}
                          className="text-sky-600 hover:underline"
                        >
                          Đóng
                        </button>
                      </div>
                      {!searching && searchResults.length === 0 && (
                        <p className="px-3 py-4 text-center text-sm text-slate-500">
                          Không có đơn nào khớp với SĐT "{phoneQuery}".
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
                            className="w-full text-left px-3 py-2.5 hover:bg-sky-50/70 rounded-lg transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-sm text-blue-700">
                                {order.MaDonGiat}
                              </span>
                              <span className="font-semibold text-sm text-slate-900">
                                {formatCurrency(order.TongTienThanhToan)}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between text-xs text-slate-600">
                              <span>
                                {order.TenKhachHang} • {order.SoDienThoaiKhach || 'Vãng lai'}
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${getOrderStatusBadge(
                                  order.TrangThaiDon
                                )}`}
                              >
                                {order.TrangThaiDon}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${getPaymentStatusBadge(
                                  order.TrangThaiThanhToan
                                )}`}
                              >
                                {order.TrangThaiThanhToan}
                              </span>
                              {order.ConChoCanKg && (
                                <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                  Chờ cân Kg
                                </span>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {canSearchPhone && (
                <button
                  type="button"
                  onClick={() => navigate('/pos/shifts')}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    currentShift
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {currentShift ? (
                    <span>
                      {currentShift.TenCa} ({formatTime(currentShift.GioBatDau)}–
                      {formatTime(currentShift.GioKetThuc)}) •{' '}
                      {currentShift.TenNhanVienTrucCa}
                    </span>
                  ) : (
                    <span>Chưa mở ca làm việc</span>
                  )}
                </button>
              )}

              <div className="hidden sm:flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
                <span>{user?.HoTen}</span>
                <span className="text-slate-400">|</span>
                <span className="text-blue-700 font-semibold">{user?.VaiTro}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main id="main-content" className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
