import { useId } from 'react';
import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  details = [],
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy bỏ',
  variant = 'primary', // 'primary' | 'danger' | 'amber'
  loading = false,
}) {
  const descId = useId();

  const buttonClass =
    variant === 'danger'
      ? 'evo-btn-danger'
      : variant === 'amber'
      ? 'evo-btn-amber'
      : 'evo-btn-primary';

  const iconWrapClass =
    variant === 'danger'
      ? 'bg-rose-50 text-[#BE123C] border-rose-200'
      : variant === 'amber'
      ? 'bg-amber-50 text-[#B45309] border-amber-200'
      : 'bg-sky-50 text-[#0369A1] border-sky-200';

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeDisabled={loading}
      title={title}
      descriptionId={description ? descId : undefined}
      maxWidth="max-w-md"
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            autoFocus={variant === 'danger'}
            disabled={loading}
            onClick={onClose}
            className="evo-btn-secondary"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={buttonClass}
          >
            {loading ? 'Đang xử lý…' : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconWrapClass}`}
          >
            <AlertTriangle aria-hidden="true" className="h-5 w-5" />
          </div>
          <p id={descId} className="text-sm text-slate-700 leading-relaxed">
            {description}
          </p>
        </div>

        {details.length > 0 && (
          <dl className="rounded-xl border border-border-subtle bg-surface-subtle p-3.5 space-y-2 text-sm">
            {details.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3"
              >
                <dt className="text-xs font-medium text-slate-600">{row.label}</dt>
                <dd
                  className={`font-bold font-data ${
                    row.tone === 'danger'
                      ? 'text-[#BE123C]'
                      : row.tone === 'emerald'
                      ? 'text-[#047857]'
                      : row.tone === 'amber'
                      ? 'text-[#B45309]'
                      : 'text-[#0F172A]'
                  }`}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Modal>
  );
}
