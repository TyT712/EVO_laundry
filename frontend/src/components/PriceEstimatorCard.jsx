import { useId, useMemo, useRef, useState } from 'react';
import { Calculator, Info, Plus, Trash2, Truck } from 'lucide-react';
import { formatCurrency } from '../utils/format';

const KG_PRESETS = [1.5, 3, 5, 8];
const PIECE_PRESETS = [1, 2, 3, 5];
const DELIVERY_OPTIONS = [
  { trips: 0, label: 'Tự mang đến', fee: 0 },
  { trips: 1, label: '1 chiều', fee: 20000 },
  { trips: 2, label: '2 chiều', fee: 40000 },
];

function calculateLine(service, qtyValue) {
  const qty = Number(qtyValue) || 0;
  const price = Number(service?.DonGiaNiemYet) || 0;
  if (qty <= 0) {
    return { raw: 0, floor: Number(service?.MucGiaToiThieu || 0), total: 0, hitFloor: false };
  }
  if (service?.DonViTinh === 'Kg') {
    const raw = Math.round(qty * price);
    const floor = Number(service?.MucGiaToiThieu || 0);
    const total = Math.max(raw, floor);
    const hitFloor = floor > 0 && raw < floor;
    return { raw, floor, total, hitFloor };
  }
  const total = Math.round(qty * price);
  return { raw: total, floor: 0, total, hitFloor: false };
}

export default function PriceEstimatorCard({ services = [], onBookSelected }) {
  const selectId = useId();
  const nextLineIdRef = useRef(1);
  const normalizedServices = useMemo(
    () => (Array.isArray(services) ? services.filter((item) => item && item.MaDichVu) : []),
    [services]
  );

  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [lines, setLines] = useState([]);
  const [deliveryTrips, setDeliveryTrips] = useState(0);

  const selectedServiceCode = normalizedServices.some((item) => item.MaDichVu === selectedServiceId)
    ? selectedServiceId
    : (normalizedServices[0]?.MaDichVu || '');

  const addService = (serviceId = selectedServiceCode) => {
    const service = normalizedServices.find((item) => item.MaDichVu === serviceId);
    if (!service) return;
    setLines((prev) => [
      ...prev,
      {
        id: nextLineIdRef.current++,
        service,
        qty: 1,
      },
    ]);
  };

  const updateLineQty = (lineId, rawValue) => {
    const numeric = Number(rawValue);
    const safeValue = Number.isFinite(numeric) ? Math.max(0, numeric) : 0;
    setLines((prev) => prev.map((line) => {
      if (line.id !== lineId) return line;
      return {
        ...line,
        qty: line.service.DonViTinh === 'Chiếc' ? Math.round(safeValue) : safeValue,
      };
    }));
  };

  const removeLine = (lineId) => {
    setLines((prev) => prev.filter((line) => line.id !== lineId));
  };

  const computedLines = useMemo(
    () => lines.map((line) => ({ ...line, calc: calculateLine(line.service, line.qty) })),
    [lines]
  );

  const serviceSubtotal = useMemo(
    () => computedLines.reduce((sum, line) => sum + line.calc.total, 0),
    [computedLines]
  );
  const deliveryFee = deliveryTrips * 20000;
  const grandTotal = serviceSubtotal + deliveryFee;

  const selectedServicesArray = useMemo(
    () => computedLines.map(({ service, qty }) => ({
      ...service,
      SoLuong: service.DonViTinh === 'Chiếc'
        ? Math.max(1, Math.round(Number(qty) || 0))
        : Number(qty) || 0,
    })),
    [computedLines]
  );

  const canBook = computedLines.length > 0;

  return (
    <section className="evo-card space-y-4 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <Calculator aria-hidden="true" className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold text-ink">Máy tính ước tính giá (Kg &amp; Chiếc)</h2>
          <p className="text-sm text-slate-600">
            Chọn dịch vụ để ước tính trước khi đặt lịch. Dịch vụ Kg được tính theo khối lượng cân sau giặt và áp dụng giá sàn tối thiểu.
          </p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <label htmlFor={selectId} className="block">
          <span className="sr-only">Chọn dịch vụ</span>
          <select
            id={selectId}
            className="evo-input min-h-11 w-full"
            value={selectedServiceCode}
            onChange={(event) => setSelectedServiceId(event.target.value)}
            disabled={normalizedServices.length === 0}
          >
            {normalizedServices.length === 0 && <option value="">Đang tải dịch vụ…</option>}
            {normalizedServices.map((service) => (
              <option key={service.MaDichVu} value={service.MaDichVu}>
                {service.TenDichVu} ({service.DonViTinh}) · {formatCurrency(service.DonGiaNiemYet)}
                {service.DonViTinh === 'Kg' && Number(service.MucGiaToiThieu) > 0
                  ? ` · Sàn ${formatCurrency(service.MucGiaToiThieu)}`
                  : ''}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="evo-btn-secondary min-h-11"
          onClick={() => addService()}
          disabled={!selectedServiceCode}
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>Thêm dịch vụ</span>
        </button>
      </div>

      {computedLines.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-subtle bg-surface-subtle px-4 py-5 text-center text-sm text-slate-600">
          Chưa có dịch vụ nào được chọn. Hãy chọn dịch vụ và bấm “Thêm dịch vụ” để ước tính giá.
        </div>
      ) : (
        <div className="space-y-2.5">
          {computedLines.map((line) => {
            const service = line.service;
            const isKg = service.DonViTinh === 'Kg';
            const presets = isKg ? KG_PRESETS : PIECE_PRESETS;
            return (
              <div key={line.id} className="rounded-xl border border-border-subtle bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-ink">{service.TenDichVu}</p>
                    <p className="text-xs text-slate-600">
                      {service.NhomDichVu ? `${service.NhomDichVu} · ` : ''}
                      {formatCurrency(service.DonGiaNiemYet)}/{service.DonViTinh}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="evo-icon-btn min-h-8 min-w-8"
                    aria-label={`Xóa ${service.TenDichVu}`}
                    onClick={() => removeLine(line.id)}
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="block">
                    <span className="text-[11px] font-bold text-slate-600">
                      {isKg ? 'Khối lượng (Kg)' : 'Số lượng (Chiếc)'}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step={isKg ? '0.1' : '1'}
                      value={line.qty}
                      onChange={(event) => updateLineQty(line.id, event.target.value)}
                      className="evo-input mt-0.5 min-h-10 w-28 tabular-nums"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {presets.map((preset) => {
                      const active = Number(line.qty) === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updateLineQty(line.id, preset)}
                          className={`min-h-8 rounded-full border px-2.5 text-xs font-bold tabular-nums transition ${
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
                  <div className="ml-auto text-right">
                    <p className="text-[11px] text-slate-600">Tạm tính dòng</p>
                    <p className="font-data text-base font-extrabold tabular-nums text-ink">
                      {formatCurrency(line.calc.total)}
                    </p>
                  </div>
                </div>

                {line.calc.hitFloor && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                      <Info aria-hidden="true" className="h-3.5 w-3.5" />
                      Áp dụng giá sàn tối thiểu
                    </span>
                    <span className="text-xs text-slate-600">
                      Tạm tính {formatCurrency(line.calc.raw)} → tính {formatCurrency(line.calc.floor)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-1.5">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Phí giao nhận</p>
        <div className="flex flex-wrap gap-1.5">
          {DELIVERY_OPTIONS.map((option) => {
            const active = deliveryTrips === option.trips;
            return (
              <button
                key={option.trips}
                type="button"
                aria-pressed={active}
                onClick={() => setDeliveryTrips(option.trips)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition ${
                  active
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
                }`}
              >
                {option.trips > 0 && <Truck aria-hidden="true" className="h-3.5 w-3.5" />}
                <span>
                  {option.label}{option.fee > 0 ? ` · ${formatCurrency(option.fee)}` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-primary/20 bg-primary-soft/60 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-600">Tổng ước tính</p>
            <p className="font-data text-2xl font-extrabold tabular-nums text-ink">
              {formatCurrency(grandTotal)}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Đã gồm phí giao nhận. Giá dịch vụ Kg có thể thay đổi theo khối lượng cân thực tế sau giặt.
            </p>
          </div>
          <button
            type="button"
            className="evo-btn-primary min-h-11"
            disabled={!canBook}
            onClick={() => onBookSelected?.(selectedServicesArray)}
          >
            Đặt lịch với dịch vụ đã chọn
          </button>
        </div>
      </div>
    </section>
  );
}
