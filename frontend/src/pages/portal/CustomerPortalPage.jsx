import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  LogIn,
  LogOut,
  Package,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Truck,
  Wallet,
} from 'lucide-react';
import StatusBanner from '../../components/StatusBanner';
import VnDateTimeInput from '../../components/VnDateTimeInput';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getOrderStatusBadge,
  toLocalDateTimeInputValue,
} from '../../utils/format';

const CUSTOMER_TOKEN_KEY = 'evo_customer_portal_token';
const STATUS_STEPS = ['Nhận đồ', 'Thực hiện dịch vụ', 'Chờ trả hàng', 'Đã trả hàng'];
const QUICK_REVIEW_TAGS = ['Thơm sạch', 'Giao đúng hẹn', 'Nhân viên thân thiện', 'Giá hợp lý'];
const BOOKING_SERVICES = [
  'Giặt sấy áo quần',
  'Giặt chăn ga / mền gối',
  'Là hơi sơ mi / vest',
  'Giặt tổng hợp (cân sau giặt)',
];

async function portalFetch(url, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || `Yêu cầu thất bại (HTTP ${res.status}).`);
  }
  return json.data;
}

export default function CustomerPortalPage() {
  const { maTraCuu: routeTrackingCode } = useParams();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(routeTrackingCode ? 'track' : 'track');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Tab 1: Tra cứu QR
  const [trackingInput, setTrackingInput] = useState(routeTrackingCode || '');
  const [trackLoading, setTrackLoading] = useState(false);
  const [tracked, setTracked] = useState(null);

  // Form Đánh giá 1-5 sao
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewTags, setReviewTags] = useState(['Thơm sạch']);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Tab 2: OTP & Tài khoản khách hàng
  const [customerToken, setCustomerToken] = useState(() =>
    sessionStorage.getItem(CUSTOMER_TOKEN_KEY) || ''
  );
  const [otpPhone, setOtpPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [meLoading, setMeLoading] = useState(false);
  const [meData, setMeData] = useState(null);

  // Tab 3: Đặt lịch lấy đồ online
  const [bookName, setBookName] = useState('');
  const [bookPhone, setBookPhone] = useState('');
  const [bookAddress, setBookAddress] = useState('');
  const [bookTime, setBookTime] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 2 * 60 * 60 * 1000))
  );
  const [bookService, setBookService] = useState(BOOKING_SERVICES[0]);
  const [bookNote, setBookNote] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [createdBooking, setCreatedBooking] = useState(null);

  // Tab 4: Kệ 2hand & Gói tháng / Voucher công khai
  const [clearanceItems, setClearanceItems] = useState([]);
  const [packages, setPackages] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [publicLoading, setPublicLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');

  const handleTrack = useCallback(
    async (codeArg) => {
      const code = String(codeArg ?? trackingInput).trim().toUpperCase();
      if (!code) return;
      setTrackLoading(true);
      setError('');
      setSuccess('');
      try {
        const data = await portalFetch(`/api/portal/track/${encodeURIComponent(code)}`);
        setTracked(data);
        setTrackingInput(code);
        if (routeTrackingCode !== code) {
          navigate(`/portal/track/${encodeURIComponent(code)}`, { replace: true });
        }
      } catch (err) {
        setTracked(null);
        setError(err.message);
      } finally {
        setTrackLoading(false);
      }
    },
    [trackingInput, routeTrackingCode, navigate]
  );

  useEffect(() => {
    if (routeTrackingCode) {
      setActiveTab('track');
      setTrackingInput(routeTrackingCode);
      handleTrack(routeTrackingCode);
    }
  }, [routeTrackingCode]);

  const loadCustomerMe = useCallback(async (tok) => {
    if (!tok) return;
    setMeLoading(true);
    setError('');
    try {
      const data = await portalFetch('/api/portal/me', { token: tok });
      setMeData(data);
    } catch (err) {
      sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
      setCustomerToken('');
      setMeData(null);
      setError(err.message);
    } finally {
      setMeLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'account' && customerToken && !meData) {
      loadCustomerMe(customerToken);
    }
  }, [activeTab, customerToken, meData, loadCustomerMe]);

  const loadPublicCatalog = useCallback(async () => {
    setPublicLoading(true);
    try {
      const [clr, pkgPromo] = await Promise.all([
        portalFetch('/api/portal/clearance'),
        portalFetch('/api/portal/packages-promos'),
      ]);
      setClearanceItems(Array.isArray(clr) ? clr : []);
      setPackages(Array.isArray(pkgPromo?.packages) ? pkgPromo.packages : []);
      setVouchers(Array.isArray(pkgPromo?.vouchers) ? pkgPromo.vouchers : []);
    } catch {
      // Bỏ qua lỗi phụ khi mở tab
    } finally {
      setPublicLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'deals') {
      loadPublicCatalog();
    }
  }, [activeTab, loadPublicCatalog]);

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setOtpBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = await portalFetch('/api/portal/otp/request', {
        method: 'POST',
        body: { soDienThoai: otpPhone.trim() },
      });
      setOtpSent(true);
      setDemoOtpHint(data?.demoOtp || '');
      if (data?.demoOtp) setOtpInput(data.demoOtp);
      setSuccess(data?.message || 'Đã gửi mã OTP 6 chữ số.');
    } catch (err) {
      setError(err.message);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setOtpBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = await portalFetch('/api/portal/otp/verify', {
        method: 'POST',
        body: { soDienThoai: otpPhone.trim(), otp: otpInput.trim() },
      });
      sessionStorage.setItem(CUSTOMER_TOKEN_KEY, data.token);
      setCustomerToken(data.token);
      setOtpSent(false);
      setDemoOtpHint('');
      setOtpInput('');
      setSuccess(`Xin chào ${data.customer?.HoTen || 'Quý khách'}!`);
      await loadCustomerMe(data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleCustomerLogout = () => {
    sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
    setCustomerToken('');
    setMeData(null);
    setOtpSent(false);
    setDemoOtpHint('');
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!tracked?.order?.MaTraCuu) return;
    setSubmittingReview(true);
    setError('');
    setSuccess('');
    try {
      await portalFetch(`/api/portal/track/${encodeURIComponent(tracked.order.MaTraCuu)}/review`, {
        method: 'POST',
        body: {
          soSao: reviewStars,
          theNhanXet: reviewTags.join(', '),
          nhanXet: reviewComment.trim() || undefined,
        },
      });
      setSuccess('Cảm ơn quý khách đã gửi đánh giá dịch vụ cho EVO Laundry!');
      await handleTrack(tracked.order.MaTraCuu);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleCreateBooking = async (e) => {
    e.preventDefault();
    setBookingBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = await portalFetch('/api/portal/bookings', {
        method: 'POST',
        body: {
          hoTenKhach: bookName.trim(),
          soDienThoai: bookPhone.trim(),
          diaChiLayDo: bookAddress.trim(),
          thoiGianHenLay: bookTime,
          nhomDichVuDuKien: bookService,
          ghiChu: bookNote.trim() || undefined,
        },
      });
      setCreatedBooking(data);
      setSuccess(`Đã tiếp nhận lịch hẹn lấy đồ ${data?.MaDatLich}! Quầy EVO Laundry sẽ sớm xác nhận và điều Shipper.`);
      setBookNote('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBookingBusy(false);
    }
  };

  const toggleReviewTag = (tag) => {
    setReviewTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const activeStepIdx = tracked?.order
    ? STATUS_STEPS.indexOf(tracked.order.TrangThaiDon)
    : -1;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Header công khai */}
      <header className="sticky top-0 z-20 border-b border-border-subtle bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-cyan-ink text-white shadow-sm">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-base font-extrabold tracking-tight text-ink leading-none">
                EVO Laundry <span className="text-primary">Portal</span>
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                TP. Huế • 07:00 – 22:00 hàng ngày
              </p>
            </div>
          </div>

          <Link
            to="/login"
            className="evo-btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            Nội bộ
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 space-y-5">
        {/* 4 Tabs Cổng Khách hàng */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-border-subtle bg-white p-1.5 shadow-xs">
          {[
            { key: 'track', label: 'Tra cứu QR', icon: QrCode },
            { key: 'account', label: 'Thành viên & Ví', icon: Award },
            { key: 'booking', label: 'Đặt lịch lấy đồ', icon: CalendarPlus },
            { key: 'deals', label: 'Góc 2hand & Gói', icon: ShoppingBag },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={activeTab === t.key}
                onClick={() => {
                  setActiveTab(t.key);
                  setError('');
                  setSuccess('');
                }}
                className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  activeTab === t.key
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-slate-700 hover:bg-surface-subtle'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <StatusBanner type="error" message={error} autoFocus />
        <StatusBanner type="success" message={success} />

        {/* ================================================================ */}
        {/* TAB 1: TRA CỨU TIẾN ĐỘ ĐƠN REALTIME QUA MÃ QR (MaTraCuu)         */}
        {/* ================================================================ */}
        {activeTab === 'track' && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleTrack();
              }}
              className="evo-card p-5 space-y-3"
            >
              <div>
                <h1 className="text-lg font-extrabold text-ink">
                  Tra cứu tiến độ đơn giặt bằng Mã QR trên phiếu
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Nhập mã tra cứu 16 ký tự in ở cuối phiếu dán giỏ để xem tiến độ giặt, khối lượng cân sau giặt và phí lưu kho.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  />
                  <input
                    type="text"
                    value={trackingInput}
                    onChange={(e) => setTrackingInput(e.target.value.toUpperCase())}
                    placeholder="Nhập mã tra cứu QR (VD: 717E2239963E404A)…"
                    className="evo-input min-h-[44px] pl-9 font-mono text-sm uppercase"
                  />
                </div>
                <button
                  type="submit"
                  disabled={trackLoading || !trackingInput.trim()}
                  className="evo-btn-primary min-h-[44px] px-5 py-2.5 text-sm shrink-0"
                >
                  {trackLoading ? 'Đang tra cứu…' : 'Kiểm tra đơn'}
                </button>
              </div>
            </form>

            {tracked?.order && (
              <div className="space-y-4">
                <div className="evo-card p-5 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-soft pb-3">
                    <div>
                      <p className="font-mono text-sm font-extrabold text-primary">
                        {tracked.order.MaDonGiat} • Mã QR: {tracked.order.MaTraCuu}
                      </p>
                      <p className="text-base font-bold text-ink mt-0.5">
                        {tracked.order.TenKhachHang} ({tracked.order.SoDienThoaiChe})
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Nhận lúc {formatDateTime(tracked.order.ThoiDiemTao)} • Hẹn trả:{' '}
                        <strong>{formatDateTime(tracked.order.ThoiGianHenTra)}</strong>
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${getOrderStatusBadge(
                        tracked.order.TrangThaiDon
                      )}`}
                    >
                      {tracked.order.TrangThaiDon}
                    </span>
                  </div>

                  {/* Stepper 4 bước tiến độ */}
                  {tracked.order.TrangThaiDon !== 'Đã hủy' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {STATUS_STEPS.map((step, idx) => {
                        const done = idx <= activeStepIdx;
                        return (
                          <div
                            key={step}
                            className={`rounded-xl border p-3 text-center ${
                              done
                                ? 'border-primary/40 bg-sky-50 text-primary'
                                : 'border-border-subtle bg-surface-subtle text-slate-500'
                            }`}
                          >
                            <p className="text-[11px] font-bold">Bước {idx + 1}</p>
                            <p className="text-xs font-extrabold mt-0.5">{step}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Cảnh báo phí lưu kho nếu quá 30 ngày */}
                  {Number(tracked.order.PhiLuuKhoDuKien) > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-ink">
                      <strong>Lưu ý phí lưu kho:</strong> Đơn của bạn đã quá hạn miễn phí 30 ngày. Phí lưu kho dự kiến hiện tại là{' '}
                      <strong>{formatCurrency(tracked.order.PhiLuuKhoDuKien)}</strong>. Vui lòng ghé tiệm nhận đồ sớm hoặc liên hệ quầy để gia hạn lưu kho.
                    </div>
                  )}

                  {/* Bảng chi tiết dịch vụ & tổng tiền */}
                  <div className="rounded-xl border border-border-subtle bg-surface-subtle p-4 space-y-2 text-sm">
                    {tracked.items.map((it) => (
                      <div
                        key={it.MaDichVu}
                        className="flex items-center justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div>
                          <p className="font-semibold text-ink">{it.TenDichVu}</p>
                          <p className="text-xs text-slate-600">
                            {Number(it.SoLuong) === 0
                              ? 'Đang chờ cân sau khi giặt xong'
                              : `${it.SoLuong} ${it.DonViTinh} × ${formatCurrency(it.DonGiaApDung)}`}
                          </p>
                        </div>
                        <span className="font-bold text-ink tabular-nums">
                          {Number(it.SoLuong) === 0 ? 'Chờ cân' : formatCurrency(it.ThanhTien)}
                        </span>
                      </div>
                    ))}
                    <div className="border-t border-border-subtle pt-2.5 mt-2 space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Tiền dịch vụ</span>
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(tracked.order.TongTienDichVu)}
                        </span>
                      </div>
                      {Number(tracked.order.TongPhiGiaoNhan) > 0 && (
                        <div className="flex justify-between">
                          <span>Phí giao nhận tận nơi</span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(tracked.order.TongPhiGiaoNhan)}
                          </span>
                        </div>
                      )}
                      {Number(tracked.order.SoTienGiamTuGoi) > 0 && (
                        <div className="flex justify-between text-emerald-ink">
                          <span>Khấu trừ Gói giặt tháng</span>
                          <span className="font-bold tabular-nums">
                            -{formatCurrency(tracked.order.SoTienGiamTuGoi)}
                          </span>
                        </div>
                      )}
                      {Number(tracked.order.SoTienGiamKhuyenMai) > 0 && (
                        <div className="flex justify-between text-emerald-ink">
                          <span>Giảm giá Voucher</span>
                          <span className="font-bold tabular-nums">
                            -{formatCurrency(tracked.order.SoTienGiamKhuyenMai)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between pt-1.5 border-t border-border-subtle text-sm font-extrabold text-primary">
                        <span>TỔNG THANH TOÁN ({tracked.order.TrangThaiThanhToan})</span>
                        <span className="tabular-nums">
                          {tracked.order.ConChoCanKg && Number(tracked.order.TongTienThanhToan) === 0
                            ? 'Chờ cân sau giặt'
                            : formatCurrency(tracked.order.TongTienThanhToan)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hộp Đánh giá dịch vụ 1-5 sao */}
                <div className="evo-card p-5 space-y-3">
                  <h2 className="text-sm font-extrabold text-ink flex items-center gap-2">
                    <Star className="h-4 w-4 text-amber-500" aria-hidden="true" />
                    Đánh giá trải nghiệm dịch vụ
                  </h2>
                  {tracked.review ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs space-y-1">
                      <p className="font-extrabold text-emerald-ink">
                        Bạn đã đánh giá {tracked.review.SoSao}/5 sao lúc{' '}
                        {formatDateTime(tracked.review.ThoiDiemDanhGia)}
                      </p>
                      {tracked.review.TheNhanXet && (
                        <p className="text-slate-700">Thẻ: {tracked.review.TheNhanXet}</p>
                      )}
                      {tracked.review.NhanXet && (
                        <p className="text-slate-700">Nhận xét: {tracked.review.NhanXet}</p>
                      )}
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitReview} className="space-y-3">
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setReviewStars(s)}
                            aria-label={`${s} sao`}
                            className={`h-10 w-10 rounded-xl border flex items-center justify-center cursor-pointer ${
                              s <= reviewStars
                                ? 'border-amber-300 bg-amber-50 text-amber-500'
                                : 'border-border-subtle bg-white text-slate-300'
                            }`}
                          >
                            <Star
                              className="h-5 w-5"
                              fill={s <= reviewStars ? 'currentColor' : 'none'}
                            />
                          </button>
                        ))}
                        <span className="ml-2 text-xs font-bold text-slate-700">
                          {reviewStars}/5 sao
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_REVIEW_TAGS.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleReviewTag(tag)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                              reviewTags.includes(tag)
                                ? 'bg-primary text-white'
                                : 'border border-border-subtle bg-white text-slate-700'
                            }`}
                          >
                            {tag}
                          </button>
                        ))}
                      </div>

                      <textarea
                        rows={2}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Chia sẻ thêm cảm nhận của bạn (tùy chọn)…"
                        className="evo-input text-sm"
                      />

                      <button
                        type="submit"
                        disabled={submittingReview}
                        className="evo-btn-primary min-h-[40px] px-4 py-2 text-xs"
                      >
                        {submittingReview ? 'Đang gửi…' : 'Gửi đánh giá'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: TÀI KHOẢN THÀNH VIÊN, VÍ, GÓI THÁNG & LỊCH SỬ (OTP)       */}
        {/* ================================================================ */}
        {activeTab === 'account' && (
          <div className="space-y-5">
            {!customerToken ? (
              <div className="evo-card p-6 max-w-md mx-auto space-y-4">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="h-5 w-5 text-primary" aria-hidden="true" />
                  <h2 className="text-base font-extrabold text-ink">
                    Xác thực SĐT để xem Thành viên &amp; Lịch sử giặt
                  </h2>
                </div>
                {!otpSent ? (
                  <form onSubmit={handleRequestOtp} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Số điện thoại đăng ký tại EVO Laundry
                      </label>
                      <input
                        type="tel"
                        required
                        value={otpPhone}
                        onChange={(e) => setOtpPhone(e.target.value)}
                        placeholder="0905 xxx xxx"
                        className="evo-input min-h-[44px] text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={otpBusy}
                      className="evo-btn-primary w-full min-h-[44px] py-2.5 text-sm"
                    >
                      {otpBusy ? 'Đang tạo mã OTP…' : 'Nhận mã OTP 6 chữ số'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3">
                    {demoOtpHint && (
                      <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-primary">
                        Mã OTP demo của bạn: <strong className="font-mono text-base">{demoOtpHint}</strong>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nhập mã OTP 6 chữ số (gửi cho {otpPhone})
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        className="evo-input min-h-[44px] font-mono text-center text-lg tracking-widest"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setOtpSent(false)}
                        className="evo-btn-secondary min-h-[44px] px-4 text-xs"
                      >
                        Đổi SĐT
                      </button>
                      <button
                        type="submit"
                        disabled={otpBusy || otpInput.length !== 6}
                        className="evo-btn-primary flex-1 min-h-[44px] text-sm"
                      >
                        {otpBusy ? 'Đang xác thực…' : 'Xác nhận đăng nhập'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : meLoading ? (
              <div className="evo-card p-10 text-center text-sm text-slate-600">
                Đang tải hồ sơ thành viên của bạn…
              </div>
            ) : (
              meData?.profile && (
                <div className="space-y-5">
                  <div className="evo-card p-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase text-primary">
                        Hạng {meData.profile.HangThanhVien} • {meData.profile.MaKhachHang}
                      </p>
                      <h2 className="text-xl font-extrabold text-ink">
                        {meData.profile.HoTen}
                      </h2>
                      <p className="text-xs text-slate-600 font-data">
                        {meData.profile.SoDienThoai} • {meData.profile.DiaChi || 'TP. Huế'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCustomerLogout}
                      className="evo-btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Thoát phiên
                    </button>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                      <p className="text-xs font-semibold text-amber-ink uppercase">Hạng &amp; Điểm</p>
                      <p className="mt-1 text-xl font-extrabold text-amber-ink tabular-nums">
                        {meData.profile.HangThanhVien} • {meData.profile.DiemTichLuy}đ
                      </p>
                    </div>
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                      <p className="text-xs font-semibold text-emerald-ink uppercase">Số dư Ví</p>
                      <p className="mt-1 text-xl font-extrabold text-emerald-ink tabular-nums">
                        {formatCurrency(meData.profile.SoDuVi)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
                      <p className="text-xs font-semibold text-primary uppercase">Kg Gói tháng còn</p>
                      <p className="mt-1 text-xl font-extrabold text-primary tabular-nums">
                        {Number(meData.profile.TongKgConLai || 0).toFixed(1)} kg
                      </p>
                    </div>
                    <div className="evo-card p-4">
                      <p className="text-xs font-semibold text-slate-600 uppercase">Tổng đơn đã giặt</p>
                      <p className="mt-1 text-xl font-extrabold text-ink tabular-nums">
                        {meData.profile.TongSoDon} đơn
                      </p>
                    </div>
                  </div>

                  {/* Lịch sử đơn hàng của khách */}
                  <div className="evo-card p-5 space-y-3">
                    <h3 className="text-sm font-extrabold text-ink">
                      Lịch sử đơn giặt gần đây ({meData.orders?.length || 0})
                    </h3>
                    <div className="divide-y divide-border-soft">
                      {(meData.orders || []).map((o) => (
                        <div
                          key={o.MaDonGiat}
                          className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                        >
                          <div>
                            <p className="font-mono font-bold text-primary">
                              {o.MaDonGiat}{' '}
                              <span className="text-slate-500 font-normal">
                                • {formatDateTime(o.ThoiDiemTao)}
                              </span>
                            </p>
                            <p className="text-xs text-slate-600">
                              {o.TrangThaiDon} • {o.TrangThaiThanhToan} •{' '}
                              <strong className="text-ink tabular-nums">
                                {formatCurrency(o.TongTienThanhToan)}
                              </strong>
                            </p>
                          </div>
                          {o.MaTraCuu && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('track');
                                handleTrack(o.MaTraCuu);
                              }}
                              className="evo-btn-secondary min-h-[34px] px-3 py-1 text-xs"
                            >
                              Xem tiến độ / Đánh giá
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: ĐẶT LỊCH LẤY ĐỒ TẬN NƠI ONLINE                            */}
        {/* ================================================================ */}
        {activeTab === 'booking' && (
          <div className="evo-card p-5 sm:p-6 max-w-2xl mx-auto space-y-4">
            <div className="flex items-center gap-2.5">
              <Truck className="h-5 w-5 text-primary" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-extrabold text-ink">
                  Đặt lịch Shipper lấy đồ tận nơi (TP. Huế)
                </h2>
                <p className="text-xs text-slate-600">
                  Phí giao nhận đồng giá 20.000đ/lượt • Giặt riêng từng giỏ • Cân thực tế sau khi giặt xong.
                </p>
              </div>
            </div>

            {createdBooking && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs space-y-1">
                <p className="font-extrabold text-emerald-ink flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Đặt lịch thành công: {createdBooking.MaDatLich}
                </p>
                <p className="text-slate-700">
                  Giờ hẹn lấy: <strong>{formatDateTime(createdBooking.ThoiGianHenLay)}</strong> tại{' '}
                  {createdBooking.DiaChiLayDo}
                </p>
              </div>
            )}

            <form onSubmit={handleCreateBooking} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Họ tên khách hàng *
                  </label>
                  <input
                    type="text"
                    required
                    value={bookName}
                    onChange={(e) => setBookName(e.target.value)}
                    placeholder="Nguyễn Văn An"
                    className="evo-input min-h-[42px] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số điện thoại liên hệ *
                  </label>
                  <input
                    type="tel"
                    required
                    value={bookPhone}
                    onChange={(e) => setBookPhone(e.target.value)}
                    placeholder="0905 xxx xxx"
                    className="evo-input min-h-[42px] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Địa chỉ lấy đồ tại TP. Huế *
                </label>
                <input
                  type="text"
                  required
                  value={bookAddress}
                  onChange={(e) => setBookAddress(e.target.value)}
                  placeholder="VD: 25 Lê Lợi / KTX Trường Bia, TP. Huế"
                  className="evo-input min-h-[42px] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Thời gian hẹn Shipper tới lấy *
                  </label>
                  <VnDateTimeInput value={bookTime} onChange={setBookTime} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nhóm dịch vụ dự kiến
                  </label>
                  <select
                    value={bookService}
                    onChange={(e) => setBookService(e.target.value)}
                    className="evo-input min-h-[42px] text-sm"
                  >
                    {BOOKING_SERVICES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú thêm (nước xả, giặt riêng đồ trắng…)
                </label>
                <textarea
                  rows={2}
                  value={bookNote}
                  onChange={(e) => setBookNote(e.target.value)}
                  placeholder="VD: Có 2 áo sơ mi trắng cần giặt riêng…"
                  className="evo-input text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={bookingBusy}
                className="evo-btn-primary w-full min-h-[44px] py-2.5 text-sm"
              >
                {bookingBusy ? 'Đang gửi yêu cầu…' : 'Gửi yêu cầu đặt lịch lấy đồ'}
              </button>
            </form>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: GÓC THANH LÝ 2HAND, GÓI GIẶT THÁNG & MÃ KHUYẾN MÃI       */}
        {/* ================================================================ */}
        {activeTab === 'deals' && (
          <div className="space-y-6">
            {/* Gói giặt tháng */}
            <section className="space-y-3">
              <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
                <Package className="h-4 w-4 text-primary" aria-hidden="true" />
                Gói giặt theo tháng tiết kiệm (Đăng ký tại quầy)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {packages.map((pkg) => (
                  <div key={pkg.MaGoi} className="evo-card p-5 space-y-2 border-sky-200">
                    <span className="inline-flex rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-primary">
                      {pkg.SoKgDinhMuc} kg / {pkg.SoNgayHieuLuc} ngày
                    </span>
                    <h3 className="text-base font-extrabold text-ink">{pkg.TenGoi}</h3>
                    <p className="text-xs text-slate-600">{pkg.MoTa}</p>
                    <p className="text-2xl font-black text-primary pt-1 tabular-nums">
                      {formatCurrency(pkg.GiaBan)}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Mã khuyến mãi */}
            <section className="space-y-3">
              <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
                <Tag className="h-4 w-4 text-emerald-ink" aria-hidden="true" />
                Mã khuyến mãi đang áp dụng
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {vouchers.map((v) => (
                  <div
                    key={v.MaKhuyenMai}
                    className="evo-card p-4 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="font-mono text-sm font-black text-emerald-ink">{v.MaCode}</p>
                      <p className="text-xs font-semibold text-ink">{v.TenChuongTrinh}</p>
                      <p className="text-[11px] text-slate-600">
                        Đơn tối thiểu {formatCurrency(v.DonToiThieu)} • Hết hạn{' '}
                        {formatDate(v.NgayKetThuc)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(v.MaCode);
                        setCopiedCode(v.MaCode);
                        setTimeout(() => setCopiedCode(''), 2000);
                      }}
                      className="evo-btn-secondary min-h-[36px] px-3 py-1.5 text-xs shrink-0"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      {copiedCode === v.MaCode ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Góc Thanh lý 2hand công khai */}
            <section className="space-y-3">
              <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-primary" aria-hidden="true" />
                Góc Thanh lý / Kệ 2hand sạch đẹp tại tiệm ({clearanceItems.length})
              </h2>
              {publicLoading ? (
                <p className="text-sm text-slate-500">Đang tải danh mục…</p>
              ) : clearanceItems.length === 0 ? (
                <div className="evo-card p-6 text-center text-sm text-slate-600">
                  Hiện chưa có món đồ nào đang bày bán trên Kệ 2hand. Ghé lại sau nhé!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {clearanceItems.map((it) => (
                    <div key={it.MaSanPhamTL} className="evo-card p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-bold text-emerald-ink">
                          {it.PhanLoaiDo}
                        </span>
                        <span className="font-mono text-slate-500">{it.MaSanPhamTL}</span>
                      </div>
                      <h3 className="text-sm font-extrabold text-ink">{it.TenMoTaMonDo}</h3>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-lg font-black text-primary tabular-nums">
                          {formatCurrency(it.GiaNiemYetTL)}
                        </span>
                        <span className="text-[11px] text-slate-600">Mua trực tiếp tại quầy</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
