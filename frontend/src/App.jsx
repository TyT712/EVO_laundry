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
  { prefix: '/portal', title: 'Cổng Khách hàng EVO Laundry' },
  { prefix: '/login', title: 'Đăng nhập' },
  { prefix: '/owner/loyalty', title: 'Thành viên, Gói tháng & Đặt lịch' },
  { prefix: '/owner/b2b', title: 'Hợp đồng & Công nợ B2B' },
  { prefix: '/owner/customers', title: 'Khách hàng (Quản trị)' },
  { prefix: '/owner/services', title: 'Bảng giá Dịch vụ' },
  { prefix: '/owner/inventory', title: 'Kho vật tư & Nhà cung cấp' },
  { prefix: '/owner/incidents', title: 'Sự cố & Đồ quá hạn' },
  { prefix: '/owner/shifts', title: 'Đối soát Ca làm việc' },
  { prefix: '/owner/finance', title: 'Tài chính P&L, Chấm công & Lương' },
  { prefix: '/owner/staff', title: 'Nhân sự & Nhật ký' },
  { prefix: '/owner', title: 'Tổng quan Chủ tiệm' },
  { prefix: '/pos/new', title: 'Lập đơn giặt mới' },
  { prefix: '/pos/customers', title: 'Khách hàng (Quầy POS)' },
  { prefix: '/pos/shifts', title: 'Mở & Chốt ca' },
  { prefix: '/pos/inventory', title: 'Xuất & Nhập vật tư' },
  { prefix: '/pos/clearance', title: 'Kệ 2hand & Đồ tồn quá hạn' },
  { prefix: '/pos/loyalty', title: 'Gói tháng & Đặt lịch Online' },
  { prefix: '/pos/b2b', title: 'Đơn lô & Công nợ B2B' },
  { prefix: '/pos/attendance', title: 'Chấm công & Phiếu lương' },
  { prefix: '/pos', title: 'Quản lý Đơn giặt (POS)' },
  { prefix: '/shipper/attendance', title: 'Chấm công & Phiếu lương' },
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
          { path: 'customers', element: withSuspense(CustomersPage, 'Đang tải danh sách khách hàng…') },
          { path: 'shifts', element: withSuspense(PosShiftsPage, 'Đang tải quản lý ca…') },
          { path: 'inventory', element: withSuspense(PosInventoryPage, 'Đang tải kho vật tư…') },
          { path: 'clearance', element: withSuspense(PosClearancePage, 'Đang tải kệ 2hand & đồ tồn…') },
          { path: 'loyalty', element: withSuspense(LoyaltyManagementPage, 'Đang tải gói tháng & đặt lịch…') },
          { path: 'b2b', element: withSuspense(B2BManagementPage, 'Đang tải đơn lô B2B…') },
          { path: 'attendance', element: withSuspense(StaffAttendancePage, 'Đang tải chấm công & lương…') },
        ],
      },
      {
        path: '/shipper',
        element: (
          <ProtectedRoute allowedRoles={['Nhân viên giao hàng', 'Chủ tiệm']}>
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
