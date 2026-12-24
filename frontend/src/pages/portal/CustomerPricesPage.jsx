import { useNavigate } from 'react-router-dom';
import { useApiData } from '../../api/useApiData';
import StatusBanner from '../../components/StatusBanner';
import PortalPricesTab from './PortalPricesTab';

export default function CustomerPricesPage() {
  const navigate = useNavigate();
  const services = useApiData('/portal/services');
  const promos = useApiData('/portal/promos');
  return <>
    <h1 className="text-2xl font-extrabold">Bảng giá & Ưu đãi</h1>
    <StatusBanner type="error" message={services.error || promos.error} />
    {services.loading && <p role="status">Đang tải bảng giá…</p>}
    <PortalPricesTab services={services.data || []} promos={promos.data || []}
      startBookingWithService={(service) => navigate('/book', { state: { services: [{ ...service, SoLuong: 1 }] } })}
      startBookingWithPromo={(promo) => navigate('/book', { state: { promoCode: promo.MaCode } })} />
  </>;
}
