import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  LineChart,
  PieChart,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { api } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';

const SALARY_PER_SHIFT = 150000;
const DAILY_OPERATING_COST = 300000;

function RevenueLineChart({ data, maxRevenue, mode }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const width = 820;
  const height = 250;
  const padLeft = 88;
  const padRight = 24;
  const padTop = 28;
  const padBottom = 36;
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
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="space-y-4">
      {/* 3 chỉ số tóm gọn thanh thoát */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-[#F5F9FD] border border-[#D8E4F0] px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-slate-500">Tổng doanh thu kỳ</p>
          <p className="mt-0.5 text-base font-bold text-[#0F172A] font-data">
            {formatCurrency(periodStats.total)}
          </p>
        </div>
        <div className="rounded-xl bg-cyan-50/70 border border-cyan-200/80 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-[#0891B2]">
            Bình quân / {mode === 'day' ? 'ngày' : mode === 'week' ? 'tuần' : 'tháng'}
          </p>
          <p className="mt-0.5 text-base font-bold text-[#0891B2] font-data">
            {formatCurrency(periodStats.avg)}
          </p>
        </div>
        <div className="rounded-xl bg-sky-50/80 border border-sky-200/80 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-[#0369A1]">
            Đỉnh cao nhất ({periodStats.peak?.shortLabel || '—'})
          </p>
          <p className="mt-0.5 text-base font-bold text-[#0284C7] font-data">
            {formatCurrency(periodStats.peak?.rev || 0)}
          </p>
        </div>
      </div>

      <div className="relative overflow-x-auto pb-1">
        {activePoint && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute right-2 top-0 z-10 inline-flex items-center gap-2.5 rounded-full border border-cyan-200 bg-white/95 px-3 py-1 text-xs shadow-xs backdrop-blur"
          >
            <strong className="text-[#0F172A]">{activePoint.fullLabel}</strong>
            <span className="font-bold text-[#0891B2] font-data">
              {formatCurrency(activePoint.rev)}
            </span>
            <span className="text-slate-500 font-data">
              ({activePoint.SoDonDaThanhToan} đơn)
            </span>
          </div>
        )}
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[580px] h-60 select-none overflow-visible"
          role="img"
          aria-label="Biểu đồ đường doanh thu EVO Laundry"
        >
          <defs>
            <linearGradient id="evoCyanAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((t) => (
            <g key={t.ratio}>
              <line
                x1={padLeft}
                y1={t.y}
                x2={width - padRight}
                y2={t.y}
                stroke="#E2E8F0"
                strokeDasharray={t.ratio === 0 ? undefined : '4 4'}
              />
              <text
                x={padLeft - 10}
                y={t.y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[11px] font-medium font-data"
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
              stroke="#06B6D4"
              strokeWidth="1.5"
              strokeDasharray="3 3"
              opacity="0.65"
            />
          )}

          {points.length > 1 && (
            <polyline
              fill="none"
              stroke="#06B6D4"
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
                tabIndex={0}
                role="button"
                aria-label={`${p.fullLabel}: ${formatCurrency(p.rev)}, ${p.SoDonDaThanhToan} đơn`}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => setHoveredIdx(p.idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(p.idx)}
                onBlur={() => setHoveredIdx(null)}
              >
                <rect
                  x={p.x - Math.max(10, plotW / Math.max(points.length * 2, 1))}
                  y={padTop}
                  width={Math.max(20, plotW / Math.max(points.length, 1))}
                  height={plotH + padBottom}
                  fill="transparent"
                />

                {(mode !== 'day' || isActive || isPeak) && (
                  <text
                    x={p.x}
                    y={Math.max(14, p.y - 10)}
                    textAnchor="middle"
                    className={`text-[11px] font-bold font-data ${
                      isPeak ? 'fill-[#0284C7]' : 'fill-[#0891B2]'
                    }`}
                  >
                    {formatCurrency(p.rev)}
                  </text>
                )}

                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isActive ? 6 : isPeak ? 5 : mode === 'day' ? 3.5 : 4.5}
                  fill={isPeak ? '#0284C7' : isActive ? '#06B6D4' : '#FFFFFF'}
                  stroke={isPeak ? '#0369A1' : '#06B6D4'}
                  strokeWidth={isActive ? 3 : 2.25}
                />

                {showXLabel && (
                  <text
                    x={p.x}
                    y={padTop + plotH + 20}
                    textAnchor="middle"
                    className={`text-[11px] font-medium font-data ${
                      isActive ? 'fill-[#0284C7] font-bold' : 'fill-slate-500'
                    }`}
                  >
                    {p.shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function MonthlyProfitChart({ data, selectedMonth, onSelectMonth }) {
  const [hoveredKey, setHoveredKey] = useState(null);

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

  const width = 820;
  const height = 250;
  const padLeft = 72;
  const padRight = 18;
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

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-[#F5F9FD] border border-[#D8E4F0] px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-slate-500">Tổng lợi nhuận ({data.length} tháng)</p>
          <p className="mt-0.5 text-base font-bold text-[#0F172A] font-data">
            {formatCurrency(stats.total)}
          </p>
        </div>
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-emerald-700">
            Cao nhất ({stats.peak?.shortLabel || '—'})
          </p>
          <p className="mt-0.5 text-base font-bold text-emerald-700 font-data">
            {formatCurrency(stats.peak?.LoiNhuanThuan || 0)}
          </p>
        </div>
        <div className="rounded-xl bg-sky-50/80 border border-sky-200/80 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-[#0369A1]">Bình quân / tháng</p>
          <p className="mt-0.5 text-base font-bold text-[#0284C7] font-data">
            {formatCurrency(stats.avg)}
          </p>
        </div>
      </div>

      <div className="relative overflow-x-auto pb-1">
        {activeItem && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute right-2 top-0 z-10 inline-flex flex-wrap items-center gap-2.5 rounded-full border border-emerald-200 bg-white/95 px-3 py-1 text-xs shadow-xs backdrop-blur"
          >
            <strong className="text-[#0F172A]">{activeItem.label}</strong>
            <span className="text-[#0284C7] font-semibold font-data">
              Thu: {formatCurrency(activeItem.TongDoanhThu)}
            </span>
            <span
              className={`font-bold font-data ${
                activeItem.LoiNhuanThuan >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              Lãi: {activeItem.LoiNhuanThuan >= 0 ? '+' : ''}
              {formatCurrency(activeItem.LoiNhuanThuan)}
            </span>
            <span className="text-slate-500 font-data">
              ({activeItem.SoDonDaThanhToan} đơn)
            </span>
          </div>
        )}

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[560px] h-60 select-none overflow-visible"
          role="img"
          aria-label="Biểu đồ cột thống kê lợi nhuận theo tháng"
        >
          {yTicks.map((t) => (
            <g key={t.val}>
              <line
                x1={padLeft}
                y1={t.y}
                x2={width - padRight}
                y2={t.y}
                stroke={t.val === 0 ? '#94A3B8' : '#E2E8F0'}
                strokeWidth={t.val === 0 ? 1.25 : 1}
                strokeDasharray={t.val === 0 ? undefined : '4 4'}
              />
              <text
                x={padLeft - 10}
                y={t.y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[11px] font-medium font-data"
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
                tabIndex={0}
                role="button"
                aria-label={`${m.label}: Thu ${formatCurrency(m.TongDoanhThu)}, Lãi ${formatCurrency(profit)}`}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => setHoveredKey(m.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onFocus={() => setHoveredKey(m.key)}
                onBlur={() => setHoveredKey(null)}
                onClick={() => onSelectMonth?.(m.key)}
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
                        ? '#E11D48'
                        : '#F43F5E'
                      : isHovered || isSelected
                      ? '#059669'
                      : isPeak
                      ? '#10B981'
                      : '#34D399'
                  }
                  stroke={isSelected ? '#0F172A' : 'none'}
                  strokeWidth={isSelected ? 1.5 : 0}
                />

                {(isHovered || isPeak || !isPositive) && (
                  <text
                    x={cx}
                    y={isPositive ? Math.max(12, barY - 6) : Math.min(height - 18, barY + barH + 12)}
                    textAnchor="middle"
                    className={`text-[10px] font-bold font-data ${
                      isPositive ? 'fill-emerald-700' : 'fill-rose-600'
                    }`}
                  >
                    {formatCompactTrieu(profit)}
                  </text>
                )}

                <text
                  x={cx}
                  y={padTop + plotH + 20}
                  textAnchor="middle"
                  className={`text-[11px] font-data ${
                    isHovered || isSelected
                      ? 'fill-[#0284C7] font-bold'
                      : 'fill-slate-500 font-medium'
                  }`}
                >
                  {monthShort}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default function OwnerDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [reports, setReports] = useState([]);
  const [revenueMode, setRevenueMode] = useState('day');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [activeExpenseKey, setActiveExpenseKey] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashData, reportList] = await Promise.all([
        api.get('/api/admin/dashboard'),
        api.get('/api/admin/reports/daily'),
      ]);
      setDashboard(dashData || {});
      setReports(Array.isArray(reportList) ? reportList : []);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu tổng quan Chủ tiệm.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
      const d = new Date(r.NgayBaoCao);
      if (!Number.isNaN(d.getTime())) {
        monthSet.add(`${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`);
      }
    }
    return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  }, [reports]);

  useEffect(() => {
    if (availableMonths.length === 0) return;
    if (!selectedMonth || !availableMonths.includes(selectedMonth)) {
      const nov = availableMonths.find((m) => m.endsWith('-11'));
      setSelectedMonth(nov || availableMonths[0]);
    }
  }, [availableMonths, selectedMonth]);

  // 4 Thẻ KPI tối giản trên 1 hàng gọn gàng (Bento Top Row)
  const topKpis = [
    {
      label: 'Doanh thu hôm nay',
      value: formatCurrency(dashboard?.DoanhThuHomNay ?? 0),
      to: '/owner/shifts',
      icon: TrendingUp,
      iconTone: 'bg-sky-50 text-[#0284C7]',
      valueTone: 'text-[#0284C7]',
    },
    {
      label: 'Đơn đang xử lý',
      value: `${dashboard?.SoDonDangXuLy ?? 0} đơn`,
      to: '/pos',
      icon: ClipboardList,
      iconTone: 'bg-cyan-50 text-[#0891B2]',
      valueTone: 'text-[#0F172A]',
    },
    {
      label: 'Đơn tồn quá hạn',
      value: `${dashboard?.SoDonQuaHan ?? 0} đơn`,
      to: '/owner/incidents?tab=overdue',
      icon: Clock,
      iconTone: 'bg-amber-50 text-amber-600',
      valueTone: Number(dashboard?.SoDonQuaHan ?? 0) > 0 ? 'text-amber-700' : 'text-[#0F172A]',
    },
    {
      label: 'Vật tư cảnh báo tồn',
      value: `${dashboard?.SoVatTuCanhBao ?? 0} loại`,
      to: '/owner/inventory',
      icon: Boxes,
      iconTone: 'bg-rose-50 text-rose-600',
      valueTone: Number(dashboard?.SoVatTuCanhBao ?? 0) > 0 ? 'text-rose-600' : 'text-[#0F172A]',
    },
  ];

  // Danh sách việc cần xử lý nhanh (nằm ở cột phải Bento 4 cột)
  const pendingActions = [
    {
      label: 'Phiếu nhập kho chờ duyệt',
      count: Number(dashboard?.SoPhieuNhapChoDuyet ?? 0),
      sub: 'Duyệt để Trigger tự cộng tồn kho',
      to: '/owner/inventory',
      icon: FileCheck2,
      badgeTone: 'bg-sky-50 text-[#0284C7]',
    },
    {
      label: 'Sự cố bồi thường chờ xử lý',
      count: Number(dashboard?.SoSuCoChoDuyet ?? 0),
      sub: 'Giới hạn đền bù <= 10x phí dịch vụ',
      to: '/owner/incidents',
      icon: AlertTriangle,
      badgeTone: 'bg-rose-50 text-rose-600',
    },
    {
      label: 'Đồ tồn quá hạn cần nhắc',
      count: Number(dashboard?.SoDonQuaHan ?? 0),
      sub: 'Theo dõi mốc 10 ngày → > 1 năm',
      to: '/owner/incidents?tab=overdue',
      icon: Clock,
      badgeTone: 'bg-amber-50 text-amber-700',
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
        shortLabel: formatDate(r.NgayBaoCao).slice(0, 5),
        fullLabel: formatDate(r.NgayBaoCao),
        TongDoanhThu: Number(r.TongDoanhThu || 0),
        SoDonDaThanhToan: Number(r.SoDonDaThanhToan || 0),
      }));
    }

    const groups = new Map();
    const pad2 = (n) => String(n).padStart(2, '0');

    for (const r of source) {
      const d = new Date(r.NgayBaoCao);
      if (Number.isNaN(d.getTime())) continue;

      let key = '';
      let shortLabel = '';
      let fullLabel = '';

      if (revenueMode === 'month') {
        const y = d.getUTCFullYear();
        const m = d.getUTCMonth() + 1;
        key = `${y}-${pad2(m)}`;
        shortLabel = `T${pad2(m)}/${y}`;
        fullLabel = `Tháng ${pad2(m)}/${y}`;
      } else {
        const dayOfWeek = d.getUTCDay();
        const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const mon = new Date(
          Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMon)
        );
        const sun = new Date(
          Date.UTC(mon.getUTCFullYear(), mon.getUTCMonth(), mon.getUTCDate() + 6)
        );
        key = `${mon.getUTCFullYear()}-${pad2(mon.getUTCMonth() + 1)}-${pad2(mon.getUTCDate())}`;
        const monStr = `${pad2(mon.getUTCDate())}/${pad2(mon.getUTCMonth() + 1)}`;
        const sunStr = `${pad2(sun.getUTCDate())}/${pad2(sun.getUTCMonth() + 1)}`;
        shortLabel = `${monStr}-${sunStr}`;
        fullLabel = `Tuần ${monStr} – ${sunStr}/${sun.getUTCFullYear()}`;
      }

      if (!groups.has(key)) {
        groups.set(key, {
          key,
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
      const d = new Date(r.NgayBaoCao);
      if (Number.isNaN(d.getTime())) continue;
      const ym = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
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
        color: '#0284C7',
        dotClass: 'bg-[#0284C7]',
      },
      {
        key: 'salary',
        label: 'Lương nhân viên',
        sub: `${shiftCount} ca × ${formatCurrency(SALARY_PER_SHIFT)}`,
        amount: salaryCost,
        color: '#06B6D4',
        dotClass: 'bg-[#06B6D4]',
      },
      {
        key: 'daily',
        label: 'Chi phí thường ngày',
        sub: `${activeDays} ngày điện, nước, mặt bằng + đền bù`,
        amount: dailyCost,
        color: '#F43F5E',
        dotClass: 'bg-rose-500',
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
    if (!total || items.length === 0) return { background: '#F5F5F4' };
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
      const d = new Date(r.NgayBaoCao);
      if (Number.isNaN(d.getTime())) continue;
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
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
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
          Tổng quan &amp; Tài chính
        </h1>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#D8E4F0] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-sky-50 hover:text-[#0284C7] shadow-xs shadow-sky-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/40 transition-colors cursor-pointer"
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
          />
          Làm mới
        </button>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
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
              className="group rounded-2xl border border-[#D8E4F0] bg-white p-4 shadow-sm shadow-sky-900/5 transition-all hover:shadow-md hover:border-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{kpi.label}</span>
                <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${kpi.iconTone}`}>
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p className={`text-xl sm:text-2xl font-extrabold font-data ${kpi.valueTone}`}>
                  {loading && !dashboard ? '…' : kpi.value}
                </p>
                <ArrowUpRight
                  aria-hidden="true"
                  className="h-4 w-4 text-slate-300 transition-colors group-hover:text-[#0284C7]"
                />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Hàng 2: Lưới Bento Bất Đối Xứng 8 / 4 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI (8 CỘT): Biểu đồ Đường Doanh thu + Biểu đồ Lợi nhuận theo tháng */}
        <div className="xl:col-span-8 space-y-6">
          {/* Biểu đồ Đường Doanh thu */}
          <div className="rounded-2xl border border-[#D8E4F0] bg-white p-5 shadow-sm shadow-sky-900/5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 text-[#0891B2]">
                  <LineChart aria-hidden="true" className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Biểu đồ Doanh thu{' '}
                  {revenueMode === 'day'
                    ? 'theo Ngày'
                    : revenueMode === 'week'
                    ? 'theo Tuần'
                    : 'theo Tháng'}
                </h2>
              </div>

              <div
                role="group"
                aria-label="Chọn chu kỳ biểu đồ doanh thu"
                className="inline-flex rounded-full bg-[#EEF4FA] p-0.5 border border-[#D8E4F0]"
              >
                {[
                  { id: 'day', label: 'Ngày' },
                  { id: 'week', label: 'Tuần' },
                  { id: 'month', label: 'Tháng' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setRevenueMode(m.id)}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      revenueMode === m.id
                        ? 'bg-[#0284C7] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#0284C7]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {revenueChartData.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Chưa có phát sinh doanh thu để vẽ biểu đồ.
              </p>
            ) : (
              <RevenueLineChart
                data={revenueChartData}
                maxRevenue={maxRevenue}
                mode={revenueMode}
              />
            )}
          </div>

          {/* Biểu đồ Thống kê Lợi nhuận theo tháng */}
          <div className="rounded-2xl border border-[#D8E4F0] bg-white p-5 shadow-sm shadow-sky-900/5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#10B981]">
                  <TrendingUp aria-hidden="true" className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Thống kê Lợi nhuận theo tháng
                </h2>
              </div>
              {selectedMonth && (
                <span className="rounded-full bg-[#F5F9FD] border border-[#D8E4F0] px-3 py-1 text-[11px] font-semibold text-slate-600">
                  Đang xem chi phí: <strong className="text-[#0284C7]">{formatMonthLabel(selectedMonth)}</strong>
                </span>
              )}
            </div>

            {monthlyProfitData.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Chưa có dữ liệu lợi nhuận theo tháng.
              </p>
            ) : (
              <MonthlyProfitChart
                data={monthlyProfitData}
                selectedMonth={selectedMonth}
                onSelectMonth={setSelectedMonth}
              />
            )}
          </div>
        </div>

        {/* CỘT PHẢI (4 CỘT): Biểu đồ Tròn Chi phí trong tháng + Hộp Cảnh báo & Duyệt nhanh */}
        <div className="xl:col-span-4 space-y-6">
          {/* Biểu đồ Tròn Chi phí trong tháng */}
          <div className="rounded-2xl border border-[#D8E4F0] bg-white p-5 shadow-sm shadow-sky-900/5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-[#0284C7]">
                  <PieChart aria-hidden="true" className="h-4 w-4" />
                </div>
                <h2 className="text-base font-bold text-[#0F172A]">Chi phí tháng</h2>
              </div>

              <div>
                <label htmlFor="expense-month-select" className="sr-only">
                  Chọn tháng xem chi phí
                </label>
                <select
                  id="expense-month-select"
                  name="expenseMonth"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="rounded-full border border-[#D8E4F0] bg-[#F5F9FD] text-slate-800 px-3 py-1 text-xs font-semibold focus:border-[#0284C7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/25 cursor-pointer"
                >
                  {availableMonths.length === 0 ? (
                    <option value="">Chưa có tháng</option>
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

            {monthlyExpenseBreakdown.total === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Chưa có chi phí trong tháng đã chọn.
              </p>
            ) : (
              <div className="space-y-5">
                <div className="flex justify-center">
                  <div className="relative flex h-44 w-44 items-center justify-center">
                    <div
                      style={pieGradientStyle}
                      className="h-44 w-44 rounded-full shadow-inner ring-4 ring-[#EEF4FA]"
                      role="img"
                      aria-label={`Biểu đồ tròn cơ cấu chi phí ${formatMonthLabel(selectedMonth)}`}
                    />
                    <div className="absolute flex h-28 w-28 flex-col items-center justify-center rounded-full bg-white text-center shadow-xs px-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {activeExpenseItem ? `${activeExpenseItem.percent}%` : 'Tổng chi'}
                      </span>
                      <span className="mt-0.5 text-sm font-bold text-[#0F172A] font-data">
                        {formatCurrency(
                          activeExpenseItem
                            ? activeExpenseItem.amount
                            : monthlyExpenseBreakdown.total
                        )}
                      </span>
                      {activeExpenseItem && (
                        <span className="mt-0.5 text-[10px] text-slate-500 line-clamp-1">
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
                        className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] ${
                          isFocused
                            ? 'border-[#0284C7] bg-sky-50/70'
                            : 'border-[#D8E4F0] bg-[#F5F9FD]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.dotClass}`}
                          />
                          <p className="text-xs font-bold text-[#0F172A] truncate">
                            {item.label}
                          </p>
                        </div>
                        <div className="text-right shrink-0 font-data">
                          <p className="text-xs font-bold text-[#0F172A]">
                            {formatCurrency(item.amount)}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500">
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
          <div className="rounded-2xl border border-[#D8E4F0] bg-white p-5 shadow-sm shadow-sky-900/5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F172A]">
                Cần duyệt &amp; Cảnh báo vận hành
              </h2>
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-[#06B6D4]" />
            </div>

            <div className="space-y-2">
              {pendingActions.map((act) => {
                const Icon = act.icon;
                return (
                  <Link
                    key={act.label}
                    to={act.to}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-[#D8E4F0] bg-[#F5F9FD] px-3.5 py-3 hover:border-[#0284C7]/60 hover:bg-sky-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${act.badgeTone}`}>
                        <Icon aria-hidden="true" className="h-4 w-4" />
                      </div>
                      <p className="text-xs font-bold text-[#0F172A] truncate">{act.label}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white border border-[#D8E4F0] px-2.5 py-0.5 text-xs font-extrabold text-slate-800 font-data group-hover:border-[#0284C7] group-hover:text-[#0284C7]">
                      {act.count}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
