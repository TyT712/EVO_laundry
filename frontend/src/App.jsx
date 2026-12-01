import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import { AuthProvider, getDefaultRouteByRole, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import CustomersPage from './pages/CustomersPage';
import OwnerRoutes from './pages/owner/OwnerRoutes';
import PosCreateOrderPage from './pages/pos/PosCreateOrderPage';
import PosInventoryPage from './pages/pos/PosInventoryPage';
import PosOrdersPage from './pages/pos/PosOrdersPage';
import PosShiftsPage from './pages/pos/PosShiftsPage';
import ShipperDashboardPage from './pages/shipper/ShipperDashboardPage';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">
        Đang tải phiên đăng nhập...
      </div>
    );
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
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getDefaultRouteByRole(user.VaiTro)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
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
      </BrowserRouter>
    </AuthProvider>
  );
}
