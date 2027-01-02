import { lazy, Suspense, useEffect, useState } from 'react';
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation, useParams } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import GalaxyBackground from './components/GalaxyBackground';
import { PageLoader } from './components/PageState';
import { AuthProvider, getDefaultRouteByRole, useAuth } from './context/AuthContext';
import { APP_TARGET, TARGET_META, targetPath } from './config/appTarget';

function page(load, { fullScreen = false } = {}) {
  const Component = lazy(load);
  return (
    <Suspense fallback={<PageLoader fullScreen={fullScreen} transparent={!fullScreen} label="Đang tải…" />}>
      <Component />
    </Suspense>
  );
}

function RootShell() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    if (APP_TARGET !== 'shipper') return;
    const capture = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const clear = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', clear);
    return () => {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', clear);
    };
  }, []);
  return <ErrorBoundary><Outlet context={{ installPrompt, setInstallPrompt }} /></ErrorBoundary>;
}

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (loading) return <PageLoader fullScreen label="Đang tải phiên đăng nhập…" />;
  if (!user) return <Navigate to="/login" replace state={{ returnTo: pathname + search + hash }} />;
  return roles.includes(user.VaiTro) ? children : <Navigate to={getDefaultRouteByRole(user.VaiTro)} replace />;
}

function StaffHome() {
  const { user } = useAuth();
  return <Navigate to={getDefaultRouteByRole(user?.VaiTro)} replace />;
}

const legacyPaths = {
  new: 'orders/new', clearance: 'overdue', loyalty: 'marketing', attendance: 'my-attendance',
};
function LegacyStaff({ space }) {
  const { '*': tail = '' } = useParams();
  const { search, hash } = useLocation();
  const [head, ...rest] = tail.split('/');
  const path = head ? [legacyPaths[head] || head, ...rest].join('/') : space === 'owner' ? 'dashboard' : 'orders';
  return <Navigate replace to={targetPath('/app/' + path) + search + hash} />;
}

const staff = TARGET_META.staff.allowedRoles;
const owner = ['Chủ tiệm'];
const counter = ['Nhân viên tại quầy'];
const shipper = TARGET_META.shipper.allowedRoles;

const routes = [
  ...(import.meta.env.VITE_APP_TARGET === 'all' || import.meta.env.VITE_APP_TARGET === 'customer' ? [{
    path: '/', element: page(() => import('./components/CustomerLayout'), { fullScreen: true }),
    children: [
      { index: true, element: page(() => import('./pages/portal/CustomerHomePage')) },
      { path: 'prices', element: page(() => import('./pages/portal/CustomerPricesPage')) },
      { path: 'track/:maTraCuu?', element: page(() => import('./pages/portal/CustomerTrackPage')) },
      { path: 'book', element: page(() => import('./pages/portal/CustomerBookPage')) },
      { path: '2hand', element: page(() => import('./pages/portal/Customer2HandPage')) },
      { path: 'account', element: page(() => import('./pages/portal/CustomerAccountPage')) },
    ],
  }] : []),
  ...(import.meta.env.VITE_APP_TARGET !== 'customer' ? [
    { path: '/login', element: page(() => import('./pages/LoginPage'), { fullScreen: true }) },
  ] : []),
  ...(import.meta.env.VITE_APP_TARGET === 'all' || import.meta.env.VITE_APP_TARGET === 'staff' ? [
    { path: '/owner/*', element: <LegacyStaff space="owner" /> },
    { path: '/pos/*', element: <LegacyStaff space="pos" /> },
    { path: targetPath('/app'), element: <Protected roles={staff}>{page(() => import('./components/StaffLayout'), { fullScreen: true })}</Protected>, children: [
      { index: true, element: <StaffHome /> },
      ...[
        ['dashboard', () => import('./pages/owner/OwnerDashboardPage'), owner],
        ['analytics', () => import('./pages/owner/OwnerAnalyticsPage'), owner],
        ['orders', () => import('./pages/staff/OrdersPage')],
        ['orders/new', () => import('./pages/pos/PosCreateOrderPage')],
        ['deliveries', () => import('./pages/pos/PosDeliveriesPage')],
        ['shifts', () => import('./pages/staff/ShiftsPage')],
        ['customers', () => import('./pages/CustomersPage')],
        ['inventory', () => import('./pages/staff/InventoryPage')],
        ['marketing', () => import('./pages/staff/MarketingPage')],
        ['b2b', () => import('./pages/B2BManagementPage')],
        ['overdue', () => import('./pages/staff/OverduePage')],
        ['incidents', () => import('./pages/staff/IncidentsPage')],
        ['services', () => import('./pages/owner/OwnerServicesPage'), owner],
        ['finance', () => import('./pages/owner/OwnerFinanceHrPage'), owner],
        ['staff', () => import('./pages/owner/OwnerStaffAuditPage'), owner],
        ['my-attendance', () => import('./pages/StaffAttendancePage'), counter],
      ].map(([path, load, roles]) => ({ path, element: roles ? <Protected roles={roles}>{page(load)}</Protected> : page(load) })),
    ] },
  ] : []),
  ...(import.meta.env.VITE_APP_TARGET === 'all' || import.meta.env.VITE_APP_TARGET === 'shipper' ? [{
    path: targetPath('/shipper'), element: <Protected roles={shipper}>{page(() => import('./components/ShipperMobileLayout'), { fullScreen: true })}</Protected>,
    children: [
      { index: true, element: page(() => import('./pages/shipper/ShipperTasksPage')) },
      { path: 'cod', element: page(() => import('./pages/shipper/ShipperCodPage')) },
      { path: 'history', element: page(() => import('./pages/shipper/ShipperHistoryPage')) },
      { path: 'profile', element: page(() => import('./pages/shipper/ShipperProfilePage')) },
    ],
  }] : []),
  { path: '*', element: <Navigate to="/" replace /> },
];
const router = createBrowserRouter([{ element: <RootShell />, hydrateFallbackElement: <PageLoader fullScreen label="Đang tải…" />, children: routes }]);

export default function App() {
  const app = (
    <>
      <GalaxyBackground />
      <div className="relative z-10 min-h-screen bg-transparent">
        <RouterProvider router={router} />
      </div>
    </>
  );
  return APP_TARGET === 'customer' ? app : <AuthProvider>{app}</AuthProvider>;
}
