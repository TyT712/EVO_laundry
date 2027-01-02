import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Truck } from 'lucide-react';
import { useApiData } from '../../api/useApiData';
import StatusBanner from '../../components/StatusBanner';
import PriceEstimatorCard from '../../components/PriceEstimatorCard';
import PortalPricesTab from './PortalPricesTab';
import { PortalCardSkeletons } from './portalShared';

export default function CustomerPricesPage() {
  const navigate = useNavigate();
  const [refreshKey, setRefreshKey] = useState(0);
  const services = useApiData('/portal/services', refreshKey);
  return <>
    <header className="space-y-2 rounded-3xl border border-border-subtle bg-primary-soft px-5 py-7 sm:px-8">
      <h1 className="text-3xl font-extrabold text-ink sm:text-4xl">Bảng giá dịch vụ</h1>
      <p className="inline-flex items-start gap-2 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-ink">
        <Truck aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />
        <span>Giao nhận tận nơi TP. Huế: <span className="font-data">20.000đ</span>/lượt · Cân chính xác sau khi giặt</span>
      </p>
    </header>
    <PriceEstimatorCard
      services={services.data}
      onBookSelected={(selected) => navigate('/book', { state: { services: selected } })}
    />
    <StatusBanner type="error" message={services.error} />
    {services.error && (
      <button type="button" className="evo-btn-secondary min-h-11 self-start" onClick={() => setRefreshKey((key) => key + 1)}>Thử lại</button>
    )}
    {services.loading && <PortalCardSkeletons label="Đang tải bảng giá…" />}
    {services.data && <PortalPricesTab services={services.data}
      startBookingWithService={(service) => navigate('/book', { state: { services: [{ ...service, SoLuong: 1 }] } })} />}
  </>;
}
