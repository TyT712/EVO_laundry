import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Plus, RefreshCw, Star, Tag } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from '../components/ConfirmModal';
import StatusBanner from '../components/StatusBanner';
import { getHueDateString, toLocalDateTimeInputValue } from '../utils/format';
import { LoyaltyTabs } from './loyalty/LoyaltyTabs';
import { ConfirmBookingModal, CreateVoucherModal } from './loyalty/LoyaltyModals';

const TABS = [
  { id: 'vouchers', label: 'Mã giảm giá', icon: Tag },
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

export default function LoyaltyManagementPage({ bookingsOnly = false }) {
  const { user } = useAuth();
  const isOwner = user?.VaiTro === 'Chủ tiệm';

  const [marketingTab, setTab] = useState('vouchers');
  const tab = bookingsOnly ? 'bookings' : marketingTab;

  const cachedVouchers = peekGetCacheData('/loyalty/vouchers');
  const cachedBookings = peekGetCacheData('/loyalty/bookings');
  const cachedReviews = peekGetCacheData('/loyalty/reviews');
  const cachedServices = peekGetCacheData('/services');
  const cachedShippers = peekGetCacheData('/deliveries/shippers');

  const initialWarm =
    (tab === 'vouchers' && Array.isArray(cachedVouchers)) ||
    (tab === 'bookings' && Array.isArray(cachedBookings)) ||
    (tab === 'reviews' && Array.isArray(cachedReviews));

  const [loading, setLoading] = useState(!initialWarm);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [vouchers, setVouchers] = useState(() => (Array.isArray(cachedVouchers) ? cachedVouchers : []));
  const [bookings, setBookings] = useState(() => (Array.isArray(cachedBookings) ? cachedBookings : []));
  const [reviews, setReviews] = useState(() => (Array.isArray(cachedReviews) ? cachedReviews : []));
  const [services, setServices] = useState(() => (Array.isArray(cachedServices) ? cachedServices : []));
  const [shippers, setShippers] = useState(() => (Array.isArray(cachedShippers) ? cachedShippers : []));

  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [voucherError, setVoucherError] = useState('');
  const [voucherForm, setVoucherForm] = useState(createEmptyVoucher);
  const [saving, setSaving] = useState(false);

  const [confirmBooking, setConfirmBooking] = useState(null);
  const [bookingError, setBookingError] = useState('');
  const [bookingForm, setBookingForm] = useState(EMPTY_BOOKING_FORM);

  // Confirm modal for booking cancel or voucher status toggle
  const [confirmAction, setConfirmAction] = useState(null); // { kind: 'cancel-booking' | 'toggle-voucher', item }
  const [confirmActionError, setConfirmActionError] = useState('');
  const [busyId, setBusyId] = useState('');

  const servicesLoadedRef = useRef(services.length > 0);
  const shippersLoadedRef = useRef(shippers.length > 0);
  const reqSeqRef = useRef(0);

  const loadTabData = useCallback(
    async (signal, force = false) => {
      const abortSignal = signal instanceof AbortSignal ? signal : undefined;
      const seq = ++reqSeqRef.current;

      let hasWarm = false;
      if (!force) {
        if (tab === 'vouchers') {
          const c = peekGetCacheData('/loyalty/vouchers');
          if (Array.isArray(c)) {
            setVouchers(c);
            hasWarm = true;
          }
        } else if (tab === 'bookings') {
          const c = peekGetCacheData('/loyalty/bookings');
          if (Array.isArray(c)) {
            setBookings(c);
            hasWarm = true;
          }
        } else if (tab === 'reviews') {
          const c = peekGetCacheData('/loyalty/reviews');
          if (Array.isArray(c)) {
            setReviews(c);
            hasWarm = true;
          }
        }
      }
      setLoading(!hasWarm);

      try {
        if (tab === 'vouchers') {
          const list = await api.get('/loyalty/vouchers', { forceRefresh: force, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setVouchers(Array.isArray(list) ? list : []);
        } else if (tab === 'bookings') {
          const [bRes, sRes, shRes] = await Promise.allSettled([
            api.get('/loyalty/bookings', { forceRefresh: force, signal: abortSignal }),
            servicesLoadedRef.current && !force
              ? Promise.resolve(null)
              : api.get('/services', { forceRefresh: force, signal: abortSignal }),
            shippersLoadedRef.current && !force
              ? Promise.resolve(null)
              : api.get('/deliveries/shippers', { forceRefresh: force, signal: abortSignal }),
          ]);
          if (seq !== reqSeqRef.current) return;
          if (sRes.status === 'fulfilled' && sRes.value !== null) {
            servicesLoadedRef.current = true;
            setServices(Array.isArray(sRes.value) ? sRes.value : []);
          }
          if (shRes.status === 'fulfilled' && shRes.value !== null) {
            shippersLoadedRef.current = true;
            setShippers(Array.isArray(shRes.value) ? shRes.value : []);
          }
          if (bRes.status === 'rejected') throw bRes.reason;
          setBookings(Array.isArray(bRes.value) ? bRes.value : []);
        } else if (tab === 'reviews') {
          const list = await api.get('/loyalty/reviews', { forceRefresh: force, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setReviews(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== reqSeqRef.current) return;
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [tab]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadTabData(controller.signal, false);
    return () => controller.abort();
  }, [loadTabData]);

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    setSaving(true);
    setVoucherError('');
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
      await loadTabData(undefined, true);
    } catch (err) {
      setVoucherError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openConfirmBooking = (b) => {
    setBookingError('');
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
      maShipperLayDo: '',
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
    setBookingError('');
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
      setBookingError('Vui lòng chọn ít nhất 1 dịch vụ để tạo đơn.');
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
      const maDatLich = confirmBooking.MaDatLich;
      setConfirmBooking(null);
      let message;
      if (res?.AppliedVoucherCode) {
        message = `Đã tạo đơn và tự động áp mã giảm giá ${res.AppliedVoucherCode}!`;
      } else if (res?.VoucherPendingWeight) {
        message = `Đã tạo đơn — mã ${res.VoucherPendingWeight} sẽ tự động áp dụng ngay sau khi cân xong Kg.`;
      } else {
        message = `Đã xác nhận đặt lịch ${maDatLich} và tạo đơn giặt${
          res?.MaDonGiat ? ` ${res.MaDonGiat}` : ''
        }.`;
      }
      if (res?.VoucherWarning) {
        message = `${message} Cảnh báo mã giảm giá: ${res.VoucherWarning}`;
      }
      setBanner({ type: res?.VoucherWarning ? 'error' : 'success', message });
      await loadTabData(undefined, true);
    } catch (err) {
      setBookingError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRowAction = async () => {
    if (!confirmAction) return;
    setConfirmActionError('');
    if (confirmAction.kind === 'cancel-booking') {
      const b = confirmAction.item;
      setBusyId(b.MaDatLich);
      try {
        await api.post(`/loyalty/bookings/${b.MaDatLich}/process`, {
          trangThaiMoi: 'Đã hủy',
          ghiChu: 'Hủy tại quầy',
        });
        setConfirmAction(null);
        setBanner({ type: 'success', message: `Đã hủy đặt lịch ${b.MaDatLich}.` });
        await loadTabData(undefined, true);
      } catch (err) {
        setConfirmActionError(getErrorMessage(err));
      } finally {
        setBusyId('');
      }
    } else if (confirmAction.kind === 'toggle-voucher') {
      const v = confirmAction.item;
      const nextStatus = v.TrangThai === 'Đang áp dụng' ? 'Tạm dừng' : 'Đang áp dụng';
      setBusyId(v.MaKhuyenMai);
      try {
        await api.patch(`/loyalty/vouchers/${v.MaKhuyenMai}/status`, { trangThaiMoi: nextStatus });
        setConfirmAction(null);
        setBanner({ type: 'success', message: `Đã chuyển ${v.MaCode} sang ${nextStatus}.` });
        await loadTabData(undefined, true);
      } catch (err) {
        setConfirmActionError(getErrorMessage(err));
      } finally {
        setBusyId('');
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Award aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">
            {bookingsOnly ? 'Đặt lịch Online' : 'Khuyến mãi & Đánh giá'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {tab === 'vouchers' && isOwner && (
            <button
              type="button"
              onClick={() => {
                setVoucherError('');
                setVoucherModalOpen(true);
              }}
              className="evo-btn-primary px-3.5 py-2 text-xs"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Tạo mã giảm giá
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => loadTabData(undefined, true)}
            className="evo-btn-secondary px-3 py-2 text-xs"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: '', message: '' })}
      />

      {!bookingsOnly && (
        <div role="group" aria-label="Chọn mục khuyến mãi và đánh giá" className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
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
      )}

      <LoyaltyTabs
        tab={tab}
        loading={loading}
        isOwner={isOwner}
        vouchers={vouchers}
        bookings={bookings}
        reviews={reviews}
        services={services}
        busyId={busyId}
        onRequestToggleVoucher={(v) => {
          setConfirmActionError('');
          setConfirmAction({ kind: 'toggle-voucher', item: v });
        }}
        openConfirmBooking={openConfirmBooking}
        onRequestCancelBooking={(b) => {
          setConfirmActionError('');
          setConfirmAction({ kind: 'cancel-booking', item: b });
        }}
      />

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.kind === 'cancel-booking'
            ? 'Xác nhận hủy lịch đặt online'
            : confirmAction?.item?.TrangThai === 'Đang áp dụng'
            ? 'Tạm dừng mã giảm giá'
            : 'Kích hoạt lại mã giảm giá'
        }
        message={
          confirmAction?.kind === 'cancel-booking'
            ? `Bạn có chắc muốn hủy đặt lịch ${confirmAction.item.MaDatLich} của khách ${confirmAction.item.HoTenKhach} (${confirmAction.item.SoDienThoai})?`
            : confirmAction?.kind === 'toggle-voucher'
            ? confirmAction.item.TrangThai === 'Đang áp dụng'
              ? `Tạm dừng mã giảm giá ${confirmAction.item.MaCode} (${confirmAction.item.TenChuongTrinh})?`
              : `Kích hoạt lại mã giảm giá ${confirmAction.item.MaCode} (${confirmAction.item.TenChuongTrinh})?`
            : ''
        }
        confirmLabel={
          confirmAction?.kind === 'cancel-booking'
            ? 'Hủy đặt lịch'
            : confirmAction?.item?.TrangThai === 'Đang áp dụng'
            ? 'Tạm dừng'
            : 'Kích hoạt'
        }
        danger={
          confirmAction?.kind === 'cancel-booking' ||
          confirmAction?.item?.TrangThai === 'Đang áp dụng'
        }
        busy={Boolean(busyId)}
        error={confirmActionError}
        onConfirm={handleConfirmRowAction}
        onClose={() => {
          setConfirmActionError('');
          setConfirmAction(null);
        }}
      />

      <CreateVoucherModal
        voucherModalOpen={voucherModalOpen}
        setVoucherModalOpen={(open) => {
          if (!open) setVoucherError('');
          setVoucherModalOpen(open);
        }}
        voucherError={voucherError}
        onClearVoucherError={() => setVoucherError('')}
        voucherForm={voucherForm}
        setVoucherForm={setVoucherForm}
        saving={saving}
        handleCreateVoucher={handleCreateVoucher}
      />
      <ConfirmBookingModal
        confirmBooking={confirmBooking}
        setConfirmBooking={(val) => {
          if (!val) setBookingError('');
          setConfirmBooking(val);
        }}
        bookingError={bookingError}
        onClearBookingError={() => setBookingError('')}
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
