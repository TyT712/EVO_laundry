import { targetPath } from '../../config/appTarget';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  Plus,
  Printer,
  Scale,
  Search,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import { EmptyState, PageLoader } from '../../components/PageState';
import ReceiptPrintModal from '../../components/ReceiptPrintModal';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDateTime,
  getDeliveryStatusBadge,
  getOrderStatusBadge,
  getPaymentStatusBadge,
} from '../../utils/format';

const TABS = ['Đang xử lý', 'Chờ cân Kg', 'Chờ trả hàng', 'Lịch sử'];
// Chỉ 3 tab đang vận hành mới hiện bộ đếm; tab Lịch sử cố ý ẩn để giao diện nhẹ mắt.
const COUNTED_TABS = new Set(['Đang xử lý', 'Chờ cân Kg', 'Chờ trả hàng']);
const DATE_RANGES = [
  { id: 'today', label: 'Hôm nay' },
  { id: '7d', label: '7 ngày' },
  { id: '30d', label: '30 ngày' },
  { id: 'all', label: 'Tất cả' },
];
const PAGE_SIZE = 15;
const NEXT_STATUS = {
  'Tiếp nhận': 'Đang giặt',
  'Đang giặt': 'Đang sấy/là',
  'Đang sấy/là': 'Chờ trả hàng',
  'Chờ trả hàng': 'Đã trả hàng',
};

export default function PosOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState('Đang xử lý');
  const [dateRange, setDateRange] = useState('7d');
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, hasMore: false, counts: {} });
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: 'info', message: '' });

  const [activeShift, setActiveShift] = useState(null);
  const [vouchers, setVouchers] = useState([]);
  const [shippers, setShippers] = useState([]);

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [weightMap, setWeightMap] = useState({});
  const [printOpen, setPrintOpen] = useState(false);

  // Payment modal
  const [payOpen, setPayOpen] = useState(false);
  const [payMethod, setPayMethod] = useState('Tiền mặt');
  const [voucherCode, setVoucherCode] = useState('');
  const [diemSuDung, setDiemSuDung] = useState(0);
  const [traDoNgay, setTraDoNgay] = useState(true);
  const [busy, setBusy] = useState(false);

  // Incident modal
  const [incOpen, setIncOpen] = useState(false);
  const [incForm, setIncForm] = useState({ hangMucHuHong: '', moTaNguyenNhan: '', mucTienBoiThuong: '' });

  // Delivery modal
  const [delOpen, setDelOpen] = useState(false);
  const [delForm, setDelForm] = useState({
    loaiLuot: 'Giao trả tận nơi',
    diaChiLayGiao: '',
    soDienThoaiNhan: '',
    maNhanVienShipper: '',
    thuHoTienDon: false,
  });

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const reqSeqRef = useRef(0);

  const loadOrders = useCallback(
    async (
      targetPage = page,
      targetTab = tab,
      targetSearch = debouncedSearch,
      targetDateRange = dateRange,
      signal = undefined
    ) => {
      const seq = ++reqSeqRef.current;
      setLoading(true);
      try {
        const qs = new URLSearchParams({
          paged: '1',
          page: String(targetPage),
          limit: String(PAGE_SIZE),
          tab: targetTab,
        });
        if (targetSearch.trim()) qs.set('search', targetSearch.trim());
        if (targetTab === 'Lịch sử' && targetDateRange) {
          qs.set('dateRange', targetDateRange);
        }
        const res = await api.get(`/orders?${qs.toString()}`, { forceRefresh: true, signal });
        if (seq !== reqSeqRef.current) return;
        setData(res || { items: [], total: 0, hasMore: false, counts: {} });
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== reqSeqRef.current) return;
        setBanner({ type: 'error', message: err.message });
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [page, tab, debouncedSearch, dateRange]
  );

  const loadCurrentShift = useCallback(async () => {
    try {
      const shifts = await api.get('/shifts/current', { forceRefresh: true });
      setActiveShift(Array.isArray(shifts) ? shifts[0] ?? null : shifts ?? null);
    } catch {}
  }, []);

  const loadMeta = useCallback(async () => {
    try {
      const [shifts, vchs, shps] = await Promise.all([
        api.get('/shifts/current', { forceRefresh: true }),
        api.get('/loyalty/vouchers?activeOnly=1'),
        api.get('/deliveries/shippers'),
      ]);
      setActiveShift(Array.isArray(shifts) ? shifts[0] ?? null : shifts ?? null);
      setVouchers(vchs || []);
      setShippers(shps || []);
    } catch {}
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadOrders(page, tab, debouncedSearch, dateRange, controller.signal);
    return () => controller.abort();
  }, [page, tab, debouncedSearch, dateRange, loadOrders]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const openDetail = useCallback(async (maDonGiat) => {
    setDetailLoading(true);
    try {
      const res = await api.get(`/orders/${encodeURIComponent(maDonGiat)}`, { forceRefresh: true });
      setDetail(res);
      const map = {};
      for (const it of res?.items || []) {
        map[it.MaDichVu] = it.SoLuong;
      }
      setWeightMap(map);
      setVoucherCode(res?.order?.MaCodeKhuyenMai || '');
      setDiemSuDung(0);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const queryOrder = searchParams.get('order');
    const querySearch = searchParams.get('search');
    if (queryOrder || querySearch !== null) {
      if (queryOrder) openDetail(queryOrder);
      if (querySearch !== null) {
        setSearch(querySearch);
        setDebouncedSearch(querySearch);
        setTab('Tất cả');
        setPage(1);
      }
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, openDetail]);

  const refreshAll = async (maDonGiat, { refreshShift = false } = {}) => {
    await Promise.all([
      loadOrders(page, tab, debouncedSearch, dateRange),
      refreshShift ? loadCurrentShift() : Promise.resolve(),
      maDonGiat ? openDetail(maDonGiat) : Promise.resolve(),
    ]);
    if (refreshShift) {
      window.dispatchEvent(new Event('evo:shift-updated'));
    }
  };

  const handleSaveWeight = async (maDichVu) => {
    if (!detail?.order) return;
    setBusy(true);
    try {
      const updated = await api.patch(`/api/orders/${detail.order.MaDonGiat}/weight`, {
        maDichVu,
        soLuong: Number(weightMap[maDichVu]),
      });
      await refreshAll(detail.order.MaDonGiat);
      if (updated?.AutoAppliedVoucher) {
        setBanner({
          type: 'success',
          message: `Đã cập nhật khối lượng và tự động áp mã giảm giá ${updated.AutoAppliedVoucher} từ lịch đặt online!`,
        });
      } else if (updated?.AutoVoucherWarning) {
        setBanner({
          type: 'error',
          message: `Đã cập nhật khối lượng. Lưu ý mã đặt lịch chưa áp được: ${updated.AutoVoucherWarning}`,
        });
      } else {
        setBanner({ type: 'success', message: 'Đã cập nhật khối lượng.' });
      }
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (trangThaiMoi) => {
    if (!detail?.order) return;
    setBusy(true);
    try {
      await api.patch(`/api/orders/${detail.order.MaDonGiat}/status`, { trangThaiMoi });
      await refreshAll(detail.order.MaDonGiat);
      setBanner({ type: 'success', message: `Đã chuyển sang ${trangThaiMoi}.` });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyVoucher = async (codeOrNull) => {
    if (!detail?.order) return;
    setBusy(true);
    try {
      await api.post(`/api/loyalty/orders/${detail.order.MaDonGiat}/apply-voucher`, {
        maCode: codeOrNull || null,
      });
      await refreshAll(detail.order.MaDonGiat);
      setBanner({
        type: 'success',
        message: codeOrNull ? `Đã áp mã ${codeOrNull}.` : 'Đã gỡ mã khuyến mãi.',
      });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handlePay = async (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    if (!activeShift?.MaCaLamViec) {
      setBanner({ type: 'error', message: 'Chưa có ca làm việc đang mở.' });
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/orders/${detail.order.MaDonGiat}/pay`, {
        phuongThucThanhToan: payMethod,
        maCaLamViec: activeShift.MaCaLamViec,
        diemSuDung: Number(diemSuDung) || 0,
        traDoNgay,
      });
      setPayOpen(false);
      await refreshAll(detail.order.MaDonGiat, { refreshShift: true });
      setBanner({ type: 'success', message: `Đã thanh toán đơn ${detail.order.MaDonGiat}.` });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleSettleCod = async (maYeuCau) => {
    if (!activeShift?.MaCaLamViec) {
      setBanner({ type: 'error', message: 'Chưa có ca làm việc đang mở.' });
      return;
    }
    setBusy(true);
    try {
      await api.post(`/deliveries/${maYeuCau}/settle-cod`, {
        maCaLamViec: activeShift.MaCaLamViec,
      });
      await refreshAll(detail?.order?.MaDonGiat, { refreshShift: true });
      setBanner({ type: 'success', message: 'Đã quy tiền COD vào ca.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDelivery = async (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    setBusy(true);
    try {
      await api.post('/api/deliveries', {
        maDonGiat: detail.order.MaDonGiat,
        ...delForm,
        maNhanVienShipper: delForm.maNhanVienShipper || null,
      });
      setDelOpen(false);
      await refreshAll(detail.order.MaDonGiat);
      setBanner({ type: 'success', message: 'Đã tạo lượt giao nhận.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateIncident = async (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    setBusy(true);
    try {
      await api.post('/api/incidents', {
        maDonGiat: detail.order.MaDonGiat,
        ...incForm,
        mucTienBoiThuong: Number(incForm.mucTienBoiThuong) || 0,
      });
      setIncOpen(false);
      setIncForm({ hangMucHuHong: '', moTaNguyenNhan: '', mucTienBoiThuong: '' });
      await refreshAll(detail.order.MaDonGiat);
      window.dispatchEvent(new Event('evo:owner-badges-updated'));
      setBanner({ type: 'success', message: 'Đã lập hồ sơ sự cố.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const ord = detail?.order;
  const canRedeemPoints =
    ord && !ord.LaKhachVangLai && ord.LoaiKhachHang === 'Cá nhân' && Number(ord.DiemTichLuyHienTai) >= 100;
  const maxRedeemPoints = canRedeemPoints
    ? Math.floor(
        Math.min(
          Number(ord.DiemTichLuyHienTai),
          Math.floor(Number(ord.TongTienThanhToan) / 10)
        ) / 100
      ) * 100
    : 0;
  const payPreview = ord
    ? Math.max(0, Number(ord.TongTienThanhToan) - (Number(diemSuDung) || 0) * 10)
    : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold tracking-tight text-ink">Đơn giặt</h1>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Mã đơn, tên, SĐT…"
              className="evo-input pl-9 w-56"
            />
          </div>
          <Link to={targetPath('/pos/new')} className="evo-btn-gradient">
            <Plus className="h-4 w-4" />
            Lập đơn
          </Link>
        </div>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'info', message: '' })}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                setPage(1);
              }}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === t
                  ? 'border-primary bg-primary text-white'
                  : 'border-border-subtle bg-white text-slate-700 hover:bg-canvas'
              }`}
            >
              {t}
              {COUNTED_TABS.has(t) && data.counts?.[t] !== undefined && (
                <span className="ml-1.5 opacity-80 tabular-nums">({data.counts[t]})</span>
              )}
            </button>
          ))}
        </div>

        {tab === 'Lịch sử' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {DATE_RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setDateRange(r.id);
                  setPage(1);
                }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  dateRange === r.id
                    ? 'border-primary bg-sky-50 text-primary'
                    : 'border-border-subtle bg-white text-slate-600 hover:bg-canvas'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-border-subtle bg-white overflow-hidden">
        {loading ? (
          <PageLoader label="Đang tải đơn giặt…" />
        ) : data.items.length === 0 ? (
          <EmptyState title="Không có đơn giặt phù hợp" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border-soft text-sm">
              <thead className="bg-surface-subtle text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left">Mã đơn</th>
                  <th className="px-4 py-3 text-left">Khách hàng</th>
                  <th className="px-4 py-3 text-left">Tạo lúc</th>
                  <th className="px-4 py-3 text-left">Trạng thái</th>
                  <th className="px-4 py-3 text-left">Thanh toán</th>
                  <th className="px-4 py-3 text-right">Tổng tiền</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {data.items.map((row) => (
                  <tr key={row.MaDonGiat} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-ink">
                      {row.MaDonGiat}
                      {row.MaHopDong && (
                        <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                          B2B
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{row.TenKhachHang}</p>
                      <p className="text-xs text-slate-500">
                        {row.SoDienThoaiKhach || 'Khách vãng lai'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {formatDateTime(row.ThoiDiemTao)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
                          row.TrangThaiDon
                        )}`}
                      >
                        {row.TrangThaiDon}
                      </span>
                      {Boolean(row.ConChoCanKg) && (
                        <span className="ml-1.5 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-ink">
                          Chờ cân
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getPaymentStatusBadge(
                          row.TrangThaiThanhToan
                        )}`}
                      >
                        {row.TrangThaiThanhToan}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-ink tabular-nums">
                      {formatCurrency(row.TongTienThanhToan)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(row.MaDonGiat)}
                        className="evo-btn-secondary py-1.5 px-3 text-xs"
                      >
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data.total > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-border-soft px-4 py-3 text-xs text-slate-600">
            <span>
              Trang {page} · Tổng {data.total} đơn
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="evo-btn-secondary py-1 px-3 text-xs"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={!data.hasMore}
                onClick={() => setPage((p) => p + 1)}
                className="evo-btn-secondary py-1 px-3 text-xs"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Chi tiết đơn */}
      <Modal
        open={Boolean(detail || detailLoading)}
        onClose={() => setDetail(null)}
        title={ord ? `Đơn ${ord.MaDonGiat}` : 'Chi tiết đơn'}
        maxWidth="max-w-3xl"
      >
        {detailLoading || !ord ? (
          <PageLoader label="Đang tải chi tiết…" />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-soft pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(ord.TrangThaiDon)}`}>
                  {ord.TrangThaiDon}
                </span>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getPaymentStatusBadge(ord.TrangThaiThanhToan)}`}>
                  {ord.TrangThaiThanhToan}
                  {ord.PhuongThucThanhToan ? ` · ${ord.PhuongThucThanhToan}` : ''}
                </span>
                {ord.MaTraCuu && (
                  <span className="font-mono text-xs text-slate-500">QR: {ord.MaTraCuu}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setPrintOpen(true)} className="evo-btn-secondary py-1.5 px-3 text-xs">
                  <Printer className="h-3.5 w-3.5" />
                  In K80
                </button>
                {NEXT_STATUS[ord.TrangThaiDon] && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStatusChange(NEXT_STATUS[ord.TrangThaiDon])}
                    className="evo-btn-primary py-1.5 px-3 text-xs"
                  >
                    → {NEXT_STATUS[ord.TrangThaiDon]}
                  </button>
                )}
                {ord.TrangThaiThanhToan === 'Chưa thanh toán' &&
                  ord.TrangThaiDon !== 'Đã hủy' &&
                  !ord.MaHopDong && (
                    <button
                      type="button"
                      disabled={busy || Boolean(ord.ConChoCanKg)}
                      onClick={() => {
                        setDiemSuDung(0);
                        setPayOpen(true);
                      }}
                      className="evo-btn-gradient py-1.5 px-3 text-xs"
                    >
                      <Banknote className="h-3.5 w-3.5" />
                      Thu tiền
                    </button>
                  )}
                {ord.TrangThaiThanhToan === 'Chưa thanh toán' &&
                  !['Đã trả hàng', 'Đã hủy'].includes(ord.TrangThaiDon) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusChange('Đã hủy')}
                      className="evo-btn-danger py-1.5 px-3 text-xs"
                    >
                      Hủy đơn
                    </button>
                  )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <p className="text-slate-500">Khách hàng</p>
                <p className="font-bold text-ink">{ord.TenKhachHang}</p>
              </div>
              <div>
                <p className="text-slate-500">SĐT / Điểm</p>
                <p className="font-semibold text-ink tabular-nums">
                  {ord.SoDienThoaiKhach ? `${ord.SoDienThoaiKhach} · ${ord.DiemTichLuyHienTai}đ` : 'Khách vãng lai'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Nhận lúc</p>
                <p className="font-semibold text-ink tabular-nums">{formatDateTime(ord.ThoiDiemTao)}</p>
              </div>
              <div>
                <p className="text-slate-500">Hẹn trả</p>
                <p className="font-semibold text-ink tabular-nums">{formatDateTime(ord.ThoiGianHenTra)}</p>
              </div>
            </div>

            {/* Dịch vụ & Cân sau giặt */}
            <div className="rounded-xl border border-border-soft overflow-hidden">
              <table className="min-w-full divide-y divide-border-soft text-xs">
                <thead className="bg-surface-subtle text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left">Dịch vụ</th>
                    <th className="px-3 py-2 text-right">Đơn giá</th>
                    <th className="px-3 py-2 text-right">Số lượng</th>
                    <th className="px-3 py-2 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {(detail.items || []).map((it) => {
                    const editableKg =
                      it.DonViTinh === 'Kg' &&
                      ord.TrangThaiThanhToan !== 'Đã thanh toán' &&
                      !['Đã trả hàng', 'Đã hủy'].includes(ord.TrangThaiDon);
                    return (
                      <tr key={it.MaDichVu}>
                        <td className="px-3 py-2 font-semibold text-ink">
                          {it.TenDichVu}
                          {it.MucGiaToiThieuApDung > 0 && (
                            <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                              (Sàn {formatCurrency(it.MucGiaToiThieuApDung)})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatCurrency(it.DonGiaApDung)}/{it.DonViTinh}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {editableKg ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="number"
                                step="0.1"
                                min="0.1"
                                value={weightMap[it.MaDichVu] ?? ''}
                                onChange={(e) =>
                                  setWeightMap((prev) => ({ ...prev, [it.MaDichVu]: e.target.value }))
                                }
                                className="evo-input w-20 py-1 px-2 text-right text-xs tabular-nums"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSaveWeight(it.MaDichVu)}
                                className="evo-btn-primary py-1 px-2 text-xs"
                              >
                                <Scale className="h-3 w-3" />
                                Lưu
                              </button>
                            </div>
                          ) : (
                            <span className="tabular-nums font-semibold">
                              {it.SoLuong} {it.DonViTinh}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">
                          {formatCurrency(it.ThanhTien)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Tổng tiền & Khuyến mãi */}
            <div className="flex flex-col sm:flex-row justify-between gap-4 rounded-xl bg-surface-subtle p-3.5 text-xs">
              {ord.TrangThaiThanhToan === 'Chưa thanh toán' && !ord.MaHopDong && !ord.ConChoCanKg ? (
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-primary shrink-0" />
                  <select
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value)}
                    className="evo-input py-1.5 text-xs w-44"
                  >
                    <option value="">Chọn mã giảm giá</option>
                    {vouchers.map((v) => (
                      <option key={v.MaKhuyenMai} value={v.MaCode}>
                        {v.MaCode} — {v.LoaiGiam === 'Phần trăm' ? `${v.GiaTriGiam}%` : formatCurrency(v.GiaTriGiam)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || !voucherCode}
                    onClick={() => handleApplyVoucher(voucherCode)}
                    className="evo-btn-secondary py-1.5 px-2.5 text-xs"
                  >
                    Áp mã
                  </button>
                  {ord.MaKhuyenMai && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setVoucherCode('');
                        handleApplyVoucher(null);
                      }}
                      className="evo-icon-btn text-slate-500 hover:text-danger-ink"
                      title="Gỡ mã"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ) : (
                <div />
              )}

              <div className="space-y-1 text-right tabular-nums min-w-[200px]">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-600">Dịch vụ:</span>
                  <span className="font-semibold">{formatCurrency(ord.TongTienDichVu)}</span>
                </div>
                {Number(ord.TongPhiGiaoNhan) > 0 && (
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-600">Giao nhận:</span>
                    <span className="font-semibold">{formatCurrency(ord.TongPhiGiaoNhan)}</span>
                  </div>
                )}
                {Number(ord.SoTienGiamKhuyenMai) > 0 && (
                  <div className="flex justify-between gap-4 text-emerald-ink">
                    <span>Khuyến mãi ({ord.MaCodeKhuyenMai}):</span>
                    <span>-{formatCurrency(ord.SoTienGiamKhuyenMai)}</span>
                  </div>
                )}
                {Number(ord.SoTienGiamTuDiem) > 0 && (
                  <div className="flex justify-between gap-4 text-emerald-ink">
                    <span>Đổi {ord.DiemSuDung} điểm:</span>
                    <span>-{formatCurrency(ord.SoTienGiamTuDiem)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-4 border-t border-border-subtle pt-1 text-sm font-extrabold text-ink">
                  <span>Phải thu:</span>
                  <span className="text-primary">{formatCurrency(ord.TongTienThanhToan)}</span>
                </div>
              </div>
            </div>

            {/* Giao nhận & Sự cố */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-border-soft p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-600 flex items-center gap-1.5">
                    <Truck className="h-3.5 w-3.5" /> Giao nhận ({detail.deliveries?.length || 0})
                  </span>
                  {ord.TrangThaiDon !== 'Đã hủy' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDelForm({
                          loaiLuot: 'Giao trả tận nơi',
                          diaChiLayGiao: ord.DiaChiKhach || '',
                          soDienThoaiNhan: ord.SoDienThoaiKhach || '',
                          maNhanVienShipper: '',
                          thuHoTienDon: ord.TrangThaiThanhToan === 'Chưa thanh toán',
                        });
                        setDelOpen(true);
                      }}
                      className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      + Tạo lượt
                    </button>
                  )}
                </div>
                {(detail.deliveries || []).map((d) => (
                  <div key={d.MaYeuCauGiaoNhan} className="rounded-lg bg-surface-subtle p-2 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{d.LoaiLuot}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getDeliveryStatusBadge(d.TrangThaiGiaoNhan)}`}>
                        {d.TrangThaiGiaoNhan}
                      </span>
                    </div>
                    <p className="text-slate-600">{d.TenNhanVienGiaoHang || 'Chưa phân công'}</p>
                    {d.TrangThaiGiaoNhan === 'Giao thành công' &&
                      ord.TrangThaiThanhToan === 'Chưa thanh toán' &&
                      Number(d.SoTienCanThuHo) > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSettleCod(d.MaYeuCauGiaoNhan)}
                          className="evo-btn-primary py-1 px-2.5 text-xs mt-1"
                        >
                          Quy COD {formatCurrency(d.SoTienCanThuHo)} vào ca
                        </button>
                      )}
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-border-soft p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-600 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" /> Sự cố ({detail.incidents?.length || 0})
                  </span>
                  <button
                    type="button"
                    onClick={() => setIncOpen(true)}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    + Báo sự cố
                  </button>
                </div>
                {(detail.incidents || []).map((sc) => (
                  <div key={sc.MaSuCo} className="rounded-lg bg-surface-subtle p-2 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span>{sc.HangMucHuHong}</span>
                      <span className="tabular-nums text-danger-ink">{formatCurrency(sc.MucTienBoiThuong)}</span>
                    </div>
                    <p className="text-slate-500 mt-0.5">{sc.TrangThaiXuLy}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Thanh toán */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Thu tiền đơn giặt" maxWidth="max-w-md">
        {ord && (
          <form onSubmit={handlePay} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {['Tiền mặt', 'Chuyển khoản'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`rounded-xl border py-2.5 text-sm font-semibold cursor-pointer ${
                    payMethod === m
                      ? 'border-primary bg-sky-50 text-primary'
                      : 'border-border-subtle bg-white text-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {canRedeemPoints && (
              <div className="rounded-xl border border-border-subtle p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Đổi điểm (bội số 100)</span>
                  <span className="text-slate-600 tabular-nums">
                    Hiện có: <strong>{ord.DiemTichLuyHienTai}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max={maxRedeemPoints}
                    step="100"
                    value={diemSuDung}
                    onChange={(e) => setDiemSuDung(Math.max(0, Number(e.target.value) || 0))}
                    className="evo-input tabular-nums"
                  />
                  <span className="text-xs font-bold text-emerald-ink tabular-nums whitespace-nowrap">
                    -{formatCurrency((Number(diemSuDung) || 0) * 10)}
                  </span>
                </div>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={traDoNgay}
                onChange={(e) => setTraDoNgay(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary"
              />
              <span>Trả đồ ngay</span>
            </label>

            <div className="flex items-center justify-between rounded-xl bg-surface-subtle px-4 py-3">
              <span className="text-sm font-semibold text-slate-700">Thực thu</span>
              <span className="text-lg font-extrabold text-primary tabular-nums">
                {formatCurrency(payPreview)}
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayOpen(false)} className="evo-btn-secondary">
                Đóng
              </button>
              <button type="submit" disabled={busy} className="evo-btn-gradient">
                {busy ? 'Đang xử lý…' : 'Xác nhận thu tiền'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Tạo giao nhận */}
      <Modal open={delOpen} onClose={() => setDelOpen(false)} title="Tạo lượt giao nhận" maxWidth="max-w-md">
        <form onSubmit={handleCreateDelivery} className="space-y-3">
          <select
            value={delForm.loaiLuot}
            onChange={(e) => setDelForm((f) => ({ ...f, loaiLuot: e.target.value }))}
            className="evo-input"
          >
            <option value="Lấy đồ tận nơi">Lấy đồ tận nơi</option>
            <option value="Giao trả tận nơi">Giao trả tận nơi</option>
          </select>
          <input
            type="text"
            required
            placeholder="Địa chỉ tại TP. Huế"
            value={delForm.diaChiLayGiao}
            onChange={(e) => setDelForm((f) => ({ ...f, diaChiLayGiao: e.target.value }))}
            className="evo-input"
          />
          <input
            type="tel"
            required
            placeholder="Số điện thoại nhận"
            value={delForm.soDienThoaiNhan}
            onChange={(e) => setDelForm((f) => ({ ...f, soDienThoaiNhan: e.target.value }))}
            className="evo-input"
          />
          <select
            value={delForm.maNhanVienShipper}
            onChange={(e) => setDelForm((f) => ({ ...f, maNhanVienShipper: e.target.value }))}
            className="evo-input"
          >
            <option value="">Chờ điều phối</option>
            {shippers.map((s) => (
              <option key={s.MaNhanVien} value={s.MaNhanVien}>
                {s.HoTen}
              </option>
            ))}
          </select>
          {delForm.loaiLuot === 'Giao trả tận nơi' && (
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={delForm.thuHoTienDon}
                onChange={(e) => setDelForm((f) => ({ ...f, thuHoTienDon: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-primary"
              />
              <span>Thu hộ COD</span>
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDelOpen(false)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Tạo lượt
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Báo sự cố */}
      <Modal open={incOpen} onClose={() => setIncOpen(false)} title="Lập hồ sơ sự cố" maxWidth="max-w-md">
        <form onSubmit={handleCreateIncident} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Hạng mục hư hỏng"
            value={incForm.hangMucHuHong}
            onChange={(e) => setIncForm((f) => ({ ...f, hangMucHuHong: e.target.value }))}
            className="evo-input"
          />
          <textarea
            rows={2}
            required
            placeholder="Nguyên nhân"
            value={incForm.moTaNguyenNhan}
            onChange={(e) => setIncForm((f) => ({ ...f, moTaNguyenNhan: e.target.value }))}
            className="evo-input"
          />
          <MoneyInput
            value={incForm.mucTienBoiThuong}
            onChange={(v) => setIncForm((f) => ({ ...f, mucTienBoiThuong: v }))}
            placeholder="Mức tiền đề xuất (VNĐ)"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setIncOpen(false)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Gửi duyệt
            </button>
          </div>
        </form>
      </Modal>

      <ReceiptPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        order={ord}
        items={detail?.items || []}
        deliveries={detail?.deliveries || []}
      />
    </div>
  );
}
