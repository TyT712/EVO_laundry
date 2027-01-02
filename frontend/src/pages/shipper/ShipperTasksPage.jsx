import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronRight,
  Clock,
  Copy,
  Info,
  MapPin,
  Minus,
  Navigation,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Truck,
  Wallet,
} from 'lucide-react';
import { api } from '../../api/client';
import { useApiData } from '../../api/useApiData';
import DeliveryTimeline from '../../components/DeliveryTimeline';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { targetPath } from '../../config/appTarget';
import {
  formatCleanNote,
  formatCurrency,
  formatDateTime,
  toLocalDateTimeInputValue,
} from '../../utils/format';
import { groupDeliveriesByRoute } from '../../utils/hueRouteCluster';

const PICKUP = 'Lấy đồ tận nơi';
const DELIVERY = 'Giao trả tận nơi';
const TABS = [
  ['all', 'Tất cả'],
  [PICKUP, 'Lấy đồ'],
  [DELIVERY, 'Giao trả'],
  ['pool', 'Chờ nhận'],
];
const REASONS = [
  'Khách không nghe máy',
  'Khách vắng mặt',
  'Sai địa chỉ',
  'Khách đổi lịch',
  'Lý do khác',
];
const BAG_PRESETS = [1, 2, 3, 4];
const CONDITION_OPTIONS = [
  ['Nguyên vẹn', 'emerald'],
  ['Hơi ẩm / ướt', 'sky'],
  ['Vết bẩn nặng', 'amber'],
];
const HANDOFF_QUICK_NOTES = ['Đủ túi', 'Đã kiểm đếm', 'Đồ ướt/dễ ra màu'];

function sanitizeTelHref(phone) {
  return String(phone ?? '').replace(/[^+\d]/g, '');
}

function useRetainedQuery(url, revision) {
  const query = useApiData(url, revision);
  const [saved, setSaved] = useState(undefined);

  useEffect(() => {
    if (query.data !== undefined) {
      setSaved(query.data);
    }
  }, [query.data]);

  const data = query.data !== undefined ? query.data : saved;
  return {
    data,
    hasData: data !== undefined,
    loading: Boolean(query.loading),
    error: query.error || '',
  };
}

function getActionSuccessMessage(item, status, kind) {
  const pickup = item.LoaiLuot === PICKUP;
  if (status === 'claim') return 'Đã nhận lượt thành công và chuyển vào danh sách của bạn.';
  if (status === 'Đang thực hiện') {
    return pickup ? 'Đã bắt đầu đi lấy đồ.' : 'Đã bắt đầu giao trả cho khách.';
  }
  if (status === 'Đã lấy đồ') return 'Đã xác nhận lấy đồ thành công.';
  if (kind === 'handover') return 'Đã bàn giao đồ về quầy thành công.';
  if (status === 'Giao thành công') return 'Đã xác nhận giao hàng thành công.';
  if (status === 'Giao thất bại') {
    return pickup ? 'Đã ghi nhận lấy đồ thất bại.' : 'Đã ghi nhận giao hàng thất bại.';
  }
  return 'Đã cập nhật trạng thái giao nhận.';
}

function getModalTitle(action) {
  if (!action) return '';
  if (action.kind === 'handover') return 'Xác nhận bàn giao về quầy';
  if (action.kind === 'deliver_cod') return 'Xác nhận đã giao & thu COD';
  if (action.kind === 'deliver_zero') return 'Xác nhận giao thành công';
  if (action.status === 'Giao thất bại') {
    return action.item.LoaiLuot === PICKUP ? 'Ghi nhận lấy đồ thất bại' : 'Ghi nhận giao hàng thất bại';
  }
  return action.status;
}

export default function ShipperTasksPage() {
  const [tab, setTab] = useState('all');
  const [viewMode, setViewMode] = useState('list');
  const [revision, setRevision] = useState(0);
  const [timeline, setTimeline] = useState(null);
  const [action, setAction] = useState(null);
  const [bagCount, setBagCount] = useState('1');
  const [bagError, setBagError] = useState('');
  const [condition, setCondition] = useState('Nguyên vẹn');
  const [handoffNote, setHandoffNote] = useState('');
  const [minReschedule, setMinReschedule] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [copiedId, setCopiedId] = useState(null);
  const copyTimerRef = useRef(null);

  const isPool = tab === 'pool';

  // Fetch once per scope and filter Lấy đồ / Giao trả client-side (0 extra network calls on tab switch)
  const mineQuery = useRetainedQuery('/deliveries?scope=mine&group=pending&limit=500', revision);
  const poolQuery = useRetainedQuery('/deliveries?scope=pool&group=pending&limit=500', revision);
  const codQuery = useRetainedQuery(
    '/deliveries?scope=mine&codStatus=pending&paged=1&limit=25&page=1',
    revision
  );

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    []
  );

  const mineItems = useMemo(
    () => (Array.isArray(mineQuery.data) ? mineQuery.data : []),
    [mineQuery.data]
  );
  const poolItems = useMemo(
    () => (Array.isArray(poolQuery.data) ? poolQuery.data : []),
    [poolQuery.data]
  );

  const visibleItems = useMemo(() => {
    if (isPool) return poolItems;
    if (tab === 'all') return mineItems;
    return mineItems.filter((item) => item.LoaiLuot === tab);
  }, [isPool, poolItems, mineItems, tab]);

  const pickupCount = useMemo(
    () => mineItems.filter((item) => item.LoaiLuot === PICKUP).length,
    [mineItems]
  );
  const deliveryCount = useMemo(
    () => mineItems.filter((item) => item.LoaiLuot === DELIVERY).length,
    [mineItems]
  );

  const waitingCount = mineQuery.hasData ? mineItems.length : undefined;
  const poolCount = poolQuery.hasData ? poolItems.length : undefined;
  const codAmount = codQuery.data?.counts?.pendingCodAmount;
  const pendingCodCount = codQuery.data?.counts?.pendingCod ?? 0;

  const activeQuery = isPool ? poolQuery : mineQuery;
  const isRefreshing = mineQuery.loading || poolQuery.loading || codQuery.loading;
  const activeError = activeQuery.error;

  function openActionModal(item, status, kind) {
    setModalError('');
    setBagCount('1');
    setBagError('');
    setCondition('Nguyên vẹn');
    setHandoffNote('');
    setMinReschedule(toLocalDateTimeInputValue(new Date()));
    setAction({ item, status, kind });
  }

  function appendHandoffNote(text) {
    setHandoffNote((current) => {
      const existing = current
        .split('·')
        .map((part) => part.trim())
        .filter(Boolean);
      if (existing.includes(text)) return current;
      return [...existing, text].join(' · ').slice(0, 255);
    });
  }

  function handleRefresh() {
    setFeedback({ type: '', message: '' });
    setRevision((value) => value + 1);
  }

  async function copyAddress(id, address) {
    if (!address) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(address);
      setCopiedId(id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
      setFeedback({
        type: 'error',
        message: 'Không thể sao chép địa chỉ trên trình duyệt này. Vui lòng nhấn giữ địa chỉ để chép.',
      });
    }
  }

  async function submitUpdate(item, status, details = {}, kind = '') {
    if (busy) return;
    setBusy(true);
    setModalError('');
    setFeedback({ type: '', message: '' });
    try {
      const path = '/deliveries/' + item.MaYeuCauGiaoNhan;
      if (status === 'claim') {
        await api.post(path + '/claim');
      } else {
        await api.patch(path + '/status', { trangThaiMoi: status, ...details });
      }
      setAction(null);
      setRevision((value) => value + 1);
      setFeedback({
        type: 'success',
        message: getActionSuccessMessage(item, status, kind),
      });
      if (status === 'claim') setTab('all');
    } catch (err) {
      const errMsg = err?.message || 'Không thể cập nhật trạng thái giao nhận.';
      if (action) {
        setModalError(errMsg);
      } else {
        setFeedback({ type: 'error', message: errMsg });
      }
    } finally {
      setBusy(false);
    }
  }

  const tabCounts = {
    all: waitingCount,
    [PICKUP]: mineQuery.hasData ? pickupCount : undefined,
    [DELIVERY]: mineQuery.hasData ? deliveryCount : undefined,
    pool: poolCount,
  };

  const routeGroups = useMemo(() => groupDeliveriesByRoute(visibleItems), [visibleItems]);
  const taskEntries = useMemo(() => {
    if (viewMode === 'list') {
      return visibleItems.map((item) => ({ type: 'item', item, conflict: false }));
    }
    return routeGroups.flatMap((group) => [
      { type: 'group', key: `group-${group.key}`, group },
      ...group.items.map((item) => ({
        type: 'item',
        item,
        conflict: group.conflictIds.includes(item.MaYeuCauGiaoNhan),
      })),
    ]);
  }, [viewMode, visibleItems, routeGroups]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold text-ink">Nhiệm vụ giao nhận</h1>
        </div>
        <button
          type="button"
          disabled={isRefreshing || busy}
          onClick={handleRefresh}
          className="evo-btn-secondary min-h-11 shrink-0 px-3.5 text-xs font-bold"
        >
          <RefreshCw
            aria-hidden="true"
            className={`size-4 ${isRefreshing ? 'animate-spin' : ''}`}
          />
          Làm mới
        </button>
      </div>

      {/* Interactive 2-col count row + full-width untruncated COD banner */}
      <section aria-label="Tổng quan nhiệm vụ" className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setTab('all')}
            aria-pressed={!isPool}
            className={`evo-card flex min-h-11 flex-col items-start justify-between rounded-2xl p-3.5 text-left transition-all cursor-pointer ${
              !isPool
                ? 'border-primary/60 ring-1 ring-primary/20'
                : 'hover:bg-white'
            }`}
          >
            <span className="text-xs font-semibold text-slate-600">Chờ làm của tôi</span>
            <div className="mt-1 flex w-full items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-primary tabular-nums">
                {waitingCount ?? '—'}
              </span>
              <span className="text-[11px] font-bold text-primary">Xem</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('pool')}
            aria-pressed={isPool}
            className={`evo-card flex min-h-11 flex-col items-start justify-between rounded-2xl p-3.5 text-left transition-all cursor-pointer ${
              isPool
                ? 'border-amber-400 ring-1 ring-amber-400/30'
                : 'hover:bg-white'
            }`}
          >
            <span className="text-xs font-semibold text-slate-600">Đang chờ nhận</span>
            <div className="mt-1 flex w-full items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold text-amber-ink tabular-nums">
                {poolCount ?? '—'}
              </span>
              <span className="text-[11px] font-bold text-amber-ink">Nhận lượt</span>
            </div>
          </button>
        </div>

        <Link
          to={targetPath('/shipper/cod')}
          className="evo-card flex min-h-11 items-center justify-between gap-3 rounded-2xl border-emerald-200/90 bg-emerald-50/75 px-4 py-3 transition-colors hover:bg-emerald-50"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Wallet aria-hidden="true" className="size-4 shrink-0 text-emerald-ink" />
              <span className="text-xs font-bold text-emerald-ink">COD đang giữ</span>
              {pendingCodCount > 0 && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-ink tabular-nums">
                  {pendingCodCount} lượt
                </span>
              )}
            </div>
            <p className="mt-1 text-lg sm:text-xl font-extrabold text-emerald-ink tabular-nums break-words">
              {codAmount !== undefined ? formatCurrency(codAmount) : '—'}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-emerald-ink">
            Chi tiết
            <ChevronRight aria-hidden="true" className="size-4" />
          </span>
        </Link>
      </section>

      {/* Filter pills — all >= 44px height */}
      <div
        role="group"
        aria-label="Lọc nhiệm vụ"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {TABS.map(([id, label]) => {
          const active = tab === id;
          const count = tabCounts[id];
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => setTab(id)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-primary to-cyan-ink text-white shadow-sm shadow-sky-900/15'
                  : 'evo-card text-slate-700 hover:bg-white'
              }`}
            >
              <span>{label}</span>
              {count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-sky-50 text-primary'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* View mode segmented toggle */}
      <div
        role="group"
        aria-label="Chế độ xem nhiệm vụ"
        className="evo-card inline-flex w-full rounded-xl p-1 sm:w-auto"
      >
        <button
          type="button"
          aria-pressed={viewMode === 'list'}
          onClick={() => setViewMode('list')}
          className={`min-h-11 flex-1 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer sm:flex-none ${
            viewMode === 'list'
              ? 'bg-primary text-white shadow-sm'
              : 'text-slate-700 hover:bg-sky-50'
          }`}
        >
          Danh sách
        </button>
        <button
          type="button"
          aria-pressed={viewMode === 'route'}
          onClick={() => setViewMode('route')}
          className={`min-h-11 flex-1 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer sm:flex-none ${
            viewMode === 'route'
              ? 'bg-primary text-white shadow-sm'
              : 'text-slate-700 hover:bg-sky-50'
          }`}
        >
          Gom tuyến Huế
        </button>
      </div>

      {/* Feedback & Error banners */}
      {feedback.message && (
        <StatusBanner
          type={feedback.type || 'success'}
          message={feedback.message}
          onClose={() => setFeedback({ type: '', message: '' })}
        />
      )}

      {activeError && (
        <div className="space-y-2.5">
          <StatusBanner type="error" message={activeError} />
          <button
            type="button"
            disabled={isRefreshing}
            onClick={handleRefresh}
            className="evo-btn-secondary min-h-11 w-full sm:w-auto"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            Thử lại
          </button>
        </div>
      )}

      {/* Initial loading card skeletons */}
      {activeQuery.loading && !activeQuery.hasData && (
        <div role="status" aria-label="Đang tải nhiệm vụ" className="space-y-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="evo-card rounded-3xl p-4 space-y-3 animate-pulse">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-24 rounded-full bg-slate-200" />
                  <div className="h-6 w-20 rounded-full bg-slate-200/80" />
                </div>
                <div className="h-4 w-24 rounded bg-slate-200/80" />
              </div>
              <div className="space-y-2">
                <div className="h-4 w-40 rounded bg-slate-200" />
                <div className="h-4 w-56 rounded bg-slate-200/80" />
                <div className="h-4 w-full rounded bg-slate-200/70" />
              </div>
              <div className="h-11 w-full rounded-2xl bg-slate-200/80" />
            </div>
          ))}
        </div>
      )}

      {/* Helpful empty states */}
      {!activeQuery.loading && !activeError && activeQuery.hasData && visibleItems.length === 0 && (
        <div className="evo-card flex flex-col items-center justify-center gap-2.5 rounded-3xl px-5 py-9 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border-subtle bg-surface-subtle text-primary">
            <Truck aria-hidden="true" className="size-6" />
          </div>
          <p className="text-sm font-extrabold text-ink">
            {isPool
              ? 'Hiện chưa có lượt nào chờ nhận'
              : tab === 'all'
                ? 'Bạn đã hoàn thành hết nhiệm vụ hiện tại'
                : `Chưa có lượt "${tab === PICKUP ? 'Lấy đồ' : 'Giao trả'}" nào đang chờ`}
          </p>
          <p className="max-w-xs text-xs text-slate-600">
            {isPool
              ? 'Khi quầy tạo lượt giao nhận mới chưa gán shipper, lượt sẽ xuất hiện tại đây.'
              : poolCount > 0
                ? `Hiện có ${poolCount} lượt đang chờ nhận trong hàng đợi chung.`
                : 'Bấm Làm mới để kiểm tra lượt mới từ quầy điều phối.'}
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            {!isPool && poolCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('pool')}
                className="evo-btn-primary min-h-11 px-4 text-xs font-bold"
              >
                Xem {poolCount} lượt chờ nhận
              </button>
            )}
            {tab !== 'all' && !isPool && waitingCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('all')}
                className="evo-btn-secondary min-h-11 px-4 text-xs font-bold"
              >
                Xem tất cả ({waitingCount})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Task cards */}
      <div className="space-y-3">
        {taskEntries.map((entry) => {
          if (entry.type === 'group') {
            const { group } = entry;
            return (
              <div
                key={entry.key}
                className="evo-card rounded-2xl border-sky-200/90 bg-sky-50/60 px-3.5 py-3 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2.5 py-1 text-xs font-extrabold text-primary">
                    <Clock aria-hidden="true" className="size-3.5 shrink-0" />
                    {group.timeSlot}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-white px-2.5 py-1 text-xs font-bold text-slate-700">
                    <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">{group.area}</span>
                  </span>
                  <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-extrabold text-white tabular-nums">
                    {group.items.length} lượt
                  </span>
                  {group.conflictIds.length > 0 && (
                    <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-ink tabular-nums">
                      {group.conflictIds.length} sát giờ hẹn
                    </span>
                  )}
                </div>
              </div>
            );
          }

          const item = entry.item;
          const isConflict = entry.conflict;
          const pickup = item.LoaiLuot === PICKUP;
          const stage = item.TrangThaiGiaoNhan;
          const copied = copiedId === item.MaYeuCauGiaoNhan;
          const cleanPhone = sanitizeTelHref(item.SoDienThoaiNhan);
          const address = item.DiaChiLayGiao || (isPool ? item.KhuVuc || 'TP. Huế' : null);
          const showFee = isPool && Number(item.PhiGiaoNhan) > 0;
          const showCod = Number(item.SoTienThuHo) > 0;
          const showBags = !isPool && item.SoTuiNhan != null;

          return (
            <article
              key={item.MaYeuCauGiaoNhan}
              className={`evo-card rounded-3xl p-4 space-y-3 ${
                isConflict ? 'border-amber-300 ring-1 ring-amber-200' : ''
              }`}
            >
              {/* Header row: max 2 pills + order code */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                      pickup
                        ? 'border-sky-200 bg-sky-100 text-sky-800'
                        : 'border-emerald-200 bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {pickup ? (
                      <Package aria-hidden="true" className="size-3.5" />
                    ) : (
                      <Truck aria-hidden="true" className="size-3.5" />
                    )}
                    {pickup ? 'Lấy đồ' : 'Giao trả'}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                      isPool
                        ? 'border-amber-200 bg-amber-100 text-amber-800'
                        : pickup
                          ? 'border-sky-200 bg-sky-50 text-sky-800'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {isPool ? 'Chờ nhận' : stage}
                  </span>
                  {isConflict && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-ink">
                      <Clock aria-hidden="true" className="size-3.5 shrink-0" />
                      Sát giờ hẹn
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs font-bold text-slate-600 break-all">
                  {item.MaDonGiat || item.MaYeuCauGiaoNhan}
                </span>
              </div>

              {/* Body */}
              <div className="space-y-2 text-sm">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-extrabold text-ink tabular-nums">
                    {formatDateTime(item.ThoiGianHen)}
                  </span>
                  {item.LaUuTienKhungGioB2B ? (
                    <span
                      title="Đơn hợp đồng B2B nằm trong cửa sổ ưu tiên ±60 phút quanh khung giờ cố định"
                      className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-ink"
                    >
                      Ưu tiên B2B{item.KhungGioCoDinh ? ` · ${item.KhungGioCoDinh}` : ''}
                    </span>
                  ) : item.KhungGioCoDinh ? (
                    <span className="font-mono text-xs font-semibold text-primary">
                      Khung giờ {item.KhungGioCoDinh}
                    </span>
                  ) : null}
                </div>

                {item.LaUuTienKhungGioB2B && (
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-amber-ink">
                    <Info aria-hidden="true" className="size-3.5 shrink-0" />
                    <span>Đơn B2B ưu tiên theo khung giờ cố định (±60 phút)</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    dir="auto"
                    className="min-w-0 flex-1 font-bold text-ink break-words [overflow-wrap:anywhere]"
                  >
                    {item.TenKhachHang || 'Khách hàng'}
                  </span>
                  {cleanPhone && (
                    <a
                      href={`tel:${cleanPhone}`}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-extrabold text-primary hover:bg-sky-100 transition-colors"
                    >
                      <Phone aria-hidden="true" className="size-3.5 shrink-0" />
                      <span className="tabular-nums">{item.SoDienThoaiNhan}</span>
                    </a>
                  )}
                </div>

                {address && (
                  <p className="flex min-w-0 items-start gap-1.5 text-slate-700">
                    <MapPin
                      aria-hidden="true"
                      className={`mt-0.5 size-4 shrink-0 ${isPool ? 'text-primary' : 'text-slate-500'}`}
                    />
                    <span
                      dir="auto"
                      className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]"
                    >
                      {address}
                    </span>
                  </p>
                )}

                {(showFee || showCod || showBags) && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                    {showFee && (
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-extrabold text-slate-700 tabular-nums">
                        Phí giao {formatCurrency(item.PhiGiaoNhan)}
                      </span>
                    )}
                    {showCod && (
                      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-ink tabular-nums">
                        COD {formatCurrency(item.SoTienThuHo)}
                      </span>
                    )}
                    {showBags && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 tabular-nums">
                        <Package aria-hidden="true" className="size-3.5 text-primary" />
                        {item.SoTuiNhan} túi đồ
                      </span>
                    )}
                  </div>
                )}

                {(() => {
                  const cleanNote = formatCleanNote(item.GhiChu);
                  return cleanNote ? (
                    <p
                      dir="auto"
                      className="min-w-0 rounded-xl bg-sky-50/75 px-3 py-2 text-xs text-slate-700 break-words [overflow-wrap:anywhere]"
                    >
                      {cleanNote}
                    </p>
                  ) : null;
                })()}
              </div>

              {/* Actions */}
              {isPool ? (
                <div className="flex flex-wrap gap-2">
                  {item.DiaChiLayGiao && (
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href={
                        'https://www.google.com/maps/dir/?api=1&destination=' +
                        encodeURIComponent(item.DiaChiLayGiao)
                      }
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-sky-50 hover:text-primary transition-colors"
                    >
                      <Navigation aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
                      Chỉ đường
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submitUpdate(item, 'claim')}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-2xl bg-gradient-to-r from-[#d97706] to-[#f59e0b] px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-amber-900/15 hover:brightness-105 disabled:opacity-60 cursor-pointer transition-[filter]"
                  >
                    {busy ? 'Đang xác nhận…' : 'Nhận lượt'}
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {item.DiaChiLayGiao ? (
                      <a
                        target="_blank"
                        rel="noreferrer"
                        href={
                          'https://www.google.com/maps/search/?api=1&query=' +
                          encodeURIComponent(item.DiaChiLayGiao)
                        }
                        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-border-subtle bg-white px-2 py-2 text-xs font-bold text-slate-700 hover:bg-sky-50 hover:text-primary transition-colors"
                      >
                        <Navigation aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
                        <span className="truncate">Chỉ đường</span>
                      </a>
                    ) : (
                      <span className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-2 text-xs font-semibold text-slate-400">
                        <Navigation aria-hidden="true" className="size-3.5 shrink-0" />
                        <span className="truncate">Chỉ đường</span>
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={!item.DiaChiLayGiao}
                      onClick={() => copyAddress(item.MaYeuCauGiaoNhan, item.DiaChiLayGiao)}
                      className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-border-subtle bg-white px-2 py-2 text-xs font-bold text-slate-700 hover:bg-sky-50 hover:text-primary disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      {copied ? (
                        <Check aria-hidden="true" className="size-3.5 shrink-0 text-emerald-ink" />
                      ) : (
                        <Copy aria-hidden="true" className="size-3.5 shrink-0 text-slate-600" />
                      )}
                      <span className="truncate">{copied ? 'Đã chép' : 'Sao chép'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTimeline(item.MaYeuCauGiaoNhan)}
                      className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-border-subtle bg-white px-2 py-2 text-xs font-bold text-slate-700 hover:bg-sky-50 hover:text-primary cursor-pointer transition-colors"
                    >
                      <Clock aria-hidden="true" className="size-3.5 shrink-0 text-slate-600" />
                      <span className="truncate">Lịch sử</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {stage === 'Đã nhận lượt' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => submitUpdate(item, 'Đang thực hiện')}
                        className={`flex min-h-11 flex-1 items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-60 cursor-pointer transition-[filter] hover:brightness-105 ${
                          pickup
                            ? 'bg-gradient-to-r from-primary to-cyan-ink shadow-sky-900/15'
                            : 'bg-gradient-to-r from-emerald-ink to-emerald-500 shadow-emerald-900/15'
                        }`}
                      >
                        {pickup ? 'Bắt đầu đi lấy' : 'Bắt đầu giao trả'}
                      </button>
                    )}

                    {stage === 'Đang thực hiện' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (pickup) {
                            openActionModal(item, 'Đã lấy đồ', 'pickup');
                          } else if (item.SoTienThuHo > 0) {
                            openActionModal(item, 'Giao thành công', 'deliver_cod');
                          } else {
                            openActionModal(item, 'Giao thành công', 'deliver_zero');
                          }
                        }}
                        className={`flex min-h-11 flex-1 items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-60 cursor-pointer transition-[filter] hover:brightness-105 ${
                          pickup
                            ? 'bg-gradient-to-r from-primary to-cyan-ink shadow-sky-900/15'
                            : 'bg-gradient-to-r from-emerald-ink to-emerald-500 shadow-emerald-900/15'
                        }`}
                      >
                        {pickup
                          ? 'Xác nhận đã lấy'
                          : item.SoTienThuHo > 0
                            ? 'Đã giao · Thu COD'
                            : 'Xác nhận đã giao'}
                      </button>
                    )}

                    {stage === 'Đã lấy đồ' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openActionModal(item, 'Giao thành công', 'handover')}
                        className="flex min-h-11 flex-1 items-center justify-center rounded-2xl bg-gradient-to-r from-emerald-ink to-emerald-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-emerald-900/15 hover:brightness-105 disabled:opacity-60 cursor-pointer transition-[filter]"
                      >
                        Đã bàn giao về quầy
                      </button>
                    )}

                    {['Đã nhận lượt', 'Đang thực hiện'].includes(stage) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openActionModal(item, 'Giao thất bại', 'fail')}
                        className="inline-flex min-h-11 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-danger-ink hover:bg-rose-100 disabled:opacity-60 cursor-pointer transition-colors"
                      >
                        {pickup ? 'Lấy thất bại' : 'Giao thất bại'}
                      </button>
                    )}
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>

      {/* Timeline modal */}
      {timeline && (
        <Modal
          open
          title="Lịch sử giao nhận"
          onClose={() => setTimeline(null)}
          footer={
            <button
              type="button"
              onClick={() => setTimeline(null)}
              className="evo-btn-secondary min-h-11 w-full"
            >
              Đóng
            </button>
          }
        >
          <div>
            <DeliveryTimeline id={timeline} />
          </div>
        </Modal>
      )}

      {/* Action / Confirmation modal */}
      {action && (
        <Modal
          open
          title={getModalTitle(action)}
          onClose={() => {
            if (!busy) setAction(null);
          }}
          bottomSheet={action.kind === 'pickup' || action.kind === 'fail'}
          closeDisabled={busy}
        >
          <form
            noValidate={action.kind === 'pickup'}
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const fields = Object.fromEntries(new FormData(event.currentTarget));
              if (action.kind === 'pickup') {
                const count = Number(fields.soTuiNhan);
                if (!Number.isInteger(count) || count < 1 || count > 99) {
                  setBagError('Vui lòng nhập số túi nguyên từ 1 đến 99.');
                  return;
                }
                fields.soTuiNhan = count;
                fields.ghiChuBanGiao = [fields.tinhTrang, fields.ghiChuBanGiao?.trim()]
                  .filter(Boolean)
                  .join(' · ')
                  .slice(0, 255);
                delete fields.tinhTrang;
              }
              if (action.kind === 'deliver_cod' && !fields.xacNhanDaThuCOD) {
                setModalError('Vui lòng xác nhận đã thu đủ COD.');
                return;
              }
              if (action.kind === 'fail' && !fields.lyDoThatBai) {
                setModalError('Vui lòng chọn lý do thất bại.');
                return;
              }
              if (fields.xacNhanDaThuCOD) {
                fields.xacNhanDaThuCOD = true;
              }
              submitUpdate(action.item, action.status, fields, action.kind);
            }}
          >
            {/* Prominent Order + Customer Context Box */}
            <div className="rounded-2xl border border-sky-200/90 bg-surface-subtle p-3.5 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-extrabold text-primary break-all">
                  {action.item.MaDonGiat || action.item.MaYeuCauGiaoNhan}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-600 border border-border-subtle">
                  {action.item.LoaiLuot}
                </span>
              </div>
              {action.item.TenKhachHang && (
                <p
                  dir="auto"
                  className="text-sm font-extrabold text-ink break-words [overflow-wrap:anywhere]"
                >
                  {action.item.TenKhachHang}
                </p>
              )}
              {action.item.DiaChiLayGiao && (
                <p
                  dir="auto"
                  className="text-xs text-slate-600 break-words [overflow-wrap:anywhere]"
                >
                  {action.item.DiaChiLayGiao}
                </p>
              )}
              {action.item.SoTienThuHo > 0 && (
                <p className="pt-0.5 text-xs font-extrabold text-emerald-ink tabular-nums">
                  Thu hộ COD: {formatCurrency(action.item.SoTienThuHo)}
                </p>
              )}
            </div>

            <StatusBanner type="error" message={modalError} autoScroll={false} />

            {action.kind === 'pickup' && (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="shipper-bag-count"
                    className="block text-xs font-bold text-slate-700"
                  >
                    Số túi đã nhận (1–99)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Giảm số túi"
                      disabled={busy || Number(bagCount) <= 1}
                      onClick={() => {
                        setBagCount((value) => String(Math.max(1, (Number(value) || 1) - 1)));
                        setBagError('');
                      }}
                      className="evo-btn-secondary min-h-11 min-w-11 shrink-0 p-0"
                    >
                      <Minus aria-hidden="true" className="size-4" />
                    </button>
                    <input
                      id="shipper-bag-count"
                      name="soTuiNhan"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={99}
                      step={1}
                      value={bagCount}
                      onChange={(e) => {
                        setBagCount(e.target.value);
                        setBagError('');
                      }}
                      aria-invalid={Boolean(bagError)}
                      aria-describedby={bagError ? 'bag-count-error' : undefined}
                      className="evo-input min-h-11 text-center text-base font-extrabold tabular-nums"
                    />
                    <button
                      type="button"
                      aria-label="Tăng số túi"
                      disabled={busy || Number(bagCount) >= 99}
                      onClick={() => {
                        setBagCount((value) => String(Math.min(99, (Number(value) || 0) + 1)));
                        setBagError('');
                      }}
                      className="evo-btn-secondary min-h-11 min-w-11 shrink-0 p-0"
                    >
                      <Plus aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                  {bagError && (
                    <span id="bag-count-error" className="block text-xs font-medium text-danger-ink">
                      {bagError}
                    </span>
                  )}
                  <div className="grid grid-cols-4 gap-1.5 pt-1">
                    {BAG_PRESETS.map((count) => {
                      const active = bagCount === String(count);
                      return (
                        <button
                          key={count}
                          type="button"
                          disabled={busy}
                          aria-pressed={active}
                          onClick={() => {
                            setBagCount(String(count));
                            setBagError('');
                          }}
                          className={`min-h-11 rounded-xl border px-2 text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-sky-300 bg-sky-50 text-sky-800'
                              : 'border-border-subtle bg-white text-slate-700 hover:bg-sky-50'
                          }`}
                        >
                          {count} túi
                        </button>
                      );
                    })}
                  </div>
                </div>

                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-bold text-slate-700">Tình trạng đồ</legend>
                  <input type="hidden" name="tinhTrang" value={condition} />
                  <div className="grid grid-cols-1 gap-2">
                    {CONDITION_OPTIONS.map(([label, color]) => {
                      const selected = condition === label;
                      const colors = {
                        emerald: {
                          button: selected
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                            : 'border-emerald-200 bg-white text-slate-700 hover:bg-emerald-50/40',
                          dot: 'bg-emerald-500',
                        },
                        sky: {
                          button: selected
                            ? 'border-sky-400 bg-sky-50 text-sky-800'
                            : 'border-sky-200 bg-white text-slate-700 hover:bg-sky-50/40',
                          dot: 'bg-sky-500',
                        },
                        amber: {
                          button: selected
                            ? 'border-amber-400 bg-amber-50 text-amber-800'
                            : 'border-amber-200 bg-white text-slate-700 hover:bg-amber-50/40',
                          dot: 'bg-amber-500',
                        },
                      };
                      return (
                        <button
                          key={label}
                          type="button"
                          disabled={busy}
                          aria-pressed={selected}
                          onClick={() => setCondition(label)}
                          className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 text-left text-sm font-semibold transition-colors cursor-pointer ${colors[color].button}`}
                        >
                          <span className={`size-2.5 shrink-0 rounded-full ${colors[color].dot}`} aria-hidden="true" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="space-y-1.5">
                  <label
                    htmlFor="shipper-handoff-note"
                    className="block text-xs font-bold text-slate-700"
                  >
                    Ghi chú bàn giao
                  </label>
                  <textarea
                    id="shipper-handoff-note"
                    className="evo-input text-base sm:text-sm"
                    rows={2}
                    name="ghiChuBanGiao"
                    maxLength={255}
                    value={handoffNote}
                    onChange={(event) => setHandoffNote(event.target.value)}
                    placeholder="Ghi chú thêm tình trạng túi hoặc yêu cầu đặc biệt của khách…"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {HANDOFF_QUICK_NOTES.map((note) => (
                      <button
                        key={note}
                        type="button"
                        disabled={busy}
                        onClick={() => appendHandoffNote(note)}
                        className="inline-flex min-h-9 items-center rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100 transition-colors cursor-pointer"
                      >
                        + {note}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {action.kind === 'fail' && (
              <>
                <div className="rounded-xl border border-amber-200 bg-amber-50/85 px-3 py-2.5 text-xs text-amber-ink leading-relaxed">
                  Vui lòng chọn đúng lý do, ghi chú tình huống liên hệ và đề xuất thời gian hẹn lại
                  (nếu khách yêu cầu) để quầy điều phối lại lượt.
                </div>

                <label className="block space-y-1 text-xs font-bold text-slate-700">
                  <span>Lý do thất bại</span>
                  <select
                    className="evo-select min-h-11 text-base sm:text-sm"
                    name="lyDoThatBai"
                    required
                    defaultValue=""
                  >
                    <option value="">Chọn lý do…</option>
                    {REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-xs font-bold text-slate-700">
                  <span>Đề xuất hẹn lại</span>
                  <input
                    className="evo-input min-h-11 text-base sm:text-sm tabular-nums"
                    name="thoiGianHenLaiDeXuat"
                    type="datetime-local"
                    min={minReschedule}
                  />
                </label>

                <label className="block space-y-1 text-xs font-bold text-slate-700">
                  <span>Ghi chú chi tiết</span>
                  <textarea
                    className="evo-input text-base sm:text-sm"
                    rows={2}
                    name="ghiChu"
                    maxLength={255}
                    placeholder="Ví dụ: Đã gọi 2 lần không bắt máy, khách hẹn chiều nay…"
                  />
                </label>
              </>
            )}

            {action.kind === 'deliver_cod' && (
              <label className="flex min-h-11 items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-ink cursor-pointer">
                <input
                  type="checkbox"
                  name="xacNhanDaThuCOD"
                  required
                  className="h-5 w-5 shrink-0 accent-emerald-600"
                />
                <span>
                  Tôi đã giao đủ đồ và thu đủ{' '}
                  <strong className="tabular-nums">
                    {formatCurrency(action.item.SoTienThuHo)}
                  </strong>{' '}
                  tiền mặt
                </span>
              </label>
            )}

            {action.kind === 'handover' && (
              <p className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-sm text-slate-700 leading-relaxed">
                Xác nhận đã bàn giao{' '}
                <strong className="text-ink tabular-nums">
                  {action.item.SoTuiNhan != null
                    ? `toàn bộ ${action.item.SoTuiNhan} túi đồ`
                    : 'toàn bộ đồ đã lấy'}
                </strong>{' '}
                về quầy tiệm? Thao tác này sẽ hoàn tất lượt lấy đồ và không thể hoàn tác.
              </p>
            )}

            {action.kind === 'deliver_zero' && (
              <p className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-sm text-slate-700 leading-relaxed">
                Đơn này <strong className="text-emerald-ink">không thu hộ COD (0đ)</strong>. Xác
                nhận bạn đã giao trả đầy đủ đồ cho khách? Thao tác này không thể hoàn tác.
              </p>
            )}

            {/* Thumb-reachable Cancel + Confirm row */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setAction(null)}
                className="evo-btn-secondary min-h-11 flex-1"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`min-h-11 flex-1 ${
                  action.kind === 'fail' ? 'evo-btn-danger' : 'evo-btn-primary'
                }`}
              >
                {busy ? 'Đang xử lý…' : 'Xác nhận'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
