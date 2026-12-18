import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Award,
  CalendarClock,
  LogIn,
  LogOut,
  Search,
  Sparkles,
  Star,
  Tag,
  User,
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

const CUSTOMER_TOKEN_KEY = 'evo_customer_token';

const TABS = [
  { id: 'track', label: 'Tra cứu đơn', icon: Search },
  { id: 'prices', label: 'Bảng giá & Ưu đãi', icon: Tag },
  { id: 'book', label: 'Đặt lịch', icon: CalendarClock },
  { id: 'account', label: 'Tài khoản', icon: User },
];

export default function CustomerPortalPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState(() => (searchParams.get('code') ? 'track' : 'track'));
  const [banner, setBanner] = useState({ type: '', message: '' });

  // Tab 1: Track
  const [trackCode, setTrackCode] = useState(() => searchParams.get('code') || '');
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
  const [services, setServices] = useState([]);
  const [promos, setPromos] = useState([]);

  // Tab 3: Booking
  const [bookForm, setBookForm] = useState({
    hoTenKhach: '',
    soDienThoai: '',
    diaChiLayDo: '',
    thoiGianHenLay: toLocalDateTimeInputValue(new Date(Date.now() + 2 * 3600000)),
    nhomDichVuDuKien: 'Áo quần',
    ghiChu: '',
  });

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

  const fetchTrack = useCallback(async (code) => {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return;
    setTracking(true);
    setBanner({ type: '', message: '' });
    try {
      const data = await api.get(`/portal/track/${encodeURIComponent(clean)}`, {
        forceRefresh: true,
      });
      setTrackData(data);
    } catch (err) {
      setTrackData(null);
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setTracking(false);
    }
  }, []);

  useEffect(() => {
    const initialCode = searchParams.get('code');
    if (initialCode) {
      setTrackCode(initialCode);
      fetchTrack(initialCode);
    }
  }, [searchParams, fetchTrack]);

  useEffect(() => {
    Promise.all([api.get('/portal/services'), api.get('/portal/promos')])
      .then(([sRes, pRes]) => {
        setServices(sRes || []);
        setPromos(pRes || []);
      })
      .catch(() => {});
  }, []);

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

  const handleTrackSubmit = (e) => {
    e.preventDefault();
    const clean = trackCode.trim().toUpperCase();
    if (!clean) return;
    setSearchParams({ code: clean });
    fetchTrack(clean);
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!trackData?.order?.MaTraCuu) return;
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/portal/track/${trackData.order.MaTraCuu}/review`, {
        soSao: Number(reviewForm.soSao),
        theNhanXet: reviewForm.theNhanXet.trim() || null,
        nhanXet: reviewForm.nhanXet.trim() || null,
      });
      setReviewOpen(false);
      setBanner({ type: 'success', message: 'Đã gửi đánh giá dịch vụ.' });
      await fetchTrack(trackData.order.MaTraCuu);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExtension = async (e) => {
    e.preventDefault();
    if (!trackData?.order?.MaTraCuu) return;
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/portal/track/${trackData.order.MaTraCuu}/extend-storage`, {
        tuNgay: extForm.tuNgay,
        denNgay: extForm.denNgay,
        ghiChu: extForm.ghiChu.trim() || null,
      });
      setExtOpen(false);
      setBanner({ type: 'success', message: 'Đã gửi yêu cầu gia hạn lưu kho.' });
      await fetchTrack(trackData.order.MaTraCuu);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleBookingSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      const created = await api.post('/portal/bookings', {
        hoTenKhach: bookForm.hoTenKhach.trim(),
        soDienThoai: bookForm.soDienThoai.trim(),
        diaChiLayDo: bookForm.diaChiLayDo.trim(),
        thoiGianHenLay: bookForm.thoiGianHenLay,
        nhomDichVuDuKien: bookForm.nhomDichVuDuKien,
        ghiChu: bookForm.ghiChu.trim() || null,
      });
      setBookForm({
        hoTenKhach: '',
        soDienThoai: '',
        diaChiLayDo: '',
        thoiGianHenLay: toLocalDateTimeInputValue(new Date(Date.now() + 2 * 3600000)),
        nhomDichVuDuKien: 'Áo quần',
        ghiChu: '',
      });
      setBanner({
        type: 'success',
        message: `Đã gửi lịch đặt ${created?.MaDatLich || ''}.`,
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
        await fetchMe(token);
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
          <Link to="/login" className="evo-btn-secondary px-3 py-1.5 text-xs">
            <LogIn aria-hidden="true" className="h-3.5 w-3.5" />
            Nhân viên
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 space-y-5">
        <div className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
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
            <form onSubmit={handleTrackSubmit} className="evo-card p-4 flex flex-wrap gap-2">
              <input
                type="text"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="Nhập mã tra cứu trên phiếu giặt"
                className="evo-input flex-1 font-mono text-sm uppercase"
              />
              <button type="submit" disabled={tracking} className="evo-btn-primary px-5 py-2 text-sm">
                <Search aria-hidden="true" className="h-4 w-4" />
                {tracking ? 'Đang tìm...' : 'Tra cứu'}
              </button>
            </form>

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
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {services.map((s) => (
                    <tr key={s.MaDichVu}>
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
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ĐẶT LỊCH */}
        {tab === 'book' && (
          <form onSubmit={handleBookingSubmit} className="evo-card mx-auto max-w-xl p-5 space-y-3.5">
            <h2 className="text-base font-extrabold text-ink">Đặt lịch lấy đồ tận nơi</h2>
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Thời gian hẹn lấy *</label>
                <input
                  type="datetime-local"
                  required
                  value={bookForm.thoiGianHenLay}
                  onChange={(e) => setBookForm({ ...bookForm, thoiGianHenLay: e.target.value })}
                  className="evo-input text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Nhóm dịch vụ *</label>
                <select
                  value={bookForm.nhomDichVuDuKien}
                  onChange={(e) => setBookForm({ ...bookForm, nhomDichVuDuKien: e.target.value })}
                  className="evo-input text-sm"
                >
                  <option value="Áo quần">Áo quần</option>
                  <option value="Chăn ga">Chăn ga</option>
                  <option value="Là hơi">Là hơi</option>
                  <option value="Áo quần & Chăn ga">Áo quần & Chăn ga</option>
                </select>
              </div>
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
              {busy ? 'Đang gửi...' : 'Gửi yêu cầu đặt lịch'}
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
                                setTrackCode(o.MaTraCuu);
                                setSearchParams({ code: o.MaTraCuu });
                                setTab('track');
                                fetchTrack(o.MaTraCuu);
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
      </main>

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
    </div>
  );
}
