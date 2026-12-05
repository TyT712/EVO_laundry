import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import ErrorBoundary from './components/ErrorBoundary';
import { PageLoader } from './components/PageState';
import { AuthProvider, getDefaultRouteByRole, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';

const OwnerDashboardPage = lazy(() => import('./pages/owner/OwnerDashboardPage'));
const OwnerServicesPage = lazy(() => import('./pages/owner/OwnerServicesPage'));
const OwnerInventoryPage = lazy(() => import('./pages/owner/OwnerInventoryPage'));
const OwnerIncidentsOverduePage = lazy(() => import('./pages/owner/OwnerIncidentsOverduePage'));
const OwnerShiftsPage = lazy(() => import('./pages/owner/OwnerShiftsPage'));
const OwnerStaffAuditPage = lazy(() => import('./pages/owner/OwnerStaffAuditPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const PosOrdersPage = lazy(() => import('./pages/pos/PosOrdersPage'));
const PosCreateOrderPage = lazy(() => import('./pages/pos/PosCreateOrderPage'));
const PosShiftsPage = lazy(() => import('./pages/pos/PosShiftsPage'));
const PosInventoryPage = lazy(() => import('./pages/pos/PosInventoryPage'));
const ShipperDashboardPage = lazy(() => import('./pages/shipper/ShipperDashboardPage'));

function withSuspense(Component, label) {
  return (
    <Suspense fallback={<PageLoader label={label} />}>
      <Component />
    </Suspense>
  );
}

const ROUTE_TITLES = [
  { prefix: '/login', title: 'Đăng nhập' },
  { prefix: '/owner/customers', title: 'Khách hàng (Quản trị)' },
  { prefix: '/owner/services', title: 'Bảng giá Dịch vụ' },
  { prefix: '/owner/inventory', title: 'Kho vật tư & Nhà cung cấp' },
  { prefix: '/owner/incidents', title: 'Sự cố & Đồ quá hạn' },
  { prefix: '/owner/shifts', title: 'Đối soát Ca làm việc' },
  { prefix: '/owner/staff', title: 'Nhân sự & Nhật ký' },
  { prefix: '/owner', title: 'Tổng quan Chủ tiệm' },
  { prefix: '/pos/new', title: 'Lập đơn giặt mới' },
  { prefix: '/pos/customers', title: 'Khách hàng (Quầy POS)' },
  { prefix: '/pos/shifts', title: 'Mở & Chốt ca' },
  { prefix: '/pos/inventory', title: 'Xuất & Nhập vật tư' },
  { prefix: '/pos', title: 'Quản lý Đơn giặt (POS)' },
  { prefix: '/shipper', title: 'Lịch Giao nhận Shipper' },
];

function RouteTitleManager() {
  const { pathname } = useLocation();
  const isFirstRender = useRef(true);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');

  useEffect(() => {
    const matched = ROUTE_TITLES.find((r) => pathname.startsWith(r.prefix));
    const pageTitle = matched
      ? `${matched.title} | EVO Laundry`
      : 'EVO Laundry — Hệ thống Quản lý Giặt Sấy & POS';
    document.title = pageTitle;

    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    setRouteAnnouncement(matched ? matched.title : 'EVO Laundry');
    window.scrollTo({ top: 0, behavior: 'auto' });

    const raf = requestAnimationFrame(() => {
      document.getElementById('main-content')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [pathname]);

  return (
    <div role="status" aria-live="polite" className="sr-only">
      {routeAnnouncement ? `Đã chuyển tới trang ${routeAnnouncement}` : ''}
    </div>
  );
}

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <PageLoader fullScreen label="Đang tải phiên đăng nhập…" />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.VaiTro)) {
    return <Navigate to={getDefaultRouteByRole(user.VaiTro)} replace />;
  }

  return children;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return <PageLoader fullScreen label="Đang tải phiên đăng nhập…" />;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getDefaultRouteByRole(user.VaiTro)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <RouteTitleManager />
        <ErrorBoundary>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<HomeRedirect />} />

            {/* Phân hệ Chủ tiệm */}
            <Route
              path="/owner"
              element={
                <ProtectedRoute allowedRoles={['Chủ tiệm']}>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={withSuspense(OwnerDashboardPage, 'Đang tải tổng quan quản trị…')} />
              <Route path="customers" element={withSuspense(CustomersPage, 'Đang tải danh sách khách hàng…')} />
              <Route path="services" element={withSuspense(OwnerServicesPage, 'Đang tải bảng giá dịch vụ…')} />
              <Route path="inventory" element={withSuspense(OwnerInventoryPage, 'Đang tải kho vật tư…')} />
              <Route path="incidents" element={withSuspense(OwnerIncidentsOverduePage, 'Đang tải sự cố & đồ quá hạn…')} />
              <Route path="shifts" element={withSuspense(OwnerShiftsPage, 'Đang tải đối soát ca…')} />
              <Route path="staff" element={withSuspense(OwnerStaffAuditPage, 'Đang tải nhân sự & nhật ký…')} />
            </Route>

            {/* Phân hệ Quầy POS (Nhân viên tại quầy & Chủ tiệm) */}
            <Route
              path="/pos"
              element={
                <ProtectedRoute allowedRoles={['Nhân viên tại quầy', 'Chủ tiệm']}>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={withSuspense(PosOrdersPage, 'Đang tải đơn giặt POS…')} />
              <Route path="new" element={withSuspense(PosCreateOrderPage, 'Đang tải màn hình lập đơn…')} />
              <Route path="customers" element={withSuspense(CustomersPage, 'Đang tải danh sách khách hàng…')} />
              <Route path="shifts" element={withSuspense(PosShiftsPage, 'Đang tải quản lý ca…')} />
              <Route path="inventory" element={withSuspense(PosInventoryPage, 'Đang tải kho vật tư…')} />
            </Route>

            {/* Phân hệ Nhân viên Giao hàng (Shipper & Chủ tiệm) */}
            <Route
              path="/shipper"
              element={
                <ProtectedRoute allowedRoles={['Nhân viên giao hàng', 'Chủ tiệm']}>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={withSuspense(ShipperDashboardPage, 'Đang tải lịch giao nhận…')} />
            </Route>

            <Route path="*" element={<HomeRedirect />} />
          </Routes>
        </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
}
