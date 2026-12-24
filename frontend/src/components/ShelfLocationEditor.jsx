import { useState } from 'react';
import { api } from '../api/client';
import Modal from './Modal';
import StatusBanner from './StatusBanner';

export default function ShelfLocationEditor({ order, onSaved }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.patch('/orders/' + encodeURIComponent(order.MaDonGiat) + '/shelf', { viTriKeLuuKho: value.trim() || null });
      setOpen(false);
      await onSaved();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <>
    <button type="button" className="evo-btn-secondary" onClick={() => { setValue(order.ViTriKeLuuKho || ''); setError(''); setOpen(true); }}>
      {order.ViTriKeLuuKho ? 'Kệ ' + order.ViTriKeLuuKho : 'Gắn vị trí kệ'}
    </button>
    <Modal open={open} title={'Vị trí kệ · ' + order.MaDonGiat} onClose={() => setOpen(false)} closeDisabled={busy}>
      <form className="space-y-3 p-4" onSubmit={submit}>
        <StatusBanner type="error" message={error} />
        <label className="block">Vị trí kệ lưu kho<input className="evo-input" maxLength={30} value={value} onChange={(event) => setValue(event.target.value)} /></label>
        <button className="evo-btn-primary" disabled={busy}>Lưu vị trí</button>
      </form>
    </Modal>
  </>;
}
