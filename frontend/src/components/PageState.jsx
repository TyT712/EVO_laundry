import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';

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

export function ErrorState({
  message = 'Đã xảy ra lỗi khi tải dữ liệu.',
  onRetry = null,
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-danger-ink flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 font-medium">
        <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="evo-btn-secondary min-h-[32px] px-3 py-1.5 text-xs border-rose-200 text-danger-ink hover:bg-rose-100 hover:text-danger-ink"
        >
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          Thử lại
        </button>
      )}
    </div>
  );
}
