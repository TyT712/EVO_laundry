import { useNavigate } from 'react-router-dom';
import { useApiData } from '../../api/useApiData';
import StatusBanner from '../../components/StatusBanner';
import PortalPricesTab from './PortalPricesTab';

export default function CustomerPricesPage() {
  const navigate = useNavigate();
  const services = useApiData('/portal/services');
  return <>
    <header className="space-y-2 rounded-3xl border border-border-subtle bg-primary-soft px-5 py-7 sm:px-8">
      <h1 className="text-3xl font-extrabold text-ink sm:text-4xl">Bảng giá dịch vụ</h1>
      <p className="text-sm text-muted-foreground sm:text-base">
        Minh bạch theo từng nhóm dịch vụ · Áo quần &amp; Chăn ga cân chính xác sau khi giặt
      </p>
    </header>
    <StatusBanner type="error" message={services.error} />
    {services.loading && <p role="status">Đang tải bảng giá…</p>}
    {services.data && <PortalPricesTab services={services.data}
      startBookingWithService={(service) => navigate('/book', { state: { services: [{ ...service, SoLuong: 1 }] } })} />}
  </>;
}
