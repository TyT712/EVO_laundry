import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CalendarCheck,
  CheckCircle2,
  Package,
  PlusCircle,
  RefreshCw,
  Search,
  Star,
  Tag,
  Wallet,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import Modal from '../components/Modal';
import MoneyInput from '../components/MoneyInput';
import StatusBanner from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate, formatDateTime } from '../utils/format';

export default function LoyaltyManagementPage() {
  const { user } = useAuth();
  const isOwner = user?.VaiTro === 'Chủ tiệm';

  const [activeTab, setActiveTab] = useState('bookings'); // 'bookings' | 'members' | 'catalog' | 'reviews'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Dữ liệu hỗ trợ
  const [openShifts, setOpenShifts] = useState([]);
  const [shippers, setShippers] = useState([]);

  // Tab 1: Đặt lịch Online
  const [bookings, setBookings] = useState([]);
  const [bookingShipperMap, setBookingShipperMap] = useState({});
  const [processingBookingId, setProcessingBookingId] = useState('');

  // Tab 2: Thành viên, Ví & Gói
  const [members, setMembers] = useState([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [topUpTarget, setTopUpTarget] = useState(null);
  const [topUpAmount, setTopUpAmount] = useState('200000');
  const [topUpMethod, setTopUpMethod] = useState('Tiền mặt');
  const [topUpShiftId, setTopUpShiftId] = useState('');
  const [topUpBusy, setTopUpBusy] = useState(false);

  const [subTarget, setSubTarget] = useState(null);
  const [subPackageId, setSubPackageId] = useState('');
  const [subMethod, setSubMethod] = useState('Tiền mặt');
  const [subShiftId, setSubShiftId] = useState('');
  const [subBusy, setSubBusy] = useState(false);

  // Tab 3: Gói tháng & Khuyến mãi
  const [packages, setPackages] = useState([]);
  const [vouchers, setVouchers] = useState([]);

  // Form Chủ tiệm tạo Voucher
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [vCode, setVCode] = useState('');
  const [vName, setVName] = useState('');
  const [vType, setVType] = useState('Phần trăm');
  const [vValue, setVValue] = useState('10');
  const [vMax, setVMax] = useState('20000');
  const [vMinOrder, setVMinOrder] = useState('30000');
  const [vStartDate, setVStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vEndDate, setVEndDate] = useState('2027-12-31');
  const [vStartHour, setVStartHour] = useState('');
  const [vEndHour, setVEndHour] = useState('');
  const [vLimit, setVLimit] = useState('100');
  const [savingVoucher, setSavingVoucher] = useState(false);

  // Tab 4: Đánh giá khách hàng
  const [reviews, setReviews] = useState([]);
  const [reviewSummary, setReviewSummary] = useState({
    totalReviews: 0,
    averageStars: 0,
    fiveStarCount: 0,
  });

  const loadSupport = useCallback(async () => {
    try {
      const [shiftsData, shippersData] = await Promise.all([
        api.get('/api/shifts/current', { skipCache: true }),
        api.get('/api/deliveries/shippers'),
      ]);
      const shiftsList = Array.isArray(shiftsData) ? shiftsData : shiftsData ? [shiftsData] : [];
      setOpenShifts(shiftsList);
      const todayShift = shiftsList.find((s) => !s.LaCaQuaNgay) || shiftsList[0];
      if (todayShift?.MaCaLamViec) {
        setTopUpShiftId((p) => p || todayShift.MaCaLamViec);
        setSubShiftId((p) => p || todayShift.MaCaLamViec);
      }
      setShippers(Array.isArray(shippersData) ? shippersData : []);
    } catch {
      // Bỏ qua lỗi phụ
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bookRes, memRes, pkgRes, vouRes, revRes] = await Promise.all([
        api.get('/api/loyalty/bookings', { skipCache: true }),
        api.get(
          `/api/loyalty/customers?limit=60${
            memberSearch.trim() ? `&search=${encodeURIComponent(memberSearch.trim())}` : ''
          }`,
          { skipCache: true }
        ),
        api.get('/api/loyalty/packages', { skipCache: true }),
        api.get('/api/loyalty/vouchers', { skipCache: true }),
        api.get('/api/loyalty/reviews', { skipCache: true }),
      ]);
      setBookings(Array.isArray(bookRes) ? bookRes : []);
      setMembers(Array.isArray(memRes) ? memRes : []);
      const pkgList = Array.isArray(pkgRes) ? pkgRes : [];
      setPackages(pkgList);
      if (pkgList[0]?.MaGoi) {
        setSubPackageId((p) => p || pkgList[0].MaGoi);
      }
      setVouchers(Array.isArray(vouRes) ? vouRes : []);
      setReviews(Array.isArray(revRes?.items) ? revRes.items : []);
      if (revRes?.summary) setReviewSummary(revRes.summary);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu Thành viên & Ưu đãi.');
    } finally {
      setLoading(false);
    }
  }, [memberSearch]);

  useEffect(() => {
    loadSupport();
  }, [loadSupport]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleProcessBooking = async (booking, hanhDong) => {
    setProcessingBookingId(booking.MaDatLich);
    setError('');
    setSuccess('');
    try {
      const data = await api.post(
        `/api/loyalty/bookings/${encodeURIComponent(booking.MaDatLich)}/process`,
        {
          hanhDong,
          maNhanVienShipper: bookingShipperMap[booking.MaDatLich] || undefined,
        }
      );
      setSuccess(
        hanhDong === 'Xác nhận'
          ? `Đã xác nhận lịch ${booking.MaDatLich} → tạo đơn ${data?.MaDonGiat} + lượt lấy đồ tận nơi.`
          : `Đã hủy yêu cầu đặt lịch ${booking.MaDatLich}.`
      );
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessingBookingId('');
    }
  };

  const handleTopUp = async (e) => {
    e.preventDefault();
    if (!topUpTarget) return;
    setTopUpBusy(true);
    setError('');
    setSuccess('');
    try {
      const updated = await api.post(
        `/api/loyalty/customers/${encodeURIComponent(topUpTarget.MaKhachHang)}/topup`,
        {
          soTienNap: Number(topUpAmount || 0),
          phuongThucThanhToan: topUpMethod,
          maCaLamViec: topUpShiftId,
        }
      );
      setSuccess(
        `Đã nạp ${formatCurrency(topUpAmount)} vào ví của ${topUpTarget.HoTen} (Số dư mới: ${formatCurrency(
          updated?.SoDuVi ?? 0
        )}).`
      );
      setTopUpTarget(null);
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setTopUpBusy(false);
    }
  };

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (!subTarget) return;
    setSubBusy(true);
    setError('');
    setSuccess('');
    try {
      const dk = await api.post(
        `/api/loyalty/customers/${encodeURIComponent(subTarget.MaKhachHang)}/subscribe`,
        {
          maGoi: subPackageId,
          phuongThucThanhToan: subMethod,
          maCaLamViec: subMethod === 'Ví thành viên' ? undefined : subShiftId,
        }
      );
      setSuccess(
        `Đã đăng ký ${dk?.TenGoi || subPackageId} (${dk?.SoKgBanDau}kg) cho ${subTarget.HoTen}.`
      );
      setSubTarget(null);
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubBusy(false);
    }
  };

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    setSavingVoucher(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/loyalty/vouchers', {
        maCode: vCode.trim().toUpperCase(),
        tenChuongTrinh: vName.trim(),
        loaiGiam: vType,
        giaTriGiam: Number(vValue || 0),
        giamToiDa: vMax ? Number(vMax) : null,
        donToiThieu: Number(vMinOrder || 0),
        ngayBatDau: vStartDate,
        ngayKetThuc: vEndDate,
        gioBatDauApDung: vStartHour ? `${vStartHour}:00` : null,
        gioKetThucApDung: vEndHour ? `${vEndHour}:00` : null,
        gioiHanLuot: vLimit ? Number(vLimit) : null,
      });
      setSuccess(`Đã tạo mã khuyến mãi ${vCode.trim().toUpperCase()} thành công.`);
      setShowVoucherModal(false);
      setVCode('');
      setVName('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingVoucher(false);
    }
  };

  const handleToggleVoucher = async (v) => {
    const nextStatus = v.TrangThai === 'Đang áp dụng' ? 'Tạm ngừng' : 'Đang áp dụng';
    setError('');
    setSuccess('');
    try {
      await api.patch(`/api/loyalty/vouchers/${encodeURIComponent(v.MaKhuyenMai)}/status`, {
        trangThai: nextStatus,
      });
      setSuccess(`Đã chuyển mã ${v.MaCode} sang trạng thái "${nextStatus}".`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const pendingBookingsCount = bookings.filter((b) => b.TrangThaiDatLich === 'Chờ xác nhận').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            EVO Laundry v2 • CRM &amp; Portal
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Thành viên, Gói giặt tháng, Voucher &amp; Đặt lịch Online
          </h1>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="evo-btn-secondary min-h-[40px] px-3.5 py-2 text-sm"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Làm mới
        </button>
      </div>

      <StatusBanner type="error" message={error} autoFocus />
      <StatusBanner type="success" message={success} />

      {/* 4 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3">
        {[
          {
            key: 'bookings',
            label: `Đặt lịch Online (${bookings.length})`,
            badge: pendingBookingsCount > 0 ? `${pendingBookingsCount} chờ` : null,
            icon: CalendarCheck,
          },
          { key: 'members', label: 'Thành viên, Ví & Gói', icon: Award },
          { key: 'catalog', label: 'Gói tháng & Voucher', icon: Tag },
          {
            key: 'reviews',
            label: `Đánh giá (${reviewSummary.averageStars || 0}★)`,
            icon: Star,
          },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={activeTab === t.key}
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-2 min-h-[40px] rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
                activeTab === t.key
                  ? 'bg-primary text-white shadow-xs'
                  : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
              {t.badge && (
                <span className="rounded-full bg-danger-ink px-2 py-0.5 text-xs font-bold text-white">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ĐẶT LỊCH ONLINE TỪ /PORTAL */}
      {activeTab === 'bookings' && (
        <div className="space-y-3">
          {bookings.length === 0 ? (
            <div className="evo-card p-10 text-center text-sm text-slate-600">
              Chưa có yêu cầu đặt lịch lấy đồ online nào từ Cổng Khách hàng (`/portal`).
            </div>
          ) : (
            bookings.map((b) => {
              const isPending = b.TrangThaiDatLich === 'Chờ xác nhận';
              return (
                <div
                  key={b.MaDatLich}
                  className={`evo-card p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 ${
                    isPending ? 'border-amber-300 bg-amber-50/30' : ''
                  }`}
                >
                  <div className="space-y-1 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-extrabold text-primary">{b.MaDatLich}</span>
                      <span className="rounded-full border border-border-subtle bg-white px-2.5 py-0.5 text-xs font-bold">
                        {b.TrangThaiDatLich}
                      </span>
                      {b.MaDonGiat && (
                        <span className="font-mono text-xs font-bold text-emerald-ink">
                          → Đơn {b.MaDonGiat} (QR: {b.MaTraCuu})
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-ink">
                      {b.HoTenKhach} • <span className="font-data text-primary">{b.SoDienThoai}</span>
                    </p>
                    <p className="text-slate-700">
                      Địa chỉ: <strong>{b.DiaChiLayDo}</strong> • Hẹn lấy:{' '}
                      <strong>{formatDateTime(b.ThoiGianHenLay)}</strong>
                    </p>
                    <p className="text-xs text-slate-600">
                      Dịch vụ dự kiến: {b.NhomDichVuDuKien}
                      {b.GhiChu ? ` • Ghi chú: ${b.GhiChu}` : ''}
                    </p>
                  </div>

                  {isPending && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        aria-label="Phân công Shipper"
                        value={bookingShipperMap[b.MaDatLich] || ''}
                        onChange={(e) =>
                          setBookingShipperMap((prev) => ({
                            ...prev,
                            [b.MaDatLich]: e.target.value,
                          }))
                        }
                        className="evo-input min-h-[38px] w-44 text-xs"
                      >
                        <option value="">-- Giao Shipper sau --</option>
                        {shippers.map((s) => (
                          <option key={s.MaNhanVien} value={s.MaNhanVien}>
                            {s.HoTen}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={processingBookingId === b.MaDatLich}
                        onClick={() => handleProcessBooking(b, 'Hủy')}
                        className="evo-btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={processingBookingId === b.MaDatLich}
                        onClick={() => handleProcessBooking(b, 'Xác nhận')}
                        className="evo-btn-primary min-h-[38px] px-3.5 py-1.5 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Xác nhận &amp; Tạo đơn
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: THÀNH VIÊN, VÍ TRẢ TRƯỚC & GÓI GIẶT THÁNG */}
      {activeTab === 'members' && (
        <div className="space-y-4">
          <div className="evo-card p-3.5 flex items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              />
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Tìm khách hàng theo SĐT, tên, mã KH…"
                className="evo-input min-h-[40px] pl-9 text-sm"
              />
            </div>
          </div>

          <div className="evo-card overflow-hidden">
            <div className="evo-table-scroll">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Khách hàng</th>
                    <th className="px-4 py-3 font-semibold">Hạng / Điểm</th>
                    <th className="px-4 py-3 font-semibold text-right">Số dư Ví</th>
                    <th className="px-4 py-3 font-semibold text-right">Gói tháng còn</th>
                    <th className="px-4 py-3 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {members.map((m) => (
                    <tr key={m.MaKhachHang} className="hover:bg-surface-subtle">
                      <td className="px-4 py-3">
                        <p className="font-bold text-ink">{m.HoTen}</p>
                        <p className="text-xs text-slate-600 font-data">
                          {m.MaKhachHang} • {m.SoDienThoai || 'Khách vãng lai'}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-ink">
                          {m.HangThanhVien} • {m.DiemTichLuy} điểm
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-emerald-ink tabular-nums">
                        {formatCurrency(m.SoDuVi)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-primary tabular-nums">
                        {Number(m.TongKgConLai || 0) > 0
                          ? `${Number(m.TongKgConLai).toFixed(1)} kg (đến ${formatDate(
                              m.HanGoiXaNhat
                            )})`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setTopUpTarget(m);
                              setTopUpAmount('200000');
                            }}
                            className="evo-btn-secondary min-h-[34px] px-2.5 py-1 text-xs"
                          >
                            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                            Nạp ví
                          </button>
                          <button
                            type="button"
                            onClick={() => setSubTarget(m)}
                            className="evo-btn-primary min-h-[34px] px-2.5 py-1 text-xs"
                          >
                            <Package className="h-3.5 w-3.5" aria-hidden="true" />
                            Bán gói kg
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DANH MỤC GÓI THÁNG & MÃ KHUYẾN MÃI */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-base font-extrabold text-ink">
              Danh mục Gói giặt theo tháng ({packages.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {packages.map((p) => (
                <div key={p.MaGoi} className="evo-card p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-primary">{p.MaGoi}</span>
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-bold text-emerald-ink">
                      {p.TrangThaiApDung}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-ink">{p.TenGoi}</h3>
                  <p className="text-xs text-slate-600">{p.MoTa}</p>
                  <p className="text-lg font-black text-primary pt-1 tabular-nums">
                    {formatCurrency(p.GiaBan)} • {p.SoKgDinhMuc}kg / {p.SoNgayHieuLuc} ngày
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-ink">
                Chương trình Khuyến mãi / Voucher ({vouchers.length})
              </h2>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setShowVoucherModal(true)}
                  className="evo-btn-primary min-h-[38px] px-3.5 py-1.5 text-xs"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Tạo mã khuyến mãi
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {vouchers.map((v) => (
                <div
                  key={v.MaKhuyenMai}
                  className="evo-card p-4 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-black text-primary">{v.MaCode}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-bold ${
                          v.TrangThai === 'Đang áp dụng'
                            ? 'bg-emerald-50 text-emerald-ink border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        {v.TrangThai}
                      </span>
                    </div>
                    <p className="font-bold text-ink">{v.TenChuongTrinh}</p>
                    <p className="text-slate-600">
                      {v.LoaiGiam === 'Phần trăm'
                        ? `Giảm ${v.GiaTriGiam}% (tối đa ${formatCurrency(v.GiamToiDa || 0)})`
                        : `Giảm ${formatCurrency(v.GiaTriGiam)}`}{' '}
                      • Đơn tối thiểu {formatCurrency(v.DonToiThieu)}
                    </p>
                    <p className="text-slate-500">
                      Đã dùng: {v.DaSuDung}/{v.GioiHanLuot ?? '∞'} • Hiệu lực:{' '}
                      {formatDate(v.NgayBatDau)} – {formatDate(v.NgayKetThuc)}
                    </p>
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => handleToggleVoucher(v)}
                      className="evo-btn-secondary min-h-[34px] px-2.5 py-1 text-xs shrink-0"
                    >
                      {v.TrangThai === 'Đang áp dụng' ? 'Tạm ngừng' : 'Kích hoạt'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: ĐÁNH GIÁ DỊCH VỤ KHÁCH HÀNG */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 max-w-2xl">
            <div className="evo-card p-4">
              <p className="text-xs font-semibold uppercase text-slate-600">Điểm trung bình</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-600 tabular-nums">
                {reviewSummary.averageStars} / 5 ★
              </p>
            </div>
            <div className="evo-card p-4">
              <p className="text-xs font-semibold uppercase text-slate-600">Tổng lượt đánh giá</p>
              <p className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
                {reviewSummary.totalReviews}
              </p>
            </div>
            <div className="evo-card p-4">
              <p className="text-xs font-semibold uppercase text-slate-600">Đánh giá 5 sao</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-ink tabular-nums">
                {reviewSummary.fiveStarCount}
              </p>
            </div>
          </div>

          {reviews.length === 0 ? (
            <div className="evo-card p-10 text-center text-sm text-slate-600">
              Chưa có đánh giá nào từ Cổng Khách hàng.
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((r) => (
                <div key={r.MaDanhGia} className="evo-card p-4 space-y-1 text-xs sm:text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">
                      {r.TenKhachHang} • Đơn <span className="font-mono text-primary">{r.MaDonGiat}</span>
                    </span>
                    <span className="font-extrabold text-amber-600">{'★'.repeat(r.SoSao)} ({r.SoSao}/5)</span>
                  </div>
                  {r.TheNhanXet && <p className="text-xs font-semibold text-primary">{r.TheNhanXet}</p>}
                  {r.NhanXet && <p className="text-slate-700">{r.NhanXet}</p>}
                  <p className="text-[11px] text-slate-500">{formatDateTime(r.ThoiDiemDanhGia)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Nạp ví thành viên */}
      <Modal
        open={Boolean(topUpTarget)}
        onClose={() => setTopUpTarget(null)}
        maxWidth="max-w-md"
        title={topUpTarget ? `Nạp ví cho ${topUpTarget.HoTen}` : 'Nạp ví thành viên'}
      >
        {topUpTarget && (
          <form onSubmit={handleTopUp} className="p-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Số tiền nạp (VNĐ) *
              </label>
              <MoneyInput
                value={topUpAmount}
                onChange={setTopUpAmount}
                className="evo-input min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phương thức thu tiền
              </label>
              <select
                value={topUpMethod}
                onChange={(e) => setTopUpMethod(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              >
                <option value="Tiền mặt">Tiền mặt (cộng két ca)</option>
                <option value="Chuyển khoản">Chuyển khoản</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ca làm việc đang mở *
              </label>
              <select
                required
                value={topUpShiftId}
                onChange={(e) => setTopUpShiftId(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              >
                <option value="">-- Chọn ca mở --</option>
                {openShifts.map((s) => (
                  <option key={s.MaCaLamViec} value={s.MaCaLamViec}>
                    {s.TenCa} ({s.MaCaLamViec})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTopUpTarget(null)}
                className="evo-btn-secondary min-h-[40px] px-4 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={topUpBusy || !topUpShiftId}
                className="evo-btn-primary min-h-[40px] px-4 text-sm"
              >
                {topUpBusy ? 'Đang nạp…' : 'Xác nhận nạp ví'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Đăng ký gói giặt tháng */}
      <Modal
        open={Boolean(subTarget)}
        onClose={() => setSubTarget(null)}
        maxWidth="max-w-md"
        title={subTarget ? `Bán gói giặt tháng cho ${subTarget.HoTen}` : 'Đăng ký gói giặt'}
      >
        {subTarget && (
          <form onSubmit={handleSubscribe} className="p-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Chọn gói giặt tháng *
              </label>
              <select
                required
                value={subPackageId}
                onChange={(e) => setSubPackageId(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              >
                {packages
                  .filter((p) => p.TrangThaiApDung === 'Đang áp dụng')
                  .map((p) => (
                    <option key={p.MaGoi} value={p.MaGoi}>
                      {p.TenGoi} ({p.SoKgDinhMuc}kg) — {formatCurrency(p.GiaBan)}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phương thức thanh toán
              </label>
              <select
                value={subMethod}
                onChange={(e) => setSubMethod(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              >
                <option value="Tiền mặt">Tiền mặt (cộng két ca)</option>
                <option value="Chuyển khoản">Chuyển khoản</option>
                <option value="Ví thành viên">
                  Ví thành viên (Số dư: {formatCurrency(subTarget.SoDuVi)})
                </option>
              </select>
            </div>
            {subMethod !== 'Ví thành viên' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ca làm việc đang mở *
                </label>
                <select
                  required
                  value={subShiftId}
                  onChange={(e) => setSubShiftId(e.target.value)}
                  className="evo-input min-h-[40px] text-sm"
                >
                  <option value="">-- Chọn ca mở --</option>
                  {openShifts.map((s) => (
                    <option key={s.MaCaLamViec} value={s.MaCaLamViec}>
                      {s.TenCa} ({s.MaCaLamViec})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubTarget(null)}
                className="evo-btn-secondary min-h-[40px] px-4 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={subBusy}
                className="evo-btn-primary min-h-[40px] px-4 text-sm"
              >
                {subBusy ? 'Đang kích hoạt…' : 'Xác nhận bán gói'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Chủ tiệm tạo Voucher */}
      <Modal
        open={showVoucherModal}
        onClose={() => setShowVoucherModal(false)}
        maxWidth="max-w-lg"
        title="Tạo Mã khuyến mãi / Voucher mới"
      >
        <form onSubmit={handleCreateVoucher} className="p-5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mã Code *</label>
              <input
                type="text"
                required
                value={vCode}
                onChange={(e) => setVCode(e.target.value.toUpperCase())}
                placeholder="EVOHUE20"
                className="evo-input min-h-[40px] font-mono uppercase text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Loại giảm</label>
              <select
                value={vType}
                onChange={(e) => setVType(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              >
                <option value="Phần trăm">Phần trăm (%)</option>
                <option value="Số tiền cố định">Số tiền cố định (VNĐ)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tên chương trình *</label>
            <input
              type="text"
              required
              value={vName}
              onChange={(e) => setVName(e.target.value)}
              placeholder="Ưu đãi khách mới TP. Huế…"
              className="evo-input min-h-[40px] text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Giá trị *</label>
              <input
                type="number"
                min={1}
                required
                value={vValue}
                onChange={(e) => setVValue(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Giảm tối đa</label>
              <MoneyInput value={vMax} onChange={setVMax} className="evo-input min-h-[40px] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn tối thiểu</label>
              <MoneyInput
                value={vMinOrder}
                onChange={setVMinOrder}
                className="evo-input min-h-[40px] text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Từ ngày *</label>
              <input
                type="date"
                required
                value={vStartDate}
                onChange={(e) => setVStartDate(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Đến ngày *</label>
              <input
                type="date"
                required
                value={vEndDate}
                onChange={(e) => setVEndDate(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ BĐ (tùy chọn)</label>
              <input
                type="time"
                value={vStartHour}
                onChange={(e) => setVStartHour(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ KT (tùy chọn)</label>
              <input
                type="time"
                value={vEndHour}
                onChange={(e) => setVEndHour(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Giới hạn lượt</label>
              <input
                type="number"
                min={1}
                value={vLimit}
                onChange={(e) => setVLimit(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowVoucherModal(false)}
              className="evo-btn-secondary min-h-[40px] px-4 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingVoucher}
              className="evo-btn-primary min-h-[40px] px-4 text-sm"
            >
              {savingVoucher ? 'Đang lưu…' : 'Tạo mã khuyến mãi'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
