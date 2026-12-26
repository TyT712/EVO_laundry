import { ChevronDown, ChevronRight } from 'lucide-react';

function IntakeIcon() {
  return (
    <>
      <path d="M7 8H5a1 1 0 0 0-1 1v1m21-2h2a1 1 0 0 1 1 1v1M7 23l1 5h16l1-5" />
      <path d="M9 18V4h10l4 4v10M19 4v5h4M12 12h8m-8 3h5" />
      <path d="M4 18h24v5H4zm8 5v5m8-5v5" />
    </>
  );
}

function WashingIcon({ active }) {
  return (
    <>
      <circle cx="16" cy="16" r="13" />
      <circle cx="16" cy="16" r="10" />
      <g className={active ? 'evo-drum-spin' : undefined}>
        <path d="M23 13c-3-5-11-4-12 2-1 4 4 7 7 4 2-2 0-5-2-4m4 8c4-2 5-6 4-9" />
        <circle cx="10" cy="19" r="1" />
        <circle cx="17" cy="11" r=".75" />
      </g>
    </>
  );
}

function DryingIcon({ active }) {
  return (
    <>
      <g className={active ? 'evo-shirt-sway' : undefined}>
        <path d="M12 5a2 2 0 1 1 3 1.7c-.7.4-1 1-1 1.8m0 0-6 3m6-3 6 3" />
        <path d="M11 11c0 3 6 3 6 0l4 1 3 5-4 2-2-2v10h-8V17l-2 2-4-2 3-5z" />
      </g>
      <path className={active ? 'evo-wind-blow' : undefined} d="M22 8c2-2 4 1 6-1m-3 13c2-2 3 1 5-1m-8 5c2-2 3 1 5-1" />
    </>
  );
}

function ParcelIcon() {
  return (
    <>
      <path d="m16 4 12 6v12l-12 6-12-6V10z" />
      <path d="m4 10 12 6 12-6m-12 6v12M10 7l12 6v5l-3 1.5v-5L7 8.5" />
    </>
  );
}

function DeliveredIcon() {
  return (
    <>
      <circle cx="16" cy="16" r="12" />
      <path d="m10 16 4 4 8-8" strokeWidth="2.25" />
    </>
  );
}

const steps = [
  { label: 'Tiếp nhận', caption: 'Đã tiếp nhận tại tiệm', Icon: IntakeIcon },
  { label: 'Đang giặt', caption: 'Đang giặt sạch', Icon: WashingIcon },
  { label: 'Đang sấy/là', caption: 'Đang sấy khô & là phẳng', Icon: DryingIcon },
  { label: 'Chờ trả hàng', caption: 'Đóng gói xong, chờ trả', Icon: ParcelIcon },
  { label: 'Đã trả hàng', caption: 'Đã bàn giao hoàn tất', Icon: DeliveredIcon },
];

function StepConnector({ completed, active, isDelivered }) {
  const railColor = isDelivered ? 'bg-emerald-500' : 'bg-primary';
  const arrowColor = isDelivered ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
    : completed || active ? 'border-sky-200 bg-sky-50 text-primary'
    : 'border-slate-200 bg-surface text-slate-500';

  return (
    <span aria-hidden="true" className="absolute top-14 bottom-0 left-7 flex w-0 items-center justify-center md:top-7 md:bottom-auto md:left-[calc(50%+1.75rem)] md:h-0 md:w-[calc(100%-3.5rem)]">
      {completed ? (
        <span className={`absolute h-full w-0.5 md:h-0.5 md:w-full ${railColor}`} />
      ) : (
        <span className={`absolute h-full w-0 border-l-2 border-dashed md:h-0 md:w-full md:border-t-2 md:border-l-0 ${active ? 'border-sky-300' : 'border-slate-300'}`}>
          {active && <span className="evo-flow-dash absolute top-0 -left-0.5 h-full w-0.5 overflow-hidden md:-top-0.5 md:left-0 md:h-0.5 md:w-full" />}
        </span>
      )}
      <span className={`relative grid size-4 shrink-0 place-items-center rounded-full border md:size-5 ${arrowColor}`}>
        <ChevronDown className="size-3 md:hidden" />
        <ChevronRight className="hidden size-3 md:block" />
      </span>
    </span>
  );
}

export default function OrderStatusStepper({ status }) {
  if (status === 'Đã hủy') return null;

  const stage = steps.findIndex(({ label }) => label === status);
  const isDelivered = status === 'Đã trả hàng';

  return (
    <ol aria-label="Tiến độ xử lý đơn giặt" role="list" className="grid md:grid-cols-5">
      {steps.map(({ label, caption, Icon }, index) => {
        const active = index === stage;
        const reached = index <= stage;
        const nodeColor = isDelivered ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
          : active ? 'border-primary bg-primary-soft text-primary ring-2 ring-sky-200'
          : reached ? 'border-sky-200 bg-sky-50 text-primary'
          : 'border-slate-200 bg-surface-subtle text-slate-500';

        return (
          <li key={label} aria-current={active ? 'step' : undefined} className="relative flex min-w-0 items-start gap-3 pb-8 last:pb-0 md:flex-col md:items-center md:gap-2 md:px-1 md:pb-0 md:text-center">
            {index < steps.length - 1 && <StepConnector completed={index < stage} active={active} isDelivered={isDelivered} />}
            <span className={`relative flex size-14 shrink-0 items-center justify-center rounded-full border ${nodeColor} ${isDelivered && active ? 'ring-2 ring-emerald-500/40' : ''}`}>
              <svg aria-hidden="true" className="size-8" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <Icon active={active} />
              </svg>
            </span>
            <div className="min-w-0 self-center">
              <p className={`text-sm leading-tight font-semibold ${isDelivered ? 'text-emerald-ink' : reached ? 'text-primary' : 'text-muted-foreground'}`}>{label}</p>
              {caption && <p className="mt-1 text-xs leading-snug text-muted-foreground">{caption}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
