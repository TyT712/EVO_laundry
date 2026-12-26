import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Check, CheckCircle2, Copy } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import { useApiData } from '../../api/useApiData';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime, toLocalDateTimeInputValue } from '../../utils/format';
import PortalBookingTab, { normalizePhoneInput, PICKUP_FEE_NOTE } from './PortalBookingTab';
import { getDefaultHueOperatingTime, groupServices } from './portalShared';

const EMPTY_CATALOG = [];
const DRAFT_KEY = 'evo_booking_draft_v1';
const STORE_PHONE = import.meta.env.VITE_STORE_PHONE || '0905123456';

function getBookingDraft(state, navigationKey) {
  let draft;
  try {
    draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY));
  } catch {
    // Storage can be unavailable in private browsing.
  }
  if ((state?.services || state?.promoCode) && draft?.navigationKey !== navigationKey) {
    return {
      selectedServices: Object.fromEntries((state.services || []).map((item) => [
        item.MaDichVu,
        item.DonViTinh === 'Chiếc' ? Math.max(1, Number(item.SoLuong) || 1) : 0,
      ])),
      bookPromoCode: state.promoCode,
    };
  }
  return draft;
}

const IDLE_PROMO_CHECK = { status: 'idle', data: null, message: '', uocTinhGiam: 0 };

export default function CustomerBookPage() {
  const { state, key } = useLocation();
  return <BookingWizard key={key} navigationState={state} navigationKey={key} />;
}

function BookingWizard({ navigationState, navigationKey }) {
  const { meData, refresh } = useCustomerAuth();
  const [catalogRevision, setCatalogRevision] = useState(0);
  const catalog = useApiData('/portal/services', catalogRevision);
  const offers = useApiData('/portal/promos');
  const services = catalog.data ?? EMPTY_CATALOG;
  const promos = offers.data ?? EMPTY_CATALOG;
  const [banner, setBanner] = useState({ type: '', message: '' });
  const [confirmation, setConfirmation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [promoErrorSignal, setPromoErrorSignal] = useState(0);
  const [initialDraft] = useState(() => getBookingDraft(navigationState, navigationKey));
  const [bookForm, setBookForm] = useState(() => ({
    hoTenKhach: '',
    soDienThoai: '',
    diaChiLayDo: '',
    selectedAddressId: '',
    thoiGianHenLay: initialDraft?.thoiGianHenLay >= toLocalDateTimeInputValue(new Date())
      ? initialDraft.thoiGianHenLay
      : getDefaultHueOperatingTime(),
    ghiChu: initialDraft?.ghiChu || '',
  }));
  // Dịch vụ khách tick chọn: { [MaDichVu]: SoLuong } (Chiếc >= 1, Kg = 0 chờ cân sau giặt)
  const [selectedServices, setSelectedServices] = useState(() => initialDraft?.selectedServices || {});
  // Mã giảm giá khách chọn & kết quả kiểm tra từ POST /portal/promos/validate
  const [bookPromoCode, setBookPromoCode] = useState(() => initialDraft?.bookPromoCode?.trim().toUpperCase() || '');
  const [promoCheck, setPromoCheck] = useState(IDLE_PROMO_CHECK);
  const promoCheckSeq = useRef(0);

  useEffect(() => {
    const profile = meData?.profile;
    const address = meData?.addresses?.find((item) => item.LaMacDinh);
    if (!profile) return;
    setBookForm((form) => ({ ...form,
      hoTenKhach: form.hoTenKhach || profile.HoTen,
      soDienThoai: form.soDienThoai || normalizePhoneInput(profile.SoDienThoai || ''),
      diaChiLayDo: form.diaChiLayDo || address?.DiaChiChiTiet || profile.DiaChi || '',
      selectedAddressId: form.diaChiLayDo ? form.selectedAddressId : String(address?.MaDiaChi ?? ''),
    }));
  }, [meData]);

  const { thoiGianHenLay, ghiChu } = bookForm;
  useEffect(() => {
    if (confirmation) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
        navigationKey, selectedServices, thoiGianHenLay, ghiChu, bookPromoCode,
      }));
    } catch {
      // Booking remains available without browser storage.
    }
  }, [navigationKey, selectedServices, thoiGianHenLay, ghiChu, bookPromoCode, confirmation]);
  const serviceGroups = useMemo(() => groupServices(services), [services]);

  const selectedServiceEntries = useMemo(
    () =>
      services
        .filter((s) => Object.hasOwn(selectedServices, s.MaDichVu))
        .map((s) => ({ service: s, soLuong: Number(selectedServices[s.MaDichVu] || 0) })),
    [services, selectedServices]
  );

  // Ước tính tạm tính từ dịch vụ Chiếc (dịch vụ Kg chưa biết khối lượng đến khi cân sau giặt)
  const estimatedTotal = useMemo(
    () =>
      selectedServiceEntries.reduce((sum, { service, soLuong }) => {
        if (service.DonViTinh !== 'Chiếc' || soLuong <= 0) return sum;
        return sum + Math.round(soLuong * Number(service.DonGiaNiemYet || 0));
      }, 0),
    [selectedServiceEntries]
  );

  const toggleService = (svc) => {
    setSelectedServices((prev) => {
      if (Object.hasOwn(prev, svc.MaDichVu)) {
        const next = { ...prev };
        delete next[svc.MaDichVu];
        return next;
      }
      return {
        ...prev,
        [svc.MaDichVu]: svc.DonViTinh === 'Chiếc' ? 1 : 0,
      };
    });
  };

  const changeServiceQty = (maDichVu, delta) => {
    setSelectedServices((prev) => {
      const current = Number(prev[maDichVu] || 0);
      const nextQty = Math.max(1, Math.min(999, current + delta));
      return { ...prev, [maDichVu]: nextQty };
    });
  };

  const validatePromoCode = async (rawCode) => {
    const seq = ++promoCheckSeq.current;
    const code = String(rawCode ?? '').trim().toUpperCase();
    setBookPromoCode(code);
    if (!code) {
      setPromoCheck(IDLE_PROMO_CHECK);
      return IDLE_PROMO_CHECK;
    }
    setPromoCheck({ ...IDLE_PROMO_CHECK, status: 'checking', message: 'Đang kiểm tra mã...', estimatedTotal });
    try {
      const res = await api.post('/portal/promos/validate', {
        maCode: code,
        ...(estimatedTotal > 0 ? { tongTienDuKien: estimatedTotal } : {}),
      });
      if (seq !== promoCheckSeq.current) return null;
      if (res?.valid) {
        const result = {
          status: 'valid',
          data: res.promo || null,
          message: res.message || 'Mã giảm giá hợp lệ.',
          uocTinhGiam: Number(res.uocTinhGiam || 0),
          estimatedTotal,
        };
        setPromoCheck(result);
        return result;
      } else {
        const invalidResult = {
          status: 'invalid',
          data: null,
          message: res?.message || 'Mã giảm giá không hợp lệ.',
          uocTinhGiam: 0,
        };
        setPromoCheck(invalidResult);
        return invalidResult;
      }
    } catch (err) {
      if (seq !== promoCheckSeq.current) return null;
      const errorResult = {
        status: 'invalid',
        data: null,
        message: getErrorMessage(err),
        uocTinhGiam: 0,
      };
      setPromoCheck(errorResult);
      return errorResult;
    }
  };

  const clearPromo = () => {
    promoCheckSeq.current += 1;
    setBookPromoCode('');
    setPromoCheck(IDLE_PROMO_CHECK);
  };

  const checkCurrentPromo = useEffectEvent(() => { void validatePromoCode(bookPromoCode); });
  useEffect(() => {
    if (initialDraft?.bookPromoCode?.trim()) checkCurrentPromo();
  }, [initialDraft]);

  // Debounce promo re-validation by 350ms when quantity steppers change estimatedTotal rapidly
  useEffect(() => {
    if (!['valid', 'checking'].includes(promoCheck.status) || promoCheck.estimatedTotal === estimatedTotal) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      checkCurrentPromo();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [estimatedTotal, promoCheck.status, promoCheck.estimatedTotal]);

  const validPromoCode =
    promoCheck.status === 'valid' ? promoCheck.data?.MaCode || bookPromoCode : null;

  const handleBookingSubmit = async () => {
    if (busy || promoCheck.status === 'checking') return;
    const dichVuChon = selectedServiceEntries.map(({ service, soLuong }) => ({
      maDichVu: service.MaDichVu,
      soLuong: service.DonViTinh === 'Chiếc' ? Math.max(1, soLuong) : 0,
    }));
    if (!dichVuChon.length) {
      setBanner({ type: 'error', message: 'Vui lòng chọn ít nhất 1 dịch vụ.' });
      return;
    }
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      let appliedPromo = promoCheck;
      if (bookPromoCode.trim()) {
        if (promoCheck.status === 'idle' || (promoCheck.status === 'valid' && promoCheck.estimatedTotal !== estimatedTotal)) {
          appliedPromo = await validatePromoCode(bookPromoCode);
        }
        if (appliedPromo?.status !== 'valid') {
          setPromoErrorSignal((tick) => tick + 1);
          return;
        }
      }
      const promoCode = appliedPromo.data?.MaCode || bookPromoCode.trim().toUpperCase() || null;
      const contact = {
        hoTenKhach: bookForm.hoTenKhach.trim(),
        soDienThoai: normalizePhoneInput(bookForm.soDienThoai),
        diaChiLayDo: bookForm.diaChiLayDo.trim(),
        thoiGianHenLay: bookForm.thoiGianHenLay,
      };
      const created = await api.post('/portal/bookings', {
        ...contact,
        dichVuChon,
        maCodeKhuyenMai: promoCode,
        ghiChu: bookForm.ghiChu.trim() || null,
      });
      setConfirmation({
        ...contact,
        maDatLich: created?.MaDatLich,
        services: selectedServiceEntries,
        promoCode,
        estimatedTotal,
        promoDiscount: appliedPromo.uocTinhGiam,
      });
      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        // The receipt remains visible without browser storage.
      }
      setSelectedServices({});
      clearPromo();
      void refresh();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const changeBookPromoCode = (code) => {
    promoCheckSeq.current += 1;
    setBookPromoCode(code.toUpperCase());
    if (promoCheck.status !== 'idle') setPromoCheck(IDLE_PROMO_CHECK);
  };

  return <>
    <h1 className="text-2xl font-extrabold">Đặt lịch lấy đồ</h1>
    <p className="text-sm text-slate-700">Phí lấy đồ hoặc giao trả tận nơi 20.000đ/lượt.</p>
    {confirmation ? <BookingReceipt confirmation={confirmation} isMember={Boolean(meData?.profile)} onBookAgain={() => {
      setBookForm((form) => ({ ...form, thoiGianHenLay: getDefaultHueOperatingTime(), ghiChu: '' }));
      setConfirmation(null);
    }} /> : <>
      <StatusBanner type={banner.type} message={banner.message} />
      {offers.error && <StatusBanner type="error" message={offers.error} />}
      <PortalBookingTab
        bookForm={bookForm}
        setBookForm={setBookForm}
        servicesLoading={catalog.loading}
        catalogError={catalog.error}
        retryCatalog={() => setCatalogRevision((revision) => revision + 1)}
        addresses={meData?.addresses || EMPTY_CATALOG}
        serviceGroups={serviceGroups}
        selectedServices={selectedServices}
        selectedServiceEntries={selectedServiceEntries}
        estimatedTotal={estimatedTotal}
        toggleService={toggleService}
        changeServiceQty={changeServiceQty}
        promos={promos}
        bookPromoCode={bookPromoCode}
        changeBookPromoCode={changeBookPromoCode}
        promoCheck={promoCheck}
        validatePromoCode={validatePromoCode}
        clearPromo={clearPromo}
        validPromoCode={validPromoCode}
        promoErrorSignal={promoErrorSignal}
        handleBookingSubmit={handleBookingSubmit}
        busy={busy}
      />
    </>}
  </>;
}

function BookingReceipt({ confirmation, isMember, onBookAgain }) {
  const { maDatLich, hoTenKhach, soDienThoai, diaChiLayDo, thoiGianHenLay, services, promoCode, estimatedTotal, promoDiscount } = confirmation;
  const hotline = STORE_PHONE.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
  const [copyStatus, setCopyStatus] = useState('');
  const copyTimer = useRef(null);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  async function copyBookingCode() {
    if (!maDatLich) return;
    try {
      await navigator.clipboard.writeText(maDatLich);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyStatus(''), 2000);
  }

  return (
    <section className="evo-card mx-auto max-w-2xl space-y-5 p-4 sm:p-6">
      <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-900">
        <div className="flex min-w-0 items-start gap-3">
          <CheckCircle2 aria-hidden="true" className="size-6 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-extrabold">Đã gửi yêu cầu đặt lịch thành công!</h2>
            <p className="select-all font-data tabular-nums wrap-break-word text-lg font-bold">{maDatLich}</p>
          </div>
        </div>
        {maDatLich && (
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={copyBookingCode}
              className="evo-btn-secondary min-h-11 shrink-0 border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-100 hover:text-emerald-950"
            >
              {copyStatus === 'copied' ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
              <span>{copyStatus === 'copied' ? 'Đã chép mã' : 'Sao chép mã đặt lịch'}</span>
            </button>
            {copyStatus === 'error' && (
              <span className="text-xs font-medium text-danger-ink">Không chép được, vui lòng chép thủ công.</span>
            )}
          </div>
        )}
      </div>
      <dl className="grid gap-4 text-sm wrap-break-word sm:grid-cols-2">
        <div><dt className="font-bold">Thời gian hẹn lấy</dt><dd className="font-data tabular-nums">{formatDateTime(`${thoiGianHenLay}+07:00`)}</dd></div>
        <div><dt className="font-bold">Địa chỉ lấy đồ</dt><dd>{diaChiLayDo}</dd></div>
        <div><dt className="font-bold">Người liên hệ</dt><dd>{hoTenKhach} · <span className="font-data tabular-nums">{soDienThoai}</span></dd></div>
        <div><dt className="font-bold">Dịch vụ đã chọn</dt><dd>
          <ul className="space-y-1">{services.map(({ service, soLuong }) => (
            <li key={service.MaDichVu}>{service.TenDichVu}{service.DonViTinh === 'Chiếc' ? ` × ${soLuong} chiếc` : ''}</li>
          ))}</ul>
        </dd></div>
        {promoCode && <div><dt className="font-bold">Mã ưu đãi</dt><dd className="font-data tabular-nums">{promoCode}{promoDiscount > 0 && ` · Ước giảm ${formatCurrency(promoDiscount)}`}</dd></div>}
        {estimatedTotal > 0 && <div><dt className="font-bold">Tạm tính dịch vụ theo chiếc</dt><dd className="font-data tabular-nums">{formatCurrency(estimatedTotal)}</dd></div>}
        <div className="sm:col-span-2"><dt className="font-bold">Phí và cách tính</dt><dd>{PICKUP_FEE_NOTE}</dd></div>
      </dl>
      <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-800">
        <h3 className="mb-1 font-bold">Bước tiếp theo</h3>
        <p>Nhân viên EVO Laundry sẽ gọi điện xác nhận trong 15–30 phút (07:00–22:00). Cần hỗ trợ gấp gọi{' '}
          <a className="cursor-pointer whitespace-nowrap font-data tabular-nums font-bold underline" href={`tel:${STORE_PHONE.replace(/[^+\d]/g, '')}`}>{hotline}</a>
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link className="evo-btn-primary min-h-11 cursor-pointer" to={isMember ? '/account?tab=bookings' : '/account'}>
          {isMember ? 'Theo dõi lịch đặt' : 'Đăng nhập để theo dõi'}
        </Link>
        <Link className="evo-btn-secondary min-h-11 cursor-pointer" to="/">Về trang chủ</Link>
        <button type="button" className="evo-btn-secondary min-h-11 cursor-pointer" onClick={onBookAgain}>Đặt lịch khác</button>
      </div>
    </section>
  );
}
