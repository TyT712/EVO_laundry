import { useEffect, useId, useRef, useState } from 'react';
import { Check, Minus, Plus, Tag, X } from 'lucide-react';
import { formatCurrency, formatDate, toLocalDateTimeInputValue } from '../../utils/format';
import { formatPromoDiscount } from './portalShared';

const STEPS = [
  { short: 'Liên hệ', full: 'Liên hệ & lịch hẹn' },
  { short: 'Dịch vụ', full: 'Chọn dịch vụ' },
  { short: 'Xác nhận', full: 'Ưu đãi & xác nhận' },
];

export const PICKUP_FEE_NOTE = 'Phí lấy đồ tận nơi: 20.000đ/lượt · Dịch vụ tính theo Kg sẽ cân chính xác sau khi giặt';

export function normalizePhoneInput(value) {
  return String(value || '').replace(/[\s.-]/g, '').replace(/^\+84|^84(?=\d{9}$)/, '0');
}

function getContactError(form) {
  if (!form.hoTenKhach.trim()) return 'Vui lòng nhập họ tên.';
  if (!/^0\d{8,10}$/.test(normalizePhoneInput(form.soDienThoai))) {
    return 'Vui lòng nhập số điện thoại bắt đầu bằng 0, gồm 9–11 chữ số.';
  }
  if (!form.diaChiLayDo.trim()) return 'Vui lòng nhập địa chỉ lấy đồ tại TP. Huế.';
  const pickupTime = Date.parse(`${form.thoiGianHenLay}+07:00`);
  if (!Number.isFinite(pickupTime) || pickupTime < Date.now()) {
    return 'Vui lòng chọn thời gian hẹn lấy trong tương lai.';
  }
  const time = form.thoiGianHenLay.slice(11, 16);
  if (time < '07:00' || time > '22:00') return 'Vui lòng chọn giờ lấy đồ từ 07:00 đến 22:00 (giờ Huế).';
  return '';
}

function scrollElementIntoView(element) {
  if (!element) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  element.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

export default function PortalBookingTab({
  addresses,
  bookForm,
  setBookForm,
  servicesLoading,
  catalogError,
  retryCatalog,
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
  promoErrorSignal = 0,
  handleBookingSubmit,
  busy,
}) {
  const [step, setStep] = useState(1);
  const [contactError, setContactError] = useState('');
  const fieldId = useId();
  const wizardTopRef = useRef(null);
  const promoAlertRef = useRef(null);
  const promoInputRef = useRef(null);

  const changeStep = (nextStep) => {
    setStep(nextStep);
    window.requestAnimationFrame(() => {
      scrollElementIntoView(wizardTopRef.current);
      wizardTopRef.current?.focus({ preventScroll: true });
    });
  };

  useEffect(() => {
    if (!promoErrorSignal) return;
    window.requestAnimationFrame(() => {
      const target = promoAlertRef.current || promoInputRef.current;
      scrollElementIntoView(target);
      target?.focus?.({ preventScroll: true });
    });
  }, [promoErrorSignal]);

  const updateContact = (fields) => {
    setBookForm((form) => ({ ...form, ...fields }));
    setContactError('');
  };

  const validateContact = () => {
    const error = getContactError(bookForm);
    setContactError(error);
    if (error) {
      changeStep(1);
      return false;
    }
    return true;
  };

  const handleStepClick = (targetStep) => {
    if (targetStep === step) return;
    if (targetStep === 1) {
      changeStep(1);
      return;
    }
    if (targetStep === 2) {
      if (selectedServiceEntries.length > 0 || step > 2 || validateContact()) {
        changeStep(2);
      }
      return;
    }
    if (targetStep === 3 && selectedServiceEntries.length > 0) {
      if (validateContact()) changeStep(3);
    }
  };

  const goToServices = () => {
    if (selectedServiceEntries.length > 0 || step !== 1 || validateContact()) {
      changeStep(2);
    }
  };

  const previewNames = selectedServiceEntries.slice(0, 3).map(({ service }) => service.TenDichVu).join(', ');
  const extraServicesCount = Math.max(0, selectedServiceEntries.length - 3);

  return (
    <form
      ref={wizardTopRef}
      tabIndex={-1}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        if (step === 1) {
          if (validateContact()) changeStep(2);
        } else if (step === 2 && selectedServiceEntries.length) {
          if (validateContact()) changeStep(3);
        } else if (step === 3 && validateContact()) {
          void handleBookingSubmit();
        }
      }}
      className="evo-card mx-auto max-w-2xl p-3 focus:outline-none sm:p-5"
    >
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-ink">Đặt lịch lấy đồ tận nơi</h2>
          <p className="text-xs text-slate-500">
            Chọn dịch vụ cụ thể và áp mã giảm giá ngay khi đặt lịch.
          </p>
        </div>

        <ol aria-label="Tiến trình đặt lịch" className="grid grid-cols-3 gap-1.5 sm:gap-2">
          {STEPS.map(({ short, full }, index) => {
            const number = index + 1;
            const current = number === step;
            const clickable =
              !current &&
              (number < step ||
                (number === 2 && selectedServiceEntries.length > 0) ||
                (number === 3 && selectedServiceEntries.length > 0));
            const className = `flex min-h-11 h-full w-full min-w-0 items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center text-xs font-bold leading-tight whitespace-nowrap transition-colors ${
              current
                ? 'border-primary bg-sky-50 text-primary'
                : clickable
                  ? 'border-border-subtle bg-white text-slate-700 hover:border-primary/50 hover:bg-sky-50 hover:text-primary'
                  : 'border-border-subtle bg-surface-subtle/60 text-slate-500'
            }`;
            return (
              <li key={short} aria-current={current ? 'step' : undefined} className="min-w-0">
                {clickable ? (
                  <button type="button" className={`${className} cursor-pointer`} onClick={() => handleStepClick(number)}>
                    <span>{number}.</span>
                    <span className="sm:hidden">{short}</span>
                    <span className="hidden sm:inline">{full}</span>
                  </button>
                ) : (
                  <span className={className}>
                    <span>{number}.</span>
                    <span className="sm:hidden">{short}</span>
                    <span className="hidden sm:inline">{full}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>

        {(selectedServiceEntries.length > 0 || bookPromoCode.trim()) && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 p-2.5 text-xs">
            {selectedServiceEntries.length > 0 && (
              <button
                type="button"
                onClick={goToServices}
                className="min-h-11 min-w-0 cursor-pointer py-1 text-left font-semibold wrap-break-word text-primary underline underline-offset-2"
              >
                Đã chọn {selectedServiceEntries.length} dịch vụ: {previewNames}
                {extraServicesCount > 0 ? ` + ${extraServicesCount} dịch vụ khác` : ''}
              </button>
            )}
            {bookPromoCode.trim() && (
              <span role="status" className={`min-w-0 max-w-full rounded-lg px-2 py-1 font-semibold wrap-break-word ${
                promoCheck.status === 'invalid' ? 'bg-rose-100 text-danger-ink'
                  : promoCheck.status === 'valid' ? 'bg-emerald-100 text-emerald-900' : 'bg-white text-slate-700'
              }`}>
                {promoCheck.status === 'checking' ? 'Đang kiểm tra mã...'
                  : `Mã ${bookPromoCode.trim()}: ${promoCheck.status === 'valid' ? 'Hợp lệ'
                    : promoCheck.status === 'invalid' ? promoCheck.message : 'Chưa kiểm tra'}`}
              </span>
            )}
          </div>
        )}

        <fieldset hidden={step !== 1} disabled={step !== 1} className="min-w-0 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${fieldId}-name`} className="mb-1 block text-xs font-bold text-slate-700">Họ tên *</label>
              <input
                id={`${fieldId}-name`}
                type="text"
                required
                maxLength={100}
                autoComplete="name"
                placeholder="VD: Nguyễn Văn An"
                value={bookForm.hoTenKhach}
                onChange={(e) => updateContact({ hoTenKhach: e.target.value })}
                className="evo-input min-h-11"
              />
            </div>
            <div>
              <label htmlFor={`${fieldId}-phone`} className="mb-1 block text-xs font-bold text-slate-700">Số điện thoại *</label>
              <input
                id={`${fieldId}-phone`}
                type="tel"
                inputMode="tel"
                required
                maxLength={20}
                autoComplete="tel"
                placeholder="VD: 0905123456"
                value={bookForm.soDienThoai}
                onChange={(e) => updateContact({ soDienThoai: e.target.value })}
                onBlur={(e) => {
                  const phone = normalizePhoneInput(e.target.value);
                  if (phone !== bookForm.soDienThoai) updateContact({ soDienThoai: phone });
                }}
                className="evo-input min-h-11 font-data tabular-nums"
              />
            </div>
          </div>

          {addresses.length > 0 && <div>
            <label htmlFor={`${fieldId}-saved-address`} className="mb-1 block text-xs font-bold text-slate-700">Sổ địa chỉ TP. Huế</label>
            <select id={`${fieldId}-saved-address`} className="evo-select min-h-11 min-w-0 max-w-full cursor-pointer" value={bookForm.selectedAddressId} onChange={(event) => {
              const selectedAddressId = event.target.value;
              const address = addresses.find((item) => String(item.MaDiaChi) === selectedAddressId);
              updateContact({ selectedAddressId, diaChiLayDo: address?.DiaChiChiTiet || '' });
            }}>
              <option value="">Nhập địa chỉ khác</option>
              {addresses.map((address) => <option key={address.MaDiaChi} value={address.MaDiaChi}>{address.NhanDiaChi} · {address.DiaChiChiTiet}</option>)}
            </select>
          </div>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${fieldId}-address`} className="mb-1 block text-xs font-bold text-slate-700">
                Địa chỉ lấy đồ (TP. Huế) *
              </label>
              <input
                id={`${fieldId}-address`}
                type="text"
                required
                maxLength={255}
                autoComplete="street-address"
                placeholder="VD: 42 Lê Lợi, P. Phú Hội, TP. Huế"
                value={bookForm.diaChiLayDo}
                onChange={(e) => updateContact({ diaChiLayDo: e.target.value, selectedAddressId: '' })}
                className="evo-input min-h-11"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor={`${fieldId}-pickup`} className="mb-1 block text-xs font-bold text-slate-700">
                Thời gian hẹn lấy *
              </label>
              <input
                id={`${fieldId}-pickup`}
                type="datetime-local"
                required
                min={toLocalDateTimeInputValue(new Date())}
                value={bookForm.thoiGianHenLay}
                onChange={(e) => updateContact({ thoiGianHenLay: e.target.value })}
                className="evo-input min-h-11 min-w-0 max-w-full font-data tabular-nums"
              />
              <p className="mt-1 text-xs text-slate-600">07:00–22:00 (giờ Huế)</p>
            </div>
          </div>

          {contactError && <p role="alert" className="rounded-lg bg-rose-50 p-2.5 text-sm font-semibold text-danger-ink">{contactError}</p>}
        </fieldset>

        <div hidden={step !== 2}>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-700">Dịch vụ cần đặt *</h3>
            <span className="text-xs font-semibold text-slate-500">
              Đã chọn <span className="font-data">{selectedServiceEntries.length}</span>
            </span>
          </div>
          {catalogError ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3">
              <p role="alert" className="text-xs font-semibold text-danger-ink">Không tải được danh sách dịch vụ.</p>
              <button type="button" className="evo-btn-secondary min-h-11 cursor-pointer" onClick={retryCatalog}>Thử lại</button>
            </div>
          ) : serviceGroups.length === 0 ? (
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
                            className="flex min-h-11 w-full cursor-pointer items-start justify-between gap-2 text-left"
                          >
                            <span className="min-w-0">
                              <span className="line-clamp-2 text-xs font-bold leading-snug wrap-break-word text-ink">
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
                                <span className="text-xs font-semibold text-slate-600">
                                  Số chiếc
                                </span>
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    aria-label={`Giảm số chiếc ${s.TenDichVu}`}
                                    disabled={qty <= 1}
                                    onClick={() => changeServiceQty(s.MaDichVu, -1)}
                                    className="flex min-h-11 min-w-11 h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                                  >
                                    <Minus aria-hidden="true" className="h-4 w-4" />
                                  </button>
                                  <span className="w-8 text-center font-data text-sm font-bold tabular-nums text-ink">
                                    {Math.max(1, qty)}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Tăng số chiếc ${s.TenDichVu}`}
                                    disabled={qty >= 999}
                                    onClick={() => changeServiceQty(s.MaDichVu, 1)}
                                    className="flex min-h-11 min-w-11 h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                                  >
                                    <Plus aria-hidden="true" className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-ink">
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
                className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-0.5 text-xs wrap-break-word"
              >
                <span className="min-w-0 flex-1 basis-36 text-slate-700">
                  <span className="font-semibold text-ink">{service.TenDichVu}</span>
                  {service.DonViTinh === 'Chiếc'
                    ? ` × ${Math.max(1, soLuong)} chiếc`
                    : ' · cân chính xác sau khi giặt'}
                </span>
                <span className="min-w-0 text-left font-data tabular-nums text-slate-600 sm:text-right">
                  {formatCurrency(service.DonGiaNiemYet)}/{service.DonViTinh}
                  {Number(service.MucGiaToiThieu) > 0
                    ? ` · sàn ${formatCurrency(service.MucGiaToiThieu)}`
                    : ''}
                </span>
              </div>
            ))}
            {estimatedTotal > 0 && (
              <div className="flex flex-wrap justify-between gap-x-2 border-t border-sky-200 pt-1.5 text-xs font-extrabold text-primary tabular-nums">
                <span>Tạm tính dịch vụ tính theo chiếc</span>
                <span>{formatCurrency(estimatedTotal)}</span>
              </div>
            )}
            <p className="border-t border-sky-200 pt-2 text-xs text-slate-700">{PICKUP_FEE_NOTE}</p>
          </div>
        )}

        <fieldset hidden={step !== 3} disabled={step !== 3} className="min-w-0 space-y-3">
          <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-subtle p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Tag aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
              <label htmlFor={`${fieldId}-promo`}>Mã giảm giá (tùy chọn)</label>
            </div>

            {promos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {promos.map((p) => {
                  const active = bookPromoCode === p.MaCode;
                  return (
                    <button
                      key={p.MaKhuyenMai}
                      type="button"
                      onClick={() => validatePromoCode(p.MaCode)}
                      className={`min-h-11 max-w-full cursor-pointer rounded-full border px-3.5 py-2 font-data text-xs font-bold wrap-break-word transition ${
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

            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <input
                ref={promoInputRef}
                id={`${fieldId}-promo`}
                type="text"
                value={bookPromoCode}
                onChange={(e) => changeBookPromoCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (promoCheck.status !== 'checking') void validatePromoCode(bookPromoCode);
                  }
                }}
                placeholder="Nhập mã giảm giá, VD: EVO2026"
                className="evo-input min-h-11 min-w-0 flex-1 font-mono uppercase"
              />
              <button
                type="button"
                disabled={promoCheck.status === 'checking' || !bookPromoCode.trim()}
                onClick={() => validatePromoCode(bookPromoCode)}
                className="evo-btn-secondary min-h-11 shrink-0 cursor-pointer px-4 text-xs"
              >
                {promoCheck.status === 'checking' ? 'Đang kiểm tra...' : 'Áp dụng'}
              </button>
              {bookPromoCode.trim() && (
                <button
                  type="button"
                  onClick={clearPromo}
                  aria-label="Gỡ mã giảm giá"
                  className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-subtle bg-white text-slate-700 hover:bg-slate-100"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              )}
            </div>

            {promoCheck.status === 'valid' && (
              <div
                role="status"
                className="flex items-start justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-ink"
              >
                <div className="min-w-0 space-y-0.5 wrap-break-word">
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
              </div>
            )}

            {promoCheck.status === 'invalid' && (
              <div
                ref={promoAlertRef}
                tabIndex={-1}
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-danger-ink focus:outline-none focus:ring-2 focus:ring-danger-ink/40"
              >
                {promoCheck.message}
              </div>
            )}

            {promoCheck.status === 'checking' && (
              <div className="text-xs font-semibold text-slate-500">{promoCheck.message}</div>
            )}

            <p className="text-xs leading-relaxed text-slate-500">
              Lưu ý: với dịch vụ tính theo Kg, mã giảm giá sẽ tự động trừ vào hóa đơn ngay sau
              khi tiệm cân chính xác khối lượng sau giặt.
            </p>
          </div>

          <div>
            <label htmlFor={`${fieldId}-note`} className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              id={`${fieldId}-note`}
              type="text"
              maxLength={300}
              placeholder="VD: Gọi trước 10 phút, tách riêng đồ trắng..."
              value={bookForm.ghiChu}
              onChange={(e) => setBookForm({ ...bookForm, ghiChu: e.target.value })}
              className="evo-input min-h-11"
            />
          </div>
        </fieldset>

        {step === 2 && !selectedServiceEntries.length && (
          <p className="text-xs font-semibold text-slate-700">Vui lòng chọn ít nhất 1 dịch vụ để tiếp tục</p>
        )}
        <div className="flex flex-wrap gap-2">
          {step > 1 && (
            <button
              type="button"
              className="evo-btn-secondary min-h-11 cursor-pointer"
              onClick={() => changeStep(step - 1)}
            >
              Quay lại
            </button>
          )}
          <button
            type="submit"
            disabled={(step === 2 && !selectedServiceEntries.length) || (step === 3 && promoCheck.status === 'checking')}
            className="evo-btn-primary min-h-11 min-w-0 cursor-pointer py-2.5 text-sm wrap-break-word"
          >
            {step < 3 ? 'Tiếp tục' : busy ? 'Đang gửi…'
              : validPromoCode ? `Gửi yêu cầu đặt lịch (kèm mã ${validPromoCode})` : 'Gửi yêu cầu đặt lịch'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
