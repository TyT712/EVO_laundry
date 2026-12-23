import { useId } from 'react';
import { Search } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { targetPath } from '../../config/appTarget';
import { formatCurrency } from '../../utils/format';

export function groupServices(services) {
  const groups = new Map();
  for (const service of services) {
    const group = service.NhomDichVu || 'Khác';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(service);
  }
  return Array.from(groups, ([nhom, items]) => ({ nhom, items }));
}

export function formatPromoDiscount(promo) {
  if (!promo) return '';
  return promo.LoaiGiam === 'Phần trăm'
    ? `Giảm ${Number(promo.GiaTriGiam || 0)}%${
        Number(promo.GiamToiDa || 0) > 0 ? ` (tối đa ${formatCurrency(promo.GiamToiDa)})` : ''
      }`
    : `Giảm ${formatCurrency(promo.GiaTriGiam)}`;
}

export const normalizeTrackingCode = (code) => String(code ?? '').trim().toUpperCase();

export function usePortalTrackingRoute() {
  const { maTraCuu } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const routeTrackCode = normalizeTrackingCode(maTraCuu || searchParams.get('code'));

  function updateTrackingRoute(code) {
    if (maTraCuu) {
      navigate(targetPath(`/portal/track/${encodeURIComponent(code)}`));
    } else {
      setSearchParams({ code });
    }
  }

  return { routeTrackCode, updateTrackingRoute };
}

export function TrackingForm({ value, onChange, onTrack, busy = false, showLabel = false }) {
  const id = useId();

  function handleSubmit(event) {
    event.preventDefault();
    const code = normalizeTrackingCode(value);
    if (code) onTrack(code);
  }

  return (
    <form onSubmit={handleSubmit} className="evo-card p-4">
      <label htmlFor={id} className={showLabel ? 'mb-2 block text-sm font-bold' : 'sr-only'}>
        Mã tra cứu trên phiếu giặt
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          type="text"
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Nhập mã tra cứu"
          className="evo-input min-w-0 flex-1 font-mono uppercase"
        />
        <button type="submit" disabled={busy} className="evo-btn-primary min-h-11 shrink-0 px-5">
          <Search aria-hidden="true" className="h-4 w-4" />
          {busy ? 'Đang tìm...' : 'Tra cứu'}
        </button>
      </div>
    </form>
  );
}
