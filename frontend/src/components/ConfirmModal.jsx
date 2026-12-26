import Modal from './Modal';

export default function ConfirmModal({
  open,
  title = 'Xác nhận thao tác',
  message = '',
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  danger = false,
  busy = false,
  error = '',
  onConfirm,
  onClose,
}) {
  return (
    <Modal
      open={Boolean(open)}
      onClose={busy ? undefined : onClose}
      closeDisabled={busy}
      title={title}
      error={error}
      maxWidth="max-w-md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="evo-btn-secondary px-4 py-2 text-sm"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`${danger ? 'evo-btn-danger' : 'evo-btn-primary'} px-4 py-2 text-sm`}
          >
            {busy ? 'Đang xử lý…' : confirmLabel}
          </button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-slate-700">{message}</p>
    </Modal>
  );
}
