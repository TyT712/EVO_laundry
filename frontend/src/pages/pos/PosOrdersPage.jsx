import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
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
} from 'lucide-react';
import { api } from '../../api/client';
import ConfirmDialog from '../../components/ConfirmDialog';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import ReceiptPrintModal from '../../components/ReceiptPrintModal';
import VnDateTimeInput from '../../components/VnDateTimeInput';
import {
  calcLineAmount,
  formatCurrency,
  formatDateTime,
  getDeliveryStatusBadge,
  getOrderStatusBadge,
  getOverdueDays,
  getPaymentStatusBadge,
  toLocalDateTimeInputValue,
} from '../../utils/format';

const STATUS_TABS = [
  { key: 'Cần xử lý', label: 'Cần xử lý' },
  { key: 'Đang giặt', label: 'Đang giặt' },
  { key: 'Đã trả hàng', label: 'Đã trả hàng' },
  { key: 'Tất cả', label: 'Tất cả' },
];

function formatVnDateTimeHint(val) {
  if (!val || typeof val !== 'string') return '—';
  const match = val.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return val;
  const [, yyyy, mm, dd, hh, min] = match;
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

const isWaitingWeight = (o) =>
  Boolean(o.ConChoCanKg) &&
  o.TrangThaiDon !== 'Đã trả hàng' &&
  o.TrangThaiDon !== 'Đã hủy';

const isWaitingPickup = (o) => o.TrangThaiDon === 'Chờ trả hàng';

const matchesStatusTab = (order, tab) => {
  if (tab === 'Cần xử lý') return isWaitingWeight(order) || isWaitingPickup(order);
  if (tab === 'Đang giặt') {
    return order.TrangThaiDon === 'Nhận đồ' || order.TrangThaiDon === 'Thực hiện dịch vụ';
  }
  if (tab === 'Tất cả') return true;
  return order.TrangThaiDon === tab;
};

export default function PosOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const validTabKeys = useMemo(() => new Set(STATUS_TABS.map((t) => t.key)), []);
  const urlTab = searchParams.get('tab');
  const initialTab = validTabKeys.has(urlTab) ? urlTab : 'Cần xử lý';
  const initialQuery = searchParams.get('search') || searchParams.get('q') || '';

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialTab);
  const [keyword, setKeyword] = useState(initialQuery);
  const [debouncedKeyword, setDebouncedKeyword] = useState(initialQuery.trim());
  const [page, setPage] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [tabCounts, setTabCounts] = useState({});
  const [confirmState, setConfirmState] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [otherActionsOpen, setOtherActionsOpen] = useState(false);
  const otherMenuId = useId();
  const otherMenuRef = useRef(null);

  // Modal chi tiết đơn
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const modalFeedbackRef = useRef(null);
  const ordersRequestSeqRef = useRef(0);

  // Dữ liệu hỗ trợ modal (ca mở, shipper)
  const [openShifts, setOpenShifts] = useState([]);
  const [shippers, setShippers] = useState([]);
  const [supportError, setSupportError] = useState('');

  // Nhập cân nặng inline: { [maDichVu]: string }
  const [weightInputs, setWeightInputs] = useState({});
  const [savingWeight, setSavingWeight] = useState('');

  // Thu tiền & Trả đồ + áp Voucher / Gói tháng (v2 Phase 2)
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [traDoNgay, setTraDoNgay] = useState(false);
  const [paying, setPaying] = useState(false);
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [applyingPromo, setApplyingPromo] = useState(false);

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
  const [settlingCodId, setSettlingCodId] = useState('');

  // Báo cáo sự cố
  const [showIncidentForm, setShowIncidentForm] = useState(false);
  const [incItem, setIncItem] = useState('');
  const [incReason, setIncReason] = useState('');
  const [incAmount, setIncAmount] = useState('0');
  const [savingInc, setSavingInc] = useState(false);

  // In phiếu K80
  const [printOpen, setPrintOpen] = useState(false);

  // Debounce từ khóa tìm kiếm 300ms + đồng bộ URL
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = keyword.trim();
      setDebouncedKeyword(trimmed);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (trimmed) next.set('q', trimmed);
          else next.delete('q');
          return next;
        },
        { replace: true }
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [keyword, setSearchParams]);

  const handleSelectTab = useCallback(
    (tabKey) => {
      setStatusFilter(tabKey);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('choCan');
          if (tabKey === 'Cần xử lý') next.delete('tab');
          else next.set('tab', tabKey);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const loadOrders = useCallback(
    async ({ targetPage = 1, append = false, signal } = {}) => {
      const reqSeq = ++ordersRequestSeqRef.current;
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
        if (reqSeq !== ordersRequestSeqRef.current) return;
        const items = Array.isArray(res?.items) ? res.items : [];
        setOrders((prev) => (append ? [...prev, ...items] : items));
        setPage(Number(res?.page || targetPage));
        setTotalOrders(Number(res?.total ?? items.length));
        setHasMore(Boolean(res?.hasMore));
        if (res?.counts) {
          setTabCounts(res.counts);
        }
        setLastUpdatedAt(new Date());
      } catch (err) {
        if (err?.name === 'AbortError' || reqSeq !== ordersRequestSeqRef.current) return;
        setError(err.message || 'Không thể tải danh sách đơn giặt.');
      } finally {
        if (reqSeq === ordersRequestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [statusFilter, debouncedKeyword, orders.length]
  );

  const loadSupportData = useCallback(async () => {
    const [shiftsRes, shippersRes] = await Promise.allSettled([
      api.get('/api/shifts/current', { skipCache: true }),
      api.get('/api/deliveries/shippers'),
    ]);

    const errors = [];
    if (shiftsRes.status === 'fulfilled') {
      const currentShifts = shiftsRes.value;
      const opening = Array.isArray(currentShifts)
        ? currentShifts
        : currentShifts
          ? [currentShifts]
          : [];
      setOpenShifts(opening);
      const todayShift = opening.find((s) => !s.LaCaQuaNgay);
      if (todayShift?.MaCaLamViec) {
        setSelectedShiftId(todayShift.MaCaLamViec);
      } else if (opening[0]?.MaCaLamViec) {
        setSelectedShiftId(opening[0].MaCaLamViec);
      } else {
        setSelectedShiftId('');
      }
    } else {
      errors.push(shiftsRes.reason?.message || 'Không tải được ca đang mở');
    }

    if (shippersRes.status === 'fulfilled') {
      setShippers(Array.isArray(shippersRes.value) ? shippersRes.value : []);
    } else {
      errors.push(shippersRes.reason?.message || 'Không tải được danh sách shipper');
    }

    setSupportError(errors.join(' • '));
  }, []);

  // R13: Cuộn & điều hướng focus về vùng phản hồi trong modal mỗi khi có lỗi hoặc thông báo mới
  useEffect(() => {
    if (!actionError && !actionSuccess) return undefined;
    const raf = requestAnimationFrame(() => {
      modalFeedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      if (actionError) {
        modalFeedbackRef.current?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [actionError, actionSuccess]);

  useEffect(() => {
    const controller = new AbortController();
    loadOrders({ targetPage: 1, append: false, signal: controller.signal });
    return () => controller.abort();
  }, [statusFilter, debouncedKeyword]);

  useEffect(() => {
    loadSupportData();
  }, [loadSupportData]);

  // Tự động cập nhật danh sách đơn mỗi 30 giây khi tab đang mở và không mở modal
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden || detail || printOpen || confirmState) return;
      loadOrders({ targetPage: 1, append: false });
    }, 30000);
    return () => clearInterval(timer);
  }, [detail, printOpen, confirmState, loadOrders]);

  // Đóng menu "Thao tác khác" khi click ra ngoài hoặc nhấn Escape (không đóng modal)
  useEffect(() => {
    if (!otherActionsOpen) return undefined;
    const handlePointerDown = (e) => {
      if (otherMenuRef.current && !otherMenuRef.current.contains(e.target)) {
        setOtherActionsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOtherActionsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [otherActionsOpen]);

  const openOrderDetail = useCallback(async (maDonGiat) => {
    setDetailLoading(true);
    setActionError('');
    setActionSuccess('');
    setShowDeliveryForm(false);
    setShowIncidentForm(false);
    setOtherActionsOpen(false);
    setTraDoNgay(false);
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
      setDelivCod(!data?.order?.MaHopDong && data?.order?.TrangThaiThanhToan !== 'Đã thanh toán');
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
    setOtherActionsOpen(false);
    setTraDoNgay(false);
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
    if (detail?.order?.MaBangKe) {
      setActionError('Đơn đã chốt bảng kê B2B, không thể sửa cân nặng.');
      return;
    }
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

  const executePayOrder = async () => {
    if (!detail?.order) return;
    if (detail.order.MaHopDong) {
      setActionError('Vui lòng thu tiền đơn B2B qua bảng kê công nợ.');
      setConfirmState(null);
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
      setConfirmState(null);
      setActionSuccess('Thanh toán đơn giặt thành công!');
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await Promise.all([openOrderDetail(detail.order.MaDonGiat), loadOrders()]);
    } catch (err) {
      setActionError(err.message);
      setConfirmState(null);
    } finally {
      setPaying(false);
    }
  };

  const handleApplyVoucher = async () => {
    if (!detail?.order || !voucherCodeInput.trim()) return;
    setApplyingPromo(true);
    setActionError('');
    setActionSuccess('');
    try {
      await api.post(
        `/api/loyalty/orders/${encodeURIComponent(detail.order.MaDonGiat)}/apply-voucher`,
        { maCode: voucherCodeInput.trim().toUpperCase() }
      );
      setVoucherCodeInput('');
      setActionSuccess('Đã áp dụng mã khuyến mãi thành công!');
      await Promise.all([openOrderDetail(detail.order.MaDonGiat), loadOrders()]);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setApplyingPromo(false);
    }
  };

  const handleApplyPackage = async () => {
    if (!detail?.order) return;
    setApplyingPromo(true);
    setActionError('');
    setActionSuccess('');
    try {
      await api.post(
        `/api/loyalty/orders/${encodeURIComponent(detail.order.MaDonGiat)}/apply-package`,
        {}
      );
      setActionSuccess('Đã khấu trừ Kg từ Gói giặt tháng của khách hàng!');
      await Promise.all([openOrderDetail(detail.order.MaDonGiat), loadOrders()]);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setApplyingPromo(false);
    }
  };

  const handlePayOrder = (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    if (!selectedShiftId) {
      setActionError('Chưa có Ca làm việc nào đang mở. Vui lòng mở ca trước khi thu tiền.');
      return;
    }
    const shiftObj = openShifts.find((s) => s.MaCaLamViec === selectedShiftId);
    setConfirmState({
      title: `Xác nhận thu tiền đơn ${detail.order.MaDonGiat}`,
      description:
        'Hệ thống sẽ ghi nhận thanh toán vào ca làm việc đã chọn và không thể hoàn tác trực tiếp.',
      confirmLabel: `Thu ${formatCurrency(detail.order.TongTienThanhToan)}`,
      variant: 'primary',
      details: [
        { label: 'Khách hàng', value: detail.order.TenKhachHang },
        { label: 'Hình thức', value: paymentMethod },
        {
          label: 'Ca ghi nhận',
          value: shiftObj ? `${shiftObj.TenCa} (${shiftObj.MaCaLamViec})` : selectedShiftId,
        },
        {
          label: 'Trạng thái sau thu',
          value: traDoNgay ? 'Đã trả hàng' : 'Giữ nguyên chờ trả',
        },
        {
          label: 'Tổng tiền thu',
          value: formatCurrency(detail.order.TongTienThanhToan),
          tone: 'emerald',
        },
      ],
      onConfirm: executePayOrder,
    });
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
          detail.order.MaHopDong || detail.order.TrangThaiThanhToan === 'Đã thanh toán' || delivLoaiLuot !== 'Giao trả tận nơi'
            ? false
            : delivCod,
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

  const handleSettleDeliveryCod = async (delivery, method = 'Tiền mặt') => {
    if (!detail?.order) return;
    if (!selectedShiftId) {
      setActionError('Vui lòng mở ca làm việc hôm nay trước khi quy tiền thu hộ COD vào ca.');
      return;
    }
    setSettlingCodId(delivery.MaYeuCauGiaoNhan);
    setActionError('');
    setActionSuccess('');
    try {
      await api.post(`/api/deliveries/${encodeURIComponent(delivery.MaYeuCauGiaoNhan)}/settle-cod`, {
        maCaLamViec: selectedShiftId,
        phuongThucThanhToan: method,
      });
      setActionSuccess(
        `Đã quy ${formatCurrency(delivery.SoTienCanThuHo)} COD (${method}) vào ca ${selectedShiftId}.`
      );
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await Promise.all([openOrderDetail(detail.order.MaDonGiat), loadOrders()]);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSettlingCodId('');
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

  const renderOrderCard = (order) => {
    const overdueDays =
      order.TrangThaiDon === 'Chờ trả hàng' ? getOverdueDays(order.ThoiDiemTao) : 0;
    const isPaid = order.TrangThaiThanhToan === 'Đã thanh toán';

    return (
      <div
        key={order.MaDonGiat}
        className={`relative overflow-hidden flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm shadow-sky-900/5 transition-[box-shadow,border-color] hover:shadow-md ${order.ConChoCanKg
            ? 'border-amber-300'
            : overdueDays >= 10
              ? 'border-rose-300'
              : 'border-border-subtle'
          }`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-0 top-0 bottom-0 w-1 ${order.ConChoCanKg
              ? 'bg-amber-ink'
              : overdueDays >= 10
                ? 'bg-danger-ink'
                : order.TrangThaiDon === 'Thực hiện dịch vụ'
                  ? 'bg-cyan-accent'
                  : isPaid
                    ? 'bg-emerald-ink'
                    : 'bg-primary'
            }`}
        />
        <div className="pl-1.5 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-sm font-bold text-primary font-data">
                {order.MaDonGiat}
              </span>
              <p className="text-base font-bold text-ink mt-0.5 truncate">
                {order.TenKhachHang}
              </p>
              <p className="text-xs font-medium text-slate-600 font-data">
                {order.SoDienThoaiKhach
                  ? `SĐT: ${order.SoDienThoaiKhach}`
                  : 'Khách vãng lai (chưa có SĐT)'}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-base font-extrabold text-ink font-data">
                {order.ConChoCanKg && Number(order.TongTienThanhToan) === 0
                  ? 'Chờ cân'
                  : formatCurrency(order.TongTienThanhToan)}
              </p>
              <p className="text-xs text-slate-600 font-data">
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
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-ink">
                <Scale aria-hidden="true" className="h-3 w-3" />
                Chờ cân
              </span>
            )}
            {overdueDays >= 10 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-danger-ink font-data">
                <AlertTriangle aria-hidden="true" className="h-3 w-3" />
                Quá hạn {overdueDays} ngày
              </span>
            )}
          </div>

          {order.GhiChu && (
            <p className="mt-2.5 rounded-lg bg-surface-subtle border border-border-soft px-2.5 py-1.5 text-xs text-slate-700 line-clamp-2">
              Ghi chú: {order.GhiChu}
            </p>
          )}
        </div>

        <div className="mt-4 pt-3 pl-1.5 border-t border-border-soft flex items-center gap-2">
          {order.ConChoCanKg && !order.MaBangKe ? (
            <button
              type="button"
              onClick={() => openOrderDetail(order.MaDonGiat)}
              className="evo-btn-amber flex-1 px-3 py-2"
            >
              <Scale aria-hidden="true" className="h-4 w-4" />
              Nhập cân nặng
            </button>
          ) : !isPaid && order.TrangThaiDon !== 'Đã hủy' ? (
            <button
              type="button"
              onClick={() => openOrderDetail(order.MaDonGiat)}
              className="evo-btn-primary flex-1 px-3 py-2"
            >
              {order.MaHopDong ? 'Chi tiết đơn B2B' : 'Chi tiết & Thu tiền'}
            </button>
          ) : order.TrangThaiDon === 'Chờ trả hàng' ? (
            <button
              type="button"
              onClick={() => openOrderDetail(order.MaDonGiat)}
              className="evo-btn-success flex-1 px-3 py-2"
            >
              Chi tiết &amp; Trả đồ
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openOrderDetail(order.MaDonGiat)}
              className="flex-1 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-sky-50 hover:text-primary transition-colors cursor-pointer"
            >
              Xem chi tiết
            </button>
          )}
        </div>
      </div>
    );
  };

  const kanbanWeightOrders = useMemo(
    () => filteredOrders.filter(isWaitingWeight),
    [filteredOrders]
  );

  const kanbanPickupOrders = useMemo(
    () => filteredOrders.filter((o) => isWaitingPickup(o) && !isWaitingWeight(o)),
    [filteredOrders]
  );

  const useStackedKanban =
    kanbanWeightOrders.length <= 1 && kanbanPickupOrders.length >= 2;

  return (
    <div className="space-y-5">
      {/* Thanh hành động đầu trang — gọn gàng trên mobile 375px, không lặp số đếm với hàng lọc (P2) */}
      <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-white p-4 sm:p-5 shadow-sm shadow-sky-900/5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-cyan-200/35 blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                EVO Laundry • Counter POS
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
                Quầy Tiếp Nhận &amp; Trả Đồ
              </h1>
            </div>
            {lastUpdatedAt && (
              <span className="text-xs font-medium text-slate-600 font-data lg:hidden shrink-0">
                {lastUpdatedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {lastUpdatedAt && (
              <span className="text-xs font-medium text-slate-600 font-data hidden lg:inline">
                Cập nhật lúc {lastUpdatedAt.toLocaleTimeString('vi-VN')}
              </span>
            )}
            <button
              type="button"
              onClick={() => loadOrders({ targetPage: 1, append: false })}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-sky-50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-4 w-4 ${loading || refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
              />
              <span>Làm mới</span>
            </button>

            <Link
              to="/pos/new"
              className="evo-btn-gradient group flex-1 sm:flex-initial justify-center gap-2.5 min-h-[44px] rounded-xl px-4 sm:px-5 py-2.5 shadow-md"
            >
              <Plus aria-hidden="true" className="h-5 w-5 stroke-[2.5] shrink-0" />
              <span className="text-sm sm:text-base font-extrabold tracking-tight">
                Lập đơn mới
              </span>
            </Link>
          </div>
        </div>
      </div>

      {/* Bộ lọc 4 tab trạng thái gọn nhẹ (không trùng lặp giữa các tab) */}
      <div className="rounded-2xl border border-border-subtle bg-white p-3.5 sm:p-4 shadow-sm shadow-sky-900/5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => {
              const count =
                tabCounts[tab.key] ?? orders.filter((o) => matchesStatusTab(o, tab.key)).length;
              const isTabActive = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={isTabActive}
                  onClick={() => handleSelectTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${isTabActive
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-surface-subtle text-slate-700 border border-border-subtle hover:bg-sky-50 hover:text-primary hover:border-sky-300'
                    }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-xs font-data ${isTabActive
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-800'
                      }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="search"
              name="posOrderFilter"
              autoComplete="off"
              aria-label="Lọc đơn giặt theo SĐT, tên khách hoặc mã đơn"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Lọc SĐT, tên khách, mã đơn…"
              className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-surface-subtle pl-9 pr-3 py-2 text-sm text-ink placeholder:text-slate-500 focus:border-primary focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-danger-ink"
        >
          {error}
        </div>
      )}

      {/* Danh sách đơn: Skeleton khi tải lần đầu, Kanban 2 cột (hoặc xếp tầng khi cột chờ cân ít) cho tab mặc định "Cần xử lý", lưới 3 cột cho các tab khác */}
      {loading && orders.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6" aria-busy="true">
          {[1, 2].map((col) => (
            <div key={col} className="rounded-2xl border border-border-subtle bg-white/70 p-4 space-y-3.5">
              <div className="h-8 w-44 rounded-lg bg-slate-200/70 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[1, 2].map((card) => (
                  <div key={card} className="h-44 rounded-2xl border border-border-subtle bg-white p-4 space-y-3">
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
        <div className="space-y-4">
          {useStackedKanban ? (
            <div className="space-y-5">
              {/* Dải ngang gọn: Chờ nhập cân nặng (khi <= 1 đơn và cột lấy hàng >= 2 đơn) */}
              <section className="rounded-2xl border border-border-subtle bg-white/80 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-ink border border-amber-200/80">
                      <Scale aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <h2 className="text-sm font-extrabold text-ink">
                      Chờ nhập cân nặng
                    </h2>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800 font-data">
                      {!debouncedKeyword && Number(tabCounts['Chờ cân Kg'] || 0) > kanbanWeightOrders.length
                        ? `Đang xem ${kanbanWeightOrders.length}/${tabCounts['Chờ cân Kg']}`
                        : kanbanWeightOrders.length}
                    </span>
                  </div>
                  {kanbanWeightOrders.length === 0 && (
                    <p className="text-xs font-medium text-slate-600">
                      Hiện không có đơn nào chờ nhập cân nặng.
                    </p>
                  )}
                </div>

                {kanbanWeightOrders.length === 1 && (() => {
                  const wOrder = kanbanWeightOrders[0];
                  return (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/40 px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
                        <span className="text-sm font-bold text-primary font-data">
                          {wOrder.MaDonGiat}
                        </span>
                        <span className="text-base font-bold text-ink truncate">
                          {wOrder.TenKhachHang}
                        </span>
                        <span className="text-xs font-medium text-slate-600 font-data">
                          {wOrder.SoDienThoaiKhach
                            ? `SĐT: ${wOrder.SoDienThoaiKhach}`
                            : 'Khách vãng lai'}
                        </span>
                        <span className="text-xs text-slate-600 font-data">
                          Hẹn: {formatDateTime(wOrder.ThoiGianHenTra)}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
                            wOrder.TrangThaiDon
                          )}`}
                        >
                          {wOrder.TrangThaiDon}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openOrderDetail(wOrder.MaDonGiat)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-ink px-4 py-2 text-sm font-bold text-white hover:bg-amber-800 transition-colors shrink-0 cursor-pointer"
                      >
                        <Scale aria-hidden="true" className="h-4 w-4" />
                        Nhập cân nặng
                      </button>
                    </div>
                  );
                })()}
              </section>

              {/* Mở rộng toàn chiều ngang: Chờ khách lấy hàng */}
              <section className="rounded-2xl border border-border-subtle bg-white/70 p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-ink border border-emerald-200/80">
                      <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <h2 className="text-sm font-extrabold text-ink">
                      Chờ khách lấy hàng
                    </h2>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800 font-data">
                    {!debouncedKeyword && Number(tabCounts['Chờ trả hàng'] || 0) > kanbanPickupOrders.length
                      ? `Đang hiển thị ${kanbanPickupOrders.length}/${tabCounts['Chờ trả hàng']}`
                      : kanbanPickupOrders.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {kanbanPickupOrders.map(renderOrderCard)}
                </div>
              </section>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Cột 1: Chờ nhập cân nặng */}
              <section className="rounded-2xl border border-border-subtle bg-white/70 p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-ink border border-amber-200/80">
                      <Scale aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <h2 className="text-sm font-extrabold text-ink">
                      Chờ nhập cân nặng
                    </h2>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800 font-data">
                    {!debouncedKeyword && Number(tabCounts['Chờ cân Kg'] || 0) > kanbanWeightOrders.length
                      ? `Đang xem ${kanbanWeightOrders.length}/${tabCounts['Chờ cân Kg']}`
                      : kanbanWeightOrders.length}
                  </span>
                </div>

                {kanbanWeightOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border-subtle bg-white/80 py-10 text-center text-sm text-slate-600">
                    Hiện không có đơn nào chờ nhập cân nặng.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3.5">
                    {kanbanWeightOrders.map(renderOrderCard)}
                  </div>
                )}
              </section>

              {/* Cột 2: Chờ khách lấy hàng */}
              <section className="rounded-2xl border border-border-subtle bg-white/70 p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-ink border border-emerald-200/80">
                      <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <h2 className="text-sm font-extrabold text-ink">
                      Chờ khách lấy hàng
                    </h2>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800 font-data">
                    {!debouncedKeyword && Number(tabCounts['Chờ trả hàng'] || 0) > kanbanPickupOrders.length
                      ? `Đang hiển thị ${kanbanPickupOrders.length}/${tabCounts['Chờ trả hàng']}`
                      : kanbanPickupOrders.length}
                  </span>
                </div>

                {kanbanPickupOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border-subtle bg-white/80 py-10 text-center text-sm text-slate-600">
                    {hasMore
                      ? 'Trang hiện tại đang ưu tiên đơn chờ cân. Bấm "Xem thêm đơn" bên dưới để tải tiếp đơn chờ trả.'
                      : 'Hiện không có đơn nào đang chờ khách lấy hàng.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3.5">
                    {kanbanPickupOrders.map(renderOrderCard)}
                  </div>
                )}
              </section>
            </div>
          )}

          {totalOrders > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1">
              <p className="text-xs font-medium text-slate-600 font-data">
                Đang hiển thị {orders.length} / {totalOrders} đơn thuộc nhóm “Cần xử lý”
              </p>
              {hasMore && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => loadOrders({ targetPage: page + 1, append: true })}
                  className="inline-flex items-center justify-center gap-2 min-h-[40px] rounded-full border border-border-subtle bg-white px-5 py-2 text-xs font-bold text-primary hover:bg-sky-50 disabled:opacity-60 shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {loadingMore
                    ? 'Đang tải thêm…'
                    : `Xem thêm đơn (${orders.length} / ${totalOrders})`}
                </button>
              )}
            </div>
          )}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-white p-10 text-center text-sm text-slate-600">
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
                className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-white px-5 py-2 text-xs font-bold text-primary hover:bg-sky-50 disabled:opacity-60 shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
      <Modal
        open={Boolean(detail || detailLoading)}
        onClose={closeDetail}
        maxWidth="max-w-4xl"
        title={detail?.order ? `Đơn giặt ${detail.order.MaDonGiat}` : 'Đang tải đơn…'}
        subtitle={
          detail?.order
            ? `Khách: ${detail.order.TenKhachHang} • ${detail.order.SoDienThoaiKhach
              ? `SĐT: ${detail.order.SoDienThoaiKhach}`
              : 'Khách vãng lai'
            } • Tạo lúc: ${formatDateTime(detail.order.ThoiDiemTao)}`
            : undefined
        }
        headerRight={
          detail?.order ? (
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="evo-btn-secondary py-1.5 text-xs"
            >
              <Printer aria-hidden="true" className="h-4 w-4" />
              In K80
            </button>
          ) : null
        }
      >
        {detailLoading ? (
          <div className="p-12 text-center text-sm text-slate-600">
            Đang tải chi tiết đơn giặt…
          </div>
        ) : (
          detail?.order && (
            <div className="p-5 space-y-5">
              {(actionError || actionSuccess) && (
                <div ref={modalFeedbackRef} tabIndex={-1} className="space-y-2 focus:outline-none">
                  {actionError && (
                    <div
                      role="alert"
                      aria-live="assertive"
                      className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-medium text-danger-ink"
                    >
                      {actionError}
                    </div>
                  )}
                  {actionSuccess && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-ink flex items-center gap-2"
                    >
                      <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                      {actionSuccess}
                    </div>
                  )}
                </div>
              )}

              {supportError && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-ink flex flex-wrap items-center justify-between gap-2"
                >
                  <span>Cảnh báo dữ liệu hỗ trợ: {supportError}</span>
                  <button
                    type="button"
                    onClick={loadSupportData}
                    className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-bold text-amber-ink hover:bg-amber-100 cursor-pointer"
                  >
                    Tải lại
                  </button>
                </div>
              )}

              {/* Thanh trạng thái & chuyển bước theo state machine (đồng bộ ma trận SQL R03/R04) */}
              {(() => {
                const stNow = detail.order.TrangThaiDon;
                const steps = ['Nhận đồ', 'Thực hiện dịch vụ', 'Chờ trả hàng', 'Đã trả hàng'];
                const curStepIdx = steps.indexOf(stNow);
                const isCancelled = stNow === 'Đã hủy';
                const isReturned = stNow === 'Đã trả hàng';
                const hasDeliveredDropoff = (detail.deliveries || []).some(
                  (d) =>
                    d.LoaiLuot === 'Giao trả tận nơi' &&
                    d.TrangThaiGiaoNhan === 'Giao thành công'
                );
                const hasDeliveredPendingCod =
                  detail.order.TrangThaiThanhToan !== 'Đã thanh toán' &&
                  (detail.deliveries || []).some(
                    (d) =>
                      d.LoaiLuot === 'Giao trả tận nơi' &&
                      d.TrangThaiGiaoNhan === 'Giao thành công' &&
                      Number(d.SoTienCanThuHo) > 0
                  );

                let nextStep = null;
                if (stNow === 'Nhận đồ' || stNow === 'Mới tạo') {
                  nextStep = {
                    status: 'Thực hiện dịch vụ',
                    label: 'Bước tiếp theo: Thực hiện dịch vụ',
                    disabled: false,
                  };
                } else if (stNow === 'Thực hiện dịch vụ') {
                  nextStep = {
                    status: 'Chờ trả hàng',
                    label: 'Bước tiếp theo: Chờ trả hàng',
                    disabled: Boolean(detail.order.ConChoCanKg),
                    reason: detail.order.ConChoCanKg
                      ? 'Cần nhập đủ số Kg cho mọi dịch vụ trước khi chuyển Chờ trả hàng'
                      : '',
                  };
                } else if (stNow === 'Chờ trả hàng') {
                  const notPaid = detail.order.TrangThaiThanhToan !== 'Đã thanh toán'
                    && !(detail.order.MaHopDong && detail.order.TrangThaiThanhToan === 'Ghi nợ B2B');
                  nextStep = {
                    status: 'Đã trả hàng',
                    label: 'Bước tiếp theo: Đã trả hàng',
                    disabled: Boolean(detail.order.ConChoCanKg) || notPaid,
                    reason: detail.order.ConChoCanKg
                      ? 'Cần nhập đủ số Kg trước khi trả hàng'
                      : hasDeliveredPendingCod
                        ? 'Đơn đã giao COD — vui lòng Quy tiền thu hộ vào ca bên dưới để hoàn tất trả hàng'
                        : notPaid
                          ? 'Cần thu tiền thanh toán trước khi xác nhận Đã trả hàng'
                          : '',
                  };
                }

                // R04: Chỉ cho phép các bước tiến hợp lệ theo state-machine SQL (không đi lùi, không hủy khi đã thanh toán/giao xong)
                const otherSteps = [];
                if (!isCancelled && !isReturned) {
                  if (stNow === 'Nhận đồ' && !detail.order.ConChoCanKg) {
                    otherSteps.push('Chờ trả hàng');
                  }
                  if (
                    (detail.order.TrangThaiThanhToan === 'Đã thanh toán'
                      || (detail.order.MaHopDong && detail.order.TrangThaiThanhToan === 'Ghi nợ B2B')) &&
                    !detail.order.ConChoCanKg &&
                    nextStep?.status !== 'Đã trả hàng'
                  ) {
                    otherSteps.push('Đã trả hàng');
                  }
                  if (detail.order.TrangThaiThanhToan !== 'Đã thanh toán' && !hasDeliveredDropoff && !detail.order.MaBangKe) {
                    otherSteps.push('Đã hủy');
                  }
                }

                return (
                  <div className="rounded-xl border border-border-subtle bg-surface-subtle p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${getOrderStatusBadge(
                            stNow
                          )}`}
                        >
                          {stNow}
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
                        {hasDeliveredPendingCod && (
                          <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-bold text-amber-ink">
                            Đã giao · Chờ bàn giao COD
                          </span>
                        )}
                      </div>

                      {!isCancelled && (
                        <div className="flex flex-wrap items-center gap-2">
                          {nextStep && (
                            <button
                              type="button"
                              disabled={nextStep.disabled}
                              title={nextStep.reason || nextStep.label}
                              onClick={() =>
                                handleChangeStatus(detail.order.MaDonGiat, nextStep.status)
                              }
                              className="evo-btn-primary px-3 py-1.5 text-xs"
                            >
                              {nextStep.label}
                            </button>
                          )}

                          {otherSteps.length > 0 && (
                            <div ref={otherMenuRef} className="relative">
                              <button
                                type="button"
                                aria-haspopup="menu"
                                aria-expanded={otherActionsOpen}
                                aria-controls={otherMenuId}
                                onClick={() => setOtherActionsOpen((v) => !v)}
                                className="evo-btn-secondary px-3 py-1.5 text-xs"
                              >
                                Thao tác khác
                              </button>
                              {otherActionsOpen && (
                                <div
                                  id={otherMenuId}
                                  role="menu"
                                  aria-label="Thao tác chuyển trạng thái khác"
                                  className="absolute right-0 mt-1.5 w-48 rounded-xl border border-border-subtle bg-white p-1.5 shadow-lg z-20 space-y-1"
                                >
                                  {otherSteps.map((st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOtherActionsOpen(false);
                                        if (st === 'Đã hủy') {
                                          setConfirmState({
                                            title: `Hủy đơn giặt ${detail.order.MaDonGiat}?`,
                                            description:
                                              'Đơn sẽ chuyển sang trạng thái Đã hủy. Vui lòng xác nhận nếu khách đã đổi ý hoặc lập nhầm đơn.',
                                            confirmLabel: 'Xác nhận hủy đơn',
                                            variant: 'danger',
                                            details: [
                                              { label: 'Khách hàng', value: detail.order.TenKhachHang },
                                              {
                                                label: 'Tổng tiền hiện tại',
                                                value: formatCurrency(detail.order.TongTienThanhToan),
                                              },
                                            ],
                                            onConfirm: async () => {
                                              setConfirmState(null);
                                              await handleChangeStatus(detail.order.MaDonGiat, 'Đã hủy');
                                            },
                                          });
                                        } else {
                                          handleChangeStatus(detail.order.MaDonGiat, st);
                                        }
                                      }}
                                      className={`w-full text-left min-h-[32px] rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${st === 'Đã hủy'
                                          ? 'text-danger-ink hover:bg-rose-50'
                                          : 'text-slate-700 hover:bg-sky-50 hover:text-primary'
                                        }`}
                                    >
                                      Chuyển: {st}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Stepper tiến trình 4 bước */}
                    {!isCancelled && (
                      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-border-soft">
                        {steps.map((stepLabel, idx) => {
                          const done = curStepIdx > idx || stNow === 'Đã trả hàng';
                          const current = curStepIdx === idx && stNow !== 'Đã trả hàng';
                          return (
                            <li
                              key={stepLabel}
                              className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold ${current
                                  ? 'bg-sky-50 text-primary border border-sky-200'
                                  : done
                                    ? 'text-emerald-ink'
                                    : 'text-slate-600'
                                }`}
                            >
                              <span
                                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${current
                                    ? 'bg-primary text-white'
                                    : done
                                      ? 'bg-emerald-ink text-white'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                              >
                                {idx + 1}
                              </span>
                              <span className="truncate">{stepLabel}</span>
                            </li>
                          );
                        })}
                      </ol>
                    )}

                    {nextStep?.disabled && nextStep.reason && (
                      <p className="text-xs font-medium text-amber-ink">
                        * {nextStep.reason}
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Bảng chi tiết dịch vụ & Nhập cân nặng sau giặt */}
              <div className="rounded-xl border border-border-subtle overflow-hidden">
                <div className="bg-surface-subtle px-4 py-2.5 border-b border-border-subtle flex items-center justify-between">
                  <h3 className="text-sm font-bold text-ink">
                    Chi tiết dịch vụ &amp; Cân khối lượng sau giặt
                  </h3>
                  <span className="text-xs text-slate-600 font-data">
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
                      item.MucGiaToiThieuApDung ?? item.MucGiaToiThieu,
                      item.DonViTinh
                    );
                    const hasDeliveredDropoff = (detail.deliveries || []).some(
                      (d) =>
                        d.LoaiLuot === 'Giao trả tận nơi' &&
                        d.TrangThaiGiaoNhan === 'Giao thành công'
                    );
                    const canEditWeight =
                      isKg &&
                      !detail.order.MaBangKe &&
                      detail.order.TrangThaiThanhToan !== 'Đã thanh toán' &&
                      detail.order.TrangThaiDon !== 'Đã hủy' &&
                      detail.order.TrangThaiDon !== 'Đã trả hàng' &&
                      !hasDeliveredDropoff;
                    const weightInputId = `weight-${item.MaDichVu}`;

                    return (
                      <div
                        key={item.MaDichVu}
                        className={`p-4 flex flex-wrap items-center justify-between gap-3 ${isWaiting ? 'bg-amber-50/40' : 'bg-white'
                          }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-ink">
                              {item.TenDichVu}
                            </span>
                            {isWaiting && (
                              <span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-xs font-bold text-amber-ink">
                                Chờ cân
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 font-data">
                            {formatCurrency(item.DonGiaApDung)}/{item.DonViTinh}
                            {(item.MucGiaToiThieuApDung ?? item.MucGiaToiThieu) > 0 &&
                              ` • Giá sàn đã chốt ${formatCurrency(item.MucGiaToiThieuApDung ?? item.MucGiaToiThieu)}`}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          {canEditWeight ? (
                            <div className="flex items-center gap-2">
                              <label htmlFor={weightInputId} className="sr-only">
                                Số Kg cho {item.TenDichVu}
                              </label>
                              <input
                                id={weightInputId}
                                name={`weight_${item.MaDichVu}`}
                                type="number"
                                min="0.1"
                                step="0.1"
                                autoComplete="off"
                                value={weightInputs[item.MaDichVu] ?? ''}
                                onChange={(e) =>
                                  setWeightInputs((prev) => ({
                                    ...prev,
                                    [item.MaDichVu]: e.target.value,
                                  }))
                                }
                                placeholder="Số Kg…"
                                className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-ink focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                              />
                              <button
                                type="button"
                                disabled={savingWeight === item.MaDichVu}
                                onClick={() =>
                                  handleSaveWeight(detail.order.MaDonGiat, item)
                                }
                                className="evo-btn-primary px-3 py-1.5 text-xs"
                              >
                                {savingWeight === item.MaDichVu
                                  ? 'Đang lưu…'
                                  : 'Lưu cân nặng'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-sm font-semibold text-slate-700 font-data">
                              {item.SoLuong} {item.DonViTinh}
                            </span>
                          )}

                          <div className="min-w-[95px] text-right font-data">
                            <p className="text-sm font-extrabold text-primary">
                              {canEditWeight && inputVal > 0
                                ? formatCurrency(previewTotal)
                                : isWaiting
                                  ? '0đ'
                                  : formatCurrency(item.ThanhTien)}
                            </p>
                            {canEditWeight &&
                              inputVal > 0 &&
                              inputVal * item.DonGiaApDung < (item.MucGiaToiThieuApDung ?? item.MucGiaToiThieu) && (
                                <p className="text-xs font-semibold text-amber-ink">
                                  Áp giá sàn
                                </p>
                              )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="bg-surface-subtle px-4 py-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-slate-700 font-data">
                    Tiền dịch vụ:{' '}
                    <strong className="text-ink">
                      {formatCurrency(detail.order.TongTienDichVu)}
                    </strong>{' '}
                    • Phí ship:{' '}
                    <strong className="text-ink">
                      {formatCurrency(detail.order.TongPhiGiaoNhan)}
                    </strong>
                  </span>
                  <span className="text-base font-extrabold text-primary font-data">
                    Tổng thanh toán: {formatCurrency(detail.order.TongTienThanhToan)}
                  </span>
                </div>
              </div>

              {/* Thu tiền & Trả đồ */}
              {detail.order.MaHopDong && (
                <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
                  <p className="font-bold">Đơn hợp đồng B2B · {detail.order.MaHopDong}</p>
                  <p>{detail.order.MaBangKe
                    ? `Đã chốt bảng kê ${detail.order.MaBangKe}. Chi tiết và cân nặng đã khóa.`
                    : 'Thu tiền qua bảng kê công nợ, không thu riêng tại đơn giặt.'}</p>
                  <Link to="../b2b" className="mt-2 inline-block font-semibold underline">Mở hợp đồng và công nợ B2B</Link>
                </div>
              )}
              {detail.order.TrangThaiThanhToan !== 'Đã thanh toán' &&
                !detail.order.MaHopDong &&
                detail.order.TrangThaiDon !== 'Đã hủy' && (() => {
                  const deliveredCodItem = (detail.deliveries || []).find(
                    (d) =>
                      d.TrangThaiGiaoNhan === 'Giao thành công' &&
                      Number(d.SoTienCanThuHo) > 0
                  );
                  if (deliveredCodItem) {
                    return (
                      <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Truck aria-hidden="true" className="h-5 w-5 text-amber-ink" />
                            <h3 className="text-sm font-bold text-amber-ink">
                              Đơn đã được Shipper thu hộ COD — Cần quy vào ca
                            </h3>
                          </div>
                          <span className="text-sm font-extrabold text-primary font-data">
                            {formatCurrency(deliveredCodItem.SoTienCanThuHo)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700">
                          Shipper <strong>{deliveredCodItem.TenNhanVienGiaoHang || 'Chưa gán'}</strong> đã xác nhận{' '}
                          <strong>Giao thành công</strong> ({deliveredCodItem.MaYeuCauGiaoNhan}). Không thể thu tiền tại quầy — vui lòng quy khoản COD này vào ca đang mở.
                        </p>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={settlingCodId === deliveredCodItem.MaYeuCauGiaoNhan}
                            onClick={() => handleSettleDeliveryCod(deliveredCodItem, 'Tiền mặt')}
                            className="evo-btn-primary min-h-[34px] px-3.5 py-1.5 text-xs"
                          >
                            {settlingCodId === deliveredCodItem.MaYeuCauGiaoNhan
                              ? 'Đang quy…'
                              : 'Quy tiền mặt vào ca'}
                          </button>
                          <button
                            type="button"
                            disabled={settlingCodId === deliveredCodItem.MaYeuCauGiaoNhan}
                            onClick={() => handleSettleDeliveryCod(deliveredCodItem, 'Chuyển khoản')}
                            className="evo-btn-secondary min-h-[34px] px-3.5 py-1.5 text-xs"
                          >
                            Xác nhận CK
                          </button>
                        </div>
                      </div>
                    );
                  }
                  return (
                  <form
                    onSubmit={handlePayOrder}
                    className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <Banknote aria-hidden="true" className="h-5 w-5 text-emerald-ink" />
                      <h3 className="text-sm font-bold text-emerald-950">
                        Thu tiền &amp; Xác nhận trả đồ (Không cho ghi nợ)
                      </h3>
                    </div>

                    {/* Khấu trừ Gói tháng & Áp mã Voucher trước khi thanh toán (v2 Phase 2) */}
                    <div className="rounded-lg border border-sky-200 bg-white/90 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-primary">
                          Ưu đãi Thành viên &amp; Gói giặt tháng
                        </span>
                        <div className="flex flex-wrap gap-2 font-data">
                          {Number(detail.order.SoTienGiamTuGoi || 0) > 0 && (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-bold text-emerald-ink">
                              Gói tháng: -{formatCurrency(detail.order.SoTienGiamTuGoi)}
                            </span>
                          )}
                          {Number(detail.order.SoTienGiamKhuyenMai || 0) > 0 && (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-bold text-emerald-ink">
                              Voucher: -{formatCurrency(detail.order.SoTienGiamKhuyenMai)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={voucherCodeInput}
                          onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                          placeholder="Nhập mã Voucher (VD: EVOCHAO15K)…"
                          className="evo-input min-h-[36px] flex-1 min-w-[160px] font-mono text-xs uppercase"
                        />
                        <button
                          type="button"
                          disabled={applyingPromo || !voucherCodeInput.trim()}
                          onClick={handleApplyVoucher}
                          className="evo-btn-secondary min-h-[36px] px-3 py-1 text-xs"
                        >
                          Áp mã
                        </button>
                        <button
                          type="button"
                          disabled={applyingPromo}
                          onClick={handleApplyPackage}
                          className="evo-btn-secondary min-h-[36px] px-3 py-1 text-xs"
                        >
                          Khấu trừ Gói kg
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="pos-pay-method"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Phương thức thanh toán
                        </label>
                        <select
                          id="pos-pay-method"
                          name="paymentMethod"
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-ink"
                        >
                          <option value="Tiền mặt">Tiền mặt (vào két ca)</option>
                          <option value="Chuyển khoản">
                            Chuyển khoản (tài khoản Chủ tiệm)
                          </option>
                          <option value="Ví thành viên">
                            Ví thành viên (khấu trừ số dư ví khách)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="pos-pay-shift"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Ca làm việc ghi nhận
                        </label>
                        <select
                          id="pos-pay-shift"
                          name="selectedShiftId"
                          value={selectedShiftId}
                          onChange={(e) => setSelectedShiftId(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-ink"
                        >
                          {openShifts.length === 0 ? (
                            <option value="">-- Chưa có ca mở --</option>
                          ) : (
                            openShifts.map((s) => (
                              <option key={s.MaCaLamViec} value={s.MaCaLamViec}>
                                {s.TenCa} ({s.TenNhanVienTrucCa})
                                {s.LaCaQuaNgay ? ' [Ca ngày cũ chưa chốt]' : ''}
                              </option>
                            ))
                          )}
                        </select>
                        {openShifts.some(
                          (s) => s.MaCaLamViec === selectedShiftId && s.LaCaQuaNgay
                        ) && (
                          <p className="mt-1 text-xs font-semibold text-amber-ink">
                            Ca này thuộc ngày cũ chưa chốt — cần chốt và mở ca hôm nay tại Mở &amp; Chốt ca.
                          </p>
                        )}
                      </div>

                      <div className="flex items-end">
                        <label
                          htmlFor="pos-pay-return-now"
                          className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 w-full cursor-pointer"
                        >
                          <input
                            id="pos-pay-return-now"
                            name="traDoNgay"
                            type="checkbox"
                            checked={traDoNgay}
                            onChange={(e) => setTraDoNgay(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-emerald-ink"
                          />
                          Trả đồ ngay (Đã trả hàng)
                        </label>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={paying || detail.order.ConChoCanKg}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                        {paying
                          ? 'Đang xử lý…'
                          : detail.order.ConChoCanKg
                            ? 'Cần nhập đủ số Kg trước khi thu tiền'
                            : `Xác nhận Thu ${formatCurrency(
                              detail.order.TongTienThanhToan
                            )}`}
                      </button>
                    </div>
                  </form>
                  );
                })()}

              {/* Giao nhận tận nơi & Sự cố */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Lịch sử giao nhận + nút tạo lượt mới */}
                <div className="rounded-xl border border-border-subtle p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
                      <Truck aria-hidden="true" className="h-4 w-4 text-primary" />
                      Giao nhận tận nơi ({(detail.deliveries || []).length})
                    </h3>
                    {detail.order.TrangThaiThanhToan === 'Đã thanh toán' ||
                    detail.order.MaBangKe ||
                    detail.order.TrangThaiDon === 'Đã hủy' ? (
                      <span className="text-xs font-semibold text-emerald-ink">
                        {detail.order.MaBangKe ? 'Đã chốt bảng kê' : detail.order.TrangThaiDon === 'Đã hủy'
                          ? 'Đơn đã hủy'
                          : 'Đã thanh toán'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowDeliveryForm((v) => !v)}
                        className="min-h-[36px] py-1 px-2 rounded-lg text-xs font-semibold text-primary hover:bg-sky-50 hover:underline cursor-pointer"
                      >
                        {showDeliveryForm ? 'Đóng form' : '+ Tạo lượt giao/lấy (+20k)'}
                      </button>
                    )}
                  </div>

                  {showDeliveryForm &&
                    !detail.order.MaBangKe &&
                    detail.order.TrangThaiThanhToan !== 'Đã thanh toán' &&
                    detail.order.TrangThaiDon !== 'Đã hủy' && (
                    <form
                      onSubmit={handleCreateDelivery}
                      className="rounded-xl bg-surface-subtle p-3 space-y-2.5 border border-border-subtle"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <label htmlFor="pos-deliv-type" className="sr-only">
                          Loại lượt giao nhận
                        </label>
                        <select
                          id="pos-deliv-type"
                          name="delivLoaiLuot"
                          value={delivLoaiLuot}
                          onChange={(e) => setDelivLoaiLuot(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink"
                        >
                          <option value="Giao trả tận nơi">Giao trả tận nơi</option>
                          <option value="Lấy đồ tận nơi">Lấy đồ tận nơi</option>
                        </select>
                        <label htmlFor="pos-deliv-shipper" className="sr-only">
                          Chọn nhân viên giao hàng
                        </label>
                        <select
                          id="pos-deliv-shipper"
                          name="delivShipper"
                          value={delivShipper}
                          onChange={(e) => setDelivShipper(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-ink"
                        >
                          <option value="">-- Chọn Shipper --</option>
                          {shippers.map((s) => (
                            <option key={s.MaNhanVien} value={s.MaNhanVien}>
                              {s.HoTen}
                            </option>
                          ))}
                        </select>
                      </div>
                      <label htmlFor="pos-deliv-addr" className="sr-only">
                        Địa chỉ lấy hoặc giao đồ
                      </label>
                      <input
                        id="pos-deliv-addr"
                        name="delivAddress"
                        type="text"
                        required
                        autoComplete="off"
                        value={delivAddress}
                        onChange={(e) => setDelivAddress(e.target.value)}
                        placeholder="VD: 18 Nguyễn Huệ, Vĩnh Ninh, TP. Huế…"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-ink"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label htmlFor="pos-deliv-phone" className="sr-only">
                            Số điện thoại nhận đồ
                          </label>
                          <input
                            id="pos-deliv-phone"
                            name="delivPhone"
                            type="tel"
                            required
                            autoComplete="off"
                            value={delivPhone}
                            onChange={(e) => setDelivPhone(e.target.value)}
                            placeholder="0905 xxx xxx…"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-ink"
                          />
                        </div>
                        <div>
                          <label htmlFor="pos-deliv-time" className="sr-only">
                            Thời gian hẹn
                          </label>
                          <VnDateTimeInput
                            id="pos-deliv-time"
                            name="delivTime"
                            required
                            compact
                            value={delivTime}
                            onChange={setDelivTime}
                          />
                          <p className="mt-1 text-xs text-slate-600 font-data">
                            Chuẩn VN:{' '}
                            <span className="font-semibold text-ink">
                              {formatVnDateTimeHint(delivTime)}
                            </span>
                          </p>
                        </div>
                      </div>
                      {(() => {
                        const hasExistingCod = (detail.deliveries || []).some(
                          (d) => Number(d.SoTienCanThuHo) > 0
                        );
                        const isPickupLeg = delivLoaiLuot !== 'Giao trả tận nơi';
                        const codDisabled =
                          Boolean(detail.order.MaHopDong) ||
                          isPickupLeg ||
                          detail.order.TrangThaiThanhToan === 'Đã thanh toán' ||
                          hasExistingCod;
                        return (
                          <label htmlFor="pos-deliv-cod" className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                            <input
                              id="pos-deliv-cod"
                              name="delivCod"
                              type="checkbox"
                              disabled={codDisabled}
                              checked={codDisabled ? false : delivCod}
                              onChange={(e) => setDelivCod(e.target.checked)}
                            />
                            {isPickupLeg
                              ? 'Lượt lấy đồ tận nơi không bật thu hộ COD'
                              : detail.order.MaHopDong
                              ? 'Đơn B2B thu qua bảng kê công nợ, không thu COD riêng'
                              : detail.order.TrangThaiThanhToan === 'Đã thanh toán'
                              ? 'Đơn đã thanh toán → COD tự động = 0đ'
                              : hasExistingCod
                                ? 'Đơn đã có lượt giữ COD → lượt này không thu hộ'
                                : 'Shipper thu hộ tiền đơn khi giao'}
                          </label>
                        );
                      })()}
                      <label htmlFor="pos-deliv-note" className="sr-only">
                        Ghi chú giao nhận
                      </label>
                      <input
                        id="pos-deliv-note"
                        name="delivNote"
                        type="text"
                        autoComplete="off"
                        value={delivNote}
                        onChange={(e) => setDelivNote(e.target.value)}
                        placeholder="Ghi chú giao nhận…"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-ink"
                      />
                      <button
                        type="submit"
                        disabled={savingDeliv}
                        className="evo-btn-primary w-full py-1.5 text-xs"
                      >
                        {savingDeliv ? 'Đang tạo…' : 'Xác nhận tạo lượt giao nhận'}
                      </button>
                    </form>
                  )}

                  {(detail.deliveries || []).length === 0 ? (
                    <p className="text-xs text-slate-600">
                      Chưa có yêu cầu giao nhận tận nơi cho đơn này.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detail.deliveries.map((d) => (
                        <div
                          key={d.MaYeuCauGiaoNhan}
                          className="rounded-lg bg-surface-subtle p-2.5 text-xs border border-border-soft"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800">{d.LoaiLuot}</span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${getDeliveryStatusBadge(
                                d.TrangThaiGiaoNhan
                              )}`}
                            >
                              {d.TrangThaiGiaoNhan}
                            </span>
                          </div>
                          <p className="text-slate-700 mt-1">{d.DiaChiLayGiao}</p>
                          <p className="text-slate-600 mt-0.5 font-data">
                            Phí: {formatCurrency(d.PhiGiaoNhan)} • Thu hộ:{' '}
                            <strong>{formatCurrency(d.SoTienCanThuHo)}</strong> • Shipper:{' '}
                            {d.TenNhanVienGiaoHang || 'Chưa gán'}
                          </p>
                          {d.TrangThaiGiaoNhan === 'Giao thành công' &&
                            Number(d.SoTienCanThuHo) > 0 &&
                            detail.order.TrangThaiThanhToan === 'Chưa thanh toán' && (
                              <div className="mt-2 pt-2 border-t border-amber-200 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-amber-ink">
                                  Shipper đã giao — chờ quy {formatCurrency(d.SoTienCanThuHo)} COD vào ca
                                </span>
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={settlingCodId === d.MaYeuCauGiaoNhan}
                                    onClick={() => handleSettleDeliveryCod(d, 'Tiền mặt')}
                                    className="evo-btn-primary min-h-[36px] px-3 py-1.5 text-xs"
                                  >
                                    {settlingCodId === d.MaYeuCauGiaoNhan
                                      ? 'Đang quy…'
                                      : 'Quy tiền mặt vào ca'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={settlingCodId === d.MaYeuCauGiaoNhan}
                                    onClick={() => handleSettleDeliveryCod(d, 'Chuyển khoản')}
                                    className="evo-btn-secondary min-h-[36px] px-3 py-1.5 text-xs"
                                  >
                                    Xác nhận CK
                                  </button>
                                </div>
                              </div>
                            )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sự cố bồi thường */}
                <div className="rounded-xl border border-border-subtle p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
                      <AlertTriangle aria-hidden="true" className="h-4 w-4 text-amber-ink" />
                      Sự cố hư hỏng ({(detail.incidents || []).length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowIncidentForm((v) => !v)}
                      className="min-h-[36px] py-1 px-2 rounded-lg text-xs font-semibold text-amber-ink hover:bg-amber-50 hover:underline cursor-pointer"
                    >
                      {showIncidentForm ? 'Đóng form' : '+ Báo cáo sự cố'}
                    </button>
                  </div>

                  {showIncidentForm && (
                    <form
                      onSubmit={handleCreateIncident}
                      className="rounded-xl bg-amber-50/70 p-3 space-y-2.5 border border-amber-300"
                    >
                      <p className="text-xs font-medium text-amber-900">
                        Giới hạn bồi thường tối đa 10x tiền dịch vụ:{' '}
                        <strong className="font-data">
                          {formatCurrency(Number(detail.order.TongTienDichVu) * 10)}
                        </strong>
                      </p>
                      <label htmlFor="pos-inc-item" className="sr-only">
                        Hạng mục hư hỏng
                      </label>
                      <input
                        id="pos-inc-item"
                        name="incItem"
                        type="text"
                        required
                        autoComplete="off"
                        value={incItem}
                        onChange={(e) => setIncItem(e.target.value)}
                        placeholder="Hạng mục hư hỏng (VD: Áo sơ mi trắng)…"
                        className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-ink"
                      />
                      <label htmlFor="pos-inc-reason" className="sr-only">
                        Mô tả nguyên nhân sự cố
                      </label>
                      <textarea
                        id="pos-inc-reason"
                        name="incReason"
                        rows={2}
                        required
                        value={incReason}
                        onChange={(e) => setIncReason(e.target.value)}
                        placeholder="Mô tả nguyên nhân…"
                        className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-ink"
                      />
                      <div>
                        <label
                          htmlFor="pos-inc-amount"
                          className="block text-xs font-semibold text-slate-700 mb-0.5"
                        >
                          Đề xuất mức bồi thường (VNĐ)
                        </label>
                        <MoneyInput
                          id="pos-inc-amount"
                          name="incAmount"
                          required
                          value={incAmount}
                          onChange={setIncAmount}
                          className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-base sm:text-sm font-semibold font-data text-ink"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={savingInc}
                        className="evo-btn-amber w-full py-1.5 text-xs"
                      >
                        {savingInc ? 'Đang gửi…' : 'Gửi hồ sơ sự cố (Chờ Chủ tiệm duyệt)'}
                      </button>
                    </form>
                  )}

                  {(detail.incidents || []).length === 0 ? (
                    <p className="text-xs text-slate-600">
                      Đơn hàng không có sự cố hư hỏng nào được ghi nhận.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detail.incidents.map((sc) => (
                        <div
                          key={sc.MaSuCo}
                          className="rounded-lg bg-surface-subtle p-2.5 text-xs border border-border-soft"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800">
                              {sc.HangMucHuHong}
                            </span>
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-ink">
                              {sc.TrangThaiXuLy}
                            </span>
                          </div>
                          <p className="text-slate-600 mt-1">{sc.MoTaNguyenNhan}</p>
                          <p className="text-slate-800 font-semibold mt-0.5 font-data">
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
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={confirmState?.onConfirm}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        details={confirmState?.details || []}
        confirmLabel={confirmState?.confirmLabel || 'Xác nhận'}
        variant={confirmState?.variant || 'primary'}
        loading={paying}
      />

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
