import { targetPath } from '../../config/appTarget';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Plus, Printer, Trash2, Truck } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../../api/client';
import { PageLoader } from '../../components/PageState';
import ReceiptPrintModal from '../../components/ReceiptPrintModal';
import StatusBanner from '../../components/StatusBanner';
import VnDateTimeInput from '../../components/VnDateTimeInput';
import {
  calcLineAmount,
  formatCurrency,
  generateClientOrderCode,
  toLocalDateTimeInputValue,
} from '../../utils/format';

export default function PosCreateOrderPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [services, setServices] = useState(() => {
    const cached = peekGetCacheData('/services');
    return Array.isArray(cached) ? cached : [];
  });
  const [shippers, setShippers] = useState(() => {
    const cached = peekGetCacheData('/deliveries/shippers');
    return Array.isArray(cached) ? cached : [];
  });
  const [matchedCustomer, setMatchedCustomer] = useState(null);
  const [loading, setLoading] = useState(() => !Array.isArray(peekGetCacheData('/services')));
  const [activeGroup, setActiveGroup] = useState('Áo quần');

  const [hoTenKhach, setHoTenKhach] = useState('');
  const [soDienThoaiKhach, setSoDienThoaiKhach] = useState(() => searchParams.get('phone') || '');
  const [diaChiKhach, setDiaChiKhach] = useState('');
  const autofilledRef = useRef({ phone: '', hoTen: '', diaChi: '' });
  const [thoiGianHenTra, setThoiGianHenTra] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000))
  );
  const [ghiChuDon, setGhiChuDon] = useState('');
  const [cart, setCart] = useState([]);

  const [enablePickup, setEnablePickup] = useState(false);
  const [enableDelivery, setEnableDelivery] = useState(false);
  const [deliveryShipper, setDeliveryShipper] = useState('');
  const [thuHoCod, setThuHoCod] = useState(false);

  const [idempKey, setIdempKey] = useState(() => generateClientOrderCode('IDM'));
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState({ type: 'info', message: '' });
  const [createdOrder, setCreatedOrder] = useState(null);
  const [printOpen, setPrintOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/services'), api.get('/deliveries/shippers')])
      .then(([svcs, shps]) => {
        if (!active) return;
        setServices(svcs || []);
        setShippers(shps || []);
      })
      .catch((err) => {
        if (active) setBanner({ type: 'error', message: getErrorMessage(err) });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const queryPhone = searchParams.get('phone');
    if (queryPhone) {
      setSoDienThoaiKhach(queryPhone);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const clearAutofilledFields = () => {
    const prevAuto = autofilledRef.current;
    if (!prevAuto.phone) return;
    setHoTenKhach((prev) => (prev === prevAuto.hoTen ? '' : prev));
    setDiaChiKhach((prev) => (prev === prevAuto.diaChi ? '' : prev));
    autofilledRef.current = { phone: '', hoTen: '', diaChi: '' };
  };

  useEffect(() => {
    const phone = soDienThoaiKhach.trim();
    if (autofilledRef.current.phone && autofilledRef.current.phone !== phone) {
      clearAutofilledFields();
    }
    if (phone.length < 8) {
      setMatchedCustomer(null);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await api.get('/customers', {
          params: { paged: 1, limit: 10, search: phone },
          signal: controller.signal,
        });
        const items = Array.isArray(res) ? res : res?.items || [];
        const found = items.find((c) => String(c.SoDienThoai || '').trim() === phone) || null;
        setMatchedCustomer(found);
        const prevAuto = autofilledRef.current;
        if (found) {
          if (prevAuto.phone !== phone) {
            const nextName = found.HoTen || '';
            const nextAddr = found.DiaChi || '';
            setHoTenKhach((prev) => (!prev || prev === prevAuto.hoTen ? nextName : prev));
            setDiaChiKhach((prev) => (!prev || prev === prevAuto.diaChi ? nextAddr : prev));
            autofilledRef.current = { phone, hoTen: nextName, diaChi: nextAddr };
          }
        } else {
          clearAutofilledFields();
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setMatchedCustomer(null);
          clearAutofilledFields();
        }
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [soDienThoaiKhach]);

  const groups = useMemo(() => {
    const set = new Set(services.map((s) => s.NhomDichVu));
    return Array.from(set);
  }, [services]);

  const filteredServices = useMemo(
    () => services.filter((s) => s.NhomDichVu === activeGroup),
    [services, activeGroup]
  );

  const handlePhoneChange = (val) => {
    if (autofilledRef.current.phone && autofilledRef.current.phone !== val.trim()) {
      clearAutofilledFields();
      setMatchedCustomer(null);
    }
    setSoDienThoaiKhach(val);
  };

  const addService = (svc) => {
    setCart((prev) => {
      if (prev.some((x) => x.MaDichVu === svc.MaDichVu)) return prev;
      return [
        ...prev,
        {
          ...svc,
          SoLuong: svc.DonViTinh === 'Chiếc' ? 1 : 0,
        },
      ];
    });
  };

  const updateQty = (maDichVu, val) => {
    const num = val === '' ? 0 : Number(val);
    setCart((prev) =>
      prev.map((item) =>
        item.MaDichVu === maDichVu ? { ...item, SoLuong: Number.isFinite(num) && num >= 0 ? num : 0 } : item
      )
    );
  };

  const removeService = (maDichVu) => {
    setCart((prev) => prev.filter((item) => item.MaDichVu !== maDichVu));
  };

  const serviceTotal = useMemo(
    () =>
      cart.reduce(
        (sum, it) => sum + calcLineAmount(it.SoLuong, it.DonGiaNiemYet, it.MucGiaToiThieu, it.DonViTinh),
        0
      ),
    [cart]
  );

  const deliveryFee = (enablePickup ? 20000 : 0) + (enableDelivery ? 20000 : 0);
  const grandTotal = serviceTotal + deliveryFee;

  const resetForm = () => {
    setHoTenKhach('');
    setSoDienThoaiKhach('');
    setDiaChiKhach('');
    setGhiChuDon('');
    setCart([]);
    setEnablePickup(false);
    setEnableDelivery(false);
    setDeliveryShipper('');
    setThuHoCod(false);
    setIdempKey(generateClientOrderCode('IDM'));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBanner({ type: 'info', message: '' });

    if (!hoTenKhach.trim()) {
      setBanner({ type: 'error', message: 'Vui lòng nhập họ tên khách hàng.' });
      return;
    }
    if (cart.length === 0) {
      setBanner({ type: 'error', message: 'Vui lòng chọn ít nhất một dịch vụ.' });
      return;
    }
    const needsDeliveryInfo = enablePickup || enableDelivery;
    if (needsDeliveryInfo && (!diaChiKhach.trim() || !soDienThoaiKhach.trim())) {
      setBanner({
        type: 'error',
        message: 'Vui lòng nhập đầy đủ số điện thoại và địa chỉ tại TP. Huế khi chọn giao nhận tận nơi.',
      });
      return;
    }

    const deliveries = [];
    if (enablePickup) {
      deliveries.push({
        loaiLuot: 'Lấy đồ tận nơi',
        diaChiLayGiao: diaChiKhach.trim(),
        soDienThoaiNhan: soDienThoaiKhach.trim(),
        maNhanVienShipper: deliveryShipper || null,
        thuHoTienDon: false,
      });
    }
    if (enableDelivery) {
      deliveries.push({
        loaiLuot: 'Giao trả tận nơi',
        diaChiLayGiao: diaChiKhach.trim(),
        soDienThoaiNhan: soDienThoaiKhach.trim(),
        thoiGianHen: thoiGianHenTra,
        maNhanVienShipper: deliveryShipper || null,
        thuHoTienDon: thuHoCod,
      });
    }

    setSubmitting(true);
    try {
      const order = await api.post(
        '/api/orders',
        {
          hoTenKhach: hoTenKhach.trim(),
          soDienThoaiKhach: soDienThoaiKhach.trim() || null,
          diaChiKhach: diaChiKhach.trim() || null,
          thoiGianHenTra,
          ghiChuDon: ghiChuDon.trim() || null,
          chiTietDichVu: cart.map((c) => ({ MaDichVu: c.MaDichVu, SoLuong: Number(c.SoLuong) })),
          yeuCauGiaoNhan: deliveries.length > 0 ? deliveries : null,
        },
        { headers: { 'Idempotency-Key': idempKey } }
      );

      const detail = await api.get(`/api/orders/${order.MaDonGiat}`);
      setCreatedOrder(detail);
      setBanner({ type: 'success', message: `Đã tạo đơn ${order.MaDonGiat}.` });
      resetForm();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader label="Đang tải bảng giá…" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold tracking-tight text-ink">Lập đơn mới</h1>
        <div className="flex items-center gap-2">
          {createdOrder?.order && (
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="evo-btn-secondary"
            >
              <Printer className="h-4 w-4" />
              In K80 ({createdOrder.order.MaDonGiat})
            </button>
          )}
          <button type="button" onClick={() => navigate(targetPath('/app/orders'))} className="evo-btn-secondary">
            Danh sách đơn
          </button>
          <button type="button" onClick={() => navigate(targetPath('/app/b2b'))} className="evo-btn-secondary">
            Hợp đồng & Đơn lô B2B
          </button>
        </div>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'info', message: '' })}
      />

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Cột trái: Khách hàng + Chọn dịch vụ */}
        <div className="lg:col-span-7 space-y-5">
          <section className="rounded-2xl border border-border-subtle bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
                Khách hàng
              </h2>
              {matchedCustomer ? (
                <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-ink tabular-nums">
                  {matchedCustomer.DiemTichLuy} điểm
                </span>
              ) : !soDienThoaiKhach.trim() ? (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  Khách vãng lai
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="soDienThoaiKhach" className="block text-xs font-semibold text-slate-700 mb-1">
                  Số điện thoại {(enablePickup || enableDelivery) ? '*' : ''}
                </label>
                <input
                  id="soDienThoaiKhach"
                  type="tel"
                  maxLength={15}
                  required={enablePickup || enableDelivery}
                  value={soDienThoaiKhach}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="Để trống nếu không cung cấp"
                  className="evo-input"
                />
              </div>
              <div>
                <label htmlFor="hoTenKhach" className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ tên *
                </label>
                <input
                  id="hoTenKhach"
                  type="text"
                  required
                  maxLength={100}
                  value={hoTenKhach}
                  onChange={(e) => setHoTenKhach(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="evo-input"
                />
              </div>
              <div>
                <label htmlFor="diaChiKhach" className="block text-xs font-semibold text-slate-700 mb-1">
                  Địa chỉ {(enablePickup || enableDelivery) ? '*' : ''}
                </label>
                <input
                  id="diaChiKhach"
                  type="text"
                  maxLength={255}
                  required={enablePickup || enableDelivery}
                  value={diaChiKhach}
                  onChange={(e) => setDiaChiKhach(e.target.value)}
                  placeholder="TP. Huế"
                  className="evo-input"
                />
              </div>
              <div>
                <label htmlFor="thoiGianHenTra" className="block text-xs font-semibold text-slate-700 mb-1">
                  Hẹn trả *
                </label>
                <VnDateTimeInput id="thoiGianHenTra" value={thoiGianHenTra} onChange={setThoiGianHenTra} required />
              </div>
            </div>

            <div>
              <label htmlFor="ghiChuDon" className="block text-xs font-semibold text-slate-700 mb-1">
                Ghi chú
              </label>
              <input
                id="ghiChuDon"
                type="text"
                maxLength={500}
                value={ghiChuDon}
                onChange={(e) => setGhiChuDon(e.target.value)}
                placeholder="Ghi chú đồ giặt"
                className="evo-input"
              />
            </div>
          </section>

          <section className="rounded-2xl border border-border-subtle bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
                Dịch vụ
              </h2>
              <div role="group" aria-label="Nhóm dịch vụ" className="inline-flex rounded-xl bg-canvas p-1 border border-border-subtle">
                {groups.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={activeGroup === g}
                    onClick={() => setActiveGroup(g)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeGroup === g
                        ? 'bg-white text-primary shadow-xs'
                        : 'text-slate-600 hover:text-ink'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredServices.map((svc) => {
                const selected = cart.some((c) => c.MaDichVu === svc.MaDichVu);
                return (
                  <button
                    key={svc.MaDichVu}
                    type="button"
                    onClick={() => addService(svc)}
                    disabled={selected}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-primary/40 bg-sky-50/60 opacity-75'
                        : 'border-border-subtle bg-white hover:border-primary hover:bg-sky-50/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{svc.TenDichVu}</p>
                      <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                        {formatCurrency(svc.DonGiaNiemYet)}/{svc.DonViTinh}
                        {svc.MucGiaToiThieu > 0 ? ` · Sàn ${formatCurrency(svc.MucGiaToiThieu)}` : ''}
                      </p>
                    </div>
                    {selected ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    ) : (
                      <Plus className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Cột phải: Chi tiết đơn + Giao nhận + Xác nhận */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl border border-border-subtle bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
              Chi tiết đơn ({cart.length})
            </h2>

            {cart.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">Chưa chọn dịch vụ</p>
            ) : (
              <div className="divide-y divide-border-soft">
                {cart.map((item) => {
                  const lineTotal = calcLineAmount(
                    item.SoLuong,
                    item.DonGiaNiemYet,
                    item.MucGiaToiThieu,
                    item.DonViTinh
                  );
                  return (
                    <div key={item.MaDichVu} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink truncate" title={item.TenDichVu}>{item.TenDichVu}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatCurrency(item.DonGiaNiemYet)}/{item.DonViTinh}
                        </p>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step={item.DonViTinh === 'Kg' ? '0.1' : '1'}
                            min={item.DonViTinh === 'Chiếc' ? '1' : '0'}
                            value={item.SoLuong}
                            onChange={(e) => updateQty(item.MaDichVu, e.target.value)}
                            aria-label={`Số lượng ${item.TenDichVu}`}
                            className="evo-input w-20 text-right tabular-nums py-1.5 px-2"
                          />
                          <span className="text-xs font-medium text-slate-600 w-9">{item.DonViTinh}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="min-w-[5.5rem] whitespace-nowrap text-right text-sm font-bold text-ink tabular-nums">
                            {item.SoLuong === 0 && item.DonViTinh === 'Kg' ? 'Chờ cân' : formatCurrency(lineTotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeService(item.MaDichVu)}
                            aria-label={`Xóa ${item.TenDichVu}`}
                            className="evo-icon-btn text-slate-400 hover:text-danger-ink"
                          >
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t border-border-soft pt-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Truck className="h-4 w-4" />
                <span>Giao nhận tận nơi (+20.000đ/lượt)</span>
              </div>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enablePickup}
                    onChange={(e) => setEnablePickup(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-primary"
                  />
                  <span>Lấy đồ</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableDelivery}
                    onChange={(e) => setEnableDelivery(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-primary"
                  />
                  <span>Giao trả</span>
                </label>
                {enableDelivery && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={thuHoCod}
                      onChange={(e) => setThuHoCod(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-primary"
                    />
                    <span>Thu hộ COD</span>
                  </label>
                )}
              </div>

              {(enablePickup || enableDelivery) && (
                <div>
                  <label htmlFor="deliveryShipper" className="block text-xs font-semibold text-slate-700 mb-1">
                    Shipper phụ trách
                  </label>
                  <select
                    id="deliveryShipper"
                    value={deliveryShipper}
                    onChange={(e) => setDeliveryShipper(e.target.value)}
                    className="evo-input"
                  >
                    <option value="">Shipper: Chờ điều phối</option>
                    {shippers.map((s) => (
                      <option key={s.MaNhanVien} value={s.MaNhanVien}>
                        {s.HoTen} ({s.SoDienThoai})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="border-t border-border-soft pt-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Tiền dịch vụ</span>
                <span className="font-semibold tabular-nums">{formatCurrency(serviceTotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Phí giao nhận</span>
                <span className="font-semibold tabular-nums">{formatCurrency(deliveryFee)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-border-soft text-base font-extrabold text-ink">
                <span>Tạm tính</span>
                <span className="tabular-nums text-primary">{formatCurrency(grandTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="evo-btn-gradient w-full py-3"
            >
              {submitting ? 'Đang tạo đơn…' : 'Tạo đơn giặt'}
            </button>
          </section>
        </div>
      </form>

      <ReceiptPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        order={createdOrder?.order}
        items={createdOrder?.items || []}
        deliveries={createdOrder?.deliveries || []}
      />
    </div>
  );
}
