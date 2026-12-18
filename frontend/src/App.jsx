import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
} from 'react-router-dom';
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
const OwnerFinanceHrPage = lazy(() => import('./pages/owner/OwnerFinanceHrPage'));
const OwnerStaffAuditPage = lazy(() => import('./pages/owner/OwnerStaffAuditPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const PosOrdersPage = lazy(() => import('./pages/pos/PosOrdersPage'));
const PosCreateOrderPage = lazy(() => import('./pages/pos/PosCreateOrderPage'));
const PosDeliveriesPage = lazy(() => import('./pages/pos/PosDeliveriesPage'));
const PosShiftsPage = lazy(() => import('./pages/pos/PosShiftsPage'));
const PosInventoryPage = lazy(() => import('./pages/pos/PosInventoryPage'));
const PosClearancePage = lazy(() => import('./pages/pos/PosClearancePage'));
const LoyaltyManagementPage = lazy(() => import('./pages/LoyaltyManagementPage'));
const B2BManagementPage = lazy(() => import('./pages/B2BManagementPage'));
const StaffAttendancePage = lazy(() => import('./pages/StaffAttendancePage'));
const CustomerPortalPage = lazy(() => import('./pages/portal/CustomerPortalPage'));
const ShipperDashboardPage = lazy(() => import('./pages/shipper/ShipperDashboardPage'));

function withSuspense(Component, label) {
  return (
    <Suspense fallback={<PageLoader label={label} />}>
      <Component />
    </Suspense>
  );
}

const ROUTE_TITLES = [
  { prefix: '/portal', title: 'Cổng Khách hàng' },
  { prefix: '/login', title: 'Đăng nhập' },
  { prefix: '/owner/loyalty', title: 'Ưu đãi & Đặt lịch' },
  { prefix: '/owner/b2b', title: 'Hợp đồng B2B' },
  { prefix: '/owner/customers', title: 'Khách hàng' },
  { prefix: '/owner/services', title: 'Bảng giá' },
  { prefix: '/owner/inventory', title: 'Kho & NCC' },
  { prefix: '/owner/incidents', title: 'Sự cố & Đồ quá hạn' },
  { prefix: '/owner/shifts', title: 'Đối soát ca' },
  { prefix: '/owner/finance', title: 'P&L & Lương' },
  { prefix: '/owner/staff', title: 'Nhân sự & Nhật ký' },
  { prefix: '/owner', title: 'Tổng quan' },
  { prefix: '/pos/new', title: 'Lập đơn mới' },
  { prefix: '/pos/deliveries', title: 'Giao nhận & COD' },
  { prefix: '/pos/customers', title: 'Khách hàng' },
  { prefix: '/pos/shifts', title: 'Ca làm việc' },
  { prefix: '/pos/inventory', title: 'Vật tư' },
  { prefix: '/pos/clearance', title: 'Đồ quá hạn' },
  { prefix: '/pos/loyalty', title: 'Ưu đãi & Đặt lịch' },
  { prefix: '/pos/b2b', title: 'B2B' },
  { prefix: '/pos/attendance', title: 'Chấm công & Lương' },
  { prefix: '/pos', title: 'Đơn giặt' },
  { prefix: '/shipper/attendance', title: 'Chấm công & Lương' },
  { prefix: '/shipper', title: 'Lịch giao nhận' },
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

function RootShell() {
  return (
    <>
      <RouteTitleManager />
      <ErrorBoundary>
        <Outlet />
      </ErrorBoundary>
    </>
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

// P2: Dùng Data Router (createBrowserRouter) để hỗ trợ useBlocker thống nhất trên toàn bộ điều hướng (menu, Back, Link)
const router = createBrowserRouter([
  {
    element: <RootShell />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        path: '/portal',
        element: withSuspense(CustomerPortalPage, 'Đang tải Cổng Khách hàng…'),
      },
      {
        path: '/portal/track/:maTraCuu',
        element: withSuspense(CustomerPortalPage, 'Đang tải thông tin đơn giặt…'),
      },
      { path: '/', element: <HomeRedirect /> },
      {
        path: '/owner',
        element: (
          <ProtectedRoute allowedRoles={['Chủ tiệm']}>
            <AppLayout />
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: withSuspense(OwnerDashboardPage, 'Đang tải tổng quan quản trị…') },
          { path: 'customers', element: withSuspense(CustomersPage, 'Đang tải danh sách khách hàng…') },
          { path: 'services', element: withSuspense(OwnerServicesPage, 'Đang tải bảng giá dịch vụ…') },
          { path: 'inventory', element: withSuspense(OwnerInventoryPage, 'Đang tải kho vật tư…') },
          { path: 'incidents', element: withSuspense(OwnerIncidentsOverduePage, 'Đang tải sự cố & đồ quá hạn…') },
          { path: 'shifts', element: withSuspense(OwnerShiftsPage, 'Đang tải đối soát ca…') },
          { path: 'loyalty', element: withSuspense(LoyaltyManagementPage, 'Đang tải thành viên & ưu đãi…') },
          { path: 'b2b', element: withSuspense(B2BManagementPage, 'Đang tải hợp đồng & công nợ B2B…') },
          { path: 'finance', element: withSuspense(OwnerFinanceHrPage, 'Đang tải tài chính P&L & lương…') },
          { path: 'staff', element: withSuspense(OwnerStaffAuditPage, 'Đang tải nhân sự & nhật ký…') },
        ],
      },
      {
        path: '/pos',
        element: (
          <ProtectedRoute allowedRoles={['Nhân viên tại quầy', 'Chủ tiệm']}>
            <AppLayout />
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: withSuspense(PosOrdersPage, 'Đang tải đơn giặt POS…') },
          { path: 'new', element: withSuspense(PosCreateOrderPage, 'Đang tải màn hình lập đơn…') },
          { path: 'deliveries', element: withSuspense(PosDeliveriesPage, 'Đang tải giao nhận & COD…') },
          { path: 'customers', element: withSuspense(CustomersPage, 'Đang tải danh sách khách hàng…') },
          { path: 'shifts', element: withSuspense(PosShiftsPage, 'Đang tải quản lý ca…') },
          { path: 'inventory', element: withSuspense(PosInventoryPage, 'Đang tải kho vật tư…') },
          { path: 'clearance', element: withSuspense(PosClearancePage, 'Đang tải đồ quá hạn…') },
          { path: 'loyalty', element: withSuspense(LoyaltyManagementPage, 'Đang tải ưu đãi & đặt lịch…') },
          { path: 'b2b', element: withSuspense(B2BManagementPage, 'Đang tải hợp đồng B2B…') },
          {
            path: 'attendance',
            element: (
              <ProtectedRoute allowedRoles={['Nhân viên tại quầy']}>
                {withSuspense(StaffAttendancePage, 'Đang tải chấm công & lương…')}
              </ProtectedRoute>
            ),
          },
        ],
      },
      {
        path: '/shipper',
        element: (
          <ProtectedRoute allowedRoles={['Nhân viên giao hàng']}>
            <AppLayout />
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: withSuspense(ShipperDashboardPage, 'Đang tải lịch giao nhận…') },
          { path: 'attendance', element: withSuspense(StaffAttendancePage, 'Đang tải chấm công & lương…') },
        ],
      },
      { path: '*', element: <HomeRedirect /> },
    ],
  },
]);

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
