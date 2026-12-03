import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import ReceiptPrintModal from '../../components/ReceiptPrintModal';
import {
  calcLineAmount,
  formatCurrency,
  formatDateTime,
  getDeliveryStatusBadge,
  getOrderStatusBadge,
  getPaymentStatusBadge,
  toLocalDateTimeInputValue,
} from '../../utils/format';

const STATUS_TABS = [
  'Cần xử lý',
  'Chờ cân Kg',
  'Chờ trả hàng',
  'Nhận đồ',
  'Thực hiện dịch vụ',
  'Đã trả hàng',
  'Tất cả',
];

const isWaitingWeight = (o) =>
  Boolean(o.ConChoCanKg) &&
  o.TrangThaiDon !== 'Đã trả hàng' &&
  o.TrangThaiDon !== 'Đã hủy';

const isWaitingPickup = (o) => o.TrangThaiDon === 'Chờ trả hàng';

const matchesStatusTab = (order, tab) => {
  if (tab === 'Cần xử lý') return isWaitingWeight(order) || isWaitingPickup(order);
  if (tab === 'Chờ cân Kg') return isWaitingWeight(order);
  if (tab === 'Tất cả') return true;
  return order.TrangThaiDon === tab;
};

export default function PosOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('Cần xử lý');
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [tabCounts, setTabCounts] = useState({});

  // Modal chi tiết đơn
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Dữ liệu hỗ trợ modal (ca mở, shipper)
  const [openShifts, setOpenShifts] = useState([]);
  const [shippers, setShippers] = useState([]);

  // Nhập cân nặng inline: { [maDichVu]: string }
  const [weightInputs, setWeightInputs] = useState({});
  const [savingWeight, setSavingWeight] = useState('');

  // Thu tiền & Trả đồ
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [traDoNgay, setTraDoNgay] = useState(true);
  const [paying, setPaying] = useState(false);

  // Giao nhận thêm
  const [showDeliveryForm, setShowDeliveryForm] = useState(false);
  const [delivLoaiLuot, setDelivLoaiLuot] = useState('Giao trả tận nơi');
  const [delivAddress, setDelivAddress] = useState('');
  const [delivPhone, setDelivPhone] = useState('');
  const [delivTime, setDelivTime] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 2 * 60 * 60 * 1000))
  );
  const [delivShipper, setDelivShipper] = useState('');
  const [delivCod, setDelivCod] = useState(true);
  const [delivNote, setDelivNote] = useState('');
  const [savingDeliv, setSavingDeliv] = useState(false);

  // Báo cáo sự cố
  const [showIncidentForm, setShowIncidentForm] = useState(false);
  const [incItem, setIncItem] = useState('');
  const [incReason, setIncReason] = useState('');
  const [incAmount, setIncAmount] = useState('0');
  const [savingInc, setSavingInc] = useState(false);

  // In phiếu K80
  const [printOpen, setPrintOpen] = useState(false);

  // Debounce từ khóa tìm kiếm 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [keyword]);

  const loadOrders = useCallback(
    async ({ targetPage = 1, append = false, signal } = {}) => {
      if (append) {
        setLoadingMore(true);
      } else if (orders.length > 0) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      try {
        const params = new URLSearchParams({
          paged: '1',
          tab: statusFilter,
          page: String(targetPage),
          limit: '24',
        });
        if (debouncedKeyword) {
          params.set('search', debouncedKeyword);
        }

        const res = await api.get(`/api/orders?${params.toString()}`, { signal });
        const items = Array.isArray(res?.items) ? res.items : [];
        setOrders((prev) => (append ? [...prev, ...items] : items));
        setPage(Number(res?.page || targetPage));
        setTotalOrders(Number(res?.total || items.length));
        setHasMore(Boolean(res?.hasMore));
        if (res?.counts) {
          setTabCounts(res.counts);
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setError(err.message || 'Không thể tải danh sách đơn giặt.');
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [statusFilter, debouncedKeyword, orders.length]
  );

  const loadSupportData = useCallback(async () => {
    try {
      const [shiftsData, currentShift, shipperData] = await Promise.all([
        api.get('/api/shifts?paged=1&limit=10').catch(() => null),
        api.get('/api/shifts/current').catch(() => null),
        api.get('/api/deliveries/shippers').catch(() => []),
      ]);
      const shiftItems = Array.isArray(shiftsData?.items)
        ? shiftsData.items
        : Array.isArray(shiftsData)
        ? shiftsData
        : [];
      const opening = shiftItems.filter((s) => s.TrangThaiChotCa === 'Đang mở ca');
      setOpenShifts(opening);
      const currentShiftObj = Array.isArray(currentShift)
        ? currentShift[0] ?? null
        : currentShift ?? null;
      if (currentShiftObj?.MaCaLamViec) {
        setSelectedShiftId(currentShiftObj.MaCaLamViec);
      } else if (opening[0]?.MaCaLamViec) {
        setSelectedShiftId(opening[0].MaCaLamViec);
      }
      setShippers(Array.isArray(shipperData) ? shipperData : []);
    } catch {
      // Bỏ qua lỗi phụ
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadOrders({ targetPage: 1, append: false, signal: controller.signal });
    return () => controller.abort();
  }, [statusFilter, debouncedKeyword]);

  useEffect(() => {
    loadSupportData();
  }, [loadSupportData]);

  const openOrderDetail = useCallback(async (maDonGiat) => {
    setDetailLoading(true);
    setActionError('');
    setActionSuccess('');
    setShowDeliveryForm(false);
    setShowIncidentForm(false);
    try {
      const data = await api.get(`/api/orders/${encodeURIComponent(maDonGiat)}`);
      setDetail(data);
      const weights = {};
      (data?.items || []).forEach((it) => {
        weights[it.MaDichVu] = Number(it.SoLuong) > 0 ? String(it.SoLuong) : '';
      });
      setWeightInputs(weights);
      setDelivAddress(data?.order?.DiaChiKhach || '');
      setDelivPhone(data?.order?.SoDienThoaiKhach || '');
      setDelivCod(data?.order?.TrangThaiThanhToan !== 'Đã thanh toán');
    } catch (err) {
      setError(err.message || 'Không thể tải chi tiết đơn giặt.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // Tự mở đơn nếu đi từ Quick Search Topbar (?order=DG...)
  useEffect(() => {
    const targetOrder = searchParams.get('order');
    if (targetOrder) {
      openOrderDetail(targetOrder);
    }
  }, [searchParams, openOrderDetail]);

  const closeDetail = () => {
    setDetail(null);
    if (searchParams.has('order')) {
      searchParams.delete('order');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const waitingWeightCount =
    tabCounts['Chờ cân Kg'] ?? orders.filter(isWaitingWeight).length;

  const waitingPickupCount =
    tabCounts['Chờ trả hàng'] ?? orders.filter(isWaitingPickup).length;

  const filteredOrders = orders;

  const handleSaveWeight = async (maDonGiat, item) => {
    const val = Number(weightInputs[item.MaDichVu]);
    if (!val || val <= 0) {
      setActionError('Vui lòng nhập số Kg / số lượng > 0.');
      return;
    }
    setSavingWeight(item.MaDichVu);
    setActionError('');
    setActionSuccess('');
    try {
      await api.patch(`/api/orders/${encodeURIComponent(maDonGiat)}/weight`, {
        maDichVu: item.MaDichVu,
        soLuong: val,
      });
      setActionSuccess(`Đã cập nhật cân nặng cho "${item.TenDichVu}".`);
      await Promise.all([openOrderDetail(maDonGiat), loadOrders()]);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSavingWeight('');
    }
  };

  const handleChangeStatus = async (maDonGiat, trangThaiMoi) => {
    setActionError('');
    setActionSuccess('');
    try {
      await api.patch(`/api/orders/${encodeURIComponent(maDonGiat)}/status`, {
        trangThaiMoi,
      });
      setActionSuccess(`Đã chuyển trạng thái đơn sang "${trangThaiMoi}".`);
      await Promise.all([openOrderDetail(maDonGiat), loadOrders()]);
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handlePayOrder = async (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    if (!selectedShiftId) {
      setActionError('Chưa có Ca làm việc nào đang mở. Vui lòng mở ca trước khi thu tiền.');
      return;
    }
    setPaying(true);
    setActionError('');
    setActionSuccess('');
    try {
      await api.post(`/api/orders/${encodeURIComponent(detail.order.MaDonGiat)}/pay`, {
        phuongThucThanhToan: paymentMethod,
        maCaLamViec: selectedShiftId,
        traDoNgay,
      });
      setActionSuccess('Thanh toán đơn giặt thành công!');
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await Promise.all([openOrderDetail(detail.order.MaDonGiat), loadOrders()]);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setPaying(false);
    }
  };

  const handleCreateDelivery = async (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    setSavingDeliv(true);
    setActionError('');
    try {
      await api.post('/api/deliveries', {
        maDonGiat: detail.order.MaDonGiat,
        loaiLuot: delivLoaiLuot,
        diaChiLayGiao: delivAddress.trim(),
        soDienThoaiNhan: delivPhone.trim(),
        thoiGianHen: delivTime,
        maNhanVienShipper: delivShipper || null,
        thuHoTienDon:
          detail.order.TrangThaiThanhToan === 'Đã thanh toán' ? false : delivCod,
        ghiChu: delivNote.trim() || null,
      });
      setShowDeliveryForm(false);
      setActionSuccess(`Đã tạo yêu cầu ${delivLoaiLuot} (+20.000đ).`);
      await Promise.all([openOrderDetail(detail.order.MaDonGiat), loadOrders()]);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSavingDeliv(false);
    }
  };

  const handleCreateIncident = async (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    setSavingInc(true);
    setActionError('');
    try {
      await api.post('/api/incidents', {
        maDonGiat: detail.order.MaDonGiat,
        hangMucHuHong: incItem.trim(),
        moTaNguyenNhan: incReason.trim(),
        mucTienBoiThuong: Number(incAmount) || 0,
      });
      setShowIncidentForm(false);
      setIncItem('');
      setIncReason('');
      setIncAmount('0');
      setActionSuccess('Đã ghi nhận hồ sơ sự cố (Chờ Chủ tiệm duyệt).');
      await openOrderDetail(detail.order.MaDonGiat);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSavingInc(false);
    }
  };

  const renderOrderCard = (order) => (
    <div
      key={order.MaDonGiat}
      className={`relative overflow-hidden flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm shadow-sky-900/5 transition-all hover:shadow-md ${
        order.ConChoCanKg ? 'border-amber-200' : 'border-[#D8E4F0]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 bottom-0 w-1 ${
          order.ConChoCanKg
            ? 'bg-[#D97706]'
            : order.TrangThaiDon === 'Thực hiện dịch vụ'
            ? 'bg-[#06B6D4]'
            : order.TrangThaiThanhToan === 'Đã thanh toán'
            ? 'bg-[#10B981]'
            : 'bg-[#0284C7]'
        }`}
      />
      <div className="pl-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-sm font-bold text-[#0284C7] font-data">
              {order.MaDonGiat}
            </span>
            <p className="text-sm font-semibold text-[#0F172A] mt-0.5 truncate">
              {order.TenKhachHang}
            </p>
            <p className="text-xs text-slate-500 font-data">
              SĐT: {order.SoDienThoaiKhach || 'Khách vãng lai'}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-base font-bold text-[#0F172A] font-data">
              {order.ConChoCanKg && Number(order.TongTienThanhToan) === 0
                ? 'Chờ cân Kg'
                : formatCurrency(order.TongTienThanhToan)}
            </p>
            <p className="text-[11px] text-slate-400 font-data">
              Hẹn: {formatDateTime(order.ThoiGianHenTra)}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
              order.TrangThaiDon
            )}`}
          >
            {order.TrangThaiDon}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getPaymentStatusBadge(
              order.TrangThaiThanhToan
            )}`}
          >
            {order.TrangThaiThanhToan}
          </span>
          {order.ConChoCanKg && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-[#D97706]">
              <Scale aria-hidden="true" className="h-3 w-3" />
              Chờ cân Kg
            </span>
          )}
        </div>

        {order.GhiChu && (
          <p className="mt-2.5 rounded-lg bg-[#F5F9FD] border border-[#E6EFF8] px-2.5 py-1.5 text-xs text-slate-600 line-clamp-2">
            Ghi chú: {order.GhiChu}
          </p>
        )}
      </div>

      <div className="mt-4 pt-3 pl-1.5 border-t border-[#E6EFF8] flex items-center gap-2">
        {order.ConChoCanKg ? (
          <button
            type="button"
            onClick={() => openOrderDetail(order.MaDonGiat)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D97706] px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 transition-colors cursor-pointer"
          >
            <Scale aria-hidden="true" className="h-3.5 w-3.5" />
            Nhập cân nặng sau giặt
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openOrderDetail(order.MaDonGiat)}
            className="flex-1 rounded-xl bg-[#0284C7] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0369A1] transition-colors cursor-pointer"
          >
            Chi tiết &amp; Thu tiền
          </button>
        )}
      </div>
    </div>
  );

  const kanbanWeightOrders = useMemo(
    () => filteredOrders.filter(isWaitingWeight),
    [filteredOrders]
  );

  const kanbanPickupOrders = useMemo(
    () => filteredOrders.filter((o) => isWaitingPickup(o) && !isWaitingWeight(o)),
    [filteredOrders]
  );

  return (
    <div className="space-y-5">
      {/* Thanh hành động đầu trang — Nổi bật nút Lập đơn mới trên nền Arctic Mist */}
      <div className="relative overflow-hidden rounded-2xl border border-[#D8E4F0] bg-white p-5 sm:p-6 shadow-sm shadow-sky-900/5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-cyan-200/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-32 -bottom-16 h-44 w-44 rounded-full bg-sky-200/35 blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 border border-sky-200/80 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">
              EVO Laundry • Counter POS
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Quầy Tiếp Nhận &amp; Trả Đồ
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStatusFilter('Chờ cân Kg')}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-amber-800 hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <Scale aria-hidden="true" className="h-3.5 w-3.5 text-[#D97706]" />
                <span className="font-data">{waitingWeightCount}</span>
                <span>đơn chờ nhập cân nặng</span>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('Chờ trả hàng')}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
              >
                <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 text-[#10B981]" />
                <span className="font-data">{waitingPickupCount}</span>
                <span>đơn chờ khách lấy hàng</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => loadOrders({ targetPage: 1, append: false })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8E4F0] bg-[#F5F9FD] px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-sky-50 hover:text-[#0284C7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/40 transition-colors cursor-pointer"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-4 w-4 ${loading || refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
              />
              Làm mới
            </button>

            <Link
              to="/pos/new"
              className="group inline-flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#06B6D4] px-6 py-3.5 text-white shadow-lg shadow-sky-600/25 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/50 transition-all"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
                <Plus aria-hidden="true" className="h-5 w-5 stroke-[2.5]" />
              </span>
              <span className="text-left leading-tight">
                <span className="block text-base font-extrabold tracking-tight">
                  Lập đơn giặt mới
                </span>
                <span className="block text-[11px] font-medium text-sky-100">
                  Nhận giỏ đồ &amp; in phiếu K80
                </span>
              </span>
            </Link>
          </div>
        </div>
      </div>

      {/* Bộ lọc trạng thái & tìm kiếm */}
      <div className="rounded-2xl border border-[#D8E4F0] bg-white p-4 shadow-sm shadow-sky-900/5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((tab) => {
              const count = tabCounts[tab] ?? orders.filter((o) => matchesStatusTab(o, tab)).length;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-[#0284C7] text-white shadow-xs'
                      : 'bg-[#F5F9FD] text-slate-600 border border-[#D8E4F0] hover:bg-sky-50 hover:text-[#0284C7] hover:border-sky-200'
                  }`}
                >
                  <span>{tab}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] font-data ${
                      statusFilter === tab
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              name="posOrderFilter"
              autoComplete="off"
              aria-label="Lọc đơn giặt theo SĐT, tên khách hoặc mã đơn"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Lọc theo SĐT, tên khách, mã đơn…"
              className="w-full rounded-xl border border-[#D8E4F0] bg-[#F5F9FD] pl-9 pr-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/20"
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-[#E11D48]"
        >
          {error}
        </div>
      )}

      {/* Danh sách đơn: Skeleton khi tải lần đầu, Kanban 2 cột cho tab mặc định "Cần xử lý", lưới 3 cột cho các tab khác */}
      {loading && orders.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6" aria-busy="true">
          {[1, 2].map((col) => (
            <div key={col} className="rounded-2xl border border-[#D8E4F0] bg-white/70 p-4 space-y-3.5">
              <div className="h-8 w-44 rounded-lg bg-slate-200/70 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[1, 2].map((card) => (
                  <div key={card} className="h-44 rounded-2xl border border-[#D8E4F0] bg-white p-4 space-y-3">
                    <div className="h-4 w-24 rounded bg-slate-200/70 animate-pulse" />
                    <div className="h-4 w-36 rounded bg-slate-200/60 animate-pulse" />
                    <div className="h-6 w-28 rounded-full bg-slate-100 animate-pulse" />
                    <div className="h-9 w-full rounded-xl bg-slate-200/70 animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : statusFilter === 'Cần xử lý' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Cột 1: Chờ nhập cân nặng */}
          <section className="rounded-2xl border border-[#D8E4F0] bg-white/70 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#D8E4F0]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-[#D97706] border border-amber-200/80">
                  <Scale aria-hidden="true" className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-extrabold text-[#0F172A]">
                  Chờ nhập cân nặng
                </h2>
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800 font-data">
                {kanbanWeightOrders.length}
              </span>
            </div>

            {kanbanWeightOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D8E4F0] bg-white/80 py-10 text-center text-sm text-slate-500">
                Hiện không có đơn nào chờ nhập cân nặng.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3.5">
                {kanbanWeightOrders.map(renderOrderCard)}
              </div>
            )}
          </section>

          {/* Cột 2: Chờ khách lấy hàng */}
          <section className="rounded-2xl border border-[#D8E4F0] bg-white/70 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#D8E4F0]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-[#10B981] border border-emerald-200/80">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-extrabold text-[#0F172A]">
                  Chờ khách lấy hàng
                </h2>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800 font-data">
                {kanbanPickupOrders.length}
              </span>
            </div>

            {kanbanPickupOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D8E4F0] bg-white/80 py-10 text-center text-sm text-slate-500">
                Hiện không có đơn nào đang chờ khách lấy hàng.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3.5">
                {kanbanPickupOrders.map(renderOrderCard)}
              </div>
            )}
          </section>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#D8E4F0] bg-white p-10 text-center text-sm text-slate-500">
          Không có đơn giặt nào phù hợp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredOrders.map(renderOrderCard)}
          </div>
          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => loadOrders({ targetPage: page + 1, append: true })}
                className="inline-flex items-center gap-2 rounded-full border border-[#D8E4F0] bg-white px-5 py-2 text-xs font-bold text-[#0284C7] hover:bg-sky-50 disabled:opacity-60 shadow-xs cursor-pointer"
              >
                {loadingMore
                  ? 'Đang tải thêm…'
                  : `Xem thêm đơn (${orders.length} / ${totalOrders})`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modal Chi tiết đơn & Thao tác nhanh */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 bg-slate-50">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {detail?.order ? `Đơn giặt ${detail.order.MaDonGiat}` : 'Đang tải đơn...'}
                </h2>
                {detail?.order && (
                  <p className="text-xs text-slate-500">
                    Khách: {detail.order.TenKhachHang} • SĐT:{' '}
                    {detail.order.SoDienThoaiKhach || 'Khách vãng lai'} • Tạo lúc:{' '}
                    {formatDateTime(detail.order.ThoiDiemTao)}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {detail?.order && (
                  <button
                    type="button"
                    onClick={() => setPrintOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Printer className="h-4 w-4" />
                    In K80
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeDetail}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {detailLoading ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Đang tải chi tiết đơn giặt...
              </div>
            ) : (
              detail?.order && (
                <div className="overflow-y-auto p-5 space-y-5">
                  {actionError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
                      {actionError}
                    </div>
                  )}
                  {actionSuccess && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {actionSuccess}
                    </div>
                  )}

                  {/* Thanh trạng thái & chuyển bước */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getOrderStatusBadge(
                          detail.order.TrangThaiDon
                        )}`}
                      >
                        {detail.order.TrangThaiDon}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getPaymentStatusBadge(
                          detail.order.TrangThaiThanhToan
                        )}`}
                      >
                        {detail.order.TrangThaiThanhToan}
                        {detail.order.PhuongThucThanhToan
                          ? ` (${detail.order.PhuongThucThanhToan})`
                          : ''}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {['Thực hiện dịch vụ', 'Chờ trả hàng', 'Đã trả hàng', 'Đã hủy']
                        .filter((st) => st !== detail.order.TrangThaiDon)
                        .map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleChangeStatus(detail.order.MaDonGiat, st)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                              st === 'Đã hủy'
                                ? 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400 hover:text-sky-700'
                            }`}
                          >
                            Chuyển: {st}
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Bảng chi tiết dịch vụ & Nhập cân nặng sau giặt */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">
                        Chi tiết dịch vụ & Cân khối lượng sau giặt
                      </h3>
                      <span className="text-xs text-slate-500">
                        Hẹn trả: {formatDateTime(detail.order.ThoiGianHenTra)}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {(detail.items || []).map((item) => {
                        const isKg = item.DonViTinh === 'Kg';
                        const isWaiting = isKg && Number(item.SoLuong) <= 0;
                        const inputVal = Number(weightInputs[item.MaDichVu]) || 0;
                        const previewTotal = calcLineAmount(
                          inputVal,
                          item.DonGiaApDung,
                          item.MucGiaToiThieu,
                          item.DonViTinh
                        );
                        const canEditWeight =
                          isKg && detail.order.TrangThaiThanhToan !== 'Đã thanh toán';

                        return (
                          <div
                            key={item.MaDichVu}
                            className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                              isWaiting ? 'bg-rose-50/40' : 'bg-white'
                            }`}
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-slate-900">
                                  {item.TenDichVu}
                                </span>
                                {isWaiting && (
                                  <span className="rounded-full bg-rose-100 border border-rose-200 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                                    Chờ cân Kg
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Đơn giá lịch sử: {formatCurrency(item.DonGiaApDung)}/
                                {item.DonViTinh}
                                {item.MucGiaToiThieu > 0 &&
                                  ` • Tối thiểu: ${formatCurrency(item.MucGiaToiThieu)}`}
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">
                                {item.GhiChuTinhGia}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              {canEditWeight ? (
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    min="0.1"
                                    step="0.1"
                                    value={weightInputs[item.MaDichVu] ?? ''}
                                    onChange={(e) =>
                                      setWeightInputs((prev) => ({
                                        ...prev,
                                        [item.MaDichVu]: e.target.value,
                                      }))
                                    }
                                    placeholder="Số Kg"
                                    className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={savingWeight === item.MaDichVu}
                                    onClick={() =>
                                      handleSaveWeight(detail.order.MaDonGiat, item)
                                    }
                                    className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    {savingWeight === item.MaDichVu
                                      ? 'Đang lưu...'
                                      : 'Lưu cân nặng'}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-sm font-semibold text-slate-700">
                                  {item.SoLuong} {item.DonViTinh}
                                </span>
                              )}

                              <div className="min-w-[95px] text-right">
                                <p className="text-sm font-extrabold text-blue-700">
                                  {canEditWeight && inputVal > 0
                                    ? formatCurrency(previewTotal)
                                    : isWaiting
                                    ? '0đ'
                                    : formatCurrency(item.ThanhTien)}
                                </p>
                                {canEditWeight &&
                                  inputVal > 0 &&
                                  inputVal * item.DonGiaApDung < item.MucGiaToiThieu && (
                                    <p className="text-[10px] font-semibold text-amber-700">
                                      Áp giá sàn
                                    </p>
                                  )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="bg-slate-50 px-4 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="text-slate-600">
                        Tiền dịch vụ:{' '}
                        <strong className="text-slate-900">
                          {formatCurrency(detail.order.TongTienDichVu)}
                        </strong>{' '}
                        • Phí ship:{' '}
                        <strong className="text-slate-900">
                          {formatCurrency(detail.order.TongPhiGiaoNhan)}
                        </strong>
                      </span>
                      <span className="text-base font-extrabold text-blue-700">
                        Tổng thanh toán: {formatCurrency(detail.order.TongTienThanhToan)}
                      </span>
                    </div>
                  </div>

                  {/* Thu tiền & Trả đồ */}
                  {detail.order.TrangThaiThanhToan !== 'Đã thanh toán' &&
                    detail.order.TrangThaiDon !== 'Đã hủy' && (
                      <form
                        onSubmit={handlePayOrder}
                        className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3"
                      >
                        <div className="flex items-center gap-2">
                          <Banknote className="h-5 w-5 text-emerald-700" />
                          <h3 className="text-sm font-bold text-emerald-950">
                            Thu tiền & Xác nhận trả đồ (Không cho ghi nợ)
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Phương thức thanh toán
                            </label>
                            <select
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                            >
                              <option value="Tiền mặt">Tiền mặt (vào két ca)</option>
                              <option value="Chuyển khoản">
                                Chuyển khoản (tài khoản Chủ tiệm)
                              </option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Ca làm việc ghi nhận
                            </label>
                            <select
                              value={selectedShiftId}
                              onChange={(e) => setSelectedShiftId(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                            >
                              {openShifts.length === 0 ? (
                                <option value="">-- Chưa có ca mở --</option>
                              ) : (
                                openShifts.map((s) => (
                                  <option key={s.MaCaLamViec} value={s.MaCaLamViec}>
                                    {s.TenCa} ({s.TenNhanVienTrucCa})
                                  </option>
                                ))
                              )}
                            </select>
                          </div>

                          <div className="flex items-end">
                            <label className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 w-full cursor-pointer">
                              <input
                                type="checkbox"
                                checked={traDoNgay}
                                onChange={(e) => setTraDoNgay(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                              />
                              Trả đồ ngay (Đã trả hàng)
                            </label>
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={paying || detail.order.ConChoCanKg}
                            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            {paying
                              ? 'Đang xử lý...'
                              : detail.order.ConChoCanKg
                              ? 'Cần nhập đủ số Kg trước khi thu tiền'
                              : `Xác nhận Thu ${formatCurrency(
                                  detail.order.TongTienThanhToan
                                )}`}
                          </button>
                        </div>
                      </form>
                    )}

                  {/* Giao nhận tận nơi & Sự cố */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Lịch sử giao nhận + nút tạo lượt mới */}
                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                          <Truck className="h-4 w-4 text-sky-600" />
                          Giao nhận tận nơi ({(detail.deliveries || []).length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => setShowDeliveryForm((v) => !v)}
                          className="text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
                        >
                          {showDeliveryForm ? 'Đóng form' : '+ Tạo lượt giao/lấy (+20k)'}
                        </button>
                      </div>

                      {showDeliveryForm && (
                        <form
                          onSubmit={handleCreateDelivery}
                          className="rounded-xl bg-slate-50 p-3 space-y-2.5 border border-slate-200"
                        >
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={delivLoaiLuot}
                              onChange={(e) => setDelivLoaiLuot(e.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                            >
                              <option value="Giao trả tận nơi">Giao trả tận nơi</option>
                              <option value="Lấy đồ tận nơi">Lấy đồ tận nơi</option>
                            </select>
                            <select
                              value={delivShipper}
                              onChange={(e) => setDelivShipper(e.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            >
                              <option value="">-- Chọn Shipper --</option>
                              {shippers.map((s) => (
                                <option key={s.MaNhanVien} value={s.MaNhanVien}>
                                  {s.HoTen}
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="text"
                            required
                            value={delivAddress}
                            onChange={(e) => setDelivAddress(e.target.value)}
                            placeholder="Địa chỉ lấy / giao..."
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="tel"
                              required
                              value={delivPhone}
                              onChange={(e) => setDelivPhone(e.target.value)}
                              placeholder="SĐT nhận..."
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="datetime-local"
                              required
                              value={delivTime}
                              onChange={(e) => setDelivTime(e.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                            />
                          </div>
                          <label className="flex items-center gap-2 text-xs text-slate-700">
                            <input
                              type="checkbox"
                              disabled={detail.order.TrangThaiThanhToan === 'Đã thanh toán'}
                              checked={
                                detail.order.TrangThaiThanhToan === 'Đã thanh toán'
                                  ? false
                                  : delivCod
                              }
                              onChange={(e) => setDelivCod(e.target.checked)}
                            />
                            {detail.order.TrangThaiThanhToan === 'Đã thanh toán'
                              ? 'Đơn đã thanh toán -> COD tự động = 0đ'
                              : 'Shipper thu hộ tiền đơn khi giao'}
                          </label>
                          <input
                            type="text"
                            value={delivNote}
                            onChange={(e) => setDelivNote(e.target.value)}
                            placeholder="Ghi chú giao nhận..."
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="submit"
                            disabled={savingDeliv}
                            className="w-full rounded-lg bg-sky-600 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
                          >
                            {savingDeliv ? 'Đang tạo...' : 'Xác nhận tạo lượt giao nhận'}
                          </button>
                        </form>
                      )}

                      {(detail.deliveries || []).length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Chưa có yêu cầu giao nhận tận nơi cho đơn này.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {detail.deliveries.map((d) => (
                            <div
                              key={d.MaYeuCauGiaoNhan}
                              className="rounded-lg bg-slate-50 p-2.5 text-xs border border-slate-100"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-800">{d.LoaiLuot}</span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getDeliveryStatusBadge(
                                    d.TrangThaiGiaoNhan
                                  )}`}
                                >
                                  {d.TrangThaiGiaoNhan}
                                </span>
                              </div>
                              <p className="text-slate-600 mt-1">{d.DiaChiLayGiao}</p>
                              <p className="text-slate-500 mt-0.5">
                                Phí: {formatCurrency(d.PhiGiaoNhan)} • Thu hộ:{' '}
                                <strong>{formatCurrency(d.SoTienCanThuHo)}</strong> • Shipper:{' '}
                                {d.TenNhanVienGiaoHang || 'Chưa gán'}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Sự cố bồi thường */}
                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                          <AlertTriangle className="h-4 w-4 text-amber-600" />
                          Sự cố hư hỏng ({(detail.incidents || []).length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => setShowIncidentForm((v) => !v)}
                          className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                        >
                          {showIncidentForm ? 'Đóng form' : '+ Báo cáo sự cố'}
                        </button>
                      </div>

                      {showIncidentForm && (
                        <form
                          onSubmit={handleCreateIncident}
                          className="rounded-xl bg-amber-50/70 p-3 space-y-2.5 border border-amber-200"
                        >
                          <p className="text-[11px] font-medium text-amber-900">
                            Giới hạn bồi thường tối đa 10x tiền dịch vụ:{' '}
                            <strong>
                              {formatCurrency(Number(detail.order.TongTienDichVu) * 10)}
                            </strong>
                          </p>
                          <input
                            type="text"
                            required
                            value={incItem}
                            onChange={(e) => setIncItem(e.target.value)}
                            placeholder="Hạng mục hư hỏng (VD: Áo sơ mi trắng)..."
                            className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <textarea
                            rows={2}
                            required
                            value={incReason}
                            onChange={(e) => setIncReason(e.target.value)}
                            placeholder="Mô tả nguyên nhân..."
                            className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                              Đề xuất mức bồi thường (VNĐ)
                            </label>
                            <input
                              type="number"
                              min="0"
                              required
                              value={incAmount}
                              onChange={(e) => setIncAmount(e.target.value)}
                              className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={savingInc}
                            className="w-full rounded-lg bg-amber-600 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                          >
                            {savingInc ? 'Đang gửi...' : 'Gửi hồ sơ sự cố (Chờ Chủ tiệm duyệt)'}
                          </button>
                        </form>
                      )}

                      {(detail.incidents || []).length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Đơn hàng không có sự cố hư hỏng nào được ghi nhận.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {detail.incidents.map((sc) => (
                            <div
                              key={sc.MaSuCo}
                              className="rounded-lg bg-slate-50 p-2.5 text-xs border border-slate-100"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-800">
                                  {sc.HangMucHuHong}
                                </span>
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                  {sc.TrangThaiXuLy}
                                </span>
                              </div>
                              <p className="text-slate-600 mt-1">{sc.MoTaNguyenNhan}</p>
                              <p className="text-slate-800 font-semibold mt-0.5">
                                Mức bồi thường: {formatCurrency(sc.MucTienBoiThuong)}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      <ReceiptPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        order={detail?.order}
        items={detail?.items || []}
        deliveries={detail?.deliveries || []}
      />
    </div>
  );
}
