import { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export default function StatusBanner({
  type = 'success',
  message = '',
  autoScroll = true,
  autoFocus = false,
  className = '',
  onClose,
}) {
  const bannerRef = useRef(null);

  useEffect(() => {
    if (!message || !bannerRef.current) return;
    if (autoScroll) {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      bannerRef.current.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'center',
      });
    }
    if (autoFocus) {
      bannerRef.current.focus({ preventScroll: true });
    }
  }, [message, autoScroll, autoFocus]);

  if (!message) return null;

  const isError = type === 'error';
  const isInfo = type === 'info';

  const toneClass = isError
    ? 'border-rose-300 bg-rose-50 text-danger-ink'
    : isInfo
    ? 'border-sky-300 bg-sky-50 text-primary'
    : 'border-emerald-300 bg-emerald-50 text-emerald-ink';

  return (
    <div
      ref={bannerRef}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      tabIndex={-1}
      className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center gap-2 focus:outline-none ${toneClass} ${className}`}
    >
      {isError ? (
        <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
      ) : isInfo ? (
        <Info aria-hidden="true" className="h-4 w-4 shrink-0" />
      ) : (
        <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
      )}
      <span className="flex-1 min-w-0 wrap-break-word">{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thông báo"
          className="ml-2 inline-flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
