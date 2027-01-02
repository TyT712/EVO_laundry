import { useId, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MapPin, ScanLine } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';

const SHELF_PRESETS = ['K1-A1', 'K1-A2', 'K2-B1', 'K2-B2', 'TREO-01'];

export function parseBagScanCode(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return { maDonGiat: '', bagLabel: '' };
  const parts = text.split('|').map((part) => part.trim());
  if (parts[0]?.toUpperCase() === 'EVO-BAG') {
    return {
      maDonGiat: parts[1] || '',
      bagLabel: parts[2] || '',
    };
  }
  return { maDonGiat: text, bagLabel: '' };
}

export default function QuickShelfScanner({ onAssigned }) {
  const scanId = useId();
  const shelfId = useId();
  const scanInputRef = useRef(null);
  const [scanCode, setScanCode] = useState('');
  const [shelf, setShelf] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastAssigned, setLastAssigned] = useState(null);

  const parsed = parseBagScanCode(scanCode);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const parsedCode = parseBagScanCode(scanCode);
    const maDonGiat = parsedCode.maDonGiat.trim();
    const shelfValue = shelf.trim();

    if (!maDonGiat) {
      setError('Vui lòng quét tem túi hoặc nhập mã đơn.');
      scanInputRef.current?.focus();
      return;
    }
    if (!shelfValue) {
      setError('Vui lòng nhập hoặc chọn vị trí kệ.');
      return;
    }

    setBusy(true);
    setError('');
    setLastAssigned(null);
    try {
      await api.patch(`/orders/${encodeURIComponent(maDonGiat)}/shelf`, {
        viTriKeLuuKho: shelfValue,
      });
      setLastAssigned({ maDonGiat, shelf: shelfValue });
      setScanCode('');
      onAssigned?.(maDonGiat, shelfValue);
      window.setTimeout(() => scanInputRef.current?.focus(), 0);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="evo-card p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <ScanLine aria-hidden="true" className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-ink">Quét tem túi gán vị trí kệ nhanh</h2>
          <p className="text-xs text-slate-600">
            Quét tem <span className="font-data">EVO-BAG|DG...|1/2</span> hoặc nhập mã đơn rồi chọn kệ.
          </p>
        </div>
      </div>

      <form className="mt-3 space-y-2.5" onSubmit={handleSubmit}>
        <div className="grid gap-2.5 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto]">
          <div>
            <label htmlFor={scanId} className="mb-1 block text-xs font-bold text-slate-700">
              Mã tem túi / mã đơn
            </label>
            <input
              id={scanId}
              ref={scanInputRef}
              type="text"
              value={scanCode}
              onChange={(event) => {
                setScanCode(event.target.value);
                setError('');
              }}
              className="evo-input min-h-10 w-full font-data"
              placeholder="Quét mã tem EVO-BAG|DG...|1/2 hoặc nhập mã đơn…"
              autoComplete="off"
              spellCheck="false"
            />
            {parsed.bagLabel && (
              <p className="mt-1 text-[11px] font-semibold text-primary">
                Đã nhận diện túi: <span className="font-data">{parsed.bagLabel}</span>
              </p>
            )}
          </div>
          <div>
            <label htmlFor={shelfId} className="mb-1 block text-xs font-bold text-slate-700">
              Vị trí kệ
            </label>
            <input
              id={shelfId}
              type="text"
              value={shelf}
              onChange={(event) => {
                setShelf(event.target.value);
                setError('');
              }}
              className="evo-input min-h-10 w-full font-data uppercase"
              placeholder="VD: K1-A2"
              autoComplete="off"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="evo-btn-primary min-h-10 w-full md:w-auto"
              disabled={busy}
            >
              {busy
                ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                : <MapPin aria-hidden="true" className="h-4 w-4" />}
              <span>Gán kệ ngay</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-600">Chọn nhanh kệ:</span>
          {SHELF_PRESETS.map((preset) => {
            const active = shelf.trim().toUpperCase() === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setShelf(preset);
                  setError('');
                }}
                className={`min-h-8 rounded-full border px-2.5 font-data text-xs font-bold transition ${
                  active
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border-subtle bg-surface-subtle text-slate-700 hover:border-primary'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>
      </form>

      {error && (
        <p role="alert" className="mt-2.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-danger-ink">
          {error}
        </p>
      )}

      {lastAssigned && (
        <div role="status" className="mt-2.5 flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
          <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>Đã xếp đơn {lastAssigned.maDonGiat} vào kệ {lastAssigned.shelf}</span>
        </div>
      )}
    </section>
  );
}
