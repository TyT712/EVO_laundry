import { useState } from 'react';
import { Check, Minus, Plus, Tag, X } from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/format';
import { formatPromoDiscount } from './portalShared';

export default function PortalBookingTab({
  addresses,
  bookForm,
  setBookForm,
  servicesLoading,
  serviceGroups,
  selectedServices,
  selectedServiceEntries,
  estimatedTotal,
  toggleService,
  changeServiceQty,
  promos,
  bookPromoCode,
  changeBookPromoCode,
  promoCheck,
  validatePromoCode,
  clearPromo,
  validPromoCode,
  handleBookingSubmit,
  busy,
}) {
  const [step, setStep] = useState(1);
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      if (step === 1) setStep(2);
      else if (step === 2 && selectedServiceEntries.length) setStep(3);
      else if (step === 3) handleBookingSubmit(event);
    }} className="evo-card mx-auto max-w-2xl p-5 space-y-4">
      <div>
        <h2 className="text-base font-extrabold text-ink">Đặt lịch lấy đồ tận nơi</h2>
        <p className="text-xs text-slate-500">
          Chọn dịch vụ cụ thể và áp mã giảm giá ngay khi đặt lịch.
        </p>
      </div>

      <p className="font-bold text-primary">Bước {step}/3 · {['Liên hệ và lịch hẹn', 'Chọn dịch vụ', 'Ưu đãi và xác nhận'][step - 1]}</p>
      <fieldset hidden={step !== 1} disabled={step !== 1} className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Họ tên *</label>
          <input
            type="text"
            required
            value={bookForm.hoTenKhach}
            onChange={(e) => setBookForm({ ...bookForm, hoTenKhach: e.target.value })}
            className="evo-input text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Số điện thoại *</label>
          <input
            type="tel"
            required
            value={bookForm.soDienThoai}
            onChange={(e) => setBookForm({ ...bookForm, soDienThoai: e.target.value })}
            className="evo-input text-sm tabular-nums"
          />
        </div>
      </div>

      {addresses.length > 0 && <label className="block">Sổ địa chỉ TP. Huế<select className="evo-select" value={addresses.find((address) => address.DiaChiChiTiet === bookForm.diaChiLayDo)?.MaDiaChi || ''} onChange={(event) => setBookForm({ ...bookForm, diaChiLayDo: addresses.find((address) => address.MaDiaChi === event.target.value)?.DiaChiChiTiet || '' })}>
        <option value="">Nhập địa chỉ khác</option>{addresses.map((address) => <option key={address.MaDiaChi} value={address.MaDiaChi}>{address.NhanDiaChi} · {address.DiaChiChiTiet}</option>)}
      </select></label>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            Địa chỉ lấy đồ (TP. Huế) *
          </label>
          <input
            type="text"
            required
            value={bookForm.diaChiLayDo}
            onChange={(e) => setBookForm({ ...bookForm, diaChiLayDo: e.target.value })}
            className="evo-input text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            Thời gian hẹn lấy *
          </label>
          <input
            type="datetime-local"
            required
            value={bookForm.thoiGianHenLay}
            onChange={(e) => setBookForm({ ...bookForm, thoiGianHenLay: e.target.value })}
            className="evo-input text-sm tabular-nums"
          />
        </div>
      </div>

      </fieldset>
      <div hidden={step !== 2}>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label className="block text-xs font-bold text-slate-700">Dịch vụ cần đặt *</label>
          <span className="text-[11px] font-semibold text-slate-500">
            Đã chọn {selectedServiceEntries.length}
          </span>
        </div>
        {serviceGroups.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border-subtle p-3 text-xs text-slate-500">
            {servicesLoading
              ? 'Đang tải danh sách dịch vụ...'
              : 'Hiện chưa có danh sách dịch vụ để đặt lịch.'}
          </p>
        ) : (
          <div className="space-y-3">
            {serviceGroups.map((g) => (
              <div key={g.nhom} className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  {g.nhom}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {g.items.map((s) => {
                    const picked = Object.hasOwn(selectedServices, s.MaDichVu);
                    const qty = Number(selectedServices[s.MaDichVu] || 0);
                    const [step, setStep] = useState(1);
  return (
                      <div
                        key={s.MaDichVu}
                        className={`rounded-xl border p-2.5 transition ${
                          picked
                            ? 'border-primary bg-primary/5'
                            : 'border-border-subtle bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          aria-pressed={picked}
                          onClick={() => toggleService(s)}
                          className="flex w-full items-start justify-between gap-2 text-left"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-bold text-ink">
                              {s.TenDichVu}
                            </span>
                            <span className="block text-[11px] text-slate-500 tabular-nums">
                              {formatCurrency(s.DonGiaNiemYet)}/{s.DonViTinh}
                              {Number(s.MucGiaToiThieu) > 0
                                ? ` · sàn ${formatCurrency(s.MucGiaToiThieu)}`
                                : ''}
                            </span>
                          </span>
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                              picked
                                ? 'border-primary bg-primary text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            <Check aria-hidden="true" className="h-3.5 w-3.5" />
                          </span>
                        </button>
                        {picked &&
                          (s.DonViTinh === 'Chiếc' ? (
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-600">
                                Số chiếc
                              </span>
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  aria-label={`Giảm số chiếc ${s.TenDichVu}`}
                                  disabled={qty <= 1}
                                  onClick={() => changeServiceQty(s.MaDichVu, -1)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-subtle bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                                >
                                  <Minus aria-hidden="true" className="h-3.5 w-3.5" />
                                </button>
                                <span className="w-8 text-center text-xs font-bold tabular-nums text-ink">
                                  {Math.max(1, qty)}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Tăng số chiếc ${s.TenDichVu}`}
                                  disabled={qty >= 999}
                                  onClick={() => changeServiceQty(s.MaDichVu, 1)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-subtle bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                                >
                                  <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-ink">
                              Cân chính xác sau khi giặt
                            </div>
                          ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {step === 3 && selectedServiceEntries.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3">
          <div className="text-xs font-bold text-primary">
            Tóm tắt dịch vụ đã chọn ({selectedServiceEntries.length})
          </div>
          {selectedServiceEntries.map(({ service, soLuong }) => (
            <div
              key={service.MaDichVu}
              className="flex items-start justify-between gap-2 text-xs"
            >
              <span className="text-slate-700">
                <span className="font-semibold text-ink">{service.TenDichVu}</span>
                {service.DonViTinh === 'Chiếc'
                  ? ` × ${Math.max(1, soLuong)} chiếc`
                  : ' · cân chính xác sau khi giặt'}
              </span>
              <span className="shrink-0 text-right tabular-nums text-slate-600">
                {formatCurrency(service.DonGiaNiemYet)}/{service.DonViTinh}
                {Number(service.MucGiaToiThieu) > 0
                  ? ` · sàn ${formatCurrency(service.MucGiaToiThieu)}`
                  : ''}
              </span>
            </div>
          ))}
          {estimatedTotal > 0 && (
            <div className="flex justify-between border-t border-sky-200 pt-1.5 text-xs font-extrabold text-primary tabular-nums">
              <span>Tạm tính dịch vụ tính theo chiếc</span>
              <span>{formatCurrency(estimatedTotal)}</span>
            </div>
          )}
        </div>
      )}

      <fieldset hidden={step !== 3} disabled={step !== 3} className="space-y-3">
      <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-subtle p-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Tag aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
          Mã giảm giá (tùy chọn)
        </div>

        {promos.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {promos.map((p) => {
              const active = bookPromoCode === p.MaCode;
              const [step, setStep] = useState(1);
  return (
                <button
                  key={p.MaKhuyenMai}
                  type="button"
                  onClick={() => validatePromoCode(p.MaCode)}
                  className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                    active
                      ? 'border-primary bg-primary text-white'
                      : 'border-border-subtle bg-white text-primary hover:bg-sky-50'
                  }`}
                >
                  {p.MaCode} ·{' '}
                  {p.LoaiGiam === 'Phần trăm'
                    ? `-${Number(p.GiaTriGiam || 0)}%`
                    : `-${formatCurrency(p.GiaTriGiam)}`}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex gap-2">
          <input
            type="text"
            value={bookPromoCode}
            onChange={(e) => changeBookPromoCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                validatePromoCode(bookPromoCode);
              }
            }}
            placeholder="Nhập mã giảm giá, VD: EVO2026"
            className="evo-input flex-1 font-mono text-sm uppercase"
          />
          <button
            type="button"
            disabled={promoCheck.status === 'checking' || !bookPromoCode.trim()}
            onClick={() => validatePromoCode(bookPromoCode)}
            className="evo-btn-secondary shrink-0 px-3.5 py-2 text-xs"
          >
            {promoCheck.status === 'checking' ? 'Đang kiểm tra...' : 'Áp dụng'}
          </button>
        </div>

        {promoCheck.status === 'valid' && (
          <div
            role="status"
            className="flex items-start justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-ink"
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-1 font-bold">
                <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Mã {promoCheck.data?.MaCode || bookPromoCode} hợp lệ —{' '}
                  {formatPromoDiscount(promoCheck.data)}
                </span>
              </div>
              {promoCheck.data?.TenChuongTrinh && (
                <div className="font-semibold text-emerald-800">
                  {promoCheck.data.TenChuongTrinh}
                </div>
              )}
              <div className="tabular-nums text-emerald-800">
                Đơn tối thiểu {formatCurrency(promoCheck.data?.DonToiThieu)} · HSD{' '}
                {formatDate(promoCheck.data?.NgayKetThuc)}
                {promoCheck.uocTinhGiam > 0
                  ? ` · Ước giảm ${formatCurrency(promoCheck.uocTinhGiam)}`
                  : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={clearPromo}
              aria-label="Gỡ mã giảm giá"
              className="shrink-0 rounded-lg p-1 text-emerald-ink hover:bg-emerald-100"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {promoCheck.status === 'invalid' && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-danger-ink"
          >
            {promoCheck.message}
          </div>
        )}

        {promoCheck.status === 'checking' && (
          <div className="text-xs font-semibold text-slate-500">{promoCheck.message}</div>
        )}

        <p className="text-[11px] leading-relaxed text-slate-500">
          Lưu ý: với dịch vụ tính theo Kg, mã giảm giá sẽ tự động trừ vào hóa đơn ngay sau
          khi tiệm cân chính xác khối lượng sau giặt.
        </p>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
        <input
          type="text"
          value={bookForm.ghiChu}
          onChange={(e) => setBookForm({ ...bookForm, ghiChu: e.target.value })}
          className="evo-input text-sm"
        />
      </div>

      </fieldset>
      {step > 1 && <button type="button" className="evo-btn-secondary" onClick={() => setStep(step - 1)}>Quay lại</button>}
      <button type="submit" disabled={busy || (step === 2 && !selectedServiceEntries.length)} className="evo-btn-primary w-full py-2.5 text-sm">
        {step < 3 ? 'Tiếp tục' : busy
          ? 'Đang gửi...'
          : validPromoCode
          ? `Gửi yêu cầu đặt lịch (kèm mã ${validPromoCode})`
          : 'Gửi yêu cầu đặt lịch'}
      </button>
    </form>
  );
}
