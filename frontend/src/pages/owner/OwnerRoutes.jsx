import { Route, Routes } from 'react-router-dom';
import CustomersPage from '../CustomersPage';
import OwnerDashboardPage from './OwnerDashboardPage';
import OwnerServicesPage from './OwnerServicesPage';
import OwnerInventoryPage from './OwnerInventoryPage';
import OwnerIncidentsOverduePage from './OwnerIncidentsOverduePage';
import OwnerShiftsPage from './OwnerShiftsPage';
import OwnerStaffAuditPage from './OwnerStaffAuditPage';

export default function OwnerRoutes() {
  return (
    <Routes>
      <Route index element={<OwnerDashboardPage />} />
      <Route path="customers" element={<CustomersPage />} />
      <Route path="services" element={<OwnerServicesPage />} />
      <Route path="inventory" element={<OwnerInventoryPage />} />
      <Route path="incidents" element={<OwnerIncidentsOverduePage />} />
      <Route path="shifts" element={<OwnerShiftsPage />} />
      <Route path="staff" element={<OwnerStaffAuditPage />} />
    </Routes>
  );
}
