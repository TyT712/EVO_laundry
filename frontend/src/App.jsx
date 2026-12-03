import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import ErrorBoundary from './components/ErrorBoundary';
import { PageLoader } from './components/PageState';
import { AuthProvider, getDefaultRouteByRole, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import CustomersPage from './pages/CustomersPage';
import OwnerRoutes from './pages/owner/OwnerRoutes';
import PosCreateOrderPage from './pages/pos/PosCreateOrderPage';
import PosInventoryPage from './pages/pos/PosInventoryPage';
import PosOrdersPage from './pages/pos/PosOrdersPage';
import PosShiftsPage from './pages/pos/PosShiftsPage';
import ShipperDashboardPage from './pages/shipper/ShipperDashboardPage';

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
  useEffect(() => {
    const matched = ROUTE_TITLES.find((r) => pathname.startsWith(r.prefix));
    document.title = matched
      ? `${matched.title} | EVO Laundry`
      : 'EVO Laundry — Hệ thống Quản lý Giặt Sấy & POS';
  }, [pathname]);
  return null;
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
              path="/owner/*"
              element={
                <ProtectedRoute allowedRoles={['Chủ tiệm']}>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="*" element={<OwnerRoutes />} />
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
              <Route index element={<PosOrdersPage />} />
              <Route path="new" element={<PosCreateOrderPage />} />
              <Route path="customers" element={<CustomersPage />} />
              <Route path="shifts" element={<PosShiftsPage />} />
              <Route path="inventory" element={<PosInventoryPage />} />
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
              <Route index element={<ShipperDashboardPage />} />
            </Route>

            <Route path="*" element={<HomeRedirect />} />
          </Routes>
        </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
}
