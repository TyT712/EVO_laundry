import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
} from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import { PageLoader } from './components/PageState';
import { AuthProvider, getDefaultRouteByRole, useAuth } from './context/AuthContext';
import { APP_TARGET, CUSTOMER_META, TARGET_META, targetPath } from './config/appTarget';

function withSuspense(load, label) {
  const Component = lazy(load);
  return (
    <Suspense fallback={<PageLoader label={label} />}>
      <Component />
    </Suspense>
  );
}

const ROUTE_TITLES = [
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

function staffRouteTitles() {
  if (APP_TARGET === 'all') return ROUTE_TITLES;
  const prefix = `/${APP_TARGET}`;
  return ROUTE_TITLES
    .filter((route) => route.prefix === '/login' || route.prefix === prefix || route.prefix.startsWith(prefix + '/'))
    .map((route) => ({ ...route, prefix: targetPath(route.prefix) }));
}

const routeTitles = import.meta.env.VITE_APP_TARGET === 'customer'
  ? []
  : staffRouteTitles();

const CUSTOMER_PATH = /^\/(?:portal\/?|(?:portal\/)?track\/[^/]+\/?)?$/i;
const defaultTitle = import.meta.env.VITE_APP_TARGET === 'customer'
  ? CUSTOMER_META.title
  : TARGET_META[APP_TARGET].title;

function RouteTitleManager() {
  const { pathname } = useLocation();
  const isFirstRender = useRef(true);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');

  useEffect(() => {
    const customerPage = (APP_TARGET === 'customer' || APP_TARGET === 'all') && CUSTOMER_PATH.test(pathname);
    const matched = routeTitles.find(({ prefix }) => pathname === prefix || pathname.startsWith(prefix + '/'));
    const pageTitle = customerPage
      ? CUSTOMER_META.title
      : matched
      ? `${matched.title} | EVO Laundry`
      : defaultTitle;
    document.title = pageTitle;

    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    setRouteAnnouncement(customerPage ? 'Cổng Khách hàng' : matched?.title ?? 'EVO Laundry');
    if (customerPage && /^\/(?:portal\/)?track\//i.test(pathname)) return;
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
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    if (import.meta.env.VITE_APP_TARGET !== 'shipper') return;

    // The browser can offer installation while the shipper is still on the login page.
    function captureInstallPrompt(event) {
      event.preventDefault();
      setInstallPrompt(event);
    }
    function clearInstallPrompt() {
      setInstallPrompt(null);
    }
    window.addEventListener('beforeinstallprompt', captureInstallPrompt);
    window.addEventListener('appinstalled', clearInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt);
      window.removeEventListener('appinstalled', clearInstallPrompt);
    };
  }, []);

  return (
    <>
      <RouteTitleManager />
      <ErrorBoundary>
        <Outlet context={{ installPrompt, setInstallPrompt }} />
      </ErrorBoundary>
    </>
  );
}

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const { pathname, search, hash } = useLocation();

  if (loading) {
    return <PageLoader fullScreen label="Đang tải phiên đăng nhập…" />;
  }

  if (!user) {
    const state = APP_TARGET === 'all' ? undefined : { returnTo: pathname + search + hash };
    return <Navigate to="/login" replace state={state} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.VaiTro)) {
    return <Navigate to={APP_TARGET === 'all' ? getDefaultRouteByRole(user.VaiTro) : '/'} replace />;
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

function customerRoutes() {
  const landing = withSuspense(
    () => import('./pages/portal/CustomerLandingPage'),
    'Đang tải Cổng Khách hàng…',
  );
  return ['/', '/track/:maTraCuu', '/portal', '/portal/track/:maTraCuu']
    .map((path) => ({ path, element: landing }));
}

function staffRoutes() {
  const target = import.meta.env.VITE_APP_TARGET;
  return [
    { path: '/login', element: withSuspense(() => import('./pages/LoginPage'), 'Đang tải đăng nhập…') },
    ...(target === 'all' ? customerRoutes() : []),
    ...(target === 'all' || target === 'owner' ? [
      {
        path: targetPath('/owner'),
        element: (
          <ProtectedRoute allowedRoles={TARGET_META.owner.allowedRoles}>
            {withSuspense(() => import('./components/AppLayout'), 'Đang tải giao diện…')}
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: withSuspense(() => import('./pages/owner/OwnerDashboardPage'), 'Đang tải tổng quan quản trị…') },
          { path: 'customers', element: withSuspense(() => import('./pages/CustomersPage'), 'Đang tải danh sách khách hàng…') },
          { path: 'services', element: withSuspense(() => import('./pages/owner/OwnerServicesPage'), 'Đang tải bảng giá dịch vụ…') },
          { path: 'inventory', element: withSuspense(() => import('./pages/owner/OwnerInventoryPage'), 'Đang tải kho vật tư…') },
          { path: 'incidents', element: withSuspense(() => import('./pages/owner/OwnerIncidentsOverduePage'), 'Đang tải sự cố & đồ quá hạn…') },
          { path: 'shifts', element: withSuspense(() => import('./pages/owner/OwnerShiftsPage'), 'Đang tải đối soát ca…') },
          { path: 'loyalty', element: withSuspense(() => import('./pages/LoyaltyManagementPage'), 'Đang tải thành viên & ưu đãi…') },
          { path: 'b2b', element: withSuspense(() => import('./pages/B2BManagementPage'), 'Đang tải hợp đồng & công nợ B2B…') },
          { path: 'finance', element: withSuspense(() => import('./pages/owner/OwnerFinanceHrPage'), 'Đang tải tài chính P&L & lương…') },
          { path: 'staff', element: withSuspense(() => import('./pages/owner/OwnerStaffAuditPage'), 'Đang tải nhân sự & nhật ký…') },
        ],
      }
    ] : []),
    ...(target === 'all' || target === 'pos' ? [
      {
        path: targetPath('/pos'),
        element: (
          <ProtectedRoute allowedRoles={TARGET_META.pos.allowedRoles}>
            {withSuspense(() => import('./components/AppLayout'), 'Đang tải giao diện…')}
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: withSuspense(() => import('./pages/pos/PosOrdersPage'), 'Đang tải đơn giặt POS…') },
          { path: 'new', element: withSuspense(() => import('./pages/pos/PosCreateOrderPage'), 'Đang tải màn hình lập đơn…') },
          { path: 'deliveries', element: withSuspense(() => import('./pages/pos/PosDeliveriesPage'), 'Đang tải giao nhận & COD…') },
          { path: 'customers', element: withSuspense(() => import('./pages/CustomersPage'), 'Đang tải danh sách khách hàng…') },
          { path: 'shifts', element: withSuspense(() => import('./pages/pos/PosShiftsPage'), 'Đang tải quản lý ca…') },
          { path: 'inventory', element: withSuspense(() => import('./pages/pos/PosInventoryPage'), 'Đang tải kho vật tư…') },
          { path: 'clearance', element: withSuspense(() => import('./pages/pos/PosClearancePage'), 'Đang tải đồ quá hạn…') },
          { path: 'loyalty', element: withSuspense(() => import('./pages/LoyaltyManagementPage'), 'Đang tải ưu đãi & đặt lịch…') },
          { path: 'b2b', element: withSuspense(() => import('./pages/B2BManagementPage'), 'Đang tải hợp đồng B2B…') },
          {
            path: 'attendance',
            element: (
              <ProtectedRoute allowedRoles={['Nhân viên tại quầy']}>
                {withSuspense(() => import('./pages/StaffAttendancePage'), 'Đang tải chấm công & lương…')}
              </ProtectedRoute>
            ),
          },
        ],
      }
    ] : []),
    ...(target === 'all' || target === 'shipper' ? [
      {
        path: targetPath('/shipper'),
        element: (
          <ProtectedRoute allowedRoles={TARGET_META.shipper.allowedRoles}>
            {withSuspense(() => import('./components/ShipperMobileLayout'), 'Đang tải giao diện…')}
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: withSuspense(() => import('./pages/shipper/ShipperDashboardPage'), 'Đang tải lịch giao nhận…') },
          { path: 'attendance', element: withSuspense(() => import('./pages/StaffAttendancePage'), 'Đang tải chấm công & lương…') },
        ],
      }
    ] : []),
    { path: '*', element: target === 'all' ? <HomeRedirect /> : <Navigate to="/" replace /> },
  ];
}

// Data Router supports useBlocker across links and browser history.
const router = createBrowserRouter([
  {
    element: <RootShell />,
    children: import.meta.env.VITE_APP_TARGET === 'customer'
      ? [...customerRoutes(), { path: '*', element: <Navigate to="/" replace /> }]
      : staffRoutes(),
  },
]);

export default function App() {
  const app = <RouterProvider router={router} />;
  return import.meta.env.VITE_APP_TARGET === 'customer' ? app : <AuthProvider>{app}</AuthProvider>;
}
