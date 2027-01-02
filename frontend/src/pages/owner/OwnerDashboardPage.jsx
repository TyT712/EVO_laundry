import { targetPath } from '../../config/appTarget';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Archive, DollarSign, LayoutDashboard, Package, RefreshCw, ShoppingBag } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { api, getErrorMessage, peekGetCache } from '../../api/client';
import ConfirmModal from '../../components/ConfirmModal';
import StatusBanner from '../../components/StatusBanner';
import OwnerActionAlertCenter from './OwnerActionAlertCenter';
import { formatCurrency, formatDateTime, getHueDateString } from '../../utils/format';
import {
  groupRevenue,
  normalizePnlMonths,
  PENDING_IMPORTS_PARAMS,
  PENDING_INCIDENTS_PARAMS,
  readDashboardCacheSnapshot,
} from './ownerDashboardHelpers';

const REVENUE_MODES = [
  { id: 'day', label: 'Ngày' },
  { id: 'week', label: 'Tuần' },
  { id: 'month', label: 'Tháng' },
];
const COST_GROUPS = [
  { field: 'ChiPhiNhapVatTu', label: 'Nhập vật tư', color: 'var(--color-chart-line)' },
  { field: 'ChiPhiLuong', label: 'Lương nhân viên', color: 'var(--color-chart-positive)' },
  { field: 'ChiPhiVanHanhKhac', label: 'Chi phí vận hành', color: 'var(--color-primary)' },
  { field: 'ChiPhiBoiThuong', label: 'Bồi thường sự cố', color: 'var(--color-chart-negative)' },
];
const CHART_WIDTH = 760;
const PLOT_LEFT = 72;
const PLOT_RIGHT = 752;
const PLOT_TOP = 18;
const PLOT_BOTTOM = 186;
const CHART_HEIGHT = 236;
const compactNumber = new Intl.NumberFormat('vi-VN', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

function chartScale(values) {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const rawStep = Math.max(1, (max - min) / 4);
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 5, 10].find((factor) => factor * power >= rawStep) * power;
  const low = Math.floor(min / step);
  const high = Math.max(low + 1, Math.ceil(max / step));
  const y = (value) => PLOT_BOTTOM - (value / step - low) / (high - low) * (PLOT_BOTTOM - PLOT_TOP);
  const ticks = Array.from({ length: high - low + 1 }, (_, index) => (low + index) * step);
  return { y, ticks };
}

function ChartAxis({ right, scale }) {
  return scale.ticks.map((value) => (
    <g key={value} aria-hidden="true">
      <line
        x1={PLOT_LEFT}
        x2={right}
        y1={scale.y(value)}
        y2={scale.y(value)}
        stroke={value === 0 ? 'var(--color-chart-axis)' : 'var(--color-chart-grid)'}
        strokeDasharray={value === 0 ? undefined : '4 4'}
      />
      <text
        x={PLOT_LEFT - 9}
        y={scale.y(value) + 4}
        textAnchor="end"
        className="fill-muted-foreground text-[12px] font-medium tabular-nums"
      >
        {compactNumber.format(value)}đ
      </text>
    </g>
  ));
}

function useChartPoints(count) {
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const [tabIndex, setTabIndex] = useState(count - 1);
  const refs = useRef([]);
  const scrollRef = useRef(null);

  useEffect(() => {
    const plot = scrollRef.current;
    if (plot) plot.scrollLeft = plot.scrollWidth;
  }, [count]);

  const pointProps = (index, onSelect) => ({
    ref: (node) => { refs.current[index] = node; },
    tabIndex: index === Math.min(tabIndex, count - 1) ? 0 : -1,
    className: 'focus:outline-none',
    onPointerEnter: () => setHovered(index),
    onPointerLeave: () => setHovered(null),
    onFocus: () => {
      setFocused(index);
      setTabIndex(index);
    },
    onBlur: () => setFocused(null),
    onClick: onSelect,
    onKeyDown: (event) => {
      let next;
      switch (event.key) {
        case 'ArrowLeft': next = Math.max(0, index - 1); break;
        case 'ArrowRight': next = Math.min(count - 1, index + 1); break;
        case 'Home': next = 0; break;
        case 'End': next = count - 1; break;
        case 'Enter':
        case ' ':
          if (onSelect) {
            event.preventDefault();
            onSelect();
          }
          return;
        default: return;
      }
      event.preventDefault();
      refs.current[next]?.focus();
    },
  });

  return { active: hovered ?? focused, pointProps, scrollRef };
}

function ChartTooltip({ children }) {
  return (
    <div className="pointer-events-none absolute right-2 top-0 z-10 max-w-[calc(100%-1rem)] rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs shadow-md">
      {children}
    </div>
  );
}

function RevenueChart({ data, mode }) {
  const gradientId = useId();
  const { active, pointProps } = useChartPoints(data.length);
  const width = CHART_WIDTH;
  const right = PLOT_RIGHT;
  const scale = chartScale(data.map((row) => row.DoanhThuB2C));
  const slot = (right - PLOT_LEFT) / data.length;
  const points = data.map((row, index) => ({
    ...row,
    x: PLOT_LEFT + slot * (index + 0.5),
    y: scale.y(row.DoanhThuB2C),
    storageAndClearance: row.DoanhThuLuuKho + row.DoanhThuThanhLy,
  }));
  const total = data.reduce((sum, row) => sum + row.DoanhThuB2C, 0);
  const peak = points.reduce((best, point) => point.DoanhThuB2C > best.DoanhThuB2C ? point : best);
  const line = points.map(({ x, y }) => x + ',' + y).join(' ');
  const zero = scale.y(0);
  const activePoint = points[active];
  const labelStep = mode === 'day' ? Math.max(1, Math.ceil(64 / slot)) : 1;

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          ['Tổng DT B2C kỳ', total],
          ['Trung bình', total / data.length],
          ['Đỉnh DT B2C · ' + peak.shortLabel, peak.DoanhThuB2C],
        ].map(([label, amount]) => (
          <div key={label} className="rounded-xl border border-border-soft bg-surface-subtle px-3 py-2">
            <dt className="truncate text-xs font-semibold text-muted-foreground" title={label}>{label}</dt>
            <dd className="mt-1 text-base font-extrabold text-primary tabular-nums">{formatCurrency(amount)}</dd>
          </div>
        ))}
      </dl>

      <div className="relative">
        {activePoint && (
          <ChartTooltip>
            <p className="mb-1 font-bold text-ink">{activePoint.fullLabel}</p>
            <p className="font-semibold text-primary tabular-nums">Doanh thu B2C · {formatCurrency(activePoint.DoanhThuB2C)}</p>
            {activePoint.storageAndClearance > 0 && (
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                Lưu kho/TL · {formatCurrency(activePoint.storageAndClearance)}
              </p>
            )}
          </ChartTooltip>
        )}
        <div className="overflow-x-auto">
          <svg
            viewBox={'0 0 ' + width + ' ' + CHART_HEIGHT}
            className="h-60 w-full min-w-[600px] select-none"
            role="group"
            aria-label="Doanh thu B2C theo kỳ. Dùng phím mũi tên trái và phải để xem từng mốc."
          >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--color-chart-line)" stopOpacity=".28" />
              <stop offset="100%" stopColor="var(--color-chart-line)" stopOpacity=".03" />
            </linearGradient>
          </defs>
          <ChartAxis right={right} scale={scale} />
          <polygon points={points[0].x + ',' + zero + ' ' + line + ' ' + points.at(-1).x + ',' + zero} fill={'url(#' + gradientId + ')'} />
          <polyline points={line} fill="none" stroke="var(--color-chart-line)" strokeWidth="3" strokeLinejoin="round" />
          {points.map((point, index) => {
            const showLabel = mode !== 'day' || index === points.length - 1 ||
              (index % labelStep === 0 && points.length - 1 - index >= labelStep);
            return (
              <g
                key={point.key}
                {...pointProps(index)}
                role="img"
                aria-label={[
                  point.fullLabel,
                  'Doanh thu B2C ' + formatCurrency(point.DoanhThuB2C),
                  point.storageAndClearance > 0 && 'Lưu kho và thanh lý ' + formatCurrency(point.storageAndClearance),
                ].filter(Boolean).join(', ')}
              >
                <rect x={point.x - slot / 2} y={PLOT_TOP} width={slot} height={CHART_HEIGHT - PLOT_TOP} fill="transparent" />
                {active === index && (
                  <line x1={point.x} x2={point.x} y1={PLOT_TOP} y2={PLOT_BOTTOM} stroke="var(--color-chart-axis)" strokeDasharray="3 3" />
                )}
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={active === index ? 6 : mode === 'day' ? 3.5 : 4.5}
                  stroke="var(--color-cyan-ink)"
                  strokeWidth="2"
                  fill={active === index || point === peak ? 'var(--color-chart-line)' : 'var(--color-surface)'}
                />
                {showLabel && (
                  mode === 'week' ? (
                    <text x={point.x} y={PLOT_BOTTOM + 18} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular-nums">
                      <tspan x={point.x} dy="0" className="font-semibold fill-ink">{point.startLabel}</tspan>
                      <tspan x={point.x} dy="15">{point.endLabel}</tspan>
                    </text>
                  ) : (
                    <text x={point.x} y={PLOT_BOTTOM + 24} textAnchor="middle" className="fill-muted-foreground text-[12px] tabular-nums">
                      {point.shortLabel}
                    </text>
                  )
                )}
              </g>
            );
          })}
        </svg>
        </div>
      </div>
    </div>
  );
}

function monthLabel(monthKey) {
  return monthKey.slice(5) + '/' + monthKey.slice(2, 4);
}

function MonthlyBarChart({ months, field, label, selected, onSelect }) {
  const { active, pointProps } = useChartPoints(months.length);
  const width = CHART_WIDTH;
  const right = PLOT_RIGHT;
  const scale = chartScale(months.map((month) => Number(month[field])));
  const slot = (right - PLOT_LEFT) / months.length;
  const barWidth = Math.min(34, slot * 0.58);
  const zero = scale.y(0);
  const activeMonth = months[active];

  return (
    <div className="relative">
      {activeMonth && (
        <ChartTooltip>
          <strong className="mr-2">{monthLabel(activeMonth.ThangNam)}</strong>
          {label} <strong className="tabular-nums">{formatCurrency(activeMonth[field])}</strong>
        </ChartTooltip>
      )}
      <div className="overflow-x-auto">
        <svg
          viewBox={'0 0 ' + width + ' ' + CHART_HEIGHT}
          className="h-60 w-full min-w-[600px] select-none"
          role="group"
          aria-label={label + ' theo tháng. Dùng phím mũi tên để di chuyển.' + (onSelect ? ' Nhấn Enter để chọn tháng.' : '')}
        >
        <ChartAxis right={right} scale={scale} />
        {months.map((month, index) => {
          const value = Number(month[field]);
          const x = PLOT_LEFT + slot * (index + 0.5);
          const y = scale.y(value);
          const isSelected = month.ThangNam === selected;
          const positive = isSelected || active === index
            ? 'var(--color-chart-positive)'
            : 'var(--color-chart-positive-soft)';
          const color = onSelect
            ? (value < 0 ? 'var(--color-chart-negative)' : positive)
            : 'var(--color-chart-line)';
          return (
            <g
              key={month.ThangNam}
              {...pointProps(index, onSelect && (() => onSelect(month.ThangNam)))}
              role={onSelect ? 'button' : 'img'}
              aria-pressed={onSelect ? isSelected : undefined}
              aria-label={'Tháng ' + monthLabel(month.ThangNam) + ', ' + label + ' ' + formatCurrency(value)}
            >
              <rect
                x={x - slot / 2 + 2} y={PLOT_TOP} width={slot - 4} height={CHART_HEIGHT - PLOT_TOP - 3}
                rx="6"
                className={onSelect ? 'cursor-pointer' : undefined}
                fill={isSelected ? 'var(--color-primary-soft)' : 'transparent'}
                fillOpacity=".38"
                stroke={active === index ? 'var(--color-primary)' : 'none'}
              />
              <rect
                x={x - barWidth / 2}
                y={value === 0 ? zero - 1 : Math.min(y, zero)}
                width={barWidth}
                height={value === 0 ? 2 : Math.abs(zero - y)}
                rx="3"
                fill={value === 0 ? 'var(--color-chart-axis)' : color}
                className="pointer-events-none"
              />
              <text x={x} y={PLOT_BOTTOM + 24} textAnchor="middle" className="pointer-events-none fill-muted-foreground text-[12px] tabular-nums">
                {monthLabel(month.ThangNam)}
              </text>
            </g>
          );
        })}
      </svg>
      </div>
    </div>
  );
}

function MonthlyCosts({ month }) {
  const total = Number(month.TongChiPhi);
  const groups = COST_GROUPS.map((group) => {
    const amount = Number(month[group.field]);
    const pct = total > 0 ? Math.round((amount / total) * 100) : 0;
    return { ...group, amount, pct };
  });
  let end = 0;
  const segments = groups.filter(({ amount }) => amount > 0).map(({ amount, color }) => {
    const start = end;
    end += amount / total * 100;
    return color + ' ' + start + '% ' + end + '%';
  });
  const donut = total > 0 && segments.length > 0
    ? 'conic-gradient(' + segments.join(', ') + ')'
    : 'var(--color-chart-track)';

  return (
    <div aria-live="polite" className="flex h-full flex-col justify-center">
      <div className="mt-4 grid items-center gap-6 sm:grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[auto_minmax(0,1fr)]">
        <div
          aria-label={'Tổng chi ' + formatCurrency(total)}
          className="mx-auto grid h-48 w-48 shrink-0 place-items-center rounded-full shadow-xs"
          style={{ background: donut }}
        >
          <div className="flex h-32 w-32 flex-col items-center justify-center rounded-full bg-surface px-2 text-center shadow-inner">
            <span className="text-[11px] font-semibold text-muted-foreground">Tổng chi</span>
            <span className="mt-0.5 text-sm font-extrabold text-ink tabular-nums leading-tight">
              {formatCurrency(total)}
            </span>
          </div>
        </div>
        <dl className="space-y-3 text-xs">
          {groups.map(({ label, color, amount, pct }) => (
            <div key={label} className="flex items-center justify-between gap-3 rounded-lg bg-surface-subtle/60 px-2.5 py-2">
              <dt className="flex min-w-0 items-center gap-2 text-muted-foreground">
                <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span className="truncate font-medium text-ink">{label}</span>
              </dt>
              <dd className="flex shrink-0 items-baseline gap-2 tabular-nums">
                <span className="text-[11px] font-semibold text-muted-foreground">{pct}%</span>
                <span className="font-bold text-ink">{formatCurrency(amount)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

const pendingImportsPath = '/app/inventory?tab=imports&status=pending';
const pendingIncidentsPath = '/app/incidents?tab=incidents&status=pending';

function ApprovalList({ title, empty, children }) {
  return (
    <div className="rounded-xl border border-border-soft">
      <h3 className="rounded-t-xl bg-surface-subtle px-3 py-2 text-xs font-bold text-ink">{title}</h3>
      <div className="max-h-60 divide-y divide-border-soft overflow-y-auto overscroll-contain px-3">
        {children.length ? children : <p className="py-3 text-xs text-muted-foreground">{empty}</p>}
      </div>
    </div>
  );
}

function OperationsSummary({ queueCounts, kpi, latestMonth, emptyMessage }) {
  const queues = [
    { label: 'Đặt lịch Online chờ xác nhận', count: queueCounts.bookings ?? 0, path: '/app/orders?tab=bookings' },
    { label: 'COD shipper chờ thu hồi', count: queueCounts.cod ?? 0, path: '/app/deliveries?tab=pendingCod' },
    { label: 'Vật tư dưới mức tối thiểu', count: kpi?.SoVatTuCanhBao ?? 0, path: '/app/inventory' },
    { label: 'Đồ tồn quá hạn cần xử lý', count: kpi?.SoDonQuaHan ?? 0, path: '/app/overdue' },
  ];
  const revenue = Number(latestMonth?.TongDoanhThu ?? 0);
  const profit = Number(latestMonth?.LoiNhuanRong ?? 0);
  const metrics = [
    { label: 'Tổng doanh thu', value: formatCurrency(revenue) },
    { label: 'Tổng chi phí', value: formatCurrency(latestMonth?.TongChiPhi) },
    { label: 'Lợi nhuận ròng', value: formatCurrency(profit), color: profit >= 0 ? 'text-emerald-ink' : 'text-danger-ink' },
    { label: 'Biên lợi nhuận', value: revenue > 0 ? Math.round((profit / revenue) * 100) + '%' : '—' },
  ];

  return (
    <section className="evo-card min-w-0 flex-1 space-y-4 p-4" aria-labelledby="owner-operations-heading">
      <h2 id="owner-operations-heading" className="text-sm font-extrabold text-ink">Nhắc việc vận hành &amp; Tóm tắt tháng</h2>
      <div className="space-y-2">
        <h3 className="text-xs font-bold text-ink">Hàng đợi vận hành cần chú ý</h3>
        <ul className="divide-y divide-border-soft rounded-xl border border-border-soft">
          {queues.map(({ label, count, path }) => (
            <li key={path}>
              <Link
                to={targetPath(path)}
                className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-subtle hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              >
                <span>{label}</span>
                <span className="shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 font-bold text-primary tabular-nums">{count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-2 border-t border-border-soft pt-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h3 className="text-xs font-bold text-ink">Tóm tắt P&amp;L tháng gần nhất</h3>
          <Link to={targetPath('/app/finance')} className="text-xs font-semibold text-primary hover:underline">
            Chi tiết tài chính <span aria-hidden="true">→</span>
          </Link>
        </div>
        {latestMonth ? (
          <>
            <p className="text-xs text-muted-foreground tabular-nums">
              Tháng {latestMonth.ThangNam.slice(5)}/{latestMonth.ThangNam.slice(0, 4)}
            </p>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              {metrics.map(({ label, value, color = 'text-ink' }) => (
                <div key={label} className="min-w-0 rounded-xl border border-border-soft bg-surface-subtle px-3 py-2">
                  <dt className="font-semibold text-muted-foreground">{label}</dt>
                  <dd className={`mt-1 font-extrabold break-words tabular-nums ${color}`}>{value}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : <p className="text-xs text-muted-foreground">{emptyMessage}</p>}
      </div>
    </section>
  );
}

export default function OwnerDashboardPage() {
  const queueCounts = useOutletContext() || {};
  const [initialSnapshot] = useState(() => readDashboardCacheSnapshot(peekGetCache));

  const [kpi, setKpi] = useState(initialSnapshot.kpi);
  const [daily, setDaily] = useState(initialSnapshot.daily);
  const [months, setMonths] = useState(initialSnapshot.months);
  const [pendingImports, setPendingImports] = useState(initialSnapshot.pendingImports);
  const [pendingIncidents, setPendingIncidents] = useState(initialSnapshot.pendingIncidents);
  const [mode, setMode] = useState('day');
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [loading, setLoading] = useState(!initialSnapshot.hasWarmSnapshot);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [confirmState, setConfirmState] = useState(null);
  const [confirmError, setConfirmError] = useState('');
  const [banner, setBanner] = useState({ type: '', message: '' });
  const requestSeqRef = useRef(0);

  const loadData = async (force = false) => {
    const seq = ++requestSeqRef.current;
    const isStale = () => seq !== requestSeqRef.current;
    if (force || !kpi) setLoading(true);
    setError('');
    let firstError = null;
    const recordError = (err) => {
      if (!isStale() && !firstError) {
        firstError = err;
        setError(getErrorMessage(err));
      }
    };

    // Progressive updates: fast KPIs & approval queues paint immediately without waiting for heavy P&L views.
    await Promise.allSettled([
      api.get('/admin/dashboard', { forceRefresh: force })
        .then((data) => { if (!isStale()) setKpi(data && typeof data === 'object' && !Array.isArray(data) ? data : null); })
        .catch(recordError),
      api.get('/inventory/imports', { params: PENDING_IMPORTS_PARAMS, forceRefresh: force })
        .then((data) => { if (!isStale()) setPendingImports(Array.isArray(data?.items) ? data.items : []); })
        .catch(recordError),
      api.get('/incidents', { params: PENDING_INCIDENTS_PARAMS, forceRefresh: force })
        .then((data) => { if (!isStale()) setPendingIncidents(Array.isArray(data) ? data : []); })
        .catch(recordError),
      api.get('/admin/reports/daily', { forceRefresh: force })
        .then((data) => { if (!isStale()) setDaily(Array.isArray(data) ? data : []); })
        .catch(recordError),
      api.get('/finance/pnl', { forceRefresh: force })
        .then((data) => { if (!isStale()) setMonths(normalizePnlMonths(data) ?? []); })
        .catch(recordError),
    ]);

    if (!isStale()) setLoading(false);
  };

  useEffect(() => {
    loadData(false);
    return () => { requestSeqRef.current += 1; };
  }, []);

  async function handleConfirmApproval() {
    if (!confirmState) return;
    setBusyId(confirmState.id);
    setConfirmError('');
    setBanner({ type: '', message: '' });
    try {
      await confirmState.run();
      const msg = confirmState.successMessage;
      setConfirmState(null);
      setBanner({ type: 'success', message: msg });
      await loadData(true);
      window.dispatchEvent(new Event('evo:owner-badges-updated'));
    } catch (err) {
      setConfirmError(getErrorMessage(err));
    } finally {
      setBusyId('');
    }
  }

  function requestImportAction(item, action) {
    setConfirmError('');
    setConfirmState({
      id: item.MaPhieuNhap,
      title: action === 'approve' ? 'Xác nhận duyệt phiếu nhập' : 'Xác nhận hủy phiếu nhập',
      message:
        action === 'approve'
          ? `Duyệt phiếu nhập ${item.MaPhieuNhap} (${item.TenNhaCungCap}) và cộng tồn kho ngay?`
          : `Hủy phiếu nhập ${item.MaPhieuNhap} (${item.TenNhaCungCap})? Thao tác này không thể hoàn tác.`,
      confirmLabel: action === 'approve' ? 'Duyệt phiếu' : 'Hủy phiếu',
      danger: action === 'cancel',
      successMessage: `${action === 'approve' ? 'Đã duyệt' : 'Đã hủy'} phiếu nhập ${item.MaPhieuNhap}.`,
      run: () => api.post(`/inventory/imports/${item.MaPhieuNhap}/${action}`),
    });
  }

  function requestIncidentAction(incident, trangThaiMoi) {
    setConfirmError('');
    setConfirmState({
      id: incident.MaSuCo,
      title: trangThaiMoi === 'Đã duyệt' ? 'Xác nhận duyệt sự cố' : 'Xác nhận từ chối sự cố',
      message:
        trangThaiMoi === 'Đã duyệt'
          ? `Duyệt sự cố ${incident.MaSuCo} (${incident.MaDonGiat}) với mức bồi thường ${formatCurrency(incident.MucTienBoiThuong)}?`
          : `Từ chối sự cố ${incident.MaSuCo} (${incident.MaDonGiat})?`,
      confirmLabel: trangThaiMoi === 'Đã duyệt' ? 'Duyệt sự cố' : 'Từ chối',
      danger: trangThaiMoi === 'Từ chối',
      successMessage: `${trangThaiMoi === 'Đã duyệt' ? 'Đã duyệt' : 'Đã từ chối'} sự cố ${incident.MaSuCo}.`,
      run: () =>
        api.patch(`/incidents/${incident.MaSuCo}`, {
          trangThaiMoi,
          mucTienBoiThuong: Number(incident.MucTienBoiThuong ?? 0),
        }),
    });
  }

  const safeDaily = Array.isArray(daily) ? daily : [];
  const safeMonths = Array.isArray(months) ? months : null;
  const safePendingImports = Array.isArray(pendingImports) ? pendingImports : null;
  const safePendingIncidents = Array.isArray(pendingIncidents) ? pendingIncidents : null;

  const revenue = useMemo(() => groupRevenue(safeDaily, mode), [safeDaily, mode]);
  const latestMonth = safeMonths?.at(-1);
  const month = safeMonths?.find((item) => item.ThangNam === selectedMonth) ?? latestMonth;
  const year = getHueDateString().slice(0, 4);
  const b2bByMonth = new Map((safeMonths ?? []).map((item) => [item.ThangNam, Number(item.DoanhThuB2B ?? 0)]));
  const b2bMonths = Array.from({ length: 12 }, (_, index) => {
    const key = year + '-' + String(index + 1).padStart(2, '0');
    return { ThangNam: key, DoanhThuB2B: b2bByMonth.get(key) ?? 0 };
  });
  const b2bTotal = b2bMonths.reduce((sum, item) => sum + item.DoanhThuB2B, 0);
  const b2bPeak = b2bMonths.reduce((best, item) => item.DoanhThuB2B > best.DoanhThuB2B ? item : best);
  const importCount = safePendingImports?.length ?? 0;
  const incidentCount = safePendingIncidents?.length ?? 0;
  const emptyMessage = loading ? 'Đang tải dữ liệu…' : 'Chưa có dữ liệu báo cáo.';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <LayoutDashboard aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Tổng quan vận hành</h1>
        </div>
        <button type="button" onClick={() => loadData(true)} disabled={loading || Boolean(busyId)} className="evo-btn-secondary px-3 py-2 text-xs">
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Làm mới
        </button>
      </div>

      <StatusBanner type="error" message={error} onClose={() => setError('')} />
      <StatusBanner type={banner.type} message={banner.message} onClose={() => setBanner({ type: '', message: '' })} />

      <OwnerActionAlertCenter />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="evo-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Doanh thu hôm nay</span>
            <DollarSign aria-hidden="true" className="h-4 w-4 text-emerald-ink" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-ink tabular-nums">
            {kpi ? formatCurrency(kpi.DoanhThuHomNay) : '—'}
          </p>
        </div>

        <Link to={targetPath('/app/orders')} className="evo-card p-4 transition hover:border-primary/50">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Đơn đang xử lý</span>
            <ShoppingBag aria-hidden="true" className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-primary tabular-nums">
            {kpi ? (kpi.SoDonDangXuLy ?? 0) : '—'}
          </p>
        </Link>

        <Link to={targetPath('/app/inventory')} className="evo-card p-4 transition hover:border-amber-400">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Vật tư cảnh báo</span>
            <Package aria-hidden="true" className="h-4 w-4 text-amber-ink" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-ink tabular-nums">
            {kpi ? (kpi.SoVatTuCanhBao ?? 0) : '—'}
          </p>
        </Link>

        <Link to={targetPath('/app/overdue')} className="evo-card p-4 transition hover:border-rose-400">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Đồ tồn quá hạn</span>
            <Archive aria-hidden="true" className="h-4 w-4 text-danger-ink" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-danger-ink tabular-nums">
            {kpi ? (kpi.SoDonQuaHan ?? 0) : '—'}
          </p>
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          <section className="evo-card min-w-0 space-y-4 p-4" aria-labelledby="owner-revenue-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="owner-revenue-heading" className="text-sm font-extrabold text-ink">Doanh thu B2C</h2>
              <div role="group" aria-label="Kỳ doanh thu" className="inline-flex gap-1 rounded-full bg-surface-subtle p-1">
                {REVENUE_MODES.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={mode === id}
                    onClick={() => setMode(id)}
                    className="rounded-full px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-primary aria-pressed:bg-primary aria-pressed:text-white"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {revenue.length > 0
              ? <RevenueChart data={revenue} mode={mode} />
              : <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>}
          </section>
          <section className="evo-card min-w-0 space-y-3 p-4" aria-labelledby="owner-b2b-heading">
            <h2 id="owner-b2b-heading" className="text-sm font-extrabold text-ink">Doanh thu B2B theo tháng</h2>
            {safeMonths ? (
              <>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-border-soft bg-surface-subtle px-3 py-2">
                    <dt className="font-semibold text-muted-foreground">Tổng B2B năm {year}</dt>
                    <dd className="mt-1 font-extrabold text-primary tabular-nums">{formatCurrency(b2bTotal)}</dd>
                  </div>
                  <div className="rounded-xl border border-border-soft bg-surface-subtle px-3 py-2">
                    <dt className="font-semibold text-muted-foreground">Tháng đỉnh B2B</dt>
                    <dd className="mt-1 font-extrabold text-primary tabular-nums">
                      {b2bPeak.DoanhThuB2B > 0 ? monthLabel(b2bPeak.ThangNam) + ' · ' + formatCurrency(b2bPeak.DoanhThuB2B) : '—'}
                    </dd>
                  </div>
                </dl>
                <MonthlyBarChart months={b2bMonths} field="DoanhThuB2B" label="Doanh thu B2B" />
              </>
            ) : <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <section className="evo-card min-w-0 space-y-3 p-4" aria-labelledby="owner-approvals-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="owner-approvals-heading" className="flex items-center gap-2 text-sm font-extrabold text-ink">
                Việc cần duyệt
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs text-danger-ink tabular-nums">{importCount + incidentCount}</span>
              </h2>
              <div className="flex gap-3 text-xs font-semibold text-primary">
                <Link to={targetPath(pendingImportsPath)} className="hover:underline">Tất cả phiếu nhập</Link>
                <Link to={targetPath(pendingIncidentsPath)} className="hover:underline">Tất cả sự cố</Link>
              </div>
            </div>
            <ApprovalList title="Phiếu nhập kho chờ duyệt"
              empty={safePendingImports ? 'Không có phiếu chờ duyệt.' : loading ? 'Đang tải…' : 'Không tải được phiếu nhập.'}>
              {(safePendingImports ?? []).map((item) => (
                <div key={item.MaPhieuNhap} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0 flex-1 basis-32 break-words text-xs">
                    <p className="font-data font-bold text-primary">{item.MaPhieuNhap}</p>
                    <p className="font-semibold">{item.TenNhaCungCap}</p>
                    <p className="text-muted-foreground tabular-nums">{formatDateTime(item.ThoiDiemNhap)}</p>
                    {item.TongTienPhieuNhap != null && (
                      <p className="text-muted-foreground tabular-nums">Ước tính {formatCurrency(item.TongTienPhieuNhap)}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" disabled={busyId === item.MaPhieuNhap || loading} className="evo-btn-primary px-2.5 py-1 text-xs"
                      onClick={() => requestImportAction(item, 'approve')}>Duyệt</button>
                    <button type="button" disabled={busyId === item.MaPhieuNhap || loading} className="evo-btn-secondary px-2.5 py-1 text-xs text-danger-ink"
                      onClick={() => requestImportAction(item, 'cancel')}>Hủy</button>
                  </div>
                </div>
              ))}
            </ApprovalList>
            <ApprovalList title="Sự cố bồi thường chờ duyệt"
              empty={safePendingIncidents ? 'Không có sự cố chờ duyệt.' : loading ? 'Đang tải…' : 'Không tải được sự cố.'}>
              {(safePendingIncidents ?? []).map((item) => (
                <div key={item.MaSuCo} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0 flex-1 basis-32 break-words text-xs">
                    <p className="font-data font-bold text-primary">{item.MaSuCo} · {item.MaDonGiat}</p>
                    <p className="font-semibold">{item.HangMucHuHong}</p>
                    <p className="text-muted-foreground">{item.TenKhachHang}</p>
                    <p className="text-muted-foreground tabular-nums">Bồi thường {formatCurrency(item.MucTienBoiThuong)}</p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" disabled={busyId === item.MaSuCo || loading} className="evo-btn-primary px-2.5 py-1 text-xs"
                      onClick={() => requestIncidentAction(item, 'Đã duyệt')}>Duyệt</button>
                    <button type="button" disabled={busyId === item.MaSuCo || loading} className="evo-btn-secondary px-2.5 py-1 text-xs text-danger-ink"
                      onClick={() => requestIncidentAction(item, 'Từ chối')}>Từ chối</button>
                  </div>
                </div>
              ))}
            </ApprovalList>
          </section>
          <OperationsSummary queueCounts={queueCounts} kpi={kpi} latestMonth={latestMonth} emptyMessage={emptyMessage} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="evo-card min-w-0 space-y-3 p-4 lg:col-span-7" aria-labelledby="owner-profit-heading">
          <h2 id="owner-profit-heading" className="text-sm font-extrabold text-ink">Biểu đồ Lợi nhuận ròng theo tháng</h2>
          {month ? (
            <>
              <p className="text-xs text-muted-foreground">Chọn cột để xem chi phí của tháng.</p>
              <MonthlyBarChart months={safeMonths} field="LoiNhuanRong" label="Lợi nhuận ròng" selected={month.ThangNam} onSelect={setSelectedMonth} />
            </>
          ) : <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>}
        </section>
        <section className="evo-card flex min-w-0 flex-col p-4 lg:col-span-5" aria-labelledby="owner-costs-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="owner-costs-heading" className="text-sm font-extrabold text-ink">
              Cơ cấu chi phí
            </h2>
            {safeMonths?.length > 0 && month && (
              <select
                aria-label="Chọn tháng xem cơ cấu chi phí"
                value={month.ThangNam}
                onChange={(event) => setSelectedMonth(event.target.value)}
                className="rounded-lg border border-border-subtle bg-surface-subtle px-2.5 py-1 text-xs font-semibold text-ink tabular-nums focus:border-primary focus:outline-none"
              >
                {[...safeMonths].reverse().map((item) => (
                  <option key={item.ThangNam} value={item.ThangNam}>
                    Tháng {item.ThangNam.slice(5)}/{item.ThangNam.slice(0, 4)}
                  </option>
                ))}
              </select>
            )}
          </div>
          {month
            ? <MonthlyCosts month={month} />
            : <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || 'Xác nhận'}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Xác nhận'}
        danger={Boolean(confirmState?.danger)}
        busy={Boolean(busyId)}
        error={confirmError}
        onConfirm={handleConfirmApproval}
        onClose={() => {
          setConfirmError('');
          setConfirmState(null);
        }}
      />
    </div>
  );
}
