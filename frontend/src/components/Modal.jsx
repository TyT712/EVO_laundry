import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  descriptionId,
  maxWidth = 'max-w-lg',
  headerRight = null,
  children,
  footer = null,
  closeDisabled = false,
}) {
  const titleId = useId();
  const subtitleId = useId();
  const dialogRef = useRef(null);
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialogEl = dialogRef.current;
    if (!open || !dialogEl) return undefined;

    previousFocusRef.current = document.activeElement;
    if (!dialogEl.open) {
      dialogEl.showModal();
    }

    const focusTimer = setTimeout(() => {
      if (panelRef.current && !panelRef.current.contains(document.activeElement)) {
        const autofocusEl = panelRef.current.querySelector('[autofocus]');
        if (autofocusEl instanceof HTMLElement && !autofocusEl.hasAttribute('disabled')) {
          autofocusEl.focus();
          return;
        }
        const focusable = panelRef.current.querySelector(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable instanceof HTMLElement) {
          focusable.focus();
        } else {
          panelRef.current.focus();
        }
      }
    }, 0);

    return () => {
      clearTimeout(focusTimer);
      if (dialogEl.open) {
        dialogEl.close();
      }
      if (
        previousFocusRef.current instanceof HTMLElement &&
        previousFocusRef.current.isConnected &&
        (!document.activeElement || document.activeElement === document.body)
      ) {
        previousFocusRef.current.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  const isPointerOutsidePanel = (e) => {
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return false;
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const describedBy = [descriptionId, subtitle ? subtitleId : null]
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onCancel={(e) => {
        e.preventDefault();
        if (!closeDisabled && onClose) onClose();
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isPointerOutsidePanel(e);
      }}
      onPointerUp={(e) => {
        const wasOutside = pressedOutsideRef.current;
        pressedOutsideRef.current = false;
        if (wasOutside && isPointerOutsidePanel(e) && !closeDisabled && onClose) {
          onClose();
        }
      }}
      className="evo-dialog"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`flex max-h-[92vh] w-full ${maxWidth} flex-col rounded-2xl bg-white shadow-2xl border border-border-subtle overflow-hidden focus:outline-none`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-surface-subtle px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-extrabold text-ink truncate">
              {title}
            </h2>
            {subtitle && (
              <p id={subtitleId} className="mt-0.5 text-xs text-slate-600">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerRight}
            <button
              type="button"
              disabled={closeDisabled || !onClose}
              onClick={() => !closeDisabled && onClose?.()}
              aria-label="Đóng hộp thoại"
              className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-lg p-2 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>

        {footer && (
          <div className="border-t border-border-subtle bg-surface-subtle px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}
