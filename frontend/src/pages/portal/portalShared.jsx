import { useId, useState } from 'react';
import { Search } from 'lucide-react';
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

export function PortalCardSkeletons({ label }) {
  return (
    <div role="status" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((index) => (
        <div key={index} aria-hidden="true" className="evo-card space-y-4 p-5 motion-safe:animate-pulse">
          <div className="h-10 w-10 rounded-xl bg-primary-soft" />
          <div className="h-4 w-3/4 rounded bg-slate-200" />
          <div className="h-4 w-1/2 rounded bg-slate-200" />
          <div className="h-11 rounded-xl bg-primary-soft" />
        </div>
      ))}
    </div>
  );
}

export function TrackingForm({ value, onChange, onTrack, busy = false, showLabel = false, embedded = false }) {
  const id = useId();
  const [error, setError] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    const code = normalizeTrackingCode(value);
    if (!code) {
      setError('Vui lòng nhập mã đơn giặt hoặc mã tra cứu.');
      return;
    }
    setError('');
    onTrack(code);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={embedded ? undefined : 'evo-card p-4'}>
      <label htmlFor={id} className={showLabel ? 'mb-2 block text-sm font-bold' : 'sr-only'}>
        Mã đơn giặt hoặc mã tra cứu trên phiếu
      </label>
      <div className={`flex flex-col gap-2 ${embedded ? 'xl:flex-row' : 'sm:flex-row'}`}>
        <input
          id={id}
          type="text"
          required
          value={value}
          onChange={(event) => {
            setError('');
            onChange(event.target.value);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          placeholder="Nhập mã đơn (DG...) hoặc mã tra cứu"
          className="evo-input min-w-0 flex-1 uppercase placeholder:text-xs placeholder:normal-case sm:placeholder:text-sm"
        />
        <button type="submit" disabled={busy} className="evo-btn-primary min-h-11 shrink-0 px-5">
          <Search aria-hidden="true" className="h-4 w-4" />
          {busy ? 'Đang tìm...' : 'Tra cứu'}
        </button>
      </div>
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-danger-ink">{error}</p>}
    </form>
  );
}
