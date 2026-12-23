import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, CalendarClock, Plus, RefreshCw, Star, Tag } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBanner from '../components/StatusBanner';
import { getHueDateString, toLocalDateTimeInputValue } from '../utils/format';
import { LoyaltyTabs } from './loyalty/LoyaltyTabs';
import { ConfirmBookingModal, CreateVoucherModal } from './loyalty/LoyaltyModals';

const TABS = [
  { id: 'points', label: 'Điểm tích lũy', icon: Award },
  { id: 'vouchers', label: 'Mã giảm giá', icon: Tag },
  { id: 'bookings', label: 'Đặt lịch online', icon: CalendarClock },
  { id: 'reviews', label: 'Đánh giá', icon: Star },
];

const createEmptyVoucher = () => ({
  maCode: '',
  tenChuongTrinh: '',
  loaiGiam: 'Phần trăm',
  giaTriGiam: '10',
  giamToiDa: '30000',
  donToiThieu: '50000',
  gioBatDauApDung: '',
  gioKetThucApDung: '',
  ngayBatDau: getHueDateString(),
  ngayKetThuc: getHueDateString(30),
  gioiHanLuot: '100',
});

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
  const [voucherForm, setVoucherForm] = useState(createEmptyVoucher);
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
      setVoucherForm(createEmptyVoucher());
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

      <LoyaltyTabs
        tab={tab}
        loading={loading}
        isOwner={isOwner}
        search={search}
        setSearch={setSearch}
        pointsList={pointsList}
        vouchers={vouchers}
        bookings={bookings}
        reviews={reviews}
        services={services}
        handleToggleVoucher={handleToggleVoucher}
        openConfirmBooking={openConfirmBooking}
        handleCancelBooking={handleCancelBooking}
      />

      <CreateVoucherModal
        voucherModalOpen={voucherModalOpen}
        setVoucherModalOpen={setVoucherModalOpen}
        voucherForm={voucherForm}
        setVoucherForm={setVoucherForm}
        saving={saving}
        handleCreateVoucher={handleCreateVoucher}
      />
      <ConfirmBookingModal
        confirmBooking={confirmBooking}
        setConfirmBooking={setConfirmBooking}
        bookingForm={bookingForm}
        setBookingForm={setBookingForm}
        saving={saving}
        services={services}
        shippers={shippers}
        updateBookingItem={updateBookingItem}
        addBookingItem={addBookingItem}
        removeBookingItem={removeBookingItem}
        handleConfirmBooking={handleConfirmBooking}
      />
    </div>
  );
}
