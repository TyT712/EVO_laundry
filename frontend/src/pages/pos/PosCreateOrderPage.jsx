import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  Scale,
  ShoppingBasket,
  Trash2,
  Truck,
  UserCheck,
} from 'lucide-react';
import { api } from '../../api/client';
import ConfirmDialog from '../../components/ConfirmDialog';
import ReceiptPrintModal from '../../components/ReceiptPrintModal';
import {
  calcLineAmount,
  formatCurrency,
  toLocalDateTimeInputValue,
} from '../../utils/format';

const SERVICE_TABS = ['Áo quần', 'Chăn ga', 'Là hơi'];

export default function PosCreateOrderPage() {
  const formRef = useRef(null);
  const submitSummaryRef = useRef(null);
  const phoneRef = useRef(null);
  const nameRef = useRef(null);
  const dueRef = useRef(null);
  const delivAddrRef = useRef(null);

  const [services, setServices] = useState([]);
  const [shippers, setShippers] = useState([]);
  const [activeTab, setActiveTab] = useState('Áo quần');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [isSubmitVisible, setIsSubmitVisible] = useState(true);

  // Giỏ dịch vụ: [{ MaDichVu, TenDichVu, NhomDichVu, DonViTinh, DonGiaNiemYet, MucGiaToiThieu, soLuong, weighLater }]
  const [cart, setCart] = useState([]);

  // Thông tin khách hàng & hẹn trả
  const [isWalkIn, setIsWalkIn] = useState(false);
  const [soDienThoaiKhach, setSoDienThoaiKhach] = useState('');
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

  // Kết quả tạo đơn để mở modal in phiếu K80
  const [createdOrderDetail, setCreatedOrderDetail] = useState(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [clearCartConfirmOpen, setClearCartConfirmOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get('/api/services'),
      api.get('/api/deliveries/shippers').catch(() => []),
    ])
      .then(([svcList, shipperList]) => {
        if (!mounted) return;
        const activeSvcs = (Array.isArray(svcList) ? svcList : []).filter(
          (s) => s.TrangThaiApDung === 'Đang áp dụng'
        );
        setServices(activeSvcs);
        setShippers(Array.isArray(shipperList) ? shipperList : []);
      })
      .catch((err) => {
        if (mounted) setError(err.message);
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

  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    if (cart.length === 0) {
      setError('Vui lòng chọn ít nhất 1 dịch vụ giặt sấy hoặc là hơi.');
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
      if (item.DonViTinh === 'Chiếc' && (!item.soLuong || Number(item.soLuong) < 1)) {
        setError(`Dịch vụ "${item.TenDichVu}" tính theo Chiếc bắt buộc nhập số lượng >= 1.`);
        return;
      }
      if (item.DonViTinh === 'Kg' && !item.weighLater && Number(item.soLuong) <= 0) {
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
      const payload = {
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
      };

      const createdOrder = await api.post('/api/orders', payload);
      const maDonGiat = createdOrder?.MaDonGiat;

      if (enableDelivery && maDonGiat) {
        const legs =
          deliveryMode === 'Cả 2 lượt'
            ? ['Lấy đồ tận nơi', 'Giao trả tận nơi']
            : [deliveryMode];

        for (const loaiLuot of legs) {
          await api.post('/api/deliveries', {
            maDonGiat,
            loaiLuot,
            diaChiLayGiao: finalAddrShip,
            soDienThoaiNhan: finalPhoneShip,
            thoiGianHen: loaiLuot === 'Lấy đồ tận nơi' ? thoiGianHenShip : thoiGianHenTra,
            maNhanVienShipper: maNhanVienShipper || null,
            thuHoTienDon: loaiLuot === 'Giao trả tận nơi',
            ghiChu: ghiChuShip.trim() || null,
          });
        }
      }

      if (maDonGiat) {
        const fullDetail = await api.get(`/api/orders/${encodeURIComponent(maDonGiat)}`);
        setCreatedOrderDetail(fullDetail);
      }

      // Reset giỏ cho đơn tiếp theo
      setCart([]);
      setSoDienThoaiKhach('');
      setHoTenKhach('');
      setDiaChiKhach('');
      setGhiChuDon('');
      setIsWalkIn(false);
      setEnableDelivery(false);
      setManualTimeEdited(false);
    } catch (err) {
      setError(err.message || 'Không thể tạo đơn giặt mới.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 pb-24 lg:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#0369A1]">
            EVO Laundry • Tiếp nhận đơn
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
            Tiếp nhận Đơn Giặt Sấy Mới
          </h1>
          <p className="text-sm text-slate-600">
            Mỗi khách giặt riêng 1 giỏ. Dịch vụ tính theo Kg có thể để trống để cân sau khi giặt xong.
          </p>
        </div>
        <Link
          to="/pos"
          className="evo-btn-secondary"
        >
          Danh sách đơn giặt
        </Link>
      </div>

      {createdOrderDetail?.order && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-emerald-900">
                Đã tạo thành công đơn {createdOrderDetail.order.MaDonGiat} — Khách:{' '}
                {createdOrderDetail.order.TenKhachHang}
              </p>
              <p className="text-xs text-emerald-700">
                In ngay phiếu K80 để dán lên giỏ nhựa riêng của khách.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              In phiếu dán giỏ K80
            </button>
            <button
              type="button"
              onClick={() =>
                navigate(`/pos?order=${encodeURIComponent(createdOrderDetail.order.MaDonGiat)}`)
              }
              className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
            >
              Xem đơn vừa tạo
            </button>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-[#BE123C]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI: Chọn Dịch Vụ & Giỏ Chi Tiết */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-[#D8E4F0] bg-white p-5 shadow-sm shadow-sky-900/5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-bold text-[#0F172A]">
                1. Chọn dịch vụ (Bảng giá 10/07/2025)
              </h2>
              <div className="inline-flex rounded-xl border border-[#D8E4F0] bg-[#EEF4FA] p-0.5">
                {SERVICE_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    aria-pressed={activeTab === tab}
                    onClick={() => setActiveTab(tab)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === tab
                        ? 'bg-[#0369A1] text-white shadow-xs'
                        : 'text-slate-700 hover:text-[#0369A1]'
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
                          ? 'border-[#0369A1] bg-sky-50/80 ring-1 ring-[#0369A1]/30'
                          : 'border-[#D8E4F0] bg-white hover:border-[#0369A1]/60 hover:bg-[#F5F9FD]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-sm text-[#0F172A]">
                          {svc.TenDichVu}
                        </span>
                        {isFast && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-[#B45309]">
                            &lt; 4H
                          </span>
                        )}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#0369A1] font-data">
                          {formatCurrency(svc.DonGiaNiemYet)} / {svc.DonViTinh}
                        </span>
                        {Number(svc.MucGiaToiThieu) > 0 ? (
                          <span className="rounded-md bg-[#F5F9FD] border border-[#D8E4F0] px-2 py-0.5 text-xs font-medium text-slate-600 font-data">
                            Tối thiểu {formatCurrency(svc.MucGiaToiThieu)}
                          </span>
                        ) : (
                          <span className="rounded-md bg-[#F5F9FD] border border-[#D8E4F0] px-2 py-0.5 text-xs font-medium text-slate-600">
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
          <div className="rounded-2xl border border-[#D8E4F0] bg-white p-5 shadow-sm shadow-sky-900/5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShoppingBasket aria-hidden="true" className="h-5 w-5 text-[#0369A1]" />
                <h2 className="text-base font-bold text-[#0F172A]">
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
                  className="text-xs font-semibold text-[#BE123C] hover:underline cursor-pointer"
                >
                  Xóa hết
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D8E4F0] bg-surface-subtle py-8 text-center text-sm text-slate-600">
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
                          <p className="font-semibold text-sm text-slate-900">
                            {item.TenDichVu}
                          </p>
                          <p className="text-xs text-slate-600">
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
                                <p className="text-sm font-bold text-[#0369A1] font-data">
                                  {formatCurrency(lineTotal)}
                                </p>
                                {minApplied && (
                                  <p className="text-xs font-medium text-[#B45309]">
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
                            className="rounded-lg p-2.5 text-slate-500 hover:bg-rose-100 hover:text-[#BE123C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BE123C]/40 cursor-pointer"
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
                                className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-semibold text-[#0F172A] focus:border-[#0369A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]/30"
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
                              className="p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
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
                              className="w-14 text-center text-sm font-bold text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]/40"
                            />
                            <button
                              type="button"
                              aria-label={`Tăng số lượng ${item.TenDichVu}`}
                              onClick={() =>
                                updateCartItem(item.MaDichVu, {
                                  soLuong: Number(item.soLuong) + 1,
                                })
                              }
                              className="p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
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
          className="lg:col-span-5 rounded-2xl border border-[#D8E4F0] bg-white p-5 shadow-sm shadow-sky-900/5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[#E6EFF8] pb-3">
            <UserCheck aria-hidden="true" className="h-5 w-5 text-[#0369A1]" />
            <h2 className="text-base font-bold text-[#0F172A]">
              2. Thông tin khách &amp; Hẹn trả
            </h2>
          </div>

          <label
            htmlFor="pos-new-walkin"
            className="flex items-center gap-2.5 rounded-xl border border-[#D8E4F0] bg-[#F5F9FD] px-3.5 py-2.5 text-sm font-medium text-slate-700 cursor-pointer"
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
              className="h-4 w-4 rounded border-slate-300 text-[#0369A1] focus:ring-[#0369A1]"
            />
            Khách vãng lai không cung cấp SĐT
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pos-new-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                Số điện thoại {!isWalkIn && <span className="text-[#BE123C]">*</span>}
              </label>
              <input
                ref={phoneRef}
                id="pos-new-phone"
                name="soDienThoaiKhach"
                type="tel"
                autoComplete="off"
                disabled={isWalkIn}
                required={!isWalkIn}
                aria-required={!isWalkIn ? 'true' : undefined}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? 'err-pos-phone' : undefined}
                value={soDienThoaiKhach}
                onChange={(e) => {
                  setSoDienThoaiKhach(e.target.value);
                  if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
                }}
                placeholder={isWalkIn ? 'Không cung cấp SĐT' : '0905 xxx xxx…'}
                className="evo-input disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-[#BE123C]"
              />
              {fieldErrors.phone && (
                <p id="err-pos-phone" className="mt-1 text-xs font-medium text-[#BE123C]">
                  {fieldErrors.phone}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="pos-new-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Họ tên khách <span className="text-[#BE123C]">*</span>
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
                className="evo-input aria-[invalid=true]:border-[#BE123C]"
              />
              {fieldErrors.name && (
                <p id="err-pos-name" className="mt-1 text-xs font-medium text-[#BE123C]">
                  {fieldErrors.name}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="pos-new-addr" className="block text-xs font-semibold text-slate-700 mb-1">
              Địa chỉ khách (không bắt buộc nếu nhận tại quầy)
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
              <label htmlFor="pos-new-due" className="text-xs font-semibold text-slate-700">
                Giờ hẹn trả đồ <span className="text-[#BE123C]">*</span>
              </label>
              <div className="flex items-center gap-1">
                {[4, 24, 48].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setPresetHours(h)}
                    className="min-h-[28px] rounded-md bg-[#EEF4FA] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-sky-100 hover:text-[#0369A1] cursor-pointer"
                  >
                    +{h}h
                  </button>
                ))}
              </div>
            </div>
            <input
              ref={dueRef}
              id="pos-new-due"
              name="thoiGianHenTra"
              type="datetime-local"
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.due)}
              aria-describedby={fieldErrors.due ? 'err-pos-due' : undefined}
              value={thoiGianHenTra}
              onChange={(e) => {
                setManualTimeEdited(true);
                setThoiGianHenTra(e.target.value);
                if (fieldErrors.due) setFieldErrors((p) => ({ ...p, due: undefined }));
              }}
              className="evo-input aria-[invalid=true]:border-[#BE123C]"
            />
            {fieldErrors.due && (
              <p id="err-pos-due" className="mt-1 text-xs font-medium text-[#BE123C]">
                {fieldErrors.due}
              </p>
            )}
            {hasFastService && (
              <p className="mt-1 text-xs font-medium text-[#B45309]">
                Đã phát hiện gói NHANH &lt; 4H — tự động gợi ý hẹn trả sau 4 tiếng.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="pos-new-note" className="block text-xs font-semibold text-slate-700 mb-1">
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
          <div className="rounded-xl border border-[#D8E4F0] bg-[#F5F9FD] p-3.5 space-y-3">
            <label htmlFor="pos-new-enable-deliv" className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Truck aria-hidden="true" className="h-4 w-4 text-[#0369A1]" />
                Yêu cầu lấy/giao tận nơi (+20.000đ/lượt)
              </span>
              <input
                id="pos-new-enable-deliv"
                name="enableDelivery"
                type="checkbox"
                checked={enableDelivery}
                onChange={(e) => setEnableDelivery(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0369A1] focus:ring-[#0369A1]"
              />
            </label>

            {enableDelivery && (
              <div className="space-y-3 pt-2 border-t border-[#D8E4F0]">
                <div className="grid grid-cols-3 gap-1.5">
                  {['Lấy đồ tận nơi', 'Giao trả tận nơi', 'Cả 2 lượt'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={deliveryMode === mode}
                      onClick={() => setDeliveryMode(mode)}
                      className={`rounded-lg px-2 py-1.5 text-xs font-semibold border cursor-pointer ${
                        deliveryMode === mode
                          ? 'bg-[#0369A1] text-white border-[#0369A1]'
                          : 'bg-white text-slate-700 border-[#D8E4F0] hover:bg-sky-50'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <div>
                  <label htmlFor="pos-new-deliv-addr" className="block text-xs font-semibold text-slate-700 mb-1">
                    Địa chỉ lấy / giao <span className="text-[#BE123C]">*</span>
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
                    className="evo-input bg-white py-1.5 aria-[invalid=true]:border-[#BE123C]"
                  />
                  {fieldErrors.delivAddr && (
                    <p id="err-pos-deliv-addr" className="mt-1 text-xs font-medium text-[#BE123C]">
                      {fieldErrors.delivAddr}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="pos-new-deliv-phone" className="block text-xs font-semibold text-slate-700 mb-1">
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
                    <label htmlFor="pos-new-deliv-shipper" className="block text-xs font-semibold text-slate-700 mb-1">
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
                  </div>
                </div>

                {deliveryMode !== 'Giao trả tận nơi' && (
                  <div>
                    <label htmlFor="pos-new-deliv-time" className="block text-xs font-semibold text-slate-700 mb-1">
                      Giờ hẹn qua lấy đồ
                    </label>
                    <input
                      id="pos-new-deliv-time"
                      name="thoiGianHenShip"
                      type="datetime-local"
                      value={thoiGianHenShip}
                      onChange={(e) => setThoiGianHenShip(e.target.value)}
                      className="evo-input bg-white py-1.5"
                    />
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
            <div className="rounded-xl bg-[#0F172A] p-4 text-white space-y-1.5">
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
                <span className="text-[#22D3EE] font-data">{formatCurrency(estimatedTotal)}</span>
              </div>
              {cart.some((i) => i.DonViTinh === 'Kg' && i.weighLater) && (
                <p className="text-xs text-amber-300">
                  * Có dịch vụ chờ cân sau giặt — tổng tiền chính thức sẽ tính sau khi nhập số Kg.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-[#0369A1] to-[#0E7490] py-3 text-sm font-bold text-white shadow-sm shadow-sky-900/20 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]/50 disabled:opacity-60 transition-[filter] cursor-pointer"
            >
              {submitting ? 'Đang tạo đơn…' : 'Xác nhận Lập Đơn Giặt'}
            </button>
          </div>
        </form>
      </div>

      {/* Thanh dính đáy trên mobile/tablet khi tổng tiền bị cuộn khuất */}
      {cart.length > 0 && !isSubmitVisible && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-[#D8E4F0] bg-white/95 backdrop-blur-md px-4 py-3 shadow-lg">
          <div className="mx-auto max-w-xl flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-600">
                Tổng tạm tính ({cart.length} dịch vụ)
              </p>
              <p className="text-base font-extrabold text-[#0369A1] font-data">
                {formatCurrency(estimatedTotal)}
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
          setClearCartConfirmOpen(false);
        }}
        title="Xóa toàn bộ dịch vụ trong giỏ?"
        description={`Bạn đang chọn ${cart.length} dịch vụ. Thao tác này sẽ làm trống giỏ đồ hiện tại.`}
        confirmLabel="Xóa hết giỏ đồ"
        variant="danger"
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
