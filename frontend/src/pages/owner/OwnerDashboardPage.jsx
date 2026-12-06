import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  Info,
  LineChart,
  PieChart,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { api, getCachedGet } from '../../api/client';
import { formatCurrency, formatDate, parseDateYmd } from '../../utils/format';

const SALARY_PER_SHIFT = 150000;
const DAILY_OPERATING_COST = 300000;

function RevenueLineChart({ data, maxRevenue, mode }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [focusIdx, setFocusIdx] = useState(0);
  const pointRefs = useRef([]);
  const scrollRef = useRef(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
  }, [data, mode]);

  const width = 820;
  const height = mode === 'week' ? 262 : 250;
  const padLeft = 88;
  const padRight = 32;
  const padTop = 28;
  const padBottom = mode === 'week' ? 48 : 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const MILLION = 1_000_000;
  const rawStep = Math.max(maxRevenue, MILLION) / 4;
  const stepInMillions =
    rawStep <= 1 * MILLION
      ? 1
      : rawStep <= 2 * MILLION
      ? 2
      : rawStep <= 5 * MILLION
      ? 5
      : rawStep <= 10 * MILLION
      ? 10
      : Math.ceil(rawStep / (5 * MILLION)) * 5;
  const niceStep = stepInMillions * MILLION;
  const niceMax = Math.max(niceStep, Math.ceil(maxRevenue / niceStep) * niceStep);
  const tickCount = Math.round(niceMax / niceStep);

  const points = data.map((row, idx) => {
    const x =
      data.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (data.length - 1)) * plotW;
    const rev = Number(row.TongDoanhThu || 0);
    const y = padTop + plotH - (rev / niceMax) * plotH;
    return { ...row, idx, x, y, rev };
  });

  const periodStats = useMemo(() => {
    if (points.length === 0) return { total: 0, avg: 0, peak: null };
    let total = 0;
    let peak = points[0];
    for (const p of points) {
      total += p.rev;
      if (p.rev > peak.rev) peak = p;
    }
    return { total, avg: Math.round(total / points.length), peak };
  }, [points]);

  const polylineStr = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPathStr =
    points.length > 0
      ? `M ${points[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} ` +
        points.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
        ` L ${points[points.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : '';

  const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => {
    const val = i * niceStep;
    const ratio = val / niceMax;
    return {
      ratio,
      val,
      y: padTop + plotH - ratio * plotH,
    };
  });

  const labelStep = mode === 'day' && points.length > 14 ? 3 : 1;
  const hitW = Math.max(36, plotW / Math.max(points.length, 1));
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;
  const safeFocusIdx = Math.min(focusIdx, Math.max(0, points.length - 1));

  const handlePointKeyDown = (idx, e) => {
    let nextIdx = null;
    if (e.key === 'ArrowRight') nextIdx = Math.min(points.length - 1, idx + 1);
    else if (e.key === 'ArrowLeft') nextIdx = Math.max(0, idx - 1);
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = points.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      setFocusIdx(nextIdx);
      setHoveredIdx(nextIdx);
      pointRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="space-y-4">
      {/* 2 chỉ số tóm gọn thanh thoát */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl bg-cyan-50/80 border border-cyan-300/80 px-3.5 py-2.5">
          <p className="text-xs font-semibold text-cyan-ink">
            Bình quân / {mode === 'day' ? 'ngày' : mode === 'week' ? 'tuần' : 'tháng'}
          </p>
          <p className="mt-0.5 text-base font-bold text-cyan-ink font-data">
            {formatCurrency(periodStats.avg)}
          </p>
        </div>
        <div className="rounded-xl bg-sky-50/90 border border-sky-300/80 px-3.5 py-2.5">
          <p className="text-xs font-semibold text-primary">
            Đỉnh cao nhất ({periodStats.peak?.shortLabel || '—'})
          </p>
          <p className="mt-0.5 text-base font-bold text-primary font-data">
            {formatCurrency(periodStats.peak?.rev || 0)}
          </p>
        </div>
      </div>

      <div ref={scrollRef} className="relative overflow-x-auto pb-1">
        {activePoint && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute right-2 top-0 z-10 inline-flex items-center gap-2.5 rounded-full border border-cyan-300 bg-white/95 px-3 py-1 text-xs shadow-xs backdrop-blur"
          >
            <strong className="text-ink">{activePoint.fullLabel}</strong>
            <span className="font-bold text-cyan-ink font-data">
              {formatCurrency(activePoint.rev)}
            </span>
            <span className="text-slate-600 font-data">
              ({activePoint.SoDonDaThanhToan} đơn)
            </span>
          </div>
        )}
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[580px] h-60 select-none overflow-visible"
          role="group"
          aria-label="Biểu đồ đường doanh thu EVO Laundry (dùng phím mũi tên trái/phải để duyệt từng mốc)"
        >
          <defs>
            <linearGradient id="evoCyanAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-chart-line)" stopOpacity="0.25" />
              <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((t) => (
            <g key={t.ratio}>
              <line
                x1={padLeft}
                y1={t.y}
                x2={width - padRight}
                y2={t.y}
                stroke="var(--color-chart-grid)"
                strokeDasharray={t.ratio === 0 ? undefined : '4 4'}
              />
              <text
                x={padLeft - 10}
                y={t.y + 4}
                textAnchor="end"
                className="fill-slate-600 text-xs font-medium font-data"
              >
                {formatCurrency(t.val)}
              </text>
            </g>
          ))}

          {points.length > 1 && <path d={areaPathStr} fill="url(#evoCyanAreaGrad)" />}

          {activePoint && (
            <line
              x1={activePoint.x}
              y1={padTop}
              x2={activePoint.x}
              y2={padTop + plotH}
              stroke="var(--color-cyan-ink)"
              strokeWidth="1.5"
              strokeDasharray="3 3"
              opacity="0.7"
            />
          )}

          {points.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--color-chart-line)"
              strokeWidth="2.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylineStr}
            />
          )}

          {points.map((p) => {
            const isActive = hoveredIdx === p.idx;
            const isPeak = periodStats.peak && periodStats.peak.key === p.key && p.rev > 0;
            const showXLabel =
              p.idx === 0 || p.idx === points.length - 1 || p.idx % labelStep === 0;

            return (
              <g
                key={p.key}
                ref={(el) => {
                  pointRefs.current[p.idx] = el;
                }}
                tabIndex={p.idx === safeFocusIdx ? 0 : -1}
                role="button"
                aria-label={`${p.fullLabel}: ${formatCurrency(p.rev)}, ${p.SoDonDaThanhToan} đơn`}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => setHoveredIdx(p.idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => {
                  setFocusIdx(p.idx);
                  setHoveredIdx(p.idx);
                }}
                onBlur={() => setHoveredIdx(null)}
                onKeyDown={(e) => handlePointKeyDown(p.idx, e)}
              >
                <rect
                  x={p.x - hitW / 2}
                  y={padTop}
                  width={hitW}
                  height={plotH + padBottom}
                  fill="transparent"
                />

                {(isActive || (hoveredIdx === null && isPeak)) && (
                  <text
                    x={p.x}
                    y={Math.max(14, p.y - 11)}
                    textAnchor="middle"
                    className={`text-xs font-bold font-data ${
                      isPeak ? 'fill-primary' : 'fill-cyan-ink'
                    }`}
                  >
                    {formatCurrency(p.rev)}
                  </text>
                )}

                {isActive && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={10}
                    fill="none"
                    stroke="var(--color-primary)"
                    strokeWidth="2"
                  />
                )}

                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isActive ? 6 : isPeak ? 5 : mode === 'day' ? 3.5 : 4.5}
                  fill={
                    isPeak
                      ? 'var(--color-primary)'
                      : isActive
                      ? 'var(--color-chart-line)'
                      : 'var(--color-surface)'
                  }
                  stroke={isPeak ? 'var(--color-primary-hover)' : 'var(--color-cyan-ink)'}
                  strokeWidth={isActive ? 3 : 2.25}
                />

                {showXLabel && (
                  <text
                    x={p.x}
                    y={padTop + plotH + 18}
                    textAnchor="middle"
                    className={`text-xs font-medium font-data ${
                      isActive ? 'fill-primary font-bold' : 'fill-slate-600'
                    }`}
                  >
                    <tspan x={p.x} dy="0">
                      {p.xLabel || p.shortLabel}
                    </tspan>
                    {p.xLabelSub && (
                      <tspan
                        x={p.x}
                        dy="14"
                        className={
                          isActive
                            ? 'fill-primary text-xs font-semibold'
                            : 'fill-slate-600 text-xs font-normal'
                        }
                      >
                        {p.xLabelSub}
                      </tspan>
                    )}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="sm:hidden text-xs font-medium text-slate-600 text-right">
        ← Vuốt trái để xem mốc cũ hơn
      </p>
      {/* Ghi chú minh bạch kỳ hạch toán & phạm vi chỉ tiêu (R10 & R14) */}
      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-slate-700 flex items-start gap-2.5">
        <Info aria-hidden="true" className="h-4 w-4 text-primary shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-ink">Quy ước hạch toán (Giờ TP. Huế, UTC+7):</strong>{' '}
          <strong>Doanh thu</strong> gồm tiền dịch vụ và phí giao nhận theo ngày thanh toán (<code className="font-mono">ThoiDiemThanhToan</code>).{' '}
          <strong>Chi phí vật tư</strong> tính theo ngày lập phiếu nhập đã duyệt (<code className="font-mono">ThoiDiemNhap</code>);{' '}
          <strong>Bồi thường</strong> tính theo ngày ghi nhận hồ sơ đã đền (<code className="font-mono">ThoiDiemGhiNhan</code>).{' '}
          <strong>Lãi gộp</strong> phản ánh chênh lệch trực tiếp từ 15 bảng CSDL (không trừ ước tính lương ca &amp; chi phí cố định trong thẻ Chi phí tháng).
        </p>
      </div>
    </div>
  );
}

function MonthlyProfitChart({ data, selectedMonth, onSelectMonth }) {
  const [hoveredKey, setHoveredKey] = useState(null);
  const [focusIdx, setFocusIdx] = useState(0);
  const barRefs = useRef([]);
  const scrollRef = useRef(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
  }, [data]);

  const stats = useMemo(() => {
    if (data.length === 0) return { total: 0, avg: 0, peak: null, maxPos: 1, maxNeg: 0 };
    let total = 0;
    let peak = data[0];
    let maxPos = 0;
    let maxNeg = 0;
    for (const m of data) {
      const p = Number(m.LoiNhuanThuan || 0);
      total += p;
      if (p > peak.LoiNhuanThuan) peak = m;
      if (p > maxPos) maxPos = p;
      if (p < 0 && Math.abs(p) > maxNeg) maxNeg = Math.abs(p);
    }
    return {
      total,
      avg: Math.round(total / data.length),
      peak,
      maxPos: Math.max(maxPos, 1000000),
      maxNeg,
    };
  }, [data]);

  const MILLION = 1_000_000;
  const rawStep = stats.maxPos / 4;
  const stepInMillions =
    rawStep <= 5 * MILLION
      ? 5
      : rawStep <= 10 * MILLION
      ? 10
      : rawStep <= 20 * MILLION
      ? 20
      : Math.ceil(rawStep / (10 * MILLION)) * 10;
  const niceStep = stepInMillions * MILLION;
  const niceMax = Math.max(niceStep, Math.ceil(stats.maxPos / niceStep) * niceStep);
  const niceMin = stats.maxNeg > 0 ? -Math.ceil(stats.maxNeg / niceStep) * niceStep : 0;
  const totalSpan = niceMax - niceMin;

  const padLeft = 72;
  const padRight = 18;
  const width = Math.max(820, padLeft + padRight + data.length * 52);
  const height = 250;
  const padTop = 26;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const zeroY = padTop + (niceMax / totalSpan) * plotH;
  const yTicks = [];
  for (let val = niceMin; val <= niceMax; val += niceStep) {
    yTicks.push({
      val,
      y: padTop + ((niceMax - val) / totalSpan) * plotH,
    });
  }

  const slotW = plotW / Math.max(data.length, 1);
  const barW = Math.min(34, Math.max(16, slotW * 0.54));

  const formatCompactTrieu = (val) => {
    const abs = Math.abs(val);
    if (abs >= 1_000_000) {
      const tr = (val / 1_000_000).toFixed(1).replace(/\.0$/, '');
      return `${tr}tr`;
    }
    if (abs >= 1_000) return `${Math.round(val / 1_000)}k`;
    return `${val}đ`;
  };

  const activeItem = data.find((m) => m.key === hoveredKey) || null;
  const safeFocusIdx = Math.min(focusIdx, Math.max(0, data.length - 1));

  const handleBarKeyDown = (idx, m, e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectMonth?.(m.key);
      return;
    }
    let nextIdx = null;
    if (e.key === 'ArrowRight') nextIdx = Math.min(data.length - 1, idx + 1);
    else if (e.key === 'ArrowLeft') nextIdx = Math.max(0, idx - 1);
    if (nextIdx !== null) {
      e.preventDefault();
      setFocusIdx(nextIdx);
      setHoveredKey(data[nextIdx].key);
      barRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl bg-emerald-50/80 border border-emerald-300/80 px-3.5 py-2.5">
          <p className="text-xs font-semibold text-emerald-ink">
            Cao nhất ({stats.peak?.shortLabel || '—'})
          </p>
          <p className="mt-0.5 text-base font-bold text-emerald-ink font-data">
            {formatCurrency(stats.peak?.LoiNhuanThuan || 0)}
          </p>
        </div>
        <div className="rounded-xl bg-sky-50/90 border border-sky-300/80 px-3.5 py-2.5">
          <p className="text-xs font-semibold text-primary">Bình quân / tháng</p>
          <p className="mt-0.5 text-base font-bold text-primary font-data">
            {formatCurrency(stats.avg)}
          </p>
        </div>
      </div>

      <div ref={scrollRef} className="relative overflow-x-auto pb-1">
        {activeItem && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute right-2 top-0 z-10 inline-flex flex-wrap items-center gap-2.5 rounded-full border border-emerald-300 bg-white/95 px-3 py-1 text-xs shadow-xs backdrop-blur"
          >
            <strong className="text-ink">{activeItem.label}</strong>
            <span className="text-primary font-semibold font-data">
              Thu: {formatCurrency(activeItem.TongDoanhThu)}
            </span>
            <span
              className={`font-bold font-data ${
                activeItem.LoiNhuanThuan >= 0 ? 'text-emerald-ink' : 'text-danger-ink'
              }`}
            >
              Lãi gộp: {activeItem.LoiNhuanThuan >= 0 ? '+' : ''}
              {formatCurrency(activeItem.LoiNhuanThuan)}
            </span>
            <span className="text-slate-600 font-data">
              ({activeItem.SoDonDaThanhToan} đơn)
            </span>
          </div>
        )}

        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ minWidth: `${Math.max(560, data.length * 46)}px` }}
          className="w-full h-60 select-none overflow-visible"
          role="group"
          aria-label="Biểu đồ cột lợi nhuận gộp theo tháng (Enter để xem cơ cấu chi phí tháng đó)"
        >
          {yTicks.map((t) => (
            <g key={t.val}>
              <line
                x1={padLeft}
                y1={t.y}
                x2={width - padRight}
                y2={t.y}
                stroke={t.val === 0 ? 'var(--color-chart-axis)' : 'var(--color-chart-grid)'}
                strokeWidth={t.val === 0 ? 1.25 : 1}
                strokeDasharray={t.val === 0 ? undefined : '4 4'}
              />
              <text
                x={padLeft - 10}
                y={t.y + 4}
                textAnchor="end"
                className="fill-slate-600 text-xs font-medium font-data"
              >
                {t.val === 0 ? '0đ' : formatCompactTrieu(t.val)}
              </text>
            </g>
          ))}

          {data.map((m, idx) => {
            const profit = Number(m.LoiNhuanThuan || 0);
            const isPositive = profit >= 0;
            const cx = padLeft + slotW * idx + slotW / 2;
            const valY = padTop + ((niceMax - profit) / totalSpan) * plotH;
            const barY = isPositive ? valY : zeroY;
            const barH = Math.max(4, Math.abs(zeroY - valY));
            const isHovered = hoveredKey === m.key;
            const isSelected = selectedMonth === m.key;
            const isPeak = stats.peak?.key === m.key;
            const monthShort = m.key.includes('-') ? `T${m.key.split('-')[1]}` : m.shortLabel;

            return (
              <g
                key={m.key}
                ref={(el) => {
                  barRefs.current[idx] = el;
                }}
                tabIndex={idx === safeFocusIdx ? 0 : -1}
                role="button"
                aria-pressed={isSelected}
                aria-label={`${m.label}: Thu ${formatCurrency(m.TongDoanhThu)}, Lãi gộp ${formatCurrency(profit)}. Bấm để xem chi phí tháng.`}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => setHoveredKey(m.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onFocus={() => {
                  setFocusIdx(idx);
                  setHoveredKey(m.key);
                }}
                onBlur={() => setHoveredKey(null)}
                onClick={() => onSelectMonth?.(m.key)}
                onKeyDown={(e) => handleBarKeyDown(idx, m, e)}
              >
                <rect
                  x={padLeft + slotW * idx}
                  y={padTop}
                  width={slotW}
                  height={plotH + padBottom}
                  fill="transparent"
                />

                <rect
                  x={cx - barW / 2}
                  y={barY}
                  width={barW}
                  height={barH}
                  rx={6}
                  fill={
                    !isPositive
                      ? isHovered
                        ? 'var(--color-danger-ink)'
                        : 'var(--color-chart-negative)'
                      : isHovered || isSelected
                      ? 'var(--color-emerald-ink)'
                      : isPeak
                      ? 'var(--color-chart-positive)'
                      : 'var(--color-chart-positive-soft)'
                  }
                  stroke={
                    isSelected
                      ? 'var(--color-ink)'
                      : isHovered
                      ? 'var(--color-primary)'
                      : 'none'
                  }
                  strokeWidth={isSelected || isHovered ? 2 : 0}
                />

                {(isHovered || (hoveredKey === null && (isPeak || !isPositive))) && (
                  <text
                    x={cx}
                    y={isPositive ? Math.max(12, barY - 6) : Math.min(height - 18, barY + barH + 12)}
                    textAnchor="middle"
                    className={`text-xs font-bold font-data ${
                      isPositive ? 'fill-emerald-ink' : 'fill-danger-ink'
                    }`}
                  >
                    {formatCompactTrieu(profit)}
                  </text>
                )}

                <text
                  x={cx}
                  y={padTop + plotH + 20}
                  textAnchor="middle"
                  className={`text-xs font-data ${
                    isHovered || isSelected
                      ? 'fill-primary font-bold'
                      : 'fill-slate-600 font-medium'
                  }`}
                >
                  {monthShort}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="sm:hidden text-xs font-medium text-slate-600 text-right">
        ← Vuốt trái để xem mốc cũ hơn
      </p>
      {/* Ghi chú minh bạch kỳ hạch toán & phạm vi chỉ tiêu (R10 & R14) */}
      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-slate-700 flex items-start gap-2.5">
        <Info aria-hidden="true" className="h-4 w-4 text-primary shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-ink">Quy ước hạch toán (Giờ TP. Huế, UTC+7):</strong>{' '}
          <strong>Doanh thu</strong> gồm tiền dịch vụ và phí giao nhận theo ngày thanh toán (<code className="font-mono">ThoiDiemThanhToan</code>).{' '}
          <strong>Chi phí vật tư</strong> tính theo ngày lập phiếu nhập đã duyệt (<code className="font-mono">ThoiDiemNhap</code>);{' '}
          <strong>Bồi thường</strong> tính theo ngày ghi nhận hồ sơ đã đền (<code className="font-mono">ThoiDiemGhiNhan</code>).{' '}
          <strong>Lãi gộp</strong> phản ánh chênh lệch trực tiếp từ 15 bảng CSDL (không trừ ước tính lương ca &amp; chi phí cố định trong thẻ Chi phí tháng).
        </p>
      </div>
    </div>
  );
}

export default function OwnerDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialPeriod = ['day', 'week', 'month'].includes(searchParams.get('period'))
    ? searchParams.get('period')
    : 'day';
  const initialMonth = searchParams.get('month') || '';

  const [dashboard, setDashboard] = useState(() => getCachedGet('/api/admin/dashboard'));
  const [reports, setReports] = useState(() => getCachedGet('/api/admin/reports/daily') || []);
  const [revenueMode, setRevenueMode] = useState(initialPeriod);
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [activeExpenseKey, setActiveExpenseKey] = useState(null);
  const [kpiLoading, setKpiLoading] = useState(() => !getCachedGet('/api/admin/dashboard'));
  const [reportsLoading, setReportsLoading] = useState(() => !getCachedGet('/api/admin/reports/daily'));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(async ({ forceRefresh = false } = {}) => {
    const hasDashCache = Boolean(getCachedGet('/api/admin/dashboard'));
    const hasReportsCache = Boolean(getCachedGet('/api/admin/reports/daily'));

    if (!hasDashCache) setKpiLoading(true);
    if (!hasReportsCache) setReportsLoading(true);
    setRefreshing(true);
    setError('');

    const reqOptions = forceRefresh ? { forceRefresh: true } : {};

    const dashPromise = api
      .get('/api/admin/dashboard', reqOptions)
      .then((dashData) => {
        if (!mountedRef.current) return;
        setDashboard(dashData || {});
      })
      .catch((err) => {
        if (!mountedRef.current) return;
        setError((prev) => prev || err.message || 'Không thể tải dữ liệu tổng quan Chủ tiệm.');
      })
      .finally(() => {
        if (mountedRef.current) setKpiLoading(false);
      });

    const reportsPromise = api
      .get('/api/admin/reports/daily', reqOptions)
      .then((reportList) => {
        if (!mountedRef.current) return;
        setReports(Array.isArray(reportList) ? reportList : []);
      })
      .catch((err) => {
        if (!mountedRef.current) return;
        setError((prev) => prev || err.message || 'Không thể tải báo cáo doanh thu.');
      })
      .finally(() => {
        if (mountedRef.current) setReportsLoading(false);
      });

    await Promise.all([dashPromise, reportsPromise]);
    if (mountedRef.current) {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData({ forceRefresh: false });
  }, [loadData]);

  const handleChangeRevenueMode = (nextMode) => {
    setRevenueMode(nextMode);
    const next = new URLSearchParams(searchParams);
    if (nextMode === 'day') next.delete('period');
    else next.set('period', nextMode);
    setSearchParams(next, { replace: true });
  };

  const handleSelectMonth = useCallback(
    (nextMonth) => {
      setSelectedMonth(nextMonth);
      const next = new URLSearchParams(searchParams);
      if (nextMonth) next.set('month', nextMonth);
      else next.delete('month');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const shiftCountByMonth = useMemo(() => {
    const map = new Map();
    const list = dashboard?.CaTheoThang;
    if (Array.isArray(list)) {
      for (const row of list) {
        map.set(row.Thang, Number(row.SoCa || 0));
      }
    }
    return map;
  }, [dashboard]);

  const availableMonths = useMemo(() => {
    const pad2 = (n) => String(n).padStart(2, '0');
    const monthSet = new Set();
    for (const r of reports) {
      const ymd = parseDateYmd(r.NgayBaoCao);
      if (ymd) {
        monthSet.add(`${ymd.year}-${pad2(ymd.month)}`);
      }
    }
    return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  }, [reports]);

  useEffect(() => {
    if (availableMonths.length === 0) return;
    if (!selectedMonth || !availableMonths.includes(selectedMonth)) {
      const nov = availableMonths.find((m) => m.endsWith('-11'));
      handleSelectMonth(nov || availableMonths[0]);
    }
  }, [availableMonths, selectedMonth, handleSelectMonth]);

  const avg30DaysRevenue = useMemo(() => {
    if (reports.length === 0) return null;
    const recent = reports.slice(0, 30);
    const total = recent.reduce((s, r) => s + Number(r.TongDoanhThu || 0), 0);
    return Math.round(total / recent.length);
  }, [reports]);

  const todayRev = Number(dashboard?.DoanhThuHomNay ?? 0);
  const todayRevSub = useMemo(() => {
    if (!avg30DaysRevenue || avg30DaysRevenue <= 0) return null;
    const pct = Math.round(((todayRev - avg30DaysRevenue) / avg30DaysRevenue) * 100);
    return `${pct >= 0 ? '↑' : '↓'} ${Math.abs(pct)}% vs TB 30 ngày (${formatCurrency(avg30DaysRevenue)})`;
  }, [todayRev, avg30DaysRevenue]);

  // 4 Thẻ KPI tối giản trên 1 hàng gọn gàng (Bento Top Row)
  const topKpis = [
    {
      label: 'Doanh thu hôm nay',
      value: formatCurrency(todayRev),
      sub: todayRevSub,
      to: '/owner/shifts',
      icon: TrendingUp,
      iconTone: 'bg-sky-50 text-primary',
      valueTone: 'text-primary',
    },
    {
      label: 'Đơn đang xử lý',
      value: `${dashboard?.SoDonDangXuLy ?? 0} đơn`,
      sub: 'Tại quầy & đang giặt',
      to: '/pos',
      icon: ClipboardList,
      iconTone: 'bg-cyan-50 text-cyan-ink',
      valueTone: 'text-ink',
    },
    {
      label: 'Đơn tồn quá hạn',
      value: `${dashboard?.SoDonQuaHan ?? 0} đơn`,
      sub: 'Mốc >= 10 ngày lưu tiệm',
      to: '/owner/incidents?tab=overdue',
      icon: Clock,
      iconTone: 'bg-amber-50 text-amber-ink',
      valueTone: Number(dashboard?.SoDonQuaHan ?? 0) > 0 ? 'text-amber-ink' : 'text-ink',
    },
    {
      label: 'Vật tư cảnh báo tồn',
      value: `${dashboard?.SoVatTuCanhBao ?? 0} loại`,
      sub: 'Dưới hoặc bằng tồn tối thiểu',
      to: '/owner/inventory',
      icon: Boxes,
      iconTone: 'bg-rose-50 text-danger-ink',
      valueTone: Number(dashboard?.SoVatTuCanhBao ?? 0) > 0 ? 'text-danger-ink' : 'text-ink',
    },
  ];

  // Danh sách việc cần xử lý nhanh (nằm ở cột phải Bento 4 cột)
  const pendingActions = [
    {
      label: 'Phiếu nhập kho chờ duyệt',
      count: Number(dashboard?.SoPhieuNhapChoDuyet ?? 0),
      to: '/owner/inventory',
      icon: FileCheck2,
      badgeTone: 'bg-sky-50 text-primary',
    },
    {
      label: 'Sự cố bồi thường chờ xử lý',
      count: Number(dashboard?.SoSuCoChoDuyet ?? 0),
      to: '/owner/incidents',
      icon: AlertTriangle,
      badgeTone: 'bg-rose-50 text-danger-ink',
    },
    {
      label: 'Đồ tồn quá hạn cần nhắc',
      count: Number(dashboard?.SoDonQuaHan ?? 0),
      to: '/owner/incidents?tab=overdue',
      icon: Clock,
      badgeTone: 'bg-amber-50 text-amber-ink',
    },
  ];

  const revenueChartData = useMemo(() => {
    const source =
      reports.length > 0
        ? reports
        : Array.isArray(dashboard?.BaoCao14Ngay)
        ? dashboard.BaoCao14Ngay
        : [];

    if (revenueMode === 'day') {
      return [...source.slice(0, 30)].reverse().map((r) => ({
        key: String(r.NgayBaoCao),
        xLabel: formatDate(r.NgayBaoCao).slice(0, 5),
        xLabelSub: null,
        shortLabel: formatDate(r.NgayBaoCao).slice(0, 5),
        fullLabel: formatDate(r.NgayBaoCao),
        TongDoanhThu: Number(r.TongDoanhThu || 0),
        SoDonDaThanhToan: Number(r.SoDonDaThanhToan || 0),
      }));
    }

    const groups = new Map();
    const pad2 = (n) => String(n).padStart(2, '0');

    for (const r of source) {
      const ymd = parseDateYmd(r.NgayBaoCao);
      if (!ymd) continue;
      const d = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day));

      let key = '';
      let xLabel = '';
      let xLabelSub = null;
      let shortLabel = '';
      let fullLabel = '';

      if (revenueMode === 'month') {
        const y = ymd.year;
        const m = ymd.month;
        key = `${y}-${pad2(m)}`;
        xLabel = `T${pad2(m)}/${String(y).slice(-2)}`;
        shortLabel = `T${pad2(m)}/${y}`;
        fullLabel = `Tháng ${pad2(m)}/${y}`;
      } else {
        const dayOfWeek = d.getUTCDay();
        const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const mon = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day + diffToMon));
        const sun = new Date(
          Date.UTC(mon.getUTCFullYear(), mon.getUTCMonth(), mon.getUTCDate() + 6)
        );
        key = `${mon.getUTCFullYear()}-${pad2(mon.getUTCMonth() + 1)}-${pad2(mon.getUTCDate())}`;
        const monStr = `${pad2(mon.getUTCDate())}/${pad2(mon.getUTCMonth() + 1)}`;
        const sunStr = `${pad2(sun.getUTCDate())}/${pad2(sun.getUTCMonth() + 1)}`;
        xLabel = monStr;
        xLabelSub = sunStr;
        shortLabel = `${monStr}–${sunStr}`;
        fullLabel = `Tuần ${monStr} – ${sunStr}/${sun.getUTCFullYear()}`;
      }

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          xLabel,
          xLabelSub,
          shortLabel,
          fullLabel,
          TongDoanhThu: 0,
          SoDonDaThanhToan: 0,
        });
      }
      const acc = groups.get(key);
      acc.TongDoanhThu += Number(r.TongDoanhThu || 0);
      acc.SoDonDaThanhToan += Number(r.SoDonDaThanhToan || 0);
    }

    return Array.from(groups.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-12);
  }, [reports, dashboard, revenueMode]);

  const maxRevenue = useMemo(() => {
    if (revenueChartData.length === 0) return 1;
    return Math.max(1, ...revenueChartData.map((r) => r.TongDoanhThu));
  }, [revenueChartData]);

  const monthlyExpenseBreakdown = useMemo(() => {
    if (!selectedMonth) return { items: [], total: 0 };
    const pad2 = (n) => String(n).padStart(2, '0');
    let materialCost = 0;
    let compensationCost = 0;
    let activeDays = 0;

    for (const r of reports) {
      const ymd = parseDateYmd(r.NgayBaoCao);
      if (!ymd) continue;
      const ym = `${ymd.year}-${pad2(ymd.month)}`;
      if (ym === selectedMonth) {
        activeDays += 1;
        materialCost += Number(r.ChiPhiNhapVatTu || 0);
        compensationCost += Number(r.ChiPhiBoiThuong || 0);
      }
    }

    const shiftCount = shiftCountByMonth.get(selectedMonth) || 0;

    const salaryCost = shiftCount * SALARY_PER_SHIFT;
    const dailyCost = activeDays * DAILY_OPERATING_COST + compensationCost;
    const total = materialCost + salaryCost + dailyCost;

    const items = [
      {
        key: 'material',
        label: 'Chi phí vật tư',
        sub: 'Phiếu nhập kho đã duyệt',
        amount: materialCost,
        color: 'var(--color-primary)',
        dotClass: 'bg-primary',
      },
      {
        key: 'salary',
        label: 'Lương nhân viên (ước tính)',
        sub: `${shiftCount} ca × ${formatCurrency(SALARY_PER_SHIFT)}`,
        amount: salaryCost,
        color: 'var(--color-chart-line)',
        dotClass: 'bg-cyan-accent',
      },
      {
        key: 'daily',
        label: 'Chi phí thường ngày (ước tính)',
        sub: `${activeDays} ngày điện, nước, mặt bằng + đền bù`,
        amount: dailyCost,
        color: 'var(--color-chart-negative)',
        dotClass: 'bg-chart-negative',
      },
    ]
      .sort((a, b) => b.amount - a.amount)
      .map((it) => ({
        ...it,
        percent: total > 0 ? Math.round((it.amount / total) * 1000) / 10 : 0,
      }));

    return { items, total };
  }, [reports, shiftCountByMonth, selectedMonth]);

  const pieGradientStyle = useMemo(() => {
    const { items, total } = monthlyExpenseBreakdown;
    if (!total || items.length === 0) return { background: 'var(--color-chart-track)' };
    let currentPct = 0;
    const stops = items.map((it) => {
      const start = currentPct;
      const slice = (it.amount / total) * 100;
      currentPct += slice;
      return `${it.color} ${start.toFixed(2)}% ${currentPct.toFixed(2)}%`;
    });
    return { background: `conic-gradient(${stops.join(', ')})` };
  }, [monthlyExpenseBreakdown]);

  const activeExpenseItem = useMemo(
    () => monthlyExpenseBreakdown.items.find((i) => i.key === activeExpenseKey) || null,
    [monthlyExpenseBreakdown.items, activeExpenseKey]
  );

  const monthlyProfitData = useMemo(() => {
    const pad2 = (n) => String(n).padStart(2, '0');
    const groups = new Map();

    for (const r of reports) {
      const ymd = parseDateYmd(r.NgayBaoCao);
      if (!ymd) continue;
      const y = ymd.year;
      const m = ymd.month;
      const key = `${y}-${pad2(m)}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          label: `Tháng ${pad2(m)}/${y}`,
          shortLabel: `T${pad2(m)}/${y}`,
          TongDoanhThu: 0,
          ChiPhiVatTuVaBoiThuong: 0,
          LoiNhuanThuan: 0,
          SoDonDaThanhToan: 0,
        });
      }
      const acc = groups.get(key);
      acc.TongDoanhThu += Number(r.TongDoanhThu || 0);
      acc.ChiPhiVatTuVaBoiThuong +=
        Number(r.ChiPhiNhapVatTu || 0) + Number(r.ChiPhiBoiThuong || 0);
      acc.LoiNhuanThuan += Number(r.LoiNhuanThuan || 0);
      acc.SoDonDaThanhToan += Number(r.SoDonDaThanhToan || 0);
    }

    return Array.from(groups.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [reports]);

  const maxMonthlyProfit = useMemo(() => {
    if (monthlyProfitData.length === 0) return 1;
    return Math.max(1, ...monthlyProfitData.map((m) => Math.abs(m.LoiNhuanThuan)));
  }, [monthlyProfitData]);

  const formatMonthLabel = (ym) => {
    if (!ym || !ym.includes('-')) return ym;
    const [y, m] = ym.split('-');
    return `Tháng ${m}/${y}`;
  };

  return (
    <div className="space-y-6">
      {/* Header tối giản */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          Tổng quan &amp; Tài chính
        </h1>
        <button
          type="button"
          onClick={() => loadData({ forceRefresh: true })}
          className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-sky-50 hover:text-primary shadow-xs shadow-sky-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors cursor-pointer"
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 ${refreshing || kpiLoading || reportsLoading ? 'animate-spin motion-reduce:animate-none' : ''}`}
          />
          Làm mới
        </button>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-danger-ink"
        >
          {error}
        </div>
      )}

      {/* Hàng 1: 4 Thẻ KPI thanh thoát, tối giản trên 1 hàng ngang */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {topKpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              to={kpi.to}
              className="group min-h-[136px] flex flex-col justify-between rounded-2xl border border-border-subtle bg-white p-4 shadow-sm shadow-sky-900/5 transition-[box-shadow,border-color] hover:shadow-md hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">{kpi.label}</span>
                <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${kpi.iconTone}`}>
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2 min-h-[32px]">
                {kpiLoading && !dashboard ? (
                  <div className="h-8 w-28 rounded-lg bg-slate-200/70 animate-pulse" />
                ) : (
                  <p className={`text-xl sm:text-2xl font-extrabold font-data leading-8 ${kpi.valueTone}`}>
                    {kpi.value}
                  </p>
                )}
                <ArrowUpRight
                  aria-hidden="true"
                  className="h-4 w-4 text-slate-500 transition-colors group-hover:text-primary"
                />
              </div>
              <p className="mt-1.5 min-h-[32px] text-xs text-slate-600 line-clamp-2 leading-4 font-data">
                {kpi.sub || '\u00A0'}
              </p>
            </Link>
          );
        })}
      </div>

      {/* Hàng 2: Lưới Bento Bất Đối Xứng 8 / 4 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI (8 CỘT): Biểu đồ Đường Doanh thu + Biểu đồ Lợi nhuận gộp theo tháng */}
        <div className="xl:col-span-8 space-y-6">
          {/* Biểu đồ Đường Doanh thu */}
          <div className="min-h-[410px] rounded-2xl border border-border-subtle bg-white p-5 shadow-sm shadow-sky-900/5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 text-cyan-ink">
                  <LineChart aria-hidden="true" className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-ink">
                  Biểu đồ Doanh thu{' '}
                  {revenueMode === 'day'
                    ? 'theo Ngày (30 ngày gần nhất • VNĐ)'
                    : revenueMode === 'week'
                    ? 'theo Tuần (12 tuần gần nhất • VNĐ)'
                    : 'theo Tháng (12 tháng gần nhất • VNĐ)'}
                </h2>
              </div>

              <div
                role="group"
                aria-label="Chọn chu kỳ biểu đồ doanh thu"
                className="inline-flex rounded-full bg-canvas p-0.5 border border-border-subtle"
              >
                {[
                  { id: 'day', label: 'Ngày' },
                  { id: 'week', label: 'Tuần' },
                  { id: 'month', label: 'Tháng' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={revenueMode === m.id}
                    onClick={() => handleChangeRevenueMode(m.id)}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      revenueMode === m.id
                        ? 'bg-primary text-white shadow-xs'
                        : 'text-slate-700 hover:text-primary'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {reportsLoading && revenueChartData.length === 0 ? (
              <div className="min-h-[340px] space-y-4 py-2" aria-busy="true">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[1, 2].map((k) => (
                    <div key={k} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                  ))}
                </div>
                <div className="h-60 w-full rounded-xl bg-slate-100 animate-pulse" />
              </div>
            ) : revenueChartData.length === 0 ? (
              <p className="min-h-[340px] flex items-center justify-center text-sm text-slate-600">
                Chưa có phát sinh doanh thu để vẽ biểu đồ.
              </p>
            ) : (
              <div className="min-h-[340px]">
                <RevenueLineChart
                  data={revenueChartData}
                  maxRevenue={maxRevenue}
                  mode={revenueMode}
                />
              </div>
            )}
          </div>

          {/* Biểu đồ Thống kê Lợi nhuận gộp theo tháng */}
          <div className="min-h-[410px] rounded-2xl border border-border-subtle bg-white p-5 shadow-sm shadow-sky-900/5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-ink">
                  <TrendingUp aria-hidden="true" className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    title="Tổng doanh thu − Nhập vật tư đã duyệt − Bồi thường đã đền"
                    className="text-base font-bold text-ink"
                  >
                    Lợi nhuận gộp theo tháng (VNĐ)
                  </h2>
                  <p className="text-xs text-slate-600">
                    Công thức CSDL: Doanh thu (ngày thanh toán) − Nhập kho đã duyệt (ngày lập phiếu) − Bồi thường đã đền (ngày ghi nhận).
                  </p>
                </div>
              </div>
              {selectedMonth && (
                <span className="rounded-full bg-surface-subtle border border-border-subtle px-3 py-1 text-xs font-semibold text-slate-600">
                  Đang xem chi phí: <strong className="text-primary">{formatMonthLabel(selectedMonth)}</strong>
                </span>
              )}
            </div>

            {reportsLoading && monthlyProfitData.length === 0 ? (
              <div className="min-h-[340px] space-y-4 py-2" aria-busy="true">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[1, 2].map((k) => (
                    <div key={k} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                  ))}
                </div>
                <div className="h-60 w-full rounded-xl bg-slate-100 animate-pulse" />
              </div>
            ) : monthlyProfitData.length === 0 ? (
              <p className="min-h-[340px] flex items-center justify-center text-sm text-slate-600">
                Chưa có dữ liệu lợi nhuận theo tháng.
              </p>
            ) : (
              <div className="min-h-[340px]">
                <MonthlyProfitChart
                  data={monthlyProfitData}
                  selectedMonth={selectedMonth}
                  onSelectMonth={handleSelectMonth}
                />
              </div>
            )}
          </div>
        </div>

        {/* CỘT PHẢI (4 CỘT): Biểu đồ Tròn Chi phí trong tháng + Hộp Cảnh báo & Duyệt nhanh */}
        <div className="xl:col-span-4 space-y-6">
          {/* Biểu đồ Tròn Chi phí trong tháng */}
          <div className="min-h-[430px] rounded-2xl border border-border-subtle bg-white p-5 shadow-sm shadow-sky-900/5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-primary">
                  <PieChart aria-hidden="true" className="h-4 w-4" />
                </div>
                <h2 className="text-base font-bold text-ink">Chi phí tháng</h2>
              </div>

              <div>
                <label htmlFor="expense-month-select" className="sr-only">
                  Chọn tháng xem chi phí
                </label>
                <select
                  id="expense-month-select"
                  name="expenseMonth"
                  value={selectedMonth}
                  onChange={(e) => handleSelectMonth(e.target.value)}
                  className="rounded-full border border-slate-300 bg-surface-subtle text-slate-800 px-3 py-1 text-xs font-semibold focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 cursor-pointer"
                >
                  {availableMonths.length === 0 ? (
                    <option value="">Đang tải…</option>
                  ) : (
                    availableMonths.map((ym) => (
                      <option key={ym} value={ym}>
                        {formatMonthLabel(ym)}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {reportsLoading && monthlyExpenseBreakdown.total === 0 ? (
              <div className="min-h-[340px] space-y-4 py-2" aria-busy="true">
                <div className="mx-auto h-44 w-44 rounded-full bg-slate-100 animate-pulse" />
                <div className="space-y-2">
                  {[1, 2, 3].map((k) => (
                    <div key={k} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                  ))}
                </div>
              </div>
            ) : monthlyExpenseBreakdown.total === 0 ? (
              <p className="min-h-[340px] flex items-center justify-center text-sm text-slate-600">
                Chưa có chi phí trong tháng đã chọn.
              </p>
            ) : (
              <div className="min-h-[340px] space-y-5">
                <div className="flex justify-center">
                  <div className="relative flex h-44 w-44 items-center justify-center">
                    <div
                      style={pieGradientStyle}
                      className="h-44 w-44 rounded-full shadow-inner ring-4 ring-canvas"
                      role="img"
                      aria-label={`Biểu đồ tròn cơ cấu chi phí ${formatMonthLabel(selectedMonth)}`}
                    />
                    <div className="absolute flex h-28 w-28 flex-col items-center justify-center rounded-full bg-white text-center shadow-xs px-2">
                      <span className="text-xs font-bold text-slate-600">
                        {activeExpenseItem ? `${activeExpenseItem.percent}%` : 'Tổng chi'}
                      </span>
                      <span className="mt-0.5 text-sm font-bold text-ink font-data">
                        {formatCurrency(
                          activeExpenseItem
                            ? activeExpenseItem.amount
                            : monthlyExpenseBreakdown.total
                        )}
                      </span>
                      {activeExpenseItem && (
                        <span className="mt-0.5 text-xs text-slate-600 line-clamp-1">
                          {activeExpenseItem.label}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {monthlyExpenseBreakdown.items.map((item) => {
                    const isFocused = activeExpenseKey === item.key;
                    return (
                      <div
                        key={item.key}
                        tabIndex={0}
                        onMouseEnter={() => setActiveExpenseKey(item.key)}
                        onMouseLeave={() => setActiveExpenseKey(null)}
                        onFocus={() => setActiveExpenseKey(item.key)}
                        onBlur={() => setActiveExpenseKey(null)}
                        className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          isFocused
                            ? 'border-primary bg-sky-50/70'
                            : 'border-border-subtle bg-surface-subtle'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.dotClass}`}
                          />
                          <p className="text-xs font-bold text-ink truncate">
                            {item.label}
                          </p>
                        </div>
                        <div className="text-right shrink-0 font-data">
                          <p className="text-xs font-bold text-ink">
                            {formatCurrency(item.amount)}
                          </p>
                          <p className="text-xs font-semibold text-slate-600">
                            {item.percent}%
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Hộp Cảnh báo & Phê duyệt nhanh */}
          <div className="rounded-2xl border border-border-subtle bg-white p-5 shadow-sm shadow-sky-900/5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">
                Cần duyệt &amp; Cảnh báo vận hành
              </h2>
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-cyan-ink" />
            </div>

            <div className="space-y-2">
              {pendingActions.map((act) => {
                const Icon = act.icon;
                return (
                  <Link
                    key={act.label}
                    to={act.to}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-3 hover:border-primary hover:bg-sky-50/80 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${act.badgeTone}`}>
                        <Icon aria-hidden="true" className="h-4 w-4" />
                      </div>
                      <p className="text-xs font-bold text-ink truncate">{act.label}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded-full bg-white border border-slate-300 px-2.5 py-0.5 text-xs font-extrabold text-slate-800 font-data group-hover:border-primary group-hover:text-primary">
                        {act.count}
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-slate-500 group-hover:text-primary"
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {/* Ghi chú minh bạch kỳ hạch toán & phạm vi chỉ tiêu (R10 & R14) */}
      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-slate-700 flex items-start gap-2.5">
        <Info aria-hidden="true" className="h-4 w-4 text-primary shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-ink">Quy ước hạch toán (Giờ TP. Huế, UTC+7):</strong>{' '}
          <strong>Doanh thu</strong> gồm tiền dịch vụ và phí giao nhận theo ngày thanh toán (<code className="font-mono">ThoiDiemThanhToan</code>).{' '}
          <strong>Chi phí vật tư</strong> tính theo ngày lập phiếu nhập đã duyệt (<code className="font-mono">ThoiDiemNhap</code>);{' '}
          <strong>Bồi thường</strong> tính theo ngày ghi nhận hồ sơ đã đền (<code className="font-mono">ThoiDiemGhiNhan</code>).{' '}
          <strong>Lãi gộp</strong> phản ánh chênh lệch trực tiếp từ 15 bảng CSDL (không trừ ước tính lương ca &amp; chi phí cố định trong thẻ Chi phí tháng).
        </p>
      </div>
    </div>
  );
}
