import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CalendarClock,
  Check,
  LogIn,
  LogOut,
  Minus,
  Plus,
  Search,
  Sparkles,
  Star,
  Tag,
  User,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getOrderStatusBadge,
  getPaymentStatusBadge,
  toLocalDateTimeInputValue,
} from '../../utils/format';
import {
  formatPromoDiscount,
  groupServices,
  normalizeTrackingCode,
  TrackingForm,
  usePortalTrackingRoute,
} from './portalShared';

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
  const [extForm, setExtForm] = useState({
    tuNgay: new Date().toISOString().slice(0, 10),
    denNgay: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    ghiChu: '',
  });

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

        {/* TAB 1: TRA CỨU */}
        {tab === 'track' && (
          <div className="space-y-4">
            <TrackingForm
              value={trackCode}
              onChange={setTrackCode}
              onTrack={submitTrackingCode}
              busy={tracking}
            />

            {trackData?.order && (
              <div className="evo-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-3">
                  <div>
                    <div className="font-mono text-sm font-extrabold text-primary">
                      {trackData.order.MaDonGiat}
                    </div>
                    <div className="mt-0.5 text-base font-bold text-ink">
                      {trackData.order.TenKhachHang} · {trackData.order.SoDienThoaiChe}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      Tạo: {formatDateTime(trackData.order.ThoiDiemTao)} · Hẹn trả:{' '}
                      {formatDateTime(trackData.order.ThoiGianHenTra)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${getOrderStatusBadge(
                        trackData.order.TrangThaiDon
                      )}`}
                    >
                      {trackData.order.TrangThaiDon}
                    </span>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${getPaymentStatusBadge(
                        trackData.order.TrangThaiThanhToan
                      )}`}
                    >
                      {trackData.order.TrangThaiThanhToan}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Dịch vụ</th>
                        <th className="px-3 py-2 text-right">SL</th>
                        <th className="px-3 py-2 text-right">Đơn giá</th>
                        <th className="px-3 py-2 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {(trackData.items || []).map((it) => (
                        <tr key={it.MaDichVu}>
                          <td className="px-3 py-2 font-medium text-ink">{it.TenDichVu}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {Number(it.SoLuong) > 0 ? `${it.SoLuong} ${it.DonViTinh}` : 'Chờ cân'}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatCurrency(it.DonGiaApDung)}
                          </td>
                          <td className="px-3 py-2 text-right font-bold tabular-nums">
                            {formatCurrency(it.ThanhTien)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl bg-surface-subtle p-4 space-y-1.5 text-sm tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Tiền dịch vụ</span>
                    <span className="font-semibold">
                      {formatCurrency(trackData.order.TongTienDichVu)}
                    </span>
                  </div>
                  {trackData.order.TongPhiGiaoNhan > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Phí giao nhận</span>
                      <span className="font-semibold">
                        {formatCurrency(trackData.order.TongPhiGiaoNhan)}
                      </span>
                    </div>
                  )}
                  {trackData.order.SoTienGiamKhuyenMai > 0 && (
                    <div className="flex justify-between text-emerald-ink">
                      <span>Khuyến mãi ({trackData.order.MaCodeKhuyenMai})</span>
                      <span className="font-semibold">
                        -{formatCurrency(trackData.order.SoTienGiamKhuyenMai)}
                      </span>
                    </div>
                  )}
                  {trackData.order.SoTienGiamTuDiem > 0 && (
                    <div className="flex justify-between text-emerald-ink">
                      <span>Đổi điểm ({trackData.order.DiemSuDung} điểm)</span>
                      <span className="font-semibold">
                        -{formatCurrency(trackData.order.SoTienGiamTuDiem)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-border-subtle pt-2 text-base font-extrabold text-primary">
                    <span>Tổng thanh toán</span>
                    <span>{formatCurrency(trackData.order.TongTienThanhToan)}</span>
                  </div>
                </div>

                {trackData.review && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm">
                    <div className="font-bold text-amber-700">
                      {'★'.repeat(Number(trackData.review.SoSao || 0))} ({trackData.review.SoSao}/5)
                    </div>
                    {trackData.review.NhanXet && (
                      <p className="mt-1 text-slate-700">{trackData.review.NhanXet}</p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {trackData.order.TrangThaiDon === 'Đã trả hàng' && !trackData.review && (
                    <button
                      type="button"
                      onClick={() => setReviewOpen(true)}
                      className="evo-btn-primary px-4 py-2 text-sm"
                    >
                      <Star aria-hidden="true" className="h-4 w-4" />
                      Đánh giá đơn
                    </button>
                  )}
                  {!trackData.order.ThoiDiemTraDo &&
                    trackData.order.TrangThaiDon !== 'Đã hủy' && (
                      <button
                        type="button"
                        onClick={() => setExtOpen(true)}
                        className="evo-btn-secondary px-4 py-2 text-sm"
                      >
                        <CalendarClock aria-hidden="true" className="h-4 w-4" />
                        Gia hạn lưu kho
                      </button>
                    )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BẢNG GIÁ & ƯU ĐÃI */}
        {tab === 'prices' && (
          <div className="space-y-4">
            <div className="evo-card overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Nhóm</th>
                    <th className="px-3 py-2.5">Dịch vụ</th>
                    <th className="px-3 py-2.5 text-right">Đơn giá</th>
                    <th className="px-3 py-2.5 text-right">Tối thiểu</th>
                    <th className="px-3 py-2.5 text-right">Đặt lịch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {services.map((s) => (
                    <tr key={s.MaDichVu} className="hover:bg-surface-subtle/60">
                      <td className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                        {s.NhomDichVu}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-ink">{s.TenDichVu}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-primary tabular-nums">
                        {formatCurrency(s.DonGiaNiemYet)}/{s.DonViTinh}
                      </td>
                      <td className="px-3 py-2.5 text-right text-xs text-slate-600 tabular-nums">
                        {Number(s.MucGiaToiThieu) > 0 ? formatCurrency(s.MucGiaToiThieu) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => startBookingWithService(s)}
                          className="evo-btn-secondary px-2.5 py-1 text-xs"
                        >
                          <CalendarClock aria-hidden="true" className="h-3.5 w-3.5" />
                          Đặt lịch
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {promos.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {promos.map((p) => (
                  <div key={p.MaKhuyenMai} className="evo-card p-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-extrabold text-primary">
                        {p.MaCode}
                      </span>
                      <span className="text-xs font-bold text-emerald-ink tabular-nums">
                        {p.LoaiGiam === 'Phần trăm'
                          ? `Giảm ${p.GiaTriGiam}%`
                          : `Giảm ${formatCurrency(p.GiaTriGiam)}`}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-ink">{p.TenChuongTrinh}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      Đơn từ {formatCurrency(p.DonToiThieu)} · HSD {formatDate(p.NgayKetThuc)}
                    </div>
                    <button
                      type="button"
                      onClick={() => startBookingWithPromo(p)}
                      className="evo-btn-primary mt-2 w-full py-2 text-xs"
                    >
                      <Tag aria-hidden="true" className="h-3.5 w-3.5" />
                      Dùng mã &amp; Đặt lịch
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ĐẶT LỊCH */}
        {tab === 'book' && (
          <form onSubmit={handleBookingSubmit} className="evo-card mx-auto max-w-2xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-ink">Đặt lịch lấy đồ tận nơi</h2>
              <p className="text-xs text-slate-500">
                Chọn dịch vụ cụ thể và áp mã giảm giá ngay khi đặt lịch.
              </p>
            </div>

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

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-slate-700">Dịch vụ cần đặt *</label>
                <span className="text-[11px] font-semibold text-slate-500">
                  Đã chọn {selectedServiceEntries.length}
                </span>
              </div>
              {serviceGroups.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-subtle p-3 text-xs text-slate-500">
                  {preloadedServices === null && fetchedServices === null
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

            {selectedServiceEntries.length > 0 && (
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

            <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-subtle p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Tag aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                Mã giảm giá (tùy chọn)
              </div>

              {promos.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {promos.map((p) => {
                    const active = bookPromoCode === p.MaCode;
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
                  onChange={(e) => {
                    setBookPromoCode(e.target.value.toUpperCase());
                    if (promoCheck.status !== 'idle') setPromoCheck(IDLE_PROMO_CHECK);
                  }}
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

            <button type="submit" disabled={busy} className="evo-btn-primary w-full py-2.5 text-sm">
              {busy
                ? 'Đang gửi...'
                : validPromoCode
                ? `Gửi yêu cầu đặt lịch (kèm mã ${validPromoCode})`
                : 'Gửi yêu cầu đặt lịch'}
            </button>
          </form>
        )}

        {/* TAB 4: TÀI KHOẢN (OTP) */}
        {tab === 'account' && (
          <div className="space-y-4">
            {!customerToken || !meData ? (
              <div className="evo-card mx-auto max-w-md p-5 space-y-4">
                <h2 className="text-base font-extrabold text-ink">Đăng nhập bằng SĐT</h2>
                {!otpSent ? (
                  <form onSubmit={handleRequestOtp} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Số điện thoại
                      </label>
                      <input
                        type="tel"
                        required
                        value={otpPhone}
                        onChange={(e) => setOtpPhone(e.target.value)}
                        placeholder="0905xxxxxx"
                        className="evo-input text-sm tabular-nums"
                      />
                    </div>
                    <button type="submit" disabled={busy} className="evo-btn-primary w-full py-2.5 text-sm">
                      Gửi mã OTP
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3">
                    {demoOtp && (
                      <div className="rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-primary tabular-nums">
                        Mã OTP (Demo): {demoOtp}
                      </div>
                    )}
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Nhập mã OTP 6 chữ số
                      </label>
                      <input
                        type="text"
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        className="evo-input text-center font-mono text-base tracking-widest"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setDemoOtp('');
                        }}
                        className="evo-btn-secondary flex-1 py-2 text-sm"
                      >
                        Đổi SĐT
                      </button>
                      <button type="submit" disabled={busy} className="evo-btn-primary flex-1 py-2 text-sm">
                        Xác nhận
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="evo-card p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-lg font-extrabold text-ink">{meData.profile?.HoTen}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {meData.profile?.SoDienThoai} · {meData.profile?.DiaChi || 'TP. Huế'}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right tabular-nums">
                      <div className="flex items-center justify-end gap-1 text-xs font-bold text-slate-500">
                        <Award aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                        Điểm tích lũy
                      </div>
                      <div className="text-xl font-extrabold text-primary">
                        {Number(meData.profile?.DiemTichLuy || 0).toLocaleString('vi-VN')} điểm
                      </div>
                      <div className="text-xs font-semibold text-emerald-ink">
                        Quy đổi {formatCurrency(meData.profile?.GiaTriDoiToiDa)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogoutCustomer}
                      className="evo-btn-secondary px-3 py-2 text-xs"
                    >
                      <LogOut aria-hidden="true" className="h-4 w-4" />
                      Thoát
                    </button>
                  </div>
                </div>

                <div className="evo-card overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Mã đơn</th>
                        <th className="px-3 py-2.5">Ngày tạo</th>
                        <th className="px-3 py-2.5">Trạng thái</th>
                        <th className="px-3 py-2.5 text-right">Tổng tiền</th>
                        <th className="px-3 py-2.5 text-right">Tra cứu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {(meData.orders || []).map((o) => (
                        <tr key={o.MaDonGiat}>
                          <td className="px-3 py-2.5 font-mono text-xs font-bold text-ink">
                            {o.MaDonGiat}
                          </td>
                          <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">
                            {formatDateTime(o.ThoiDiemTao)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
                                o.TrangThaiDon
                              )}`}
                            >
                              {o.TrangThaiDon}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                            {formatCurrency(o.TongTienThanhToan)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                const code = normalizeTrackingCode(o.MaTraCuu);
                                setTrackCode(code);
                                setTab('track');
                                submitTrackingCode(code);
                              }}
                              className="evo-btn-secondary px-2.5 py-1 text-xs"
                            >
                              Xem
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </Content>

      <Modal open={reviewOpen} onClose={() => !busy && setReviewOpen(false)} title="Đánh giá dịch vụ" maxWidth="max-w-md">
        <form onSubmit={handleSubmitReview} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Số sao</label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setReviewForm({ ...reviewForm, soSao: n })}
                  className={`flex-1 rounded-xl border py-2 text-lg font-bold transition ${
                    reviewForm.soSao >= n
                      ? 'border-amber-400 bg-amber-50 text-amber-500'
                      : 'border-border-subtle bg-white text-slate-300'
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Nhận xét</label>
            <textarea
              rows={3}
              value={reviewForm.nhanXet}
              onChange={(e) => setReviewForm({ ...reviewForm, nhanXet: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReviewOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary px-4 py-2 text-sm">
              Gửi đánh giá
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={extOpen} onClose={() => !busy && setExtOpen(false)} title="Gia hạn lưu kho" maxWidth="max-w-md">
        <form onSubmit={handleSubmitExtension} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Từ ngày *</label>
              <input
                type="date"
                required
                value={extForm.tuNgay}
                onChange={(e) => setExtForm({ ...extForm, tuNgay: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đến ngày *</label>
              <input
                type="date"
                required
                value={extForm.denNgay}
                onChange={(e) => setExtForm({ ...extForm, denNgay: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={extForm.ghiChu}
              onChange={(e) => setExtForm({ ...extForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExtOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary px-4 py-2 text-sm">
              Gửi yêu cầu
            </button>
          </div>
        </form>
      </Modal>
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
