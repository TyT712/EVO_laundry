import { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

export default function StatusBanner({
  type = 'success',
  message = '',
  autoScroll = true,
  autoFocus = false,
  className = '',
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

  return (
    <div
      ref={bannerRef}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      tabIndex={-1}
      className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center gap-2 focus:outline-none ${
        isError
          ? 'border-rose-300 bg-rose-50 text-danger-ink'
          : 'border-emerald-300 bg-emerald-50 text-emerald-ink'
      } ${className}`}
    >
      {isError ? (
        <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
      ) : (
        <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
}
