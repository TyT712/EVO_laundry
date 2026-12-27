import { targetPath } from '../../config/appTarget';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw, Search } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../../api/client';
import ConfirmModal from '../../components/ConfirmModal';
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
import {
  POS_ORDER_TABS,
  applyLocalSearchToParams,
  applyLocalTabToParams,
  computeExternalUrlSync,
  normalizeUrlTab,
  resolveInitialTab,
} from './posSearchSync';

const TABS = POS_ORDER_TABS;
// Chỉ 3 tab đang vận hành mới hiện bộ đếm; tab Lịch sử & Tất cả cố ý ẩn để giao diện nhẹ mắt.
const COUNTED_TABS = new Set(['Đang xử lý', 'Chờ cân Kg', 'Chờ trả hàng']);
const DATE_RANGES = [
  { id: 'today', label: 'Hôm nay' },
  { id: '7d', label: '7 ngày' },
  { id: '30d', label: '30 ngày' },
  { id: 'all', label: 'Tất cả' },
];
const PAGE_SIZE = 15;

function buildOrdersUrl(targetPage, targetTab, targetSearch, targetDateRange) {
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
  return `/orders?${qs.toString()}`;
}

export default function PosOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = resolveInitialTab(searchParams);
  const initialSearch = searchParams.get('search') || '';
  const initialDateRange = searchParams.get('dateRange') || '7d';

  const [tab, setTab] = useState(initialTab);
  const [dateRange, setDateRange] = useState(
    DATE_RANGES.some((r) => r.id === initialDateRange) ? initialDateRange : '7d'
  );
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);

  const [data, setData] = useState(() => {
    const cached = peekGetCacheData(
      buildOrdersUrl(1, initialTab, initialSearch, initialDateRange)
    );
    return cached && typeof cached === 'object' && Array.isArray(cached.items)
      ? cached
      : { items: [], total: 0, hasMore: false, counts: {} };
  });
  const [loading, setLoading] = useState(() => {
    const cached = peekGetCacheData(
      buildOrdersUrl(1, initialTab, initialSearch, initialDateRange)
    );
    return !(cached && typeof cached === 'object' && Array.isArray(cached.items));
  });
  const [banner, setBanner] = useState({ type: 'info', message: '' });

  const [activeShift, setActiveShift] = useState(() => {
    const cached = peekGetCacheData('/shifts/current');
    if (Array.isArray(cached)) return cached[0] ?? null;
    return cached && typeof cached === 'object' ? cached : null;
  });
  const [vouchers, setVouchers] = useState(() => {
    const cached = peekGetCacheData('/loyalty/vouchers?activeOnly=1');
    return Array.isArray(cached) ? cached : [];
  });
  const [shippers, setShippers] = useState(() => {
    const cached = peekGetCacheData('/deliveries/shippers');
    return Array.isArray(cached) ? cached : [];
  });

  const [detail, setDetail] = useState(null);
  const detailRef = useRef(null);
  useEffect(() => {
    detailRef.current = detail;
  }, [detail]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailNotice, setDetailNotice] = useState('');
  const [weightMap, setWeightMap] = useState({});
  const [printOpen, setPrintOpen] = useState(false);

  // Cancel confirmation modal
  const [cancelConfirmOrder, setCancelConfirmOrder] = useState(null);
  const [cancelError, setCancelError] = useState('');

  // Payment modal
  const [payOpen, setPayOpen] = useState(false);
  const [payMethod, setPayMethod] = useState('Tiền mặt');
  const [voucherCode, setVoucherCode] = useState('');
  const [diemSuDung, setDiemSuDung] = useState(0);
  const [traDoNgay, setTraDoNgay] = useState(true);
  const [payError, setPayError] = useState('');
  const [busy, setBusy] = useState(false);

  // Incident modal
  const [incOpen, setIncOpen] = useState(false);
  const [incError, setIncError] = useState('');
  const [incForm, setIncForm] = useState({ hangMucHuHong: '', moTaNguyenNhan: '', mucTienBoiThuong: '' });

  // Delivery modal
  const [delOpen, setDelOpen] = useState(false);
  const [delError, setDelError] = useState('');
  const [delForm, setDelForm] = useState({
    loaiLuot: 'Giao trả tận nơi',
    diaChiLayGiao: '',
    soDienThoaiNhan: '',
    maNhanVienShipper: '',
    thuHoTienDon: false,
  });

  const lastSyncedUrlSearchRef = useRef(initialSearch);
  const lastSyncedUrlTabRef = useRef(normalizeUrlTab(searchParams.get('orderTab'), TABS));

  const isFirstSearchEffect = useRef(true);
  useEffect(() => {
    if (isFirstSearchEffect.current) {
      isFirstSearchEffect.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setSearchParams(
        (prev) => {
          const { nextParams, syncedUrlSearch, changed } = applyLocalSearchToParams(prev, search);
          lastSyncedUrlSearchRef.current = syncedUrlSearch;
          return changed ? nextParams : prev;
        },
        { replace: true }
      );
    }, 250);
    return () => clearTimeout(t);
  }, [search, setSearchParams]);

  const reqSeqRef = useRef(0);

  const loadOrders = useCallback(
    async (
      targetPage = page,
      targetTab = tab,
      targetSearch = debouncedSearch,
      targetDateRange = dateRange,
      signal = undefined,
      force = false
    ) => {
      const seq = ++reqSeqRef.current;
      const url = buildOrdersUrl(targetPage, targetTab, targetSearch, targetDateRange);
      const cached = !force ? peekGetCacheData(url) : undefined;
      if (cached && typeof cached === 'object' && Array.isArray(cached.items)) {
        setData(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }
      try {
        const res = await api.get(url, { forceRefresh: force, signal });
        if (seq !== reqSeqRef.current) return;
        setData(
          res && typeof res === 'object' && Array.isArray(res.items)
            ? res
            : { items: [], total: 0, hasMore: false, counts: {} }
        );
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== reqSeqRef.current) return;
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [page, tab, debouncedSearch, dateRange]
  );

  const loadCurrentShift = useCallback(async (force = false) => {
    try {
      const shifts = await api.get('/shifts/current', { forceRefresh: force });
      setActiveShift(Array.isArray(shifts) ? shifts[0] ?? null : shifts ?? null);
    } catch (err) {
      setBanner({ type: 'error', message: `Không tải được trạng thái ca: ${getErrorMessage(err)}` });
    }
  }, []);

  const loadMeta = useCallback(async (force = false) => {
    const [shiftRes, vchRes, shpRes] = await Promise.allSettled([
      api.get('/shifts/current', { forceRefresh: force }),
      api.get('/loyalty/vouchers?activeOnly=1', { forceRefresh: force }),
      api.get('/deliveries/shippers', { forceRefresh: force }),
    ]);
    if (shiftRes.status === 'fulfilled') {
      const shifts = shiftRes.value;
      setActiveShift(Array.isArray(shifts) ? shifts[0] ?? null : shifts ?? null);
    } else {
      setBanner({ type: 'error', message: `Không tải được trạng thái ca: ${getErrorMessage(shiftRes.reason)}` });
    }
    if (vchRes.status === 'fulfilled') setVouchers(Array.isArray(vchRes.value) ? vchRes.value : []);
    if (shpRes.status === 'fulfilled') setShippers(Array.isArray(shpRes.value) ? shpRes.value : []);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadOrders(page, tab, debouncedSearch, dateRange, controller.signal, false);
    return () => controller.abort();
  }, [page, tab, debouncedSearch, dateRange, loadOrders]);

  useEffect(() => {
    loadMeta(false);
  }, [loadMeta]);

  const openDetail = useCallback(async (maDonGiat, force = false) => {
    setDetailError('');
    if (detailRef.current?.order?.MaDonGiat !== maDonGiat) {
      setDetailNotice('');
    }
    const url = `/orders/${encodeURIComponent(maDonGiat)}`;
    const cached = !force ? peekGetCacheData(url) : undefined;
    if (cached && cached.order) {
      detailRef.current = cached;
      setDetail(cached);
      const map = {};
      for (const it of cached.items || []) map[it.MaDichVu] = it.SoLuong;
      setWeightMap(map);
      setVoucherCode(cached.order.MaCodeKhuyenMai || '');
      setDiemSuDung(0);
      setDetailLoading(false);
    } else {
      setDetailLoading(true);
    }
    try {
      const res = await api.get(url, { forceRefresh: force });
      detailRef.current = res;
      setDetail(res);
      const map = {};
      for (const it of res?.items || []) {
        map[it.MaDichVu] = it.SoLuong;
      }
      setWeightMap(map);
      setVoucherCode(res?.order?.MaCodeKhuyenMai || '');
      setDiemSuDung(0);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (detailRef.current) setDetailError(msg);
      else setBanner({ type: 'error', message: msg });
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const queryOrder = searchParams.get('order');
    const sync = computeExternalUrlSync({
      urlSearch: searchParams.get('search'),
      urlOrderTab: searchParams.get('orderTab'),
      lastSyncedUrlSearch: lastSyncedUrlSearchRef.current,
      lastSyncedUrlTab: lastSyncedUrlTabRef.current,
      validTabs: TABS,
    });
    lastSyncedUrlSearchRef.current = sync.nextSyncedUrlSearch;
    lastSyncedUrlTabRef.current = sync.nextSyncedUrlTab;

    if (queryOrder) {
      openDetail(queryOrder, false);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('order');
          return next;
        },
        { replace: true }
      );
    }
    if (sync.applySearch !== undefined) {
      setSearch(sync.applySearch);
      setDebouncedSearch(sync.applySearch);
    }
    if (sync.applyTab !== undefined) {
      setTab(sync.applyTab);
    }
    if (sync.resetPage) {
      setPage(1);
    }
  }, [searchParams, setSearchParams, openDetail]);

  const handleSelectTab = (nextTab) => {
    setTab(nextTab);
    setPage(1);
    setSearchParams(
      (prev) => {
        const { nextParams, syncedUrlTab } = applyLocalTabToParams(prev, nextTab);
        lastSyncedUrlTabRef.current = syncedUrlTab;
        return nextParams;
      },
      { replace: true }
    );
  };

  const refreshAll = async (maDonGiat, { refreshShift = false } = {}) => {
    await Promise.all([
      loadOrders(page, tab, debouncedSearch, dateRange, undefined, true),
      refreshShift ? loadCurrentShift(true) : Promise.resolve(),
      maDonGiat ? openDetail(maDonGiat, true) : Promise.resolve(),
    ]);
    if (refreshShift) {
      window.dispatchEvent(new Event('evo:shift-updated'));
    }
  };

  const handleSaveWeight = async (maDichVu) => {
    if (!detail?.order) return;
    const num = Number(weightMap[maDichVu]);
    if (!Number.isFinite(num) || num <= 0) {
      setDetailError('Khối lượng cân phải lớn hơn 0 Kg.');
      return;
    }
    setBusy(true);
    setDetailError('');
    setDetailNotice('');
    try {
      const updated = await api.patch(`/api/orders/${detail.order.MaDonGiat}/weight`, {
        maDichVu,
        soLuong: num,
      });
      await refreshAll(detail.order.MaDonGiat);
      if (updated?.AutoAppliedVoucher) {
        const msg = `Đã cập nhật khối lượng và tự động áp mã giảm giá ${updated.AutoAppliedVoucher} từ lịch đặt online!`;
        setDetailNotice(msg);
        setBanner({ type: 'success', message: msg });
      } else if (updated?.AutoVoucherWarning) {
        setDetailError(`Đã cập nhật khối lượng. Lưu ý mã đặt lịch chưa áp được: ${updated.AutoVoucherWarning}`);
      } else {
        setDetailNotice('Đã cập nhật khối lượng.');
        setBanner({ type: 'success', message: 'Đã cập nhật khối lượng.' });
      }
    } catch (err) {
      setDetailError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (trangThaiMoi) => {
    if (!detail?.order) return;
    setBusy(true);
    setDetailError('');
    setDetailNotice('');
    try {
      await api.patch(`/api/orders/${detail.order.MaDonGiat}/status`, { trangThaiMoi });
      await refreshAll(detail.order.MaDonGiat);
      const msg = `Đã chuyển sang ${trangThaiMoi}.`;
      setDetailNotice(msg);
      setBanner({ type: 'success', message: msg });
    } catch (err) {
      setDetailError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCancelOrder = async () => {
    if (!cancelConfirmOrder) return;
    setBusy(true);
    setCancelError('');
    setDetailNotice('');
    try {
      await api.patch(`/api/orders/${cancelConfirmOrder.MaDonGiat}/status`, {
        trangThaiMoi: 'Đã hủy',
      });
      const maDon = cancelConfirmOrder.MaDonGiat;
      setCancelConfirmOrder(null);
      await refreshAll(maDon);
      const msg = `Đã hủy đơn ${maDon}.`;
      setDetailNotice(msg);
      setBanner({ type: 'success', message: msg });
    } catch (err) {
      setCancelError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApplyVoucher = async (codeOrNull) => {
    if (!detail?.order) return;
    setBusy(true);
    setDetailError('');
    setDetailNotice('');
    try {
      await api.post(`/api/loyalty/orders/${detail.order.MaDonGiat}/apply-voucher`, {
        maCode: codeOrNull || null,
      });
      await refreshAll(detail.order.MaDonGiat);
      const msg = codeOrNull ? `Đã áp mã ${codeOrNull}.` : 'Đã gỡ mã khuyến mãi.';
      setDetailNotice(msg);
      setBanner({ type: 'success', message: msg });
    } catch (err) {
      setDetailError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePay = async (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    setPayError('');
    setDetailNotice('');
    if (!activeShift?.MaCaLamViec) {
      setPayError('Chưa có ca làm việc đang mở. Vui lòng mở ca thu ngân trước khi thu tiền.');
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
      const msg = `Đã thanh toán đơn ${detail.order.MaDonGiat}.`;
      setDetailNotice(msg);
      setBanner({ type: 'success', message: msg });
    } catch (err) {
      setPayError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSettleCod = async (maYeuCau) => {
    setDetailError('');
    setDetailNotice('');
    if (!activeShift?.MaCaLamViec) {
      setDetailError('Chưa có ca làm việc đang mở. Vui lòng mở ca thu ngân trước khi quy COD.');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/deliveries/${maYeuCau}/settle-cod`, {
        maCaLamViec: activeShift.MaCaLamViec,
      });
      await refreshAll(detail?.order?.MaDonGiat, { refreshShift: true });
      const msg = 'Đã quy tiền COD vào ca.';
      setDetailNotice(msg);
      setBanner({ type: 'success', message: msg });
    } catch (err) {
      setDetailError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDelivery = async (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    setBusy(true);
    setDelError('');
    setDetailNotice('');
    try {
      await api.post('/api/deliveries', {
        maDonGiat: detail.order.MaDonGiat,
        ...delForm,
        maNhanVienShipper: delForm.maNhanVienShipper || null,
      });
      setDelOpen(false);
      await refreshAll(detail.order.MaDonGiat);
      const msg = 'Đã tạo lượt giao nhận.';
      setDetailNotice(msg);
      setBanner({ type: 'success', message: msg });
    } catch (err) {
      setDelError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateIncident = async (e) => {
    e.preventDefault();
    if (!detail?.order) return;
    setBusy(true);
    setIncError('');
    setDetailNotice('');
    try {
      await api.post('/api/incidents', {
        maDonGiat: detail.order.MaDonGiat,
        ...incForm,
        mucTienBoiThuong: Number(incForm.mucTienBoiThuong) || 0,
      });
      setIncOpen(false);
      setIncForm({ hangMucHuHong: '', moTaNguyenNhan: '', mucTienBoiThuong: '' });
      await refreshAll(detail.order.MaDonGiat);
      const msg = 'Đã lập hồ sơ sự cố.';
      setDetailNotice(msg);
      setBanner({ type: 'success', message: msg });
    } catch (err) {
      setIncError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold tracking-tight text-ink">Đơn giặt</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Tìm đơn giặt theo mã đơn, tên khách hoặc số điện thoại"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Mã đơn, tên, SĐT…"
              className="evo-input pl-9 w-56"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => loadOrders(page, tab, debouncedSearch, dateRange, undefined, true)}
            className="evo-btn-secondary px-3 py-2 text-xs"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
          <Link to={targetPath('/app/orders/new')} className="evo-btn-gradient">
            <Plus aria-hidden="true" className="h-4 w-4" />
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
        <div role="group" aria-label="Lọc trạng thái đơn giặt" className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => handleSelectTab(t)}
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
          <div role="group" aria-label="Khoảng thời gian lịch sử" className="flex flex-wrap items-center gap-1.5">
            {DATE_RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={dateRange === r.id}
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
        {loading && data.items.length === 0 ? (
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
                    <td className="px-4 py-3 font-mono text-xs font-bold text-ink whitespace-nowrap">
                      {row.MaDonGiat}
                      {row.MaHopDong && (
                        <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                          B2B
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{row.TenKhachHang}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {row.SoDienThoaiKhach || 'Khách vãng lai'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateTime(row.ThoiDiemTao)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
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
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getPaymentStatusBadge(
                          row.TrangThaiThanhToan
                        )}`}
                      >
                        {row.TrangThaiThanhToan}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                      {formatCurrency(row.TongTienThanhToan)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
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
            <span className="tabular-nums">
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
        detailError={detailError}
        onClearDetailError={() => setDetailError('')}
        detailNotice={detailNotice}
        onClearNotice={() => setDetailNotice('')}
        reloadDetail={() => refreshAll(detail.order.MaDonGiat)}
        setDetail={(v) => {
          detailRef.current = v;
          setDetail(v);
          if (!v) {
            setDetailError('');
            setDetailNotice('');
          }
        }}
        weightMap={weightMap}
        setWeightMap={setWeightMap}
        handleSaveWeight={handleSaveWeight}
        handleStatusChange={handleStatusChange}
        onRequestCancel={(ord) => {
          setCancelError('');
          setCancelConfirmOrder(ord);
        }}
        vouchers={vouchers}
        voucherCode={voucherCode}
        setVoucherCode={setVoucherCode}
        handleApplyVoucher={handleApplyVoucher}
        setPayOpen={(open) => {
          if (open) setPayError('');
          setPayOpen(open);
        }}
        setDiemSuDung={setDiemSuDung}
        setPrintOpen={setPrintOpen}
        setDelOpen={(open) => {
          if (open) setDelError('');
          setDelOpen(open);
        }}
        setDelForm={setDelForm}
        handleSettleCod={handleSettleCod}
        setIncOpen={(open) => {
          if (open) setIncError('');
          setIncOpen(open);
        }}
        busy={busy}
      />

      <ConfirmModal
        open={Boolean(cancelConfirmOrder)}
        title="Xác nhận hủy đơn giặt"
        message={
          cancelConfirmOrder
            ? `Bạn có chắc muốn hủy đơn ${cancelConfirmOrder.MaDonGiat} của khách ${cancelConfirmOrder.TenKhachHang}? Thao tác này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xác nhận hủy đơn"
        danger
        busy={busy}
        error={cancelError}
        onConfirm={handleConfirmCancelOrder}
        onClose={() => {
          setCancelError('');
          setCancelConfirmOrder(null);
        }}
      />

      <PosOrderModals
        detail={detail}
        payOpen={payOpen}
        setPayOpen={(open) => {
          if (!open) setPayError('');
          setPayOpen(open);
        }}
        payError={payError}
        onClearPayError={() => setPayError('')}
        payMethod={payMethod}
        setPayMethod={setPayMethod}
        diemSuDung={diemSuDung}
        setDiemSuDung={setDiemSuDung}
        traDoNgay={traDoNgay}
        setTraDoNgay={setTraDoNgay}
        handlePay={handlePay}
        delOpen={delOpen}
        setDelOpen={(open) => {
          if (!open) setDelError('');
          setDelOpen(open);
        }}
        delError={delError}
        onClearDelError={() => setDelError('')}
        delForm={delForm}
        setDelForm={setDelForm}
        shippers={shippers}
        handleCreateDelivery={handleCreateDelivery}
        incOpen={incOpen}
        setIncOpen={(open) => {
          if (!open) setIncError('');
          setIncOpen(open);
        }}
        incError={incError}
        onClearIncError={() => setIncError('')}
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
