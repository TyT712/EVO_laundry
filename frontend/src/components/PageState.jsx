import { Inbox, RefreshCw } from 'lucide-react';

export function PageLoader({
  label = 'Đang tải dữ liệu…',
  fullScreen = false,
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        fullScreen
          ? 'min-h-screen flex flex-col items-center justify-center gap-3 bg-canvas text-slate-700 px-4'
          : 'evo-card p-10 flex flex-col items-center justify-center gap-3 text-slate-700'
      }
    >
      <RefreshCw
        aria-hidden="true"
        className="h-6 w-6 text-primary animate-spin motion-reduce:animate-none"
      />
      <p className="text-sm font-medium text-slate-700">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Chưa có dữ liệu',
  description = '',
  action = null,
}) {
  return (
    <div className="evo-card p-10 text-center flex flex-col items-center justify-center gap-2">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-subtle border border-border-subtle text-slate-600">
        <Icon aria-hidden="true" className="h-5 w-5" />
      </div>
      <p className="text-sm font-bold text-ink">{title}</p>
      {description && <p className="text-xs text-slate-600 max-w-md">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
