import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, LogIn, Search, Sparkles, Tag, User } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import StatusBanner from '../../components/StatusBanner';
import { getHueDateString, toLocalDateTimeInputValue } from '../../utils/format';
import PortalAccountTab from './PortalAccountTab';
import PortalBookingTab from './PortalBookingTab';
import PortalPricesTab from './PortalPricesTab';
import PortalTrackTab, { PortalTrackModals } from './PortalTrackTab';
import { groupServices, normalizeTrackingCode, usePortalTrackingRoute } from './portalShared';

const CUSTOMER_TOKEN_KEY = 'evo_customer_token';
const EMPTY_CATALOG = [];

const getDefaultBookingForm = () => ({
  hoTenKhach: '',
  soDienThoai: '',
  diaChiLayDo: '',
  thoiGianHenLay: toLocalDateTimeInputValue(new Date(Date.now() + 2 * 3600000)),
  ghiChu: '',
});
const IDLE_PROMO_CHECK = { status: 'idle', data: null, message: '', uocTinhGiam: 0 };

const TABS = [
  { id: 'track', label: 'Tra cứu đơn', icon: Search },
  { id: 'prices', label: 'Bảng giá & Ưu đãi', icon: Tag },
  { id: 'book', label: 'Đặt lịch', icon: CalendarClock },
  { id: 'account', label: 'Tài khoản', icon: User },
];

export default function CustomerPortalPage({
  embedded = false,
  trackRefreshKey = 0,
  externalTab = null,
  onTabChange = null,
  preloadedServices = null,
  preloadedPromos = null,
  skipInitialCatalogFetch = false,
  bookingPromo = null,
}) {
  const { routeTrackCode, updateTrackingRoute } = usePortalTrackingRoute();
  const [localTab, setLocalTab] = useState('track');
  const tab = externalTab ?? localTab;
  const setTab = (nextTab) => {
    setLocalTab(nextTab);
    onTabChange?.(nextTab);
  };
  const activateTracking = useEffectEvent(() => setTab('track'));
  const [banner, setBanner] = useState({ type: '', message: '' });

  // Tab 1: Track
  const [trackCode, setTrackCode] = useState(() => routeTrackCode);
  const [trackData, setTrackData] = useState(null);
  const [tracking, setTracking] = useState(false);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewForm, setReviewForm] = useState({ soSao: 5, theNhanXet: '', nhanXet: '' });

  const [extOpen, setExtOpen] = useState(false);
  const [extForm, setExtForm] = useState(() => ({
    tuNgay: getHueDateString(),
    denNgay: getHueDateString(14),
    ghiChu: '',
  }));

  // Tab 2: Prices & Promos
  const [fetchedServices, setServices] = useState(null);
  const [fetchedPromos, setPromos] = useState(null);
  const services = preloadedServices ?? fetchedServices ?? EMPTY_CATALOG;
  const promos = preloadedPromos ?? fetchedPromos ?? EMPTY_CATALOG;

  // Tab 3: Booking
  const [bookForm, setBookForm] = useState(getDefaultBookingForm);
  // Dịch vụ khách tick chọn: { [MaDichVu]: SoLuong } (Chiếc >= 1, Kg = 0 chờ cân sau giặt)
  const [selectedServices, setSelectedServices] = useState({});
  // Mã giảm giá khách chọn & kết quả kiểm tra từ POST /portal/promos/validate
  const [bookPromoCode, setBookPromoCode] = useState('');
  const [promoCheck, setPromoCheck] = useState(IDLE_PROMO_CHECK);
  const promoCheckSeq = useRef(0);

  // Tab 4: Account (OTP)
  const [customerToken, setCustomerToken] = useState(
    () => localStorage.getItem(CUSTOMER_TOKEN_KEY) || ''
  );
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');
  const [meData, setMeData] = useState(null);

  const [busy, setBusy] = useState(false);
  const trackSeqRef = useRef(0);
  const trackAbortRef = useRef(null);
  const routeTrackCodeRef = useRef(routeTrackCode);
  routeTrackCodeRef.current = routeTrackCode;

  const fetchTrack = useCallback(async (code) => {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return;
    trackAbortRef.current?.abort();
    const controller = new AbortController();
    trackAbortRef.current = controller;
    const seq = ++trackSeqRef.current;
    setTracking(true);
    setBanner({ type: '', message: '' });
    try {
      const data = await api.get(`/portal/track/${encodeURIComponent(clean)}`, {
        forceRefresh: true,
        signal: controller.signal,
      });
      if (seq !== trackSeqRef.current) return;
      setTrackData(data);
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== trackSeqRef.current) return;
      setTrackData(null);
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      if (seq === trackSeqRef.current) setTracking(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      trackAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!routeTrackCode) {
      trackAbortRef.current?.abort();
      trackSeqRef.current += 1;
      setTrackCode('');
      setTrackData(null);
      setTracking(false);
      return;
    }

    activateTracking();
    setTrackCode(routeTrackCode);
    setTrackData(null);
    let current = true;
    queueMicrotask(() => {
      if (current) fetchTrack(routeTrackCode);
    });
    return () => {
      current = false;
      trackAbortRef.current?.abort();
      trackSeqRef.current += 1;
    };
  }, [routeTrackCode, trackRefreshKey, fetchTrack]);

  const needsServices = !skipInitialCatalogFetch && preloadedServices === null;
  const needsPromos = !skipInitialCatalogFetch && preloadedPromos === null;
  useEffect(() => {
    let current = true;
    if (needsServices) {
      api.get('/portal/services').then(
        (data) => { if (current) setServices(data ?? EMPTY_CATALOG); },
        () => { if (current) setServices(EMPTY_CATALOG); },
      );
    }
    if (needsPromos) {
      api.get('/portal/promos').then((data) => {
        if (current) setPromos(data ?? EMPTY_CATALOG);
      }).catch(() => {});
    }
    return () => { current = false; };
  }, [needsServices, needsPromos]);

  const fetchMe = useCallback(async (token) => {
    if (!token) {
      setMeData(null);
      return;
    }
    try {
      const data = await api.get('/portal/me', {
        headers: { Authorization: `Bearer ${token}` },
        skipCache: true,
      });
      setMeData(data);
    } catch {
      localStorage.removeItem(CUSTOMER_TOKEN_KEY);
      setCustomerToken('');
      setMeData(null);
    }
  }, []);

  useEffect(() => {
    if (tab === 'account' && customerToken) {
      fetchMe(customerToken);
    }
  }, [tab, customerToken, fetchMe]);

  const submitTrackingCode = (code) => {
    if (!code) return;
    if (code === routeTrackCode) {
      fetchTrack(code);
    } else {
      updateTrackingRoute(code);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    const submittedCode = String(trackData?.order?.MaTraCuu || '').trim().toUpperCase();
    if (!submittedCode) return;
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/portal/track/${submittedCode}/review`, {
        soSao: Number(reviewForm.soSao),
        theNhanXet: reviewForm.theNhanXet.trim() || null,
        nhanXet: reviewForm.nhanXet.trim() || null,
      });
      setReviewOpen(false);
      setBanner({ type: 'success', message: 'Đã gửi đánh giá dịch vụ.' });
      if (routeTrackCodeRef.current === submittedCode) {
        await fetchTrack(submittedCode);
      }
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExtension = async (e) => {
    e.preventDefault();
    const submittedCode = String(trackData?.order?.MaTraCuu || '').trim().toUpperCase();
    if (!submittedCode) return;
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/portal/track/${submittedCode}/extend-storage`, {
        tuNgay: extForm.tuNgay,
        denNgay: extForm.denNgay,
        ghiChu: extForm.ghiChu.trim() || null,
      });
      setExtOpen(false);
      setBanner({ type: 'success', message: 'Đã gửi yêu cầu gia hạn lưu kho.' });
      if (routeTrackCodeRef.current === submittedCode) {
        await fetchTrack(submittedCode);
      }
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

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
      return;
    }
    setPromoCheck({ status: 'checking', data: null, message: 'Đang kiểm tra mã...', uocTinhGiam: 0 });
    try {
      const res = await api.post('/portal/promos/validate', {
        maCode: code,
        ...(estimatedTotal > 0 ? { tongTienDuKien: estimatedTotal } : {}),
      });
      if (seq !== promoCheckSeq.current) return;
      if (res?.valid) {
        setPromoCheck({
          status: 'valid',
          data: res.promo || null,
          message: res.message || 'Mã giảm giá hợp lệ.',
          uocTinhGiam: Number(res.uocTinhGiam || 0),
        });
      } else {
        setPromoCheck({
          status: 'invalid',
          data: null,
          message: res?.message || 'Mã giảm giá không hợp lệ.',
          uocTinhGiam: 0,
        });
      }
    } catch (err) {
      if (seq !== promoCheckSeq.current) return;
      setPromoCheck({
        status: 'invalid',
        data: null,
        message: getErrorMessage(err),
        uocTinhGiam: 0,
      });
    }
  };

  const clearPromo = () => {
    promoCheckSeq.current += 1;
    setBookPromoCode('');
    setPromoCheck(IDLE_PROMO_CHECK);
  };

  const startBookingWithPromo = async (promo) => {
    setTab('book');
    setBanner({ type: '', message: '' });
    await validatePromoCode(promo.MaCode);
  };

  const applyBookingPromo = useEffectEvent((promo) => {
    void startBookingWithPromo(promo);
  });
  useEffect(() => {
    if (bookingPromo) applyBookingPromo(bookingPromo);
  }, [bookingPromo]);

  const startBookingWithService = (svc) => {
    setSelectedServices((prev) => ({
      ...prev,
      [svc.MaDichVu]: Object.hasOwn(prev, svc.MaDichVu)
        ? prev[svc.MaDichVu]
        : svc.DonViTinh === 'Chiếc'
        ? 1
        : 0,
    }));
    setTab('book');
    setBanner({ type: '', message: '' });
  };

  const validPromoCode =
    promoCheck.status === 'valid' ? promoCheck.data?.MaCode || bookPromoCode : null;

  const handleBookingSubmit = async (e) => {
    e.preventDefault();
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
      const created = await api.post('/portal/bookings', {
        hoTenKhach: bookForm.hoTenKhach.trim(),
        soDienThoai: bookForm.soDienThoai.trim(),
        diaChiLayDo: bookForm.diaChiLayDo.trim(),
        thoiGianHenLay: bookForm.thoiGianHenLay,
        dichVuChon,
        maCodeKhuyenMai: validPromoCode || null,
        ghiChu: bookForm.ghiChu.trim() || null,
      });
      setBookForm(getDefaultBookingForm());
      setSelectedServices({});
      clearPromo();
      setBanner({
        type: 'success',
        message: `Đã gửi lịch đặt ${created?.MaDatLich || ''}${
          validPromoCode ? ` (kèm mã ${validPromoCode})` : ''
        }.`,
      });
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      const data = await api.post('/portal/otp/request', { soDienThoai: otpPhone.trim() });
      setOtpSent(true);
      setDemoOtp(data?.demoOtp || '');
      setBanner({ type: 'success', message: 'Mã OTP 6 chữ số đã được gửi.' });
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      const data = await api.post('/portal/otp/verify', {
        soDienThoai: otpPhone.trim(),
        otp: otpCode.trim(),
      });
      const token = data?.token;
      if (token) {
        localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
        setCustomerToken(token);
        setOtpCode('');
        setOtpSent(false);
        setDemoOtp('');
      }
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutCustomer = () => {
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    setCustomerToken('');
    setMeData(null);
  };

  const changeBookPromoCode = (code) => {
    setBookPromoCode(code.toUpperCase());
    if (promoCheck.status !== 'idle') setPromoCheck(IDLE_PROMO_CHECK);
  };

  const trackOrderFromHistory = (trackingCode) => {
    const code = normalizeTrackingCode(trackingCode);
    setTrackCode(code);
    setTab('track');
    submitTrackingCode(code);
  };

  const Content = embedded ? 'div' : 'main';
  const content = (
    <>
      <Content className={embedded ? 'min-w-0 space-y-5' : 'mx-auto max-w-5xl space-y-5 px-4 py-6'}>
        <div className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2.5">
          {TABS.filter((item) => !embedded || item.id !== 'prices').map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={tab === t.id}
                onClick={() => {
                  setTab(t.id);
                  setBanner({ type: '', message: '' });
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  tab === t.id
                    ? 'bg-primary text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-border-subtle hover:bg-slate-50'
                }`}
              >
                <Icon aria-hidden="true" className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        <StatusBanner type={banner.type} message={banner.message} />

        {tab === 'track' && (
          <PortalTrackTab
            trackCode={trackCode}
            setTrackCode={setTrackCode}
            submitTrackingCode={submitTrackingCode}
            tracking={tracking}
            trackData={trackData}
            setReviewOpen={setReviewOpen}
            setExtOpen={setExtOpen}
          />
        )}
        {tab === 'prices' && (
          <PortalPricesTab
            services={services}
            promos={promos}
            startBookingWithService={startBookingWithService}
            startBookingWithPromo={startBookingWithPromo}
          />
        )}
        {tab === 'book' && (
          <PortalBookingTab
            bookForm={bookForm}
            setBookForm={setBookForm}
            servicesLoading={preloadedServices === null && fetchedServices === null}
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
            handleBookingSubmit={handleBookingSubmit}
            busy={busy}
          />
        )}
        {tab === 'account' && (
          <PortalAccountTab
            customerToken={customerToken}
            meData={meData}
            otpSent={otpSent}
            setOtpSent={setOtpSent}
            otpPhone={otpPhone}
            setOtpPhone={setOtpPhone}
            otpCode={otpCode}
            setOtpCode={setOtpCode}
            demoOtp={demoOtp}
            setDemoOtp={setDemoOtp}
            handleRequestOtp={handleRequestOtp}
            handleVerifyOtp={handleVerifyOtp}
            handleLogoutCustomer={handleLogoutCustomer}
            trackOrderFromHistory={trackOrderFromHistory}
            busy={busy}
          />
        )}
      </Content>

      <PortalTrackModals
        reviewOpen={reviewOpen}
        setReviewOpen={setReviewOpen}
        reviewForm={reviewForm}
        setReviewForm={setReviewForm}
        handleSubmitReview={handleSubmitReview}
        extOpen={extOpen}
        setExtOpen={setExtOpen}
        extForm={extForm}
        setExtForm={setExtForm}
        handleSubmitExtension={handleSubmitExtension}
        busy={busy}
      />
    </>
  );

  if (embedded) return content;
  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-20 border-b border-border-subtle bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white">
              <Sparkles aria-hidden="true" className="h-5 w-5" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-ink">EVO Laundry</span>
          </div>
          {import.meta.env.VITE_APP_TARGET === 'all' && (
            <Link to="/login" className="evo-btn-secondary px-3 py-1.5 text-xs">
              <LogIn aria-hidden="true" className="h-3.5 w-3.5" />
              Nhân viên
            </Link>
          )}
        </div>
      </header>
      {content}
    </div>
  );
}
