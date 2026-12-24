import { targetPath } from '../../config/appTarget';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Archive, DollarSign, LayoutDashboard, Package, RefreshCw, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../../api/client';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, parseDateYmd } from '../../utils/format';

const REVENUE_MODES = [
  { id: 'day', label: 'Ngày' },
  { id: 'week', label: 'Tuần' },
  { id: 'month', label: 'Tháng' },
];
const REVENUE_FIELDS = [
  'DoanhThuB2C', 'DoanhThuB2B', 'DoanhThuLuuKho', 'DoanhThuThanhLy', 'TongDoanhThu',
];
const COST_GROUPS = [
  { field: 'ChiPhiNhapVatTu', label: 'Nhập vật tư', color: 'var(--color-chart-line)' },
  { field: 'ChiPhiLuong', label: 'Lương nhân viên', color: 'var(--color-chart-positive)' },
  { field: 'ChiPhiVanHanhKhac', label: 'Chi phí vận hành', color: 'var(--color-primary)' },
  { field: 'ChiPhiBoiThuong', label: 'Bồi thường sự cố', color: 'var(--color-chart-negative)' },
];
const DAY_MS = 86_400_000;
const PLOT_LEFT = 72;
const PLOT_TOP = 18;
const PLOT_BOTTOM = 188;
const CHART_HEIGHT = 222;
const compactNumber = new Intl.NumberFormat('vi-VN', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

function dateKey(date) {
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dayLabel(key) {
  return key.slice(5).split('-').reverse().join('/');
}

function groupRevenue(daily, mode) {
  const days = daily.flatMap((row) => {
    const date = parseDateYmd(row.NgayBaoCao);
    return date ? [{ row, time: Date.UTC(date.year, date.month - 1, date.day) }] : [];
  }).sort((a, b) => a.time - b.time);
  if (!days.length) return [];

  const cutoff = days.at(-1).time - 29 * DAY_MS;
  const groups = new Map();
  for (const { row, time } of days) {
    if (mode === 'day' && time < cutoff) continue;
    const date = new Date(time);
    const day = dateKey(date);
    const monday = new Date(time - ((date.getUTCDay() + 6) % 7) * DAY_MS);
    const key = mode === 'month' ? day.slice(0, 7) : mode === 'week' ? dateKey(monday) : day;
    if (!groups.has(key)) {
      const shortLabel = mode === 'month' ? key.slice(5) + '/' + key.slice(2, 4) : dayLabel(key);
      const fullLabel = mode === 'week'
        ? 'Tuần ' + key.split('-').reverse().join('/') + ' – ' +
          dateKey(new Date(monday.getTime() + 6 * DAY_MS)).split('-').reverse().join('/')
        : mode === 'month' ? 'Tháng ' + key : key.split('-').reverse().join('/');
      groups.set(key, { key, shortLabel, fullLabel });
    }
    const group = groups.get(key);
    for (const field of REVENUE_FIELDS) {
      group[field] = (group[field] ?? 0) + Number(row[field] ?? 0);
    }
  }
  return [...groups.values()];
}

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

function RevenueChart({ data }) {
  const gradientId = useId();
  const { active, pointProps, scrollRef } = useChartPoints(data.length);
  const width = Math.max(600, PLOT_LEFT + 28 + data.length * 24);
  const right = width - 28;
  const scale = chartScale(data.map((row) => row.TongDoanhThu));
  const slot = (right - PLOT_LEFT) / data.length;
  const points = data.map((row, index) => ({
    ...row,
    x: PLOT_LEFT + slot * (index + 0.5),
    y: scale.y(row.TongDoanhThu),
  }));
  const total = data.reduce((sum, row) => sum + row.TongDoanhThu, 0);
  const peak = points.reduce((best, point) => point.TongDoanhThu > best.TongDoanhThu ? point : best);
  const line = points.map(({ x, y }) => x + ',' + y).join(' ');
  const zero = scale.y(0);
  const activePoint = points[active];
  const labelStep = Math.max(1, Math.ceil(52 / slot));

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          ['Tổng doanh thu kỳ', total],
          ['Trung bình', total / data.length],
          ['Đỉnh doanh thu · ' + peak.shortLabel, peak.TongDoanhThu],
        ].map(([label, amount]) => (
          <div key={label} className="rounded-xl border border-border-soft bg-surface-subtle px-3 py-2">
            <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-base font-extrabold text-primary tabular-nums">{formatCurrency(amount)}</dd>
          </div>
        ))}
      </dl>

      <div className="relative">
        {activePoint && (
          <ChartTooltip>
            <p className="mb-1 font-bold text-ink">{activePoint.fullLabel}</p>
            <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 tabular-nums">
              <dt>DT B2C</dt><dd className="text-right">{formatCurrency(activePoint.DoanhThuB2C)}</dd>
              <dt>DT B2B</dt><dd className="text-right">{formatCurrency(activePoint.DoanhThuB2B)}</dd>
              <dt>Lưu kho/TL</dt><dd className="text-right">{formatCurrency(activePoint.DoanhThuLuuKho + activePoint.DoanhThuThanhLy)}</dd>
              <dt className="font-bold text-primary">Tổng thu</dt>
              <dd className="text-right font-bold text-primary">{formatCurrency(activePoint.TongDoanhThu)}</dd>
            </dl>
          </ChartTooltip>
        )}
        <div ref={scrollRef} className="overflow-x-auto">
          <svg
            viewBox={'0 0 ' + width + ' ' + CHART_HEIGHT}
            style={{ minWidth: width }}
            className="h-56 w-full select-none"
            role="group"
            aria-label="Doanh thu theo kỳ. Dùng phím mũi tên trái và phải để xem từng mốc."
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
            {points.map((point, index) => (
              <g
                key={point.key}
                {...pointProps(index)}
                role="img"
                aria-label={[
                  point.fullLabel,
                  'Doanh thu B2C ' + formatCurrency(point.DoanhThuB2C),
                  'Doanh thu B2B ' + formatCurrency(point.DoanhThuB2B),
                  'Lưu kho và thanh lý ' + formatCurrency(point.DoanhThuLuuKho + point.DoanhThuThanhLy),
                  'Tổng thu ' + formatCurrency(point.TongDoanhThu),
                ].join(', ')}
              >
                <rect x={point.x - slot / 2} y={PLOT_TOP} width={slot} height={CHART_HEIGHT - PLOT_TOP} fill="transparent" />
                {active === index && (
                  <line x1={point.x} x2={point.x} y1={PLOT_TOP} y2={PLOT_BOTTOM} stroke="var(--color-chart-axis)" strokeDasharray="3 3" />
                )}
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={active === index ? 6 : 3.5}
                  stroke="var(--color-cyan-ink)"
                  strokeWidth="2"
                  fill={active === index || point === peak ? 'var(--color-chart-line)' : 'var(--color-surface)'}
                />
                {(index === points.length - 1 ||
                  (index % labelStep === 0 && points.length - 1 - index >= labelStep)) && (
                  <text x={point.x} y={PLOT_BOTTOM + 22} textAnchor="middle" className="fill-muted-foreground text-[12px] tabular-nums">
                    {point.shortLabel}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}

function MonthlyProfitChart({ months, selected, onSelect }) {
  const { active, pointProps, scrollRef } = useChartPoints(months.length);
  const width = Math.max(450, PLOT_LEFT + 16 + months.length * 52);
  const right = width - 16;
  const scale = chartScale(months.map((month) => Number(month.LoiNhuanRong)));
  const slot = (right - PLOT_LEFT) / months.length;
  const barWidth = Math.min(34, slot * 0.62);
  const zero = scale.y(0);
  const activeMonth = months[active];

  return (
    <div className="relative">
      {activeMonth && (
        <ChartTooltip>
          <strong className="mr-2">{activeMonth.ThangNam}</strong>
          Lợi nhuận ròng <strong className="tabular-nums">{formatCurrency(activeMonth.LoiNhuanRong)}</strong>
        </ChartTooltip>
      )}
      <div ref={scrollRef} className="overflow-x-auto">
        <svg
          viewBox={'0 0 ' + width + ' ' + CHART_HEIGHT}
          style={{ minWidth: width }}
          className="h-56 w-full select-none"
          role="group"
          aria-label="Lợi nhuận ròng theo tháng. Dùng phím mũi tên để di chuyển và Enter để chọn tháng."
        >
          <ChartAxis right={right} scale={scale} />
          {months.map((month, index) => {
            const profit = Number(month.LoiNhuanRong);
            const x = PLOT_LEFT + slot * (index + 0.5);
            const y = scale.y(profit);
            const isSelected = month.ThangNam === selected;
            const positive = isSelected || active === index
              ? 'var(--color-chart-positive)'
              : 'var(--color-chart-positive-soft)';
            const color = profit < 0 ? 'var(--color-chart-negative)' : positive;
            return (
              <g
                key={month.ThangNam}
                {...pointProps(index, () => onSelect(month.ThangNam))}
                role="button"
                aria-pressed={isSelected}
                aria-label={'Tháng ' + month.ThangNam + ', lợi nhuận ròng ' + formatCurrency(profit)}
              >
                <rect
                  x={x - slot / 2 + 2} y={PLOT_TOP} width={slot - 4} height={CHART_HEIGHT - PLOT_TOP - 3}
                  rx="6"
                  className="cursor-pointer"
                  fill={isSelected ? 'var(--color-primary-soft)' : 'transparent'}
                  fillOpacity=".38"
                  stroke={active === index ? 'var(--color-primary)' : 'none'}
                />
                <rect
                  x={x - barWidth / 2}
                  y={profit === 0 ? zero - 1 : Math.min(y, zero)}
                  width={barWidth}
                  height={profit === 0 ? 2 : Math.abs(zero - y)}
                  rx="2"
                  fill={profit === 0 ? 'var(--color-chart-axis)' : color}
                  className="pointer-events-none"
                />
                <text x={x} y={PLOT_BOTTOM + 22} textAnchor="middle" className="pointer-events-none fill-muted-foreground text-[12px] tabular-nums">
                  {month.ThangNam.slice(5)}/{month.ThangNam.slice(2, 4)}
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
  const groups = COST_GROUPS.map((group) => ({ ...group, amount: Number(month[group.field]) }));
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
    <div aria-live="polite">
      <div className="mt-4 grid items-center gap-4 sm:grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[auto_minmax(0,1fr)]">
        <div aria-hidden="true" className="mx-auto grid h-24 w-24 place-items-center rounded-full" style={{ background: donut }}>
          <div className="h-16 w-16 rounded-full bg-surface" />
        </div>
        <dl className="space-y-2 text-xs">
          {groups.map(({ label, color, amount }) => (
            <div key={label} className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                {label}
              </dt>
              <dd className="shrink-0 font-semibold text-ink tabular-nums">{formatCurrency(amount)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <dl className="mt-4 space-y-2 border-t border-border-soft pt-3 text-xs tabular-nums">
        <div className="flex justify-between gap-2">
          <dt>Doanh thu</dt><dd className="font-semibold">{formatCurrency(month.TongDoanhThu)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>Tổng chi</dt><dd className="font-semibold">{formatCurrency(total)}</dd>
        </div>
        <div className="flex justify-between gap-2 font-bold">
          <dt>Lợi nhuận ròng</dt>
          <dd className={Number(month.LoiNhuanRong) < 0 ? 'text-danger-ink' : 'text-emerald-ink'}>
            {formatCurrency(month.LoiNhuanRong)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export default function OwnerDashboardPage() {
  const [kpi, setKpi] = useState(null);
  const [daily, setDaily] = useState([]);
  const [months, setMonths] = useState([]);
  const [mode, setMode] = useState('day');
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async (force = false) => {
    setLoading(true);
    setError('');
    const [dashboard, reports, pnl] = await Promise.allSettled([
      api.get('/admin/dashboard', { forceRefresh: force }),
      api.get('/admin/reports/daily', { forceRefresh: force }),
      api.get('/finance/pnl', { forceRefresh: force }),
    ]);
    if (dashboard.status === 'fulfilled') setKpi(dashboard.value);
    if (reports.status === 'fulfilled') setDaily(reports.value ?? []);
    if (pnl.status === 'fulfilled') {
      // The current SQL view exposes net profit as LaiRong.
      const sorted = (pnl.value ?? [])
        .map((row) => ({ ...row, LoiNhuanRong: row.LoiNhuanRong ?? row.LaiRong }))
        .sort((a, b) => a.ThangNam.localeCompare(b.ThangNam));
      setMonths(sorted);
    }
    const failed = [dashboard, reports, pnl].find((result) => result.status === 'rejected');
    if (failed) setError(getErrorMessage(failed.reason));
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const revenue = useMemo(() => groupRevenue(daily, mode), [daily, mode]);
  const month = months.find((item) => item.ThangNam === selectedMonth) ?? months.at(-1);
  const emptyMessage = loading ? 'Đang tải dữ liệu…' : 'Chưa có dữ liệu báo cáo.';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <LayoutDashboard aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Tổng quan vận hành</h1>
        </div>
        <button type="button" onClick={() => loadData(true)} disabled={loading} className="evo-btn-secondary px-3 py-2 text-xs">
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Làm mới
        </button>
      </div>

      <StatusBanner type="error" message={error} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="evo-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Doanh thu hôm nay</span>
            <DollarSign aria-hidden="true" className="h-4 w-4 text-emerald-ink" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-ink tabular-nums">
            {formatCurrency(kpi?.DoanhThuHomNay)}
          </p>
        </div>

          <Link to={targetPath('/app/orders')} className="evo-card p-4 transition hover:border-primary/50">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Đơn đang xử lý</span>
              <ShoppingBag aria-hidden="true" className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-primary tabular-nums">
              {kpi?.SoDonDangXuLy ?? 0}
            </p>
          </Link>

        <Link to={targetPath('/app/inventory')} className="evo-card p-4 transition hover:border-amber-400">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Vật tư cảnh báo</span>
            <Package aria-hidden="true" className="h-4 w-4 text-amber-ink" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-ink tabular-nums">
            {kpi?.SoVatTuCanhBao ?? 0}
          </p>
        </Link>

        <Link to={targetPath('/app/overdue')} className="evo-card p-4 transition hover:border-rose-400">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Đồ tồn quá hạn</span>
            <Archive aria-hidden="true" className="h-4 w-4 text-danger-ink" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-danger-ink tabular-nums">
            {kpi?.SoDonQuaHan ?? 0}
          </p>
        </Link>
      </div>

      <section className="evo-card space-y-3 p-4">
        <h2 className="font-bold">Việc cần duyệt</h2>
        <div className="flex flex-wrap gap-2">
          <Link className="evo-btn-secondary" to={targetPath('/app/inventory?tab=imports&status=pending')}>Phiếu nhập kho ({kpi?.SoPhieuNhapChoDuyet ?? 0})</Link>
          <Link className="evo-btn-secondary" to={targetPath('/app/incidents?tab=incidents&status=pending')}>Sự cố ({kpi?.SoSuCoChoDuyet ?? 0})</Link>
        </div>
      </section>
      <section className="evo-card min-w-0 space-y-4 p-4" aria-labelledby="owner-revenue-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="owner-revenue-heading" className="text-sm font-extrabold text-ink">Biểu đồ Doanh thu</h2>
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
          ? <RevenueChart key={mode} data={revenue} />
          : <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>}
      </section>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="evo-card min-w-0 space-y-3 p-4 lg:col-span-7" aria-labelledby="owner-profit-heading">
          <h2 id="owner-profit-heading" className="text-sm font-extrabold text-ink">Biểu đồ Lợi nhuận ròng theo tháng</h2>
          {month ? (
            <>
              <p className="text-xs text-muted-foreground">Chọn cột để xem chi phí của tháng.</p>
              <MonthlyProfitChart months={months} selected={month.ThangNam} onSelect={setSelectedMonth} />
            </>
          ) : <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>}
        </section>
        <section className="evo-card min-w-0 p-4 lg:col-span-5" aria-labelledby="owner-costs-heading">
          <h2 id="owner-costs-heading" className="text-sm font-extrabold text-ink">
            Cơ cấu chi phí tháng {month?.ThangNam}
          </h2>
          {month
            ? <MonthlyCosts month={month} />
            : <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>}
        </section>
      </div>
    </div>
  );
}
