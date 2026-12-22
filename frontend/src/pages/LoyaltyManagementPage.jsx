import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CalendarClock,
  Check,
  Plus,
  RefreshCw,
  Search,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import StatusBanner from '../components/StatusBanner';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatTime,
  toLocalDateTimeInputValue,
} from '../utils/format';

const TABS = [
  { id: 'points', label: 'Điểm tích lũy', icon: Award },
  { id: 'vouchers', label: 'Mã giảm giá', icon: Tag },
  { id: 'bookings', label: 'Đặt lịch online', icon: CalendarClock },
  { id: 'reviews', label: 'Đánh giá', icon: Star },
];

const EMPTY_VOUCHER = {
  maCode: '',
  tenChuongTrinh: '',
  loaiGiam: 'Phần trăm',
  giaTriGiam: '10',
  giamToiDa: '30000',
  donToiThieu: '50000',
  gioBatDauApDung: '',
  gioKetThucApDung: '',
  ngayBatDau: new Date().toISOString().slice(0, 10),
  ngayKetThuc: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  gioiHanLuot: '100',
};

const EMPTY_BOOKING_FORM = {
  items: [{ maDichVu: 'DV_AQ_GS', soLuong: '0' }],
  thoiGianHenTra: '',
  maShipperLayDo: '',
  maCodeKhuyenMai: '',
  ghiChu: '',
};

/** Chuẩn hóa số lượng theo đơn vị tính: Chiếc >= 1 (nguyên), Kg >= 0 (0 = chờ cân sau giặt). */
function normalizeItemQty(svc, raw) {
  const n = Number(raw);
  if (svc?.DonViTinh === 'Chiếc') {
    return Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1;
  }
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

/** Fallback 1 dòng dịch vụ phù hợp cho đặt lịch cũ chưa có tag [DV:...]. */
function pickFallbackService(booking, serviceList) {
  const hint = String(booking?.NhomDichVuDuKien || '').trim();
  if (hint && serviceList.length) {
    const matched =
      serviceList.find((s) => hint.includes(s.NhomDichVu) && s.DonViTinh !== 'Chiếc') ||
      serviceList.find((s) => hint.includes(s.NhomDichVu));
    if (matched) return matched.MaDichVu;
  }
  const kgService = serviceList.find((s) => s.DonViTinh !== 'Chiếc');
  return kgService?.MaDichVu || serviceList[0]?.MaDichVu || 'DV_AQ_GS';
}

export default function LoyaltyManagementPage() {
  const { user } = useAuth();
  const isOwner = user?.VaiTro === 'Chủ tiệm';

  const [tab, setTab] = useState('points');
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [search, setSearch] = useState('');
  const [pointsList, setPointsList] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [services, setServices] = useState([]);
  const [shippers, setShippers] = useState([]);

  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [voucherForm, setVoucherForm] = useState(EMPTY_VOUCHER);
  const [saving, setSaving] = useState(false);

  const [confirmBooking, setConfirmBooking] = useState(null);
  const [bookingForm, setBookingForm] = useState(EMPTY_BOOKING_FORM);

  const servicesLoadedRef = useRef(false);
  const shippersLoadedRef = useRef(false);
  const reqSeqRef = useRef(0);

  const loadTabData = useCallback(
    async (signal) => {
      const abortSignal = signal instanceof AbortSignal ? signal : undefined;
      const seq = ++reqSeqRef.current;
      setLoading(true);
      try {
        if (tab === 'points') {
          const list = await api.get('/loyalty/customers', {
            params: { search: search.trim() || undefined },
            forceRefresh: true,
            signal: abortSignal,
          });
          if (seq !== reqSeqRef.current) return;
          setPointsList(list || []);
        } else if (tab === 'vouchers') {
          const list = await api.get('/loyalty/vouchers', { forceRefresh: true, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setVouchers(list || []);
        } else if (tab === 'bookings') {
          const [bRes, sRes, shRes] = await Promise.allSettled([
            api.get('/loyalty/bookings', { forceRefresh: true, signal: abortSignal }),
            servicesLoadedRef.current ? Promise.resolve(null) : api.get('/services', { signal: abortSignal }),
            shippersLoadedRef.current
              ? Promise.resolve(null)
              : api.get('/deliveries/shippers', { signal: abortSignal }),
          ]);
          if (seq !== reqSeqRef.current) return;
          if (sRes.status === 'fulfilled' && sRes.value !== null) {
            servicesLoadedRef.current = true;
            setServices(sRes.value || []);
          }
          if (shRes.status === 'fulfilled' && shRes.value !== null) {
            shippersLoadedRef.current = true;
            setShippers(shRes.value || []);
          }
          if (bRes.status === 'rejected') throw bRes.reason;
          setBookings(bRes.value || []);
        } else if (tab === 'reviews') {
          const list = await api.get('/loyalty/reviews', { forceRefresh: true, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setReviews(list || []);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== reqSeqRef.current) return;
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [tab, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    const t = setTimeout(() => {
      loadTabData(controller.signal);
    }, 150);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [loadTabData]);

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post('/loyalty/vouchers', {
        maCode: voucherForm.maCode.trim().toUpperCase(),
        tenChuongTrinh: voucherForm.tenChuongTrinh.trim(),
        loaiGiam: voucherForm.loaiGiam,
        giaTriGiam: Number(voucherForm.giaTriGiam),
        giamToiDa: voucherForm.giamToiDa === '' ? null : Number(voucherForm.giamToiDa),
        donToiThieu: voucherForm.donToiThieu === '' ? 0 : Number(voucherForm.donToiThieu),
        gioBatDauApDung: voucherForm.gioBatDauApDung || null,
        gioKetThucApDung: voucherForm.gioKetThucApDung || null,
        ngayBatDau: voucherForm.ngayBatDau,
        ngayKetThuc: voucherForm.ngayKetThuc,
        gioiHanLuot: voucherForm.gioiHanLuot === '' ? null : Number(voucherForm.gioiHanLuot),
      });
      setVoucherModalOpen(false);
      setVoucherForm(EMPTY_VOUCHER);
      setBanner({ type: 'success', message: 'Đã tạo mã giảm giá mới.' });
      await loadTabData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVoucher = async (v) => {
    const nextStatus = v.TrangThai === 'Đang áp dụng' ? 'Tạm dừng' : 'Đang áp dụng';
    try {
      await api.patch(`/loyalty/vouchers/${v.MaKhuyenMai}/status`, { trangThaiMoi: nextStatus });
      setBanner({ type: 'success', message: `Đã chuyển ${v.MaCode} sang ${nextStatus}.` });
      await loadTabData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  };

  const openConfirmBooking = (b) => {
    const tagged = Array.isArray(b.DichVuKhachChon) ? b.DichVuKhachChon : [];
    let items;
    if (tagged.length) {
      items = tagged.map((it) => {
        const svc = services.find((s) => s.MaDichVu === it.MaDichVu);
        const soLuong = svc
          ? normalizeItemQty(svc, it.SoLuong)
          : Math.max(0, Number(it.SoLuong) || 0);
        return { maDichVu: it.MaDichVu, soLuong: String(soLuong) };
      });
    } else {
      items = [{ maDichVu: pickFallbackService(b, services), soLuong: '0' }];
    }
    setConfirmBooking(b);
    setBookingForm({
      items,
      thoiGianHenTra: toLocalDateTimeInputValue(new Date(Date.now() + 24 * 3600000)),
      maShipperLayDo: shippers[0]?.MaNhanVien || '',
      maCodeKhuyenMai: b.MaCodeKhuyenMai || '',
      ghiChu: b.GhiChuSach ?? b.GhiChu ?? '',
    });
  };

  const updateBookingItem = (idx, patch) => {
    setBookingForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const addBookingItem = () => {
    setBookingForm((prev) => {
      const used = new Set(prev.items.map((it) => it.maDichVu));
      const nextSvc = services.find((s) => !used.has(s.MaDichVu)) || services[0];
      if (!nextSvc) return prev;
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            maDichVu: nextSvc.MaDichVu,
            soLuong: String(nextSvc.DonViTinh === 'Chiếc' ? 1 : 0),
          },
        ],
      };
    });
  };

  const removeBookingItem = (idx) => {
    setBookingForm((prev) =>
      prev.items.length > 1 ? { ...prev, items: prev.items.filter((_, i) => i !== idx) } : prev
    );
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!confirmBooking) return;
    const seen = new Set();
    const chiTietDichVu = [];
    for (const it of bookingForm.items) {
      const maDichVu = String(it.maDichVu || '').trim();
      if (!maDichVu || seen.has(maDichVu)) continue;
      seen.add(maDichVu);
      const svc = services.find((s) => s.MaDichVu === maDichVu);
      chiTietDichVu.push({ MaDichVu: maDichVu, SoLuong: normalizeItemQty(svc, it.soLuong) });
    }
    if (!chiTietDichVu.length) {
      setBanner({ type: 'error', message: 'Vui lòng chọn ít nhất 1 dịch vụ để tạo đơn.' });
      return;
    }
    const voucherCode = bookingForm.maCodeKhuyenMai.trim().toUpperCase();
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      const res = await api.post(`/loyalty/bookings/${confirmBooking.MaDatLich}/process`, {
        trangThaiMoi: 'Đã xác nhận',
        chiTietDichVu,
        maCodeKhuyenMai: voucherCode || null,
        thoiGianHenTra: bookingForm.thoiGianHenTra || undefined,
        maShipperLayDo: bookingForm.maShipperLayDo || null,
        ghiChu: bookingForm.ghiChu.trim() || null,
      });
      setConfirmBooking(null);
      let message;
      if (res?.AppliedVoucherCode) {
        message = `Đã tạo đơn và tự động áp mã giảm giá ${res.AppliedVoucherCode}!`;
      } else if (res?.VoucherPendingWeight) {
        message = `Đã tạo đơn — mã ${res.VoucherPendingWeight} sẽ tự động áp dụng ngay sau khi cân xong Kg.`;
      } else {
        message = `Đã xác nhận đặt lịch ${confirmBooking.MaDatLich} và tạo đơn giặt${
          res?.MaDonGiat ? ` ${res.MaDonGiat}` : ''
        }.`;
      }
      if (res?.VoucherWarning) {
        message = `${message} Cảnh báo mã giảm giá: ${res.VoucherWarning}`;
      }
      setBanner({ type: res?.VoucherWarning ? 'error' : 'success', message });
      await loadTabData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleCancelBooking = async (b) => {
    try {
      await api.post(`/loyalty/bookings/${b.MaDatLich}/process`, {
        trangThaiMoi: 'Đã hủy',
        ghiChu: 'Hủy tại quầy',
      });
      setBanner({ type: 'success', message: `Đã hủy đặt lịch ${b.MaDatLich}.` });
      await loadTabData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Award aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Ưu đãi & Đặt lịch</h1>
        </div>
        <div className="flex items-center gap-2">
          {tab === 'vouchers' && isOwner && (
            <button
              type="button"
              onClick={() => setVoucherModalOpen(true)}
              className="evo-btn-primary px-3.5 py-2 text-xs"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Tạo mã giảm giá
            </button>
          )}
          <button type="button" onClick={() => loadTabData()} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-primary text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'points' && (
        <div className="evo-card p-4 space-y-3">
          <div className="relative w-full sm:w-80">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, SĐT, mã khách..."
              className="evo-input pl-9 text-sm"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Mã KH</th>
                  <th className="px-3 py-2.5">Khách hàng</th>
                  <th className="px-3 py-2.5">SĐT</th>
                  <th className="px-3 py-2.5 text-right">Điểm hiện tại</th>
                  <th className="px-3 py-2.5 text-right">Quy đổi tối đa</th>
                  <th className="px-3 py-2.5 text-right">Số đơn</th>
                  <th className="px-3 py-2.5 text-right">Điểm đã dùng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {pointsList.map((c) => (
                  <tr key={c.MaKhachHang} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-600">{c.MaKhachHang}</td>
                    <td className="px-3 py-2.5 font-semibold text-ink">{c.HoTen}</td>
                    <td className="px-3 py-2.5 tabular-nums">{c.SoDienThoai}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-primary tabular-nums">
                      {Number(c.DiemTichLuy || 0).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-emerald-ink tabular-nums">
                      {formatCurrency(c.GiaTriDoiToiDa)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{c.TongSoDon || 0}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                      {Number(c.TongDiemDaDung || 0).toLocaleString('vi-VN')}
                    </td>
                  </tr>
                ))}
                {!loading && pointsList.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                      Không có dữ liệu.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'vouchers' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã code</th>
                <th className="px-3 py-2.5">Chương trình</th>
                <th className="px-3 py-2.5">Mức giảm</th>
                <th className="px-3 py-2.5">Điều kiện</th>
                <th className="px-3 py-2.5">Hiệu lực</th>
                <th className="px-3 py-2.5 text-right">Đã dùng</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                {isOwner && <th className="px-3 py-2.5 text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {vouchers.map((v) => (
                <tr key={v.MaKhuyenMai} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono font-bold text-primary">{v.MaCode}</td>
                  <td className="px-3 py-2.5 font-medium text-ink">{v.TenChuongTrinh}</td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums">
                    {v.LoaiGiam === 'Phần trăm'
                      ? `${v.GiaTriGiam}%${v.GiamToiDa ? ` (tối đa ${formatCurrency(v.GiamToiDa)})` : ''}`
                      : formatCurrency(v.GiaTriGiam)}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-600 tabular-nums">
                    Đơn ≥ {formatCurrency(v.DonToiThieu)}
                    {v.GioBatDauApDung && v.GioKetThucApDung
                      ? ` · ${formatTime(v.GioBatDauApDung)}–${formatTime(v.GioKetThucApDung)}`
                      : ''}
                  </td>
                  <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">
                    {formatDate(v.NgayBatDau)} – {formatDate(v.NgayKetThuc)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {v.DaSuDung}
                    {v.GioiHanLuot ? ` / ${v.GioiHanLuot}` : ''}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        v.TrangThai === 'Đang áp dụng'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                          : 'border-slate-300 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {v.TrangThai}
                    </span>
                  </td>
                  {isOwner && (
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleVoucher(v)}
                        className="evo-btn-secondary px-2.5 py-1 text-xs"
                      >
                        {v.TrangThai === 'Đang áp dụng' ? 'Tạm dừng' : 'Kích hoạt'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {!loading && vouchers.length === 0 && (
                <tr>
                  <td colSpan={isOwner ? 8 : 7} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có mã giảm giá.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã</th>
                <th className="px-3 py-2.5">Khách hàng</th>
                <th className="px-3 py-2.5">Hẹn lấy / Địa chỉ</th>
                <th className="px-3 py-2.5">Dịch vụ / Ghi chú</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {bookings.map((b) => (
                <tr key={b.MaDatLich} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold">{b.MaDatLich}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-ink">{b.HoTenKhach}</div>
                    <div className="text-xs text-slate-500 tabular-nums">{b.SoDienThoai}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    <div className="font-medium tabular-nums">
                      {formatDateTime(b.ThoiGianHenLay)}
                    </div>
                    <div className="text-slate-500">{b.DiaChiLayDo || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-700">
                    <div>{b.NhomDichVuDuKien || '—'}</div>
                    {Array.isArray(b.DichVuKhachChon) && b.DichVuKhachChon.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {b.DichVuKhachChon.map((it) => {
                          const svc = services.find((s) => s.MaDichVu === it.MaDichVu);
                          const isPiece = svc?.DonViTinh === 'Chiếc';
                          return (
                            <span
                              key={it.MaDichVu}
                              className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-primary"
                            >
                              {svc?.TenDichVu || it.MaDichVu}
                              {isPiece
                                ? ` × ${Math.max(1, Number(it.SoLuong) || 1)}`
                                : ' · Kg'}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {b.MaCodeKhuyenMai && (
                      <div className="mt-1">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-ink">
                          <Tag aria-hidden="true" className="h-3 w-3" />
                          {b.MaCodeKhuyenMai}
                        </span>
                      </div>
                    )}
                    {(b.GhiChuSach ?? b.GhiChu) && (
                      <div className="mt-1 text-slate-500">{b.GhiChuSach ?? b.GhiChu}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        b.TrangThaiDatLich === 'Chờ xác nhận'
                          ? 'border-amber-300 bg-amber-50 text-amber-ink'
                          : b.TrangThaiDatLich === 'Đã xác nhận'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                          : 'border-rose-300 bg-rose-50 text-danger-ink'
                      }`}
                    >
                      {b.TrangThaiDatLich}
                    </span>
                    {b.MaDonGiat && (
                      <div className="mt-0.5 font-mono text-[11px] text-primary">{b.MaDonGiat}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {b.TrangThaiDatLich === 'Chờ xác nhận' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openConfirmBooking(b)}
                          className="evo-btn-primary px-2.5 py-1 text-xs"
                        >
                          <Check aria-hidden="true" className="h-3.5 w-3.5" />
                          Xác nhận
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(b)}
                          className="evo-btn-secondary px-2.5 py-1 text-xs text-danger-ink"
                        >
                          <X aria-hidden="true" className="h-3.5 w-3.5" />
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">{b.TenNhanVienXuLy || '—'}</span>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && bookings.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có lịch đặt online.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã đơn</th>
                <th className="px-3 py-2.5">Khách hàng</th>
                <th className="px-3 py-2.5">Số sao</th>
                <th className="px-3 py-2.5">Nhận xét</th>
                <th className="px-3 py-2.5">Thời điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {reviews.map((r) => (
                <tr key={r.MaDanhGia}>
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-primary">
                    {r.MaDonGiat}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-ink">{r.TenKhachHang}</div>
                    <div className="text-xs text-slate-500 tabular-nums">{r.SoDienThoai || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5 font-bold text-amber-500 tabular-nums">
                    {'★'.repeat(Number(r.SoSao || 0))} ({r.SoSao}/5)
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-700">
                    {r.TheNhanXet && (
                      <div className="font-semibold text-slate-800">{r.TheNhanXet}</div>
                    )}
                    <div>{r.NhanXet || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs tabular-nums text-slate-500">
                    {formatDateTime(r.ThoiDiemDanhGia)}
                  </td>
                </tr>
              ))}
              {!loading && reviews.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có đánh giá.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={voucherModalOpen}
        onClose={() => !saving && setVoucherModalOpen(false)}
        title="Tạo mã giảm giá"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateVoucher} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Mã code *</label>
              <input
                type="text"
                required
                value={voucherForm.maCode}
                onChange={(e) => setVoucherForm({ ...voucherForm, maCode: e.target.value })}
                className="evo-input text-sm font-mono uppercase"
                placeholder="EVO2026"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Loại giảm *</label>
              <select
                value={voucherForm.loaiGiam}
                onChange={(e) => setVoucherForm({ ...voucherForm, loaiGiam: e.target.value })}
                className="evo-input text-sm"
              >
                <option value="Phần trăm">Phần trăm (%)</option>
                <option value="Tiền mặt">Tiền mặt (đ)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Tên chương trình *</label>
            <input
              type="text"
              required
              value={voucherForm.tenChuongTrinh}
              onChange={(e) => setVoucherForm({ ...voucherForm, tenChuongTrinh: e.target.value })}
              className="evo-input text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giá trị giảm *</label>
              <input
                type="number"
                min="1"
                required
                value={voucherForm.giaTriGiam}
                onChange={(e) => setVoucherForm({ ...voucherForm, giaTriGiam: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giảm tối đa</label>
              <input
                type="number"
                min="0"
                value={voucherForm.giamToiDa}
                onChange={(e) => setVoucherForm({ ...voucherForm, giamToiDa: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đơn tối thiểu</label>
              <input
                type="number"
                min="0"
                value={voucherForm.donToiThieu}
                onChange={(e) => setVoucherForm({ ...voucherForm, donToiThieu: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Từ ngày *</label>
              <input
                type="date"
                required
                value={voucherForm.ngayBatDau}
                onChange={(e) => setVoucherForm({ ...voucherForm, ngayBatDau: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đến ngày *</label>
              <input
                type="date"
                required
                value={voucherForm.ngayKetThuc}
                onChange={(e) => setVoucherForm({ ...voucherForm, ngayKetThuc: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giờ bắt đầu</label>
              <input
                type="time"
                value={voucherForm.gioBatDauApDung}
                onChange={(e) => setVoucherForm({ ...voucherForm, gioBatDauApDung: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giờ kết thúc</label>
              <input
                type="time"
                value={voucherForm.gioKetThucApDung}
                onChange={(e) => setVoucherForm({ ...voucherForm, gioKetThucApDung: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giới hạn lượt</label>
              <input
                type="number"
                min="1"
                value={voucherForm.gioiHanLuot}
                onChange={(e) => setVoucherForm({ ...voucherForm, gioiHanLuot: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setVoucherModalOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu...' : 'Tạo mã'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(confirmBooking)}
        onClose={() => !saving && setConfirmBooking(null)}
        title={confirmBooking ? `Xác nhận đặt lịch ${confirmBooking.MaDatLich}` : ''}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleConfirmBooking} className="p-5 space-y-3.5">
          {confirmBooking && (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3 text-xs space-y-1.5">
              <div className="font-bold text-ink">
                {confirmBooking.HoTenKhach} — {confirmBooking.SoDienThoai}
              </div>
              <div className="text-slate-600">
                {confirmBooking.NhomDichVuDuKien} · {confirmBooking.DiaChiLayDo}
              </div>
              {Array.isArray(confirmBooking.DichVuKhachChon) &&
                confirmBooking.DichVuKhachChon.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {confirmBooking.DichVuKhachChon.map((it) => {
                      const svc = services.find((s) => s.MaDichVu === it.MaDichVu);
                      return (
                        <span
                          key={it.MaDichVu}
                          className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-primary"
                        >
                          {svc?.TenDichVu || it.MaDichVu}
                          {svc?.DonViTinh === 'Chiếc'
                            ? ` × ${Math.max(1, Number(it.SoLuong) || 1)}`
                            : ' · Kg'}
                        </span>
                      );
                    })}
                  </div>
                )}
              {confirmBooking.MaCodeKhuyenMai && (
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-ink">
                    <Tag aria-hidden="true" className="h-3 w-3" />
                    {confirmBooking.MaCodeKhuyenMai}
                  </span>
                </div>
              )}
              {(confirmBooking.GhiChuSach ?? confirmBooking.GhiChu) && (
                <div className="text-slate-600">
                  Ghi chú: {confirmBooking.GhiChuSach ?? confirmBooking.GhiChu}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">Dịch vụ tạo đơn *</label>
              <button
                type="button"
                onClick={addBookingItem}
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
              >
                <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                Thêm dịch vụ
              </button>
            </div>
            {bookingForm.items.map((row, idx) => {
              const svc = services.find((s) => s.MaDichVu === row.maDichVu);
              const isPiece = svc?.DonViTinh === 'Chiếc';
              return (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Dịch vụ dòng ${idx + 1}`}
                      value={row.maDichVu}
                      onChange={(e) => updateBookingItem(idx, { maDichVu: e.target.value })}
                      className="evo-input min-w-0 flex-1 text-sm"
                    >
                      {services.map((s) => (
                        <option key={s.MaDichVu} value={s.MaDichVu}>
                          {s.TenDichVu} ({formatCurrency(s.DonGiaNiemYet)}/{s.DonViTinh})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      aria-label={`Số lượng dòng ${idx + 1}`}
                      step={isPiece ? '1' : '0.1'}
                      min={isPiece ? '1' : '0'}
                      value={row.soLuong}
                      onChange={(e) => updateBookingItem(idx, { soLuong: e.target.value })}
                      className="evo-input w-20 text-sm tabular-nums"
                    />
                    <span className="w-10 shrink-0 text-[11px] font-semibold text-slate-500">
                      {isPiece ? 'chiếc' : 'kg'}
                    </span>
                    {bookingForm.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeBookingItem(idx)}
                        aria-label={`Xóa dòng dịch vụ ${idx + 1}`}
                        className="evo-icon-btn h-8 w-8 min-h-0 min-w-0 p-0 text-danger-ink"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {svc && !isPiece && Number(row.soLuong) <= 0 && (
                    <p className="text-[11px] text-slate-500">
                      Kg = 0: chờ cân chính xác sau khi giặt (mã giảm giá sẽ tự áp dụng sau khi cân).
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Mã giảm giá khách chọn
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={bookingForm.maCodeKhuyenMai}
                onChange={(e) =>
                  setBookingForm({
                    ...bookingForm,
                    maCodeKhuyenMai: e.target.value.toUpperCase(),
                  })
                }
                placeholder="Không áp dụng mã"
                className="evo-input min-w-0 flex-1 font-mono text-sm uppercase"
              />
              {bookingForm.maCodeKhuyenMai && (
                <button
                  type="button"
                  onClick={() => setBookingForm({ ...bookingForm, maCodeKhuyenMai: '' })}
                  className="evo-btn-secondary shrink-0 px-3 py-2 text-xs"
                >
                  Bỏ mã
                </button>
              )}
            </div>
            {confirmBooking?.MaCodeKhuyenMai &&
              bookingForm.maCodeKhuyenMai === confirmBooking.MaCodeKhuyenMai && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Mã khách đã chọn khi đặt lịch — giữ nguyên hoặc xóa nếu không áp dụng.
                </p>
              )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Hẹn trả *</label>
            <input
              type="datetime-local"
              required
              value={bookingForm.thoiGianHenTra}
              onChange={(e) => setBookingForm({ ...bookingForm, thoiGianHenTra: e.target.value })}
              className="evo-input text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Shipper lấy đồ</label>
            <select
              value={bookingForm.maShipperLayDo}
              onChange={(e) => setBookingForm({ ...bookingForm, maShipperLayDo: e.target.value })}
              className="evo-input text-sm"
            >
              <option value="">Chưa phân công</option>
              {shippers.map((sh) => (
                <option key={sh.MaNhanVien} value={sh.MaNhanVien}>
                  {sh.HoTen} ({sh.MaNhanVien})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={bookingForm.ghiChu}
              onChange={(e) => setBookingForm({ ...bookingForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmBooking(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang xử lý...' : 'Xác nhận & Tạo đơn'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
