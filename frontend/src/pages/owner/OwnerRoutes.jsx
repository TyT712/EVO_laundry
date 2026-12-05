import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { PageLoader } from '../../components/PageState';

const CustomersPage = lazy(() => import('../CustomersPage'));
const OwnerDashboardPage = lazy(() => import('./OwnerDashboardPage'));
const OwnerServicesPage = lazy(() => import('./OwnerServicesPage'));
const OwnerInventoryPage = lazy(() => import('./OwnerInventoryPage'));
const OwnerIncidentsOverduePage = lazy(() => import('./OwnerIncidentsOverduePage'));
const OwnerShiftsPage = lazy(() => import('./OwnerShiftsPage'));
const OwnerStaffAuditPage = lazy(() => import('./OwnerStaffAuditPage'));

export default function OwnerRoutes() {
  return (
    <Suspense fallback={<PageLoader label="Đang tải dữ liệu quản trị…" />}>
      <Routes>
        <Route index element={<OwnerDashboardPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="services" element={<OwnerServicesPage />} />
        <Route path="inventory" element={<OwnerInventoryPage />} />
        <Route path="incidents" element={<OwnerIncidentsOverduePage />} />
        <Route path="shifts" element={<OwnerShiftsPage />} />
        <Route path="staff" element={<OwnerStaffAuditPage />} />
      </Routes>
    </Suspense>
  );
}
