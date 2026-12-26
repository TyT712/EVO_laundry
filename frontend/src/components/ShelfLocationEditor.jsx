import { useId, useState } from 'react';
import { api, getErrorMessage } from '../api/client';
import Modal from './Modal';

export default function ShelfLocationEditor({ order, onSaved, compact = false }) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.patch('/orders/' + encodeURIComponent(order.MaDonGiat) + '/shelf', {
        viTriKeLuuKho: value.trim() || null,
      });
      setOpen(false);
      await onSaved?.();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={`evo-btn-secondary ${compact ? 'py-1 px-2 text-xs' : 'py-1.5 px-3 text-xs'}`}
        onClick={() => {
          setValue(order.ViTriKeLuuKho || '');
          setError('');
          setOpen(true);
        }}
      >
        {order.ViTriKeLuuKho ? 'Kệ ' + order.ViTriKeLuuKho : 'Gắn vị trí kệ'}
      </button>
      <Modal
        open={open}
        title={'Vị trí kệ · ' + order.MaDonGiat}
        error={error}
        onClearError={() => setError('')}
        onClose={() => !busy && setOpen(false)}
        closeDisabled={busy}
        maxWidth="max-w-sm"
      >
        <form className="space-y-3.5" onSubmit={submit}>
          <div>
            <label htmlFor={inputId} className="mb-1 block text-xs font-bold text-slate-700">
              Vị trí kệ lưu kho
            </label>
            <input
              id={inputId}
              type="text"
              className="evo-input text-sm"
              maxLength={30}
              placeholder="VD: Kệ A2 - Tầng 1"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" className="evo-btn-primary px-4 py-2 text-sm" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu vị trí'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
