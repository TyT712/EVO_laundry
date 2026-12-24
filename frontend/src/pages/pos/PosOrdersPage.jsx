import { targetPath } from '../../config/appTarget';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { api } from '../../api/client';
import { EmptyState, PageLoader } from '../../components/PageState';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDateTime,
  getOrderStatusBadge,
  getPaymentStatusBadge,
} from '../../utils/format';
import PosOrderDetailPanel from './PosOrderDetailPanel';
import PosOrderModals from './PosOrderModals';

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
      setBanner({ type: 'success', message: 'Đã lập hồ sơ sự cố.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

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
          <Link to={targetPath('/app/orders/new')} className="evo-btn-gradient">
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

      <PosOrderDetailPanel
        detail={detail}
        detailLoading={detailLoading}
        reloadDetail={() => refreshAll(detail.order.MaDonGiat)}
        setDetail={setDetail}
        weightMap={weightMap}
        setWeightMap={setWeightMap}
        handleSaveWeight={handleSaveWeight}
        handleStatusChange={handleStatusChange}
        vouchers={vouchers}
        voucherCode={voucherCode}
        setVoucherCode={setVoucherCode}
        handleApplyVoucher={handleApplyVoucher}
        setPayOpen={setPayOpen}
        setDiemSuDung={setDiemSuDung}
        setPrintOpen={setPrintOpen}
        setDelOpen={setDelOpen}
        setDelForm={setDelForm}
        handleSettleCod={handleSettleCod}
        setIncOpen={setIncOpen}
        busy={busy}
      />

      <PosOrderModals
        detail={detail}
        payOpen={payOpen}
        setPayOpen={setPayOpen}
        payMethod={payMethod}
        setPayMethod={setPayMethod}
        diemSuDung={diemSuDung}
        setDiemSuDung={setDiemSuDung}
        traDoNgay={traDoNgay}
        setTraDoNgay={setTraDoNgay}
        handlePay={handlePay}
        delOpen={delOpen}
        setDelOpen={setDelOpen}
        delForm={delForm}
        setDelForm={setDelForm}
        shippers={shippers}
        handleCreateDelivery={handleCreateDelivery}
        incOpen={incOpen}
        setIncOpen={setIncOpen}
        incForm={incForm}
        setIncForm={setIncForm}
        handleCreateIncident={handleCreateIncident}
        printOpen={printOpen}
        setPrintOpen={setPrintOpen}
        busy={busy}
      />
    </div>
  );
}
