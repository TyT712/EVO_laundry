import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  ShoppingBasket,
  Trash2,
  Truck,
  UserCheck,
} from 'lucide-react';
import { api } from '../../api/client';
import ConfirmDialog from '../../components/ConfirmDialog';
import ReceiptPrintModal from '../../components/ReceiptPrintModal';
import VnDateTimeInput from '../../components/VnDateTimeInput';
import {
  calcLineAmount,
  formatCurrency,
  formatDate,
  generateClientOrderCode,
  toLocalDateTimeInputValue,
} from '../../utils/format';

const SERVICE_TABS = ['Áo quần', 'Chăn ga', 'Là hơi'];

function formatVnDateTimeHint(val) {
  if (!val || typeof val !== 'string') return '—';
  const match = val.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return val;
  const [, yyyy, mm, dd, hh, min] = match;
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export default function PosCreateOrderPage() {
  const [searchParams] = useSearchParams();
  const initialPhoneParam = searchParams.get('phone') || '';
  const formRef = useRef(null);
  const submitSummaryRef = useRef(null);
  const createdBannerRef = useRef(null);
  const errorBannerRef = useRef(null);
  const phoneRef = useRef(null);
  const phoneWrapRef = useRef(null);
  const nameRef = useRef(null);
  const dueRef = useRef(null);
  const delivAddrRef = useRef(null);

  const [services, setServices] = useState([]);
  const [shippers, setShippers] = useState([]);
  const [shipperLoadError, setShipperLoadError] = useState('');
  const [activeTab, setActiveTab] = useState('Áo quần');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [isSubmitVisible, setIsSubmitVisible] = useState(true);

  // R02: Mã đơn dự kiến ổn định cho phiên nhập hiện tại (chống sinh đơn trùng khi gửi lại do rớt mạng)
  const [draftOrderCode, setDraftOrderCode] = useState(() => generateClientOrderCode('DG'));

  // Giỏ dịch vụ: [{ MaDichVu, TenDichVu, NhomDichVu, DonViTinh, DonGiaNiemYet, MucGiaToiThieu, soLuong, weighLater }]
  const [cart, setCart] = useState([]);

  // Thông tin khách hàng & hẹn trả
  const [phoneBaseline, setPhoneBaseline] = useState(() => initialPhoneParam);
  const [isWalkIn, setIsWalkIn] = useState(false);
  const [soDienThoaiKhach, setSoDienThoaiKhach] = useState(() => initialPhoneParam);
  const [hoTenKhach, setHoTenKhach] = useState('');
  const [diaChiKhach, setDiaChiKhach] = useState('');
  const [ghiChuDon, setGhiChuDon] = useState('');
  const [manualTimeEdited, setManualTimeEdited] = useState(false);
  const [thoiGianHenTra, setThoiGianHenTra] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000))
  );

  // Giao nhận tận nơi (+20.000đ/lượt)
  const [enableDelivery, setEnableDelivery] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState('Lấy đồ tận nơi'); // 'Lấy đồ tận nơi' | 'Giao trả tận nơi' | 'Cả 2 lượt'
  const [maNhanVienShipper, setMaNhanVienShipper] = useState('');
  const [diaChiLayGiao, setDiaChiLayGiao] = useState('');
  const [soDienThoaiNhan, setSoDienThoaiNhan] = useState('');
  const [thoiGianHenShip, setThoiGianHenShip] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 60 * 60 * 1000))
  );
  const [ghiChuShip, setGhiChuShip] = useState('');

  // Kết quả tạo đơn để mở modal in phiếu K80 (tách riêng lỗi tải chi tiết khỏi kết quả đã commit - R02, R13)
  const [createdOrderSummary, setCreatedOrderSummary] = useState(null);
  const [createdOrderDetail, setCreatedOrderDetail] = useState(null);
  const [printDetailError, setPrintDetailError] = useState('');
  const [loadingPrintDetail, setLoadingPrintDetail] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [clearCartConfirmOpen, setClearCartConfirmOpen] = useState(false);

  // Gợi ý SĐT khách hàng khi lập đơn (tách rõ đang tìm / lỗi mạng / khách mới + hỗ trợ phím mũi tên combobox)
  const [phoneSuggestions, setPhoneSuggestions] = useState([]);
  const [phoneSuggestOpen, setPhoneSuggestOpen] = useState(false);
  const [phoneSearching, setPhoneSearching] = useState(false);
  const [phoneSearchDoneFor, setPhoneSearchDoneFor] = useState('');
  const [phoneSearchError, setPhoneSearchError] = useState('');
  const [phoneRetryTick, setPhoneRetryTick] = useState(0);
  const [phoneActiveIndex, setPhoneActiveIndex] = useState(-1);

  useEffect(() => {
    if (isWalkIn) {
      setPhoneSuggestions([]);
      setPhoneSuggestOpen(false);
      setPhoneSearching(false);
      setPhoneSearchDoneFor('');
      setPhoneSearchError('');
      setPhoneActiveIndex(-1);
      return undefined;
    }
    const raw = soDienThoaiKhach.trim();
    if (raw.length < 3) {
      setPhoneSuggestions([]);
      setPhoneSuggestOpen(false);
      setPhoneSearching(false);
      setPhoneSearchDoneFor('');
      setPhoneSearchError('');
      setPhoneActiveIndex(-1);
      return undefined;
    }
    let active = true;
    const controller = new AbortController();
    setPhoneSearching(true);
    setPhoneSearchError('');
    setPhoneActiveIndex(-1);

    const timer = setTimeout(async () => {
      try {
        const res = await api.get(
          `/api/customers?paged=1&search=${encodeURIComponent(raw)}&limit=8`,
          { signal: controller.signal }
        );
        if (!active) return;
        const list = Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res)
          ? res.slice(0, 8)
          : [];
        setPhoneSuggestions(list);
        setPhoneSearchError('');
        setPhoneSearchDoneFor(raw);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setPhoneSuggestions([]);
        setPhoneSearchError(err?.message || 'Không thể tra cứu số điện thoại lúc này.');
        setPhoneSearchDoneFor(raw);
      } finally {
        if (active) setPhoneSearching(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [soDienThoaiKhach, isWalkIn, phoneRetryTick]);

  useEffect(() => {
    const onOutside = (e) => {
      if (phoneWrapRef.current && !phoneWrapRef.current.contains(e.target)) {
        setPhoneSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleSelectCustomerSuggestion = (cust) => {
    if (!cust) return;
    setSoDienThoaiKhach(cust.SoDienThoai || '');
    setHoTenKhach(cust.HoTen || '');
    if (cust.DiaChi) setDiaChiKhach(cust.DiaChi);
    setFieldErrors((p) => ({ ...p, phone: undefined, name: undefined }));
    setPhoneSuggestOpen(false);
    setPhoneActiveIndex(-1);
  };

  // P2: Một điều kiện thống nhất cho mọi thay đổi nháp (kể cả chỉ nhập địa chỉ hoặc chỉnh giao nhận)
  const hasUnsavedDraft =
    cart.length > 0 ||
    isWalkIn ||
    manualTimeEdited ||
    Boolean(hoTenKhach.trim()) ||
    soDienThoaiKhach.trim() !== phoneBaseline.trim() ||
    Boolean(diaChiKhach.trim()) ||
    Boolean(ghiChuDon.trim()) ||
    enableDelivery ||
    Boolean(diaChiLayGiao.trim()) ||
    Boolean(soDienThoaiNhan.trim()) ||
    Boolean(ghiChuShip.trim()) ||
    Boolean(maNhanVienShipper);

  // Chặn thống nhất mọi điều hướng nội bộ (menu AppLayout, nút danh sách, logo, trình duyệt Back/Forward)
  const navigationBlocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsavedDraft && currentLocation.pathname !== nextLocation.pathname
  );

  // Bảo vệ dữ liệu đang nhập khi đóng/tải lại tab
  useEffect(() => {
    if (!hasUnsavedDraft) return undefined;
    const onBeforeUnload = (ev) => {
      ev.preventDefault();
      ev.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedDraft]);

  useEffect(() => {
    let mounted = true;
    Promise.allSettled([
      api.get('/api/services'),
      api.get('/api/deliveries/shippers'),
    ])
      .then(([svcRes, shipperRes]) => {
        if (!mounted) return;
        if (svcRes.status === 'fulfilled') {
          const svcList = svcRes.value;
          const activeSvcs = (Array.isArray(svcList) ? svcList : []).filter(
            (s) => s.TrangThaiApDung === 'Đang áp dụng'
          );
          setServices(activeSvcs);
        } else {
          setError(svcRes.reason?.message || 'Không thể tải danh mục dịch vụ.');
        }

        if (shipperRes.status === 'fulfilled') {
          setShippers(Array.isArray(shipperRes.value) ? shipperRes.value : []);
          setShipperLoadError('');
        } else {
          setShipperLoadError(
            shipperRes.reason?.message || 'Không tải được danh sách shipper (vẫn có thể lập đơn).'
          );
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const hasFastService = useMemo(
    () =>
      cart.some(
        (item) =>
          item.MaDichVu.includes('NHANH') ||
          item.TenDichVu.toUpperCase().includes('NHANH') ||
          item.TenDichVu.includes('4H')
      ),
    [cart]
  );

  // Tự động gợi ý giờ hẹn trả (+4h nếu có gói NHANH < 4H, mặc định +24h)
  useEffect(() => {
    if (manualTimeEdited) return;
    const hours = hasFastService ? 4 : 24;
    setThoiGianHenTra(
      toLocalDateTimeInputValue(new Date(Date.now() + hours * 60 * 60 * 1000))
    );
  }, [hasFastService, manualTimeEdited]);

  const filteredServices = useMemo(
    () => services.filter((s) => s.NhomDichVu === activeTab),
    [services, activeTab]
  );

  // P2: Lấy ngày hiệu lực mới nhất từ dữ liệu bảng giá hiện hành thay vì gắn cố định 10/07/2025
  const latestPriceDate = useMemo(() => {
    let latestStr = '';
    for (const s of services) {
      if (s.NgayHieuLuc) {
        const ymd = String(s.NgayHieuLuc).slice(0, 10);
        if (ymd > latestStr) latestStr = ymd;
      }
    }
    return latestStr ? formatDate(latestStr) : '';
  }, [services]);

  const addService = (svc) => {
    setError('');
    setCart((prev) => {
      const existing = prev.find((i) => i.MaDichVu === svc.MaDichVu);
      if (existing) {
        if (svc.DonViTinh === 'Chiếc') {
          return prev.map((i) =>
            i.MaDichVu === svc.MaDichVu
              ? { ...i, soLuong: Number(i.soLuong) + 1 }
              : i
          );
        }
        return prev;
      }

      const isKg = svc.DonViTinh === 'Kg';
      return [
        ...prev,
        {
          ...svc,
          soLuong: isKg ? 0 : 1,
          weighLater: isKg,
        },
      ];
    });
  };

  const updateCartItem = (maDichVu, patch) => {
    setCart((prev) =>
      prev.map((item) => (item.MaDichVu === maDichVu ? { ...item, ...patch } : item))
    );
  };

  const removeCartItem = (maDichVu) => {
    setCart((prev) => prev.filter((item) => item.MaDichVu !== maDichVu));
  };

  const serviceTotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum +
          calcLineAmount(
            item.weighLater ? 0 : item.soLuong,
            item.DonGiaNiemYet,
            item.MucGiaToiThieu,
            item.DonViTinh
          ),
        0
      ),
    [cart]
  );

  const deliveryFee = useMemo(() => {
    if (!enableDelivery) return 0;
    return deliveryMode === 'Cả 2 lượt' ? 40000 : 20000;
  }, [enableDelivery, deliveryMode]);

  const estimatedTotal = serviceTotal + deliveryFee;
  const hasWeighLater = cart.some((i) => i.DonViTinh === 'Kg' && i.weighLater);

  const setPresetHours = (hours) => {
    setManualTimeEdited(true);
    setThoiGianHenTra(
      toLocalDateTimeInputValue(new Date(Date.now() + hours * 60 * 60 * 1000))
    );
  };

  useEffect(() => {
    const el = submitSummaryRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        setIsSubmitVisible(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!createdOrderSummary) return undefined;
    const raf = requestAnimationFrame(() => {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      createdBannerRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'center',
      });
      createdBannerRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [createdOrderSummary]);

  const fetchCreatedOrderDetail = async (maDonGiat) => {
    setLoadingPrintDetail(true);
    setPrintDetailError('');
    try {
      const fullDetail = await api.get(`/api/orders/${encodeURIComponent(maDonGiat)}`, {
        skipCache: true,
      });
      setCreatedOrderDetail(fullDetail);
      return fullDetail;
    } catch (detailErr) {
      setCreatedOrderDetail(null);
      setPrintDetailError(
        detailErr.message || 'Không tải được chi tiết phiếu K80 (đơn đã lưu thành công).'
      );
      return null;
    } finally {
      setLoadingPrintDetail(false);
    }
  };

  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    if (cart.length === 0) {
      setError('Vui lòng chọn ít nhất 1 dịch vụ giặt sấy hoặc là hơi.');
      requestAnimationFrame(() => {
        errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        errorBannerRef.current?.focus({ preventScroll: true });
      });
      return;
    }

    const nextFieldErrors = {};
    if (!isWalkIn && !soDienThoaiKhach.trim()) {
      nextFieldErrors.phone =
        'Vui lòng nhập số điện thoại khách hàng hoặc chọn Khách vãng lai.';
    }

    const finalName = hoTenKhach.trim() || (isWalkIn ? 'Khách vãng lai' : '');
    if (!finalName) {
      nextFieldErrors.name = 'Vui lòng nhập họ tên khách hàng.';
    }

    if (!thoiGianHenTra) {
      nextFieldErrors.due = 'Vui lòng chọn giờ hẹn trả đồ.';
    }

    const finalPhoneShip = (soDienThoaiNhan || soDienThoaiKhach).trim();
    const finalAddrShip = (diaChiLayGiao || diaChiKhach).trim();
    if (enableDelivery && !finalAddrShip) {
      nextFieldErrors.delivAddr = 'Vui lòng nhập địa chỉ lấy/giao đồ tận nơi.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError('Vui lòng kiểm tra các trường bắt buộc được đánh dấu bên dưới.');
      if (nextFieldErrors.phone) phoneRef.current?.focus();
      else if (nextFieldErrors.name) nameRef.current?.focus();
      else if (nextFieldErrors.due) dueRef.current?.focus();
      else if (nextFieldErrors.delivAddr) delivAddrRef.current?.focus();
      return;
    }

    for (const item of cart) {
      if (
        item.DonViTinh === 'Chiếc' &&
        (!Number.isInteger(Number(item.soLuong)) || Number(item.soLuong) < 1)
      ) {
        setError(
          `Dịch vụ "${item.TenDichVu}" tính theo Chiếc bắt buộc nhập số nguyên dương >= 1.`
        );
        return;
      }
      if (
        item.DonViTinh === 'Kg' &&
        !item.weighLater &&
        (!Number.isFinite(Number(item.soLuong)) || Number(item.soLuong) <= 0)
      ) {
        setError(
          `Vui lòng nhập số Kg > 0 cho "${item.TenDichVu}" hoặc chọn "Cân sau khi giặt xong".`
        );
        return;
      }
    }

    if (enableDelivery && !finalPhoneShip) {
      setError('Vui lòng nhập SĐT nhận/lấy đồ tận nơi.');
      return;
    }

    setSubmitting(true);
    try {
      // R02: Gửi đơn + toàn bộ lượt giao nhận trong CÙNG MỘT yêu cầu nguyên tử kèm maDonGiat ổn định (idempotent)
      const deliveryLegs = enableDelivery
        ? (deliveryMode === 'Cả 2 lượt'
            ? ['Lấy đồ tận nơi', 'Giao trả tận nơi']
            : [deliveryMode]
          ).map((loaiLuot) => ({
            loaiLuot,
            diaChiLayGiao: finalAddrShip,
            soDienThoaiNhan: finalPhoneShip,
            thoiGianHen: loaiLuot === 'Lấy đồ tận nơi' ? thoiGianHenShip : thoiGianHenTra,
            maNhanVienShipper: maNhanVienShipper || null,
            thuHoTienDon: loaiLuot === 'Giao trả tận nơi',
            ghiChu: ghiChuShip.trim() || null,
          }))
        : undefined;

      const payload = {
        maDonGiat: draftOrderCode,
        idempotent: true,
        hoTenKhach: finalName,
        soDienThoaiKhach: isWalkIn ? null : soDienThoaiKhach.trim(),
        diaChiKhach: diaChiKhach.trim() || null,
        thoiGianHenTra,
        ghiChuDon: ghiChuDon.trim() || null,
        items: cart.map((item) => ({
          maDichVu: item.MaDichVu,
          soLuong:
            item.DonViTinh === 'Kg' && item.weighLater
              ? 0
              : Number(item.soLuong) || 0,
        })),
        ...(deliveryLegs ? { yeuCauGiaoNhan: deliveryLegs } : {}),
      };

      const createdOrder = await api.post('/api/orders', payload);
      const maDonGiat = createdOrder?.MaDonGiat || draftOrderCode;

      // R02 & R13: Đơn đã commit thành công -> chốt trạng thái, reset giỏ & xoay mã dự kiến NGAY trước khi tải phiếu in
      setCreatedOrderSummary(createdOrder || { MaDonGiat: maDonGiat, TenKhachHang: finalName });
      setCreatedOrderDetail(null);
      setPrintDetailError('');
      setCart([]);
      setPhoneBaseline('');
      setSoDienThoaiKhach('');
      setHoTenKhach('');
      setDiaChiKhach('');
      setGhiChuDon('');
      setIsWalkIn(false);
      setEnableDelivery(false);
      setDiaChiLayGiao('');
      setSoDienThoaiNhan('');
      setGhiChuShip('');
      setMaNhanVienShipper('');
      setManualTimeEdited(false);
      setDraftOrderCode(generateClientOrderCode('DG'));

      // Tải chi tiết phục vụ in K80 ở nhánh độc lập — lỗi tải in không làm báo sai kết quả tạo đơn
      if (maDonGiat) {
        await fetchCreatedOrderDetail(maDonGiat);
      }
    } catch (err) {
      setError(err.message || 'Không thể tạo đơn giặt mới.');
      requestAnimationFrame(() => {
        errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        errorBannerRef.current?.focus({ preventScroll: true });
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 pb-24 lg:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            EVO Laundry • Tiếp nhận đơn
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Tiếp nhận Đơn Giặt Sấy Mới
          </h1>
        </div>
        <Link to="/pos" className="evo-btn-secondary min-h-[40px]">
          Danh sách đơn giặt
        </Link>
      </div>

      {createdOrderSummary && (
        <div
          ref={createdBannerRef}
          role="status"
          aria-live="polite"
          tabIndex={-1}
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-ink"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 aria-hidden="true" className="h-6 w-6 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-emerald-900">
                Đã tạo thành công đơn {createdOrderSummary.MaDonGiat} — Khách:{' '}
                {createdOrderSummary.TenKhachHang}
              </p>
              {printDetailError ? (
                <p className="text-xs font-semibold text-amber-ink mt-0.5">
                  Đơn đã lưu vào CSDL nhưng chưa tải được phiếu in: {printDetailError}
                </p>
              ) : (
                <p className="text-xs text-emerald-700">
                  In ngay phiếu K80 để dán lên giỏ nhựa riêng của khách.
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {createdOrderDetail?.order ? (
              <button
                type="button"
                onClick={() => setPrintOpen(true)}
                className="evo-btn-success min-h-[36px] px-3.5 py-2 text-xs"
              >
                <Printer aria-hidden="true" className="h-4 w-4" />
                In phiếu dán giỏ K80
              </button>
            ) : (
              <button
                type="button"
                disabled={loadingPrintDetail}
                onClick={async () => {
                  const loaded = await fetchCreatedOrderDetail(createdOrderSummary.MaDonGiat);
                  if (loaded?.order) setPrintOpen(true);
                }}
                className="evo-btn-primary min-h-[36px] px-3.5 py-2 text-xs"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-4 w-4 ${loadingPrintDetail ? 'animate-spin' : ''}`}
                />
                {loadingPrintDetail ? 'Đang tải phiếu…' : 'Tải lại phiếu in K80'}
              </button>
            )}
            <Link
              to={`/pos?order=${encodeURIComponent(createdOrderSummary.MaDonGiat)}`}
              className="inline-flex items-center min-h-[36px] rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              Xem đơn vừa tạo
            </Link>
          </div>
        </div>
      )}

      {error && (
        <div
          ref={errorBannerRef}
          role="alert"
          aria-live="assertive"
          tabIndex={-1}
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-danger-ink focus:outline-none"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI: Chọn Dịch Vụ & Giỏ Chi Tiết */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-border-subtle bg-white p-5 shadow-sm shadow-sky-900/5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-[15px] font-bold text-ink whitespace-nowrap">
                1. Chọn dịch vụ{latestPriceDate ? ` (Hiệu lực ${latestPriceDate})` : ''}
              </h2>
              <div className="inline-flex rounded-xl border border-border-subtle bg-canvas p-1 gap-1">
                {SERVICE_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    aria-pressed={activeTab === tab}
                    onClick={() => setActiveTab(tab)}
                    className={`min-h-[40px] rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      activeTab === tab
                        ? 'bg-primary text-white shadow-xs'
                        : 'text-slate-700 hover:text-primary'
                    }`}
                  >
                    {tab} {tab === 'Là hơi' ? '(Chiếc)' : '(Kg)'}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="py-10 text-center text-sm text-slate-600">
                Đang tải bảng giá dịch vụ…
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredServices.map((svc) => {
                  const selected = cart.some((c) => c.MaDichVu === svc.MaDichVu);
                  const isFast =
                    svc.MaDichVu.includes('NHANH') ||
                    svc.TenDichVu.includes('4H');
                  return (
                    <button
                      key={svc.MaDichVu}
                      type="button"
                      onClick={() => addService(svc)}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-primary bg-sky-50/80 ring-1 ring-primary/30'
                          : 'border-border-subtle bg-white hover:border-primary/60 hover:bg-surface-subtle'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-sm text-ink">
                          {svc.TenDichVu}
                        </span>
                        {isFast && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-ink">
                            &lt; 4H
                          </span>
                        )}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-primary font-data">
                          {formatCurrency(svc.DonGiaNiemYet)} / {svc.DonViTinh}
                        </span>
                        {Number(svc.MucGiaToiThieu) > 0 ? (
                          <span className="rounded-md bg-surface-subtle border border-border-subtle px-2 py-0.5 text-xs font-medium text-slate-600 font-data">
                            Tối thiểu {formatCurrency(svc.MucGiaToiThieu)}
                          </span>
                        ) : (
                          <span className="rounded-md bg-surface-subtle border border-border-subtle px-2 py-0.5 text-xs font-medium text-slate-600">
                            Tính theo chiếc
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Giỏ dịch vụ đã chọn */}
          <div className="rounded-2xl border border-border-subtle bg-white p-5 shadow-sm shadow-sky-900/5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShoppingBasket aria-hidden="true" className="h-5 w-5 text-primary" />
                <h2 className="text-base font-bold text-ink">
                  Chi tiết giỏ đồ ({cart.length} dịch vụ)
                </h2>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (cart.length >= 2) setClearCartConfirmOpen(true);
                    else setCart([]);
                  }}
                  className="min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold text-danger-ink hover:bg-rose-50 hover:underline cursor-pointer"
                >
                  Xóa hết
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border-subtle bg-surface-subtle py-8 text-center text-sm text-slate-600">
                Chạm vào dịch vụ phía trên để thêm vào giỏ đồ của khách.
              </div>
            ) : (
              <div className="space-y-3">
                {cart.map((item) => {
                  const isKg = item.DonViTinh === 'Kg';
                  const qty = isKg && item.weighLater ? 0 : Number(item.soLuong) || 0;
                  const lineTotal = calcLineAmount(
                    qty,
                    item.DonGiaNiemYet,
                    item.MucGiaToiThieu,
                    item.DonViTinh
                  );
                  const minApplied =
                    isKg &&
                    qty > 0 &&
                    qty * item.DonGiaNiemYet < item.MucGiaToiThieu;

                  return (
                    <div
                      key={item.MaDichVu}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm text-ink">
                            {item.TenDichVu}
                          </p>
                          <p className="text-xs text-slate-600 font-data">
                            {formatCurrency(item.DonGiaNiemYet)}/{item.DonViTinh}
                            {item.MucGiaToiThieu > 0 &&
                              ` • Giá sàn tối thiểu ${formatCurrency(item.MucGiaToiThieu)}`}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            {isKg && item.weighLater ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                                <Scale aria-hidden="true" className="h-3 w-3" />
                                Cân sau khi giặt
                              </span>
                            ) : (
                              <>
                                <p className="text-base font-extrabold text-primary font-data">
                                  {formatCurrency(lineTotal)}
                                </p>
                                {minApplied && (
                                  <p className="text-xs font-medium text-amber-ink">
                                    Áp mức giá tối thiểu
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                          <button
                            type="button"
                            aria-label={`Xóa dịch vụ ${item.TenDichVu} khỏi giỏ`}
                            onClick={() => removeCartItem(item.MaDichVu)}
                            className="evo-icon-btn text-slate-500 hover:bg-rose-100 hover:text-danger-ink"
                          >
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-200/80">
                        {isKg ? (
                          <>
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.weighLater}
                                onChange={(e) =>
                                  updateCartItem(item.MaDichVu, {
                                    weighLater: e.target.checked,
                                    soLuong: e.target.checked
                                      ? 0
                                      : item.soLuong > 0
                                      ? item.soLuong
                                      : 1,
                                  })
                                }
                                className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                              />
                              Cân sau khi giặt xong (lưu 0 Kg)
                            </label>

                            {!item.weighLater && (
                            <div className="flex items-center gap-2">
                              <label htmlFor={`cart-qty-${item.MaDichVu}`} className="text-xs text-slate-700">
                                Số Kg:
                              </label>
                              <input
                                id={`cart-qty-${item.MaDichVu}`}
                                name={`cartQty_${item.MaDichVu}`}
                                type="number"
                                min="0.1"
                                step="0.1"
                                autoComplete="off"
                                value={item.soLuong}
                                onChange={(e) =>
                                  updateCartItem(item.MaDichVu, {
                                    soLuong: e.target.value,
                                  })
                                }
                                className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-semibold text-ink focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                              />
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="flex items-center justify-between w-full">
                          <label htmlFor={`cart-piece-${item.MaDichVu}`} className="text-xs font-medium text-slate-700">
                            Số lượng chiếc (nhập ngay khi nhận):
                          </label>
                          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                            <button
                              type="button"
                              aria-label={`Giảm số lượng ${item.TenDichVu}`}
                              onClick={() =>
                                updateCartItem(item.MaDichVu, {
                                  soLuong: Math.max(1, Number(item.soLuong) - 1),
                                })
                              }
                              className="evo-icon-btn rounded-none rounded-l-lg text-slate-700 hover:bg-slate-100"
                            >
                              <Minus aria-hidden="true" className="h-3.5 w-3.5" />
                            </button>
                            <input
                              id={`cart-piece-${item.MaDichVu}`}
                              name={`cartPiece_${item.MaDichVu}`}
                              type="number"
                              min="1"
                              step="1"
                              autoComplete="off"
                              value={item.soLuong}
                              onChange={(e) =>
                                updateCartItem(item.MaDichVu, {
                                  soLuong: Math.max(1, parseInt(e.target.value || '1', 10)),
                                })
                              }
                              className="w-14 text-center text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            />
                            <button
                              type="button"
                              aria-label={`Tăng số lượng ${item.TenDichVu}`}
                              onClick={() =>
                                updateCartItem(item.MaDichVu, {
                                  soLuong: Number(item.soLuong) + 1,
                                })
                              }
                              className="evo-icon-btn rounded-none rounded-r-lg text-slate-700 hover:bg-slate-100"
                            >
                              <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

        {/* CỘT PHẢI: Thông Tin Khách Hàng, Giờ Hẹn Trả & Giao Nhận */}
        <form
          ref={formRef}
          noValidate
          onSubmit={handleSubmitOrder}
          className="lg:col-span-5 rounded-2xl border border-border-subtle bg-white p-5 shadow-sm shadow-sky-900/5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-border-soft pb-3">
            <UserCheck aria-hidden="true" className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold text-ink">
              2. Thông tin khách &amp; Hẹn trả
            </h2>
          </div>

          <label
            htmlFor="pos-new-walkin"
            className="flex items-center gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-sm font-medium text-slate-700 cursor-pointer"
          >
            <input
              id="pos-new-walkin"
              name="isWalkIn"
              type="checkbox"
              checked={isWalkIn}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsWalkIn(checked);
                if (checked) {
                  setSoDienThoaiKhach('');
                  setFieldErrors((p) => ({ ...p, phone: undefined }));
                  if (!hoTenKhach.trim()) {
                    setHoTenKhach('Khách vãng lai');
                    setFieldErrors((p) => ({ ...p, name: undefined }));
                  }
                } else if (hoTenKhach === 'Khách vãng lai') {
                  setHoTenKhach('');
                }
              }}
              className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
            />
            Khách vãng lai không cung cấp SĐT
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div ref={phoneWrapRef} className="relative">
              <label htmlFor="pos-new-phone" className="block text-[13px] font-semibold text-slate-700 mb-1">
                Số điện thoại {!isWalkIn && <span className="text-danger-ink">*</span>}
              </label>
              <input
                ref={phoneRef}
                id="pos-new-phone"
                name="soDienThoaiKhach"
                type="tel"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={Boolean(
                  phoneSuggestOpen && !isWalkIn && soDienThoaiKhach.trim().length >= 3
                )}
                aria-controls="pos-phone-listbox"
                aria-activedescendant={
                  phoneSuggestOpen && phoneActiveIndex >= 0 && phoneSuggestions[phoneActiveIndex]
                    ? `pos-phone-opt-${phoneSuggestions[phoneActiveIndex].MaKhachHang}`
                    : undefined
                }
                autoComplete="off"
                disabled={isWalkIn}
                required={!isWalkIn}
                aria-required={!isWalkIn ? 'true' : undefined}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? 'err-pos-phone' : undefined}
                value={soDienThoaiKhach}
                onFocus={() => {
                  if (!isWalkIn && soDienThoaiKhach.trim().length >= 3) {
                    setPhoneSuggestOpen(true);
                  }
                }}
                onKeyDown={(e) => {
                  if (!phoneSuggestOpen) {
                    if (e.key === 'ArrowDown' && !isWalkIn && soDienThoaiKhach.trim().length >= 3) {
                      e.preventDefault();
                      setPhoneSuggestOpen(true);
                      if (phoneSuggestions.length > 0) setPhoneActiveIndex(0);
                    }
                    return;
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setPhoneSuggestOpen(false);
                    setPhoneActiveIndex(-1);
                  } else if (e.key === 'ArrowDown') {
                    if (phoneSuggestions.length > 0) {
                      e.preventDefault();
                      setPhoneActiveIndex((idx) => (idx + 1) % phoneSuggestions.length);
                    }
                  } else if (e.key === 'ArrowUp') {
                    if (phoneSuggestions.length > 0) {
                      e.preventDefault();
                      setPhoneActiveIndex((idx) =>
                        idx <= 0 ? phoneSuggestions.length - 1 : idx - 1
                      );
                    }
                  } else if (e.key === 'Enter' && phoneActiveIndex >= 0 && phoneSuggestions[phoneActiveIndex]) {
                    e.preventDefault();
                    handleSelectCustomerSuggestion(phoneSuggestions[phoneActiveIndex]);
                  }
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setSoDienThoaiKhach(val);
                  if (!isWalkIn && val.trim().length >= 3) {
                    setPhoneSuggestOpen(true);
                  } else {
                    setPhoneSuggestOpen(false);
                  }
                  if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
                }}
                placeholder={isWalkIn ? 'Không cung cấp SĐT' : '0905 xxx xxx…'}
                className="evo-input disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-danger-ink"
              />

              <span className="sr-only" role="status" aria-live="polite">
                {phoneSuggestOpen && !isWalkIn && soDienThoaiKhach.trim().length >= 3
                  ? phoneSearching || phoneSearchDoneFor !== soDienThoaiKhach.trim()
                    ? 'Đang tra cứu khách hàng'
                    : phoneSearchError
                    ? 'Không thể tra cứu số điện thoại'
                    : phoneSuggestions.length > 0
                    ? `Tìm thấy ${phoneSuggestions.length} khách hàng phù hợp`
                    : 'Không tìm thấy khách hàng trùng số điện thoại'
                  : ''}
              </span>

              {phoneSuggestOpen && !isWalkIn && soDienThoaiKhach.trim().length >= 3 && (
                <div
                  id="pos-phone-listbox"
                  role="listbox"
                  aria-label="Gợi ý khách hàng theo số điện thoại"
                  className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-border-subtle bg-white shadow-lg shadow-sky-900/10 p-1"
                >
                  {phoneSearching || phoneSearchDoneFor !== soDienThoaiKhach.trim() ? (
                    <p className="px-3 py-2 text-xs text-slate-500">Đang tìm khách…</p>
                  ) : phoneSearchError ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span className="font-medium text-danger-ink">
                        Không thể tra cứu SĐT lúc này.
                      </span>
                      <button
                        type="button"
                        onClick={() => setPhoneRetryTick((t) => t + 1)}
                        className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-danger-ink hover:bg-rose-100 cursor-pointer"
                      >
                        Thử lại
                      </button>
                    </div>
                  ) : phoneSuggestions.length === 0 ? (
                    <p className="px-3 py-2 text-xs font-medium text-sky-700">
                      {soDienThoaiKhach.trim().replace(/\D/g, '').length >= 9
                        ? 'Chưa có SĐT trùng — Khách mới'
                        : 'Chưa thấy SĐT trùng — tiếp tục nhập đủ số điện thoại'}
                    </p>
                  ) : (
                    phoneSuggestions.map((cust, idx) => (
                      <button
                        key={cust.MaKhachHang}
                        id={`pos-phone-opt-${cust.MaKhachHang}`}
                        role="option"
                        aria-selected={idx === phoneActiveIndex}
                        type="button"
                        onMouseEnter={() => setPhoneActiveIndex(idx)}
                        onClick={() => handleSelectCustomerSuggestion(cust)}
                        className={`w-full text-left rounded-lg px-2.5 py-2 transition-colors cursor-pointer ${
                          idx === phoneActiveIndex ? 'bg-sky-50 ring-1 ring-primary/30' : 'hover:bg-sky-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-primary font-data">
                            {cust.SoDienThoai || '—'}
                          </span>
                          <span className="font-semibold text-ink truncate">
                            {cust.HoTen}
                          </span>
                        </div>
                        {cust.DiaChi && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {cust.DiaChi}
                          </p>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}

              {!isWalkIn &&
                !phoneSearching &&
                phoneSearchDoneFor === soDienThoaiKhach.trim() &&
                soDienThoaiKhach.replace(/\D/g, '').length >= 9 && (() => {
                  const exact = phoneSuggestions.find(
                    (c) =>
                      String(c.SoDienThoai || '').replace(/\D/g, '') ===
                      soDienThoaiKhach.replace(/\D/g, '')
                  );
                  if (exact) {
                    return (
                      <button
                        type="button"
                        onClick={() => handleSelectCustomerSuggestion(exact)}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-ink hover:underline cursor-pointer"
                      >
                        Khách quen: {exact.HoTen}
                      </button>
                    );
                  }
                  return (
                    <p className="mt-1 text-xs font-medium text-primary">
                      Khách mới (chưa có SĐT này)
                    </p>
                  );
                })()}

              {fieldErrors.phone && (
                <p id="err-pos-phone" className="mt-1 text-xs font-medium text-danger-ink">
                  {fieldErrors.phone}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="pos-new-name" className="block text-[13px] font-semibold text-slate-700 mb-1">
                Họ tên khách <span className="text-danger-ink">*</span>
              </label>
              <input
                ref={nameRef}
                id="pos-new-name"
                name="hoTenKhach"
                type="text"
                autoComplete="off"
                required
                aria-required="true"
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? 'err-pos-name' : undefined}
                value={hoTenKhach}
                onChange={(e) => {
                  setHoTenKhach(e.target.value);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                }}
                placeholder="VD: Phạm Minh Tuấn…"
                className="evo-input aria-[invalid=true]:border-danger-ink"
              />
              {fieldErrors.name && (
                <p id="err-pos-name" className="mt-1 text-xs font-medium text-danger-ink">
                  {fieldErrors.name}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="pos-new-addr" className="block text-[13px] font-semibold text-slate-700 mb-1">
              Địa chỉ khách (tùy chọn)
            </label>
            <input
              id="pos-new-addr"
              name="diaChiKhach"
              type="text"
              autoComplete="off"
              value={diaChiKhach}
              onChange={(e) => setDiaChiKhach(e.target.value)}
              placeholder="Số nhà, kiệt, đường tại TP. Huế…"
              className="evo-input"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="pos-new-due" className="text-[13px] font-semibold text-slate-700">
                Giờ hẹn trả đồ <span className="text-danger-ink">*</span>
              </label>
              <div className="flex items-center gap-1">
                {[4, 24, 48].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setPresetHours(h)}
                    className="min-h-[36px] rounded-md bg-canvas px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-sky-100 hover:text-primary cursor-pointer"
                  >
                    +{h}h
                  </button>
                ))}
              </div>
            </div>
            <VnDateTimeInput
              inputRef={dueRef}
              id="pos-new-due"
              name="thoiGianHenTra"
              required
              invalid={Boolean(fieldErrors.due)}
              describedBy={fieldErrors.due ? 'err-pos-due' : undefined}
              value={thoiGianHenTra}
              onChange={(nextIso) => {
                setManualTimeEdited(true);
                setThoiGianHenTra(nextIso);
                if (fieldErrors.due) setFieldErrors((p) => ({ ...p, due: undefined }));
              }}
            />
            <p className="mt-1 text-xs text-slate-600 font-data">
              Định dạng VN (24h):{' '}
              <span className="font-semibold text-ink">
                {formatVnDateTimeHint(thoiGianHenTra)}
              </span>{' '}
              (ngày/tháng/năm)
            </p>
            {fieldErrors.due && (
              <p id="err-pos-due" className="mt-1 text-xs font-medium text-danger-ink">
                {fieldErrors.due}
              </p>
            )}
            {hasFastService && (
              <p className="mt-1 text-xs font-medium text-amber-ink">
                Đã phát hiện gói NHANH &lt; 4H — tự động gợi ý hẹn trả sau 4 tiếng.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="pos-new-note" className="block text-[13px] font-semibold text-slate-700 mb-1">
              Ghi chú tình trạng đồ / dặn dò riêng
            </label>
            <textarea
              id="pos-new-note"
              name="ghiChuDon"
              rows={2}
              value={ghiChuDon}
              onChange={(e) => setGhiChuDon(e.target.value)}
              placeholder="VD: Áo trắng giặt riêng, áo len không sấy nhiệt cao…"
              className="evo-input"
            />
          </div>

          {/* Tùy chọn Giao nhận tận nơi */}
          <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3.5 space-y-3">
            <label htmlFor="pos-new-enable-deliv" className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Truck aria-hidden="true" className="h-4 w-4 text-primary" />
                Yêu cầu lấy/giao tận nơi (+20.000đ/lượt)
              </span>
              <input
                id="pos-new-enable-deliv"
                name="enableDelivery"
                type="checkbox"
                checked={enableDelivery}
                onChange={(e) => setEnableDelivery(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
              />
            </label>

            {enableDelivery && (
              <div className="space-y-3 pt-2 border-t border-border-subtle">
                <div className="grid grid-cols-3 gap-1.5">
                  {['Lấy đồ tận nơi', 'Giao trả tận nơi', 'Cả 2 lượt'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={deliveryMode === mode}
                      onClick={() => setDeliveryMode(mode)}
                      className={`min-h-[32px] rounded-lg px-2 py-1.5 text-xs font-semibold border cursor-pointer ${
                        deliveryMode === mode
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white text-slate-700 border-border-subtle hover:bg-sky-50'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <div>
                  <label htmlFor="pos-new-deliv-addr" className="block text-[13px] font-semibold text-slate-700 mb-1">
                    Địa chỉ lấy / giao <span className="text-danger-ink">*</span>
                  </label>
                  <input
                    ref={delivAddrRef}
                    id="pos-new-deliv-addr"
                    name="diaChiLayGiao"
                    type="text"
                    autoComplete="off"
                    required={enableDelivery}
                    aria-required={enableDelivery ? 'true' : undefined}
                    aria-invalid={Boolean(fieldErrors.delivAddr)}
                    aria-describedby={fieldErrors.delivAddr ? 'err-pos-deliv-addr' : undefined}
                    value={diaChiLayGiao}
                    onChange={(e) => {
                      setDiaChiLayGiao(e.target.value);
                      if (fieldErrors.delivAddr) {
                        setFieldErrors((p) => ({ ...p, delivAddr: undefined }));
                      }
                    }}
                    placeholder={diaChiKhach || 'Nhập địa chỉ nhận/giao đồ tại TP. Huế…'}
                    className="evo-input bg-white py-1.5 aria-[invalid=true]:border-danger-ink"
                  />
                  {fieldErrors.delivAddr && (
                    <p id="err-pos-deliv-addr" className="mt-1 text-xs font-medium text-danger-ink">
                      {fieldErrors.delivAddr}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="pos-new-deliv-phone" className="block text-[13px] font-semibold text-slate-700 mb-1">
                      SĐT liên hệ ship
                    </label>
                    <input
                      id="pos-new-deliv-phone"
                      name="soDienThoaiNhan"
                      type="tel"
                      autoComplete="off"
                      value={soDienThoaiNhan}
                      onChange={(e) => setSoDienThoaiNhan(e.target.value)}
                      placeholder={soDienThoaiKhach || 'SĐT nhận đồ…'}
                      className="evo-input bg-white py-1.5"
                    />
                  </div>
                  <div>
                    <label htmlFor="pos-new-deliv-shipper" className="block text-[13px] font-semibold text-slate-700 mb-1">
                      Phân công Shipper
                    </label>
                    <select
                      id="pos-new-deliv-shipper"
                      name="maNhanVienShipper"
                      value={maNhanVienShipper}
                      onChange={(e) => setMaNhanVienShipper(e.target.value)}
                      className="evo-input bg-white py-1.5"
                    >
                      <option value="">-- Chưa phân công --</option>
                      {shippers.map((s) => (
                        <option key={s.MaNhanVien} value={s.MaNhanVien}>
                          {s.HoTen}
                        </option>
                      ))}
                    </select>
                    {shipperLoadError && (
                      <p className="mt-1 text-xs font-medium text-amber-ink">
                        {shipperLoadError}
                      </p>
                    )}
                  </div>
                </div>

                {deliveryMode !== 'Giao trả tận nơi' && (
                  <div>
                    <label htmlFor="pos-new-deliv-time" className="block text-xs font-semibold text-slate-700 mb-1">
                      Giờ hẹn qua lấy đồ
                    </label>
                    <VnDateTimeInput
                      id="pos-new-deliv-time"
                      name="thoiGianHenShip"
                      value={thoiGianHenShip}
                      onChange={setThoiGianHenShip}
                    />
                    <p className="mt-1 text-xs text-slate-600 font-data">
                      Định dạng VN (24h):{' '}
                      <span className="font-semibold text-ink">
                        {formatVnDateTimeHint(thoiGianHenShip)}
                      </span>{' '}
                      (ngày/tháng/năm)
                    </p>
                  </div>
                )}

                <div>
                  <label htmlFor="pos-new-deliv-note" className="block text-xs font-semibold text-slate-700 mb-1">
                    Ghi chú cho Shipper
                  </label>
                  <input
                    id="pos-new-deliv-note"
                    name="ghiChuShip"
                    type="text"
                    autoComplete="off"
                    value={ghiChuShip}
                    onChange={(e) => setGhiChuShip(e.target.value)}
                    placeholder="Gọi trước 10 phút, gửi bảo vệ…"
                    className="evo-input bg-white py-1.5"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Tổng kết tạm tính */}
          <div ref={submitSummaryRef} className="space-y-4">
            <div className="rounded-xl bg-ink p-4 text-white space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Tiền dịch vụ tạm tính</span>
                <span className="font-data">{formatCurrency(serviceTotal)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-300">
                <span>Phí giao nhận tận nơi</span>
                <span className="font-data">{formatCurrency(deliveryFee)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-700 pt-2 text-base font-bold">
                <span>Tổng tạm tính</span>
                <span
                  className={`font-data ${
                    hasWeighLater && estimatedTotal === 0
                      ? 'text-amber-300'
                      : hasWeighLater
                      ? 'text-amber-300'
                      : 'text-cyan-300'
                  }`}
                >
                  {hasWeighLater && estimatedTotal === 0
                    ? 'Chờ cân Kg'
                    : hasWeighLater && estimatedTotal > 0
                    ? `${formatCurrency(estimatedTotal)} + chờ cân`
                    : formatCurrency(estimatedTotal)}
                </span>
              </div>
              {hasWeighLater && (
                <p className="text-xs text-amber-300">
                  * Có dịch vụ chờ cân sau giặt — tổng tiền chính thức sẽ tính sau khi nhập số Kg.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="evo-btn-gradient w-full py-3"
            >
              {submitting ? 'Đang tạo đơn…' : 'Xác nhận Lập Đơn Giặt'}
            </button>
          </div>
        </form>
      </div>

      {/* Thanh dính đáy trên mobile/tablet khi tổng tiền bị cuộn khuất */}
      {cart.length > 0 && !isSubmitVisible && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-border-subtle bg-white/95 backdrop-blur-md px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg">
          <div className="mx-auto max-w-xl flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-600">
                Tổng tạm tính ({cart.length} dịch vụ)
              </p>
              <p
                className={`text-base font-extrabold font-data ${
                  hasWeighLater && estimatedTotal === 0
                    ? 'text-amber-ink'
                    : hasWeighLater
                    ? 'text-amber-ink'
                    : 'text-primary'
                }`}
              >
                {hasWeighLater && estimatedTotal === 0
                  ? 'Chờ cân Kg'
                  : hasWeighLater && estimatedTotal > 0
                  ? `${formatCurrency(estimatedTotal)} + chờ cân`
                  : formatCurrency(estimatedTotal)}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => formRef.current?.requestSubmit()}
              className="evo-btn-primary px-4 py-2.5 text-sm shrink-0"
            >
              {submitting ? 'Đang tạo…' : 'Xác nhận Lập Đơn'}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={clearCartConfirmOpen}
        onClose={() => setClearCartConfirmOpen(false)}
        onConfirm={() => {
          setCart([]);
          setDraftOrderCode(generateClientOrderCode('DG'));
          setClearCartConfirmOpen(false);
        }}
        title="Xóa toàn bộ dịch vụ trong giỏ?"
        description={`Bạn đang chọn ${cart.length} dịch vụ. Thao tác này sẽ làm trống giỏ đồ hiện tại.`}
        confirmLabel="Xóa hết giỏ đồ"
        variant="danger"
      />

      <ConfirmDialog
        open={navigationBlocker.state === 'blocked'}
        onClose={() => navigationBlocker.reset?.()}
        onConfirm={() => navigationBlocker.proceed?.()}
        title="Rời khỏi trang Lập đơn mới?"
        description="Bạn đang có bản nháp đơn hàng (dịch vụ, thông tin khách hoặc giao nhận) chưa lưu. Nếu rời trang, dữ liệu đang nhập sẽ bị mất."
        confirmLabel="Vẫn rời trang"
        variant="amber"
      />

      <ReceiptPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        order={createdOrderDetail?.order}
        items={createdOrderDetail?.items || []}
        deliveries={createdOrderDetail?.deliveries || []}
      />
    </div>
  );
}
