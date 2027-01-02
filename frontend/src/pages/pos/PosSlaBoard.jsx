import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  MapPin,
  Scale,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import { getOrderStatusBadge } from '../../utils/format';

const NEXT_STATUS = {
  'Tiếp nhận': 'Đang giặt',
  'Đang giặt': 'Đang sấy/là',
  'Đang sấy/là': 'Chờ trả hàng',
  'Chờ trả hàng': 'Đã trả hàng',
};

const LANES = [
  {
    key: 'overdue',
    label: 'Đã trễ hẹn',
    badge: 'border-rose-300 bg-rose-50 text-rose-700',
    icon: AlertTriangle,
  },
  {
    key: 'dueSoon2h',
    label: 'Còn dưới 2 giờ',
    badge: 'border-amber-300 bg-amber-50 text-amber-800',
    icon: Clock,
  },
  {
    key: 'unweighedDone',
    label: 'Giặt xong chưa cân Kg',
    badge: 'border-sky-300 bg-sky-50 text-sky-800',
    icon: Scale,
  },
];

function getExplicitMinutes(order) {
  const remaining = order?.SoPhutConLai ?? order?.PhutConLai;
  if (remaining !== undefined && remaining !== null && Number.isFinite(Number(remaining))) {
    return Number(remaining);
  }
  const overdue = order?.SoPhutTre ?? order?.SoPhutQuaHan;
  if (overdue !== undefined && overdue !== null && Number.isFinite(Number(overdue))) {
    return -Math.abs(Number(overdue));
  }
  return null;
}

function getMinutesToDue(order) {
  const explicit = getExplicitMinutes(order);
  if (explicit !== null) return explicit;
  const raw = order?.ThoiGianHenTra ?? order?.HanXuLy ?? order?.HanTra;
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return Math.round((date.getTime() - Date.now()) / 60000);
}

function formatDuration(totalMinutes) {
  const abs = Math.max(0, Math.round(Math.abs(totalMinutes)));
  if (abs < 60) return `${abs} phút`;
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins > 0 ? `${hours}h ${mins}p` : `${hours}h`;
}

function formatDueLabel(order, lane) {
  if (lane === 'overdue') {
    const explicit = getExplicitMinutes(order);
    const minutes = explicit !== null ? Math.abs(explicit) : getMinutesToDue(order);
    if (minutes === null) return 'Đã trễ hẹn';
    return Math.abs(minutes) >= 60
      ? `Trễ ${formatDuration(minutes)}`
      : `Trễ ${Math.max(0, Math.round(Math.abs(minutes)))} phút`;
  }
  const minutes = getMinutesToDue(order);
  if (minutes === null) return lane === 'dueSoon2h' ? 'Còn dưới 2 giờ' : '';
  if (minutes < 0) return `Trễ ${formatDuration(minutes)}`;
  return `Còn ${formatDuration(minutes)}`;
}

export default function PosSlaBoard({
  refreshKey = 0,
  onOpenOrder,
  onAdvanceStatus,
  busy = false,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [activeLane, setActiveLane] = useState('overdue');
  const [expanded, setExpanded] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const autoSelectedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api.get('/api/orders/sla-board', { forceRefresh: refreshKey > 0 || reloadTick > 0 })
      .then((result) => {
        if (!cancelled) setData(result || {});
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey, reloadTick]);

  const laneOrders = useMemo(() => {
    const source = data || {};
    const result = {};
    for (const lane of LANES) {
      const value = source[lane.key] ?? source.lanes?.[lane.key] ?? source.items?.[lane.key];
      result[lane.key] = Array.isArray(value) ? value : [];
    }
    return result;
  }, [data]);

  const counts = useMemo(() => {
    const rawCounts = data?.counts || {};
    const fallbackFor = (key) => laneOrders[key]?.length || 0;
    const pick = (key) => {
      const raw = rawCounts[key];
      const num = Number(raw);
      return raw !== undefined && raw !== null && Number.isFinite(num) ? num : fallbackFor(key);
    };
    const overdue = pick('overdue');
    const dueSoon2h = pick('dueSoon2h');
    const unweighedDone = pick('unweighedDone');
    const rawTotal = rawCounts.total;
    const totalNum = Number(rawTotal);
    const total = rawTotal !== undefined && rawTotal !== null && Number.isFinite(totalNum)
      ? totalNum
      : overdue + dueSoon2h + unweighedDone;
    return { overdue, dueSoon2h, unweighedDone, total };
  }, [data, laneOrders]);

  useEffect(() => {
    if (!data || autoSelectedRef.current) return;
    const firstNonEmpty = LANES.find((lane) => (laneOrders[lane.key]?.length || 0) > 0);
    if (firstNonEmpty) {
      setActiveLane(firstNonEmpty.key);
      autoSelectedRef.current = true;
    }
  }, [data, laneOrders]);

  useEffect(() => {
    setShowAll(false);
  }, [activeLane]);

  const currentOrders = laneOrders[activeLane] || [];
  const visibleOrders = showAll ? currentOrders : currentOrders.slice(0, 6);
  const activeConfig = LANES.find((lane) => lane.key === activeLane) || LANES[0];

  return (
    <section className="evo-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-subtle px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Activity aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-ink">Bảng điều phối tiến độ (SLA Board)</h2>
            <p className="text-xs text-slate-600">
              Ưu tiên đơn trễ hẹn, sắp đến hạn và đơn giặt xong chưa cân Kg.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {loading && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-primary" />}
          <button
            type="button"
            className="evo-btn-secondary min-h-9 px-2.5 text-xs"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
            <span>{expanded ? 'Thu gọn' : 'Mở rộng'}</span>
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Bộ lọc tiến độ SLA">
            {LANES.map((lane) => {
              const Icon = lane.icon;
              const selected = activeLane === lane.key;
              return (
                <button
                  key={lane.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveLane(lane.key)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition ${
                    selected
                      ? `${lane.badge} ring-2 ring-primary/30`
                      : 'border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
                  }`}
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{lane.label}</span>
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${selected ? 'bg-white/70' : lane.badge}`}>
                    {counts[lane.key]}
                  </span>
                </button>
              );
            })}
          </div>

          {error && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              <span className="font-semibold">{error}</span>
              <button
                type="button"
                className="evo-btn-secondary min-h-8 px-2.5 text-xs"
                onClick={() => setReloadTick((tick) => tick + 1)}
              >
                Thử lại
              </button>
            </div>
          )}

          {!error && loading && !data && (
            <p className="rounded-xl border border-dashed border-border-subtle bg-surface-subtle px-3 py-4 text-center text-sm text-slate-600">
              Đang tải bảng điều phối…
            </p>
          )}

          {!error && data && currentOrders.length === 0 && (
            <p className="rounded-xl border border-dashed border-border-subtle bg-surface-subtle px-3 py-4 text-center text-sm text-slate-600">
              Không có đơn trong mục “{activeConfig.label}”.
            </p>
          )}

          {!error && currentOrders.length > 0 && (
            <>
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {visibleOrders.map((order) => {
                  const nextStatus = NEXT_STATUS[order.TrangThaiDon];
                  const mustWeigh = Boolean(order.ConChoCanKg);
                  const dueLabel = formatDueLabel(order, activeLane);
                  const isLate = dueLabel.startsWith('Trễ') || activeLane === 'overdue';
                  return (
                    <article
                      key={order.MaDonGiat}
                      className="rounded-xl border border-border-subtle bg-white p-3 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-all font-data text-sm font-extrabold tabular-nums text-ink">
                            {order.MaDonGiat}
                          </p>
                          <p className="truncate text-xs font-semibold text-slate-700">
                            {order.TenKhachHang || 'Khách vãng lai'}
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold ${getOrderStatusBadge(order.TrangThaiDon)}`}>
                          {order.TrangThaiDon || '—'}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                        {dueLabel && (
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold ${
                            isLate
                              ? 'border-rose-300 bg-rose-50 text-rose-700'
                              : 'border-amber-300 bg-amber-50 text-amber-800'
                          }`}>
                            <Clock aria-hidden="true" className="h-3 w-3" />
                            {dueLabel}
                          </span>
                        )}
                        {order.ViTriKeLuuKho && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-0.5 font-semibold text-slate-700">
                            <MapPin aria-hidden="true" className="h-3 w-3" />
                            <span className="font-data">{order.ViTriKeLuuKho}</span>
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {mustWeigh && (
                          <button
                            type="button"
                            className="evo-btn-primary min-h-8 px-2.5 text-xs"
                            disabled={busy}
                            onClick={() => onOpenOrder?.(order.MaDonGiat)}
                          >
                            Nhập cân
                          </button>
                        )}
                        {!mustWeigh && nextStatus && (
                          <button
                            type="button"
                            className="evo-btn-primary min-h-8 px-2.5 text-xs"
                            disabled={busy}
                            onClick={() => onAdvanceStatus?.(order.MaDonGiat, nextStatus)}
                          >
                            → {nextStatus}
                          </button>
                        )}
                        <button
                          type="button"
                          className="evo-btn-secondary min-h-8 px-2.5 text-xs"
                          disabled={busy}
                          onClick={() => onOpenOrder?.(order.MaDonGiat)}
                        >
                          Mở đơn
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {currentOrders.length > 6 && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    className="evo-btn-secondary min-h-9 px-3 text-xs"
                    onClick={() => setShowAll((value) => !value)}
                  >
                    {showAll ? 'Thu gọn' : `Xem tất cả (${currentOrders.length})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
