import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { formatCurrency } from '../../utils/format';
import PortalTabs from './PortalTabs';
import { isExpressService, ServiceGroupIcon, ServiceIcon } from './ServiceIcons';

const groupOrder = ['Áo quần', 'Chăn ga', 'Là hơi'];
const groupTints = {
  'Áo quần': 'bg-primary-soft text-primary',
  'Chăn ga': 'bg-cyan-50 text-cyan-ink',
  'Là hơi': 'bg-emerald-50 text-emerald-ink',
};

function ServiceCard({ service, onBook }) {
  const express = isExpressService(service);
  const tint = express ? 'bg-amber-50 text-amber-ink' : groupTints[service.NhomDichVu] || groupTints['Áo quần'];

  return (
    <article className="evo-card flex min-w-0 flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex h-12 w-12 items-center justify-center rounded-xl ${tint}`}>
          <ServiceIcon service={service} className="h-7 w-7" />
        </span>
        {express && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-ink">Nhanh &lt; 4H</span>}
      </div>
      <h2 className="min-w-0 wrap-break-word font-bold text-ink">{service.TenDichVu}</h2>
      <div className="mt-auto space-y-2">
        <p className="flex flex-wrap items-baseline gap-x-1 font-data tabular-nums">
          <strong className="text-2xl text-primary">{formatCurrency(service.DonGiaNiemYet)}</strong>
          <span className="text-sm text-muted-foreground">/{service.DonViTinh}</span>
        </p>
        {Number(service.MucGiaToiThieu) > 0 ? (
          <p className="inline-block rounded-lg bg-surface-subtle px-2.5 py-1 text-xs font-semibold text-muted-foreground">
            Tối thiểu <span className="font-data tabular-nums">{formatCurrency(service.MucGiaToiThieu)}</span>/lượt (nếu cân thấp hơn)
          </p>
        ) : service.DonViTinh === 'Chiếc' && (
          <p className="text-xs font-semibold text-muted-foreground">Tính theo chiếc · nhận là ngay</p>
        )}
      </div>
      <button type="button" onClick={() => onBook(service)}
        className="evo-btn-primary min-h-11 w-full duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
        <CalendarClock aria-hidden="true" className="h-4 w-4" />
        Đặt lịch ngay
      </button>
    </article>
  );
}

export default function PortalPricesTab({ services, startBookingWithService }) {
  const [selected, setSelected] = useState(null);
  const groups = new Map(groupOrder.map((group) => [group, []]));
  for (const service of services) {
    const group = service.NhomDichVu || 'Khác';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(service);
  }
  const populatedGroups = Array.from(groups).filter(([, items]) => items.length > 0);
  if (!populatedGroups.length) {
    return <p className="evo-card p-5 text-sm text-muted-foreground">Hiện chưa có dịch vụ đang áp dụng.</p>;
  }

  const populatedMap = new Map(populatedGroups);
  const activeGroup = populatedMap.has(selected) ? selected : populatedGroups[0][0];
  const activeServices = populatedMap.get(activeGroup) || [];
  const tabs = populatedGroups.map(([group, items]) => ({
    key: group,
    content: <>
      <ServiceGroupIcon group={group} className="h-5 w-5 text-primary" />
      {group}
      <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-data text-xs tabular-nums text-muted-foreground"
        aria-label={`${items.length} dịch vụ`}>{items.length}</span>
    </>,
  }));

  return (
    <div className="space-y-4">
      <PortalTabs label="Nhóm dịch vụ" tabs={tabs} selected={activeGroup} onSelect={setSelected}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {activeServices.map((service) => (
            <ServiceCard key={service.MaDichVu} service={service} onBook={startBookingWithService} />
          ))}
        </div>
      </PortalTabs>
    </div>
  );
}
