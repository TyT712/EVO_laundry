import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency } from '../../utils/format';

const asArray = (value) => (Array.isArray(value) ? value : []);
const num = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const clean = (value) => (value == null ? '' : String(value).trim());
const fmtNum = (value) => num(value).toLocaleString('vi-VN');
const fmtPct = (value, digits = 1) => `${num(value).toFixed(digits)}%`;
const normalizeText = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const DAY_FALLBACK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const SHIFT_COLUMNS = ['Ca Sáng', 'Ca Chiều', 'Ca Tối'];

const TH = 'whitespace-nowrap px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground';
const TH_R = `${TH} text-right`;
const TD = 'px-3 py-2 align-top text-ink';
const TD_R = `${TD} text-right tabular-nums whitespace-nowrap`;

const TABS = [
  { id: 'operations', label: 'Vận hành & Dịch vụ', endpoint: '/analytics/operations' },
  { id: 'customers', label: 'Khách hàng & Chất lượng', endpoint: '/analytics/customers' },
  { id: 'logistics', label: 'Giao nhận, B2B & Kho', endpoint: '/analytics/logistics-inventory' },
];

function Section({ title, subtitle, badge, children, className = '' }) {
  return (
    <section className={`evo-card min-w-0 space-y-3 p-4 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
        {badge}
      </div>
      {children}
    </section>
  );
}

function EmptyNote({ loading, text = 'Chưa có dữ liệu cho mục này.' }) {
  return (
    <p className="py-6 text-center text-xs text-muted-foreground">
      {loading ? 'Đang tải dữ liệu…' : text}
    </p>
  );
}

function KpiCard({ label, value, hint, tone = 'text-ink' }) {
  return (
    <div className="rounded-xl border border-border-soft bg-surface-subtle px-3 py-2.5">
      <p className="text-[11px] font-semibold text-muted-foreground">{label}</p>
      <p className={`mt-1 text-lg font-extrabold tabular-nums ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function shiftColumn(value) {
  const text = normalizeText(value);
  if (!text) return -1;
  if (text.includes('chieu')) return 1;
  if (text.includes('toi')) return 2;
  if (text.includes('sang')) return 0;
  return -1;
}

function normalizeSla(sla) {
  if (Array.isArray(sla)) {
    const last = sla.at(-1) && typeof sla.at(-1) === 'object' ? sla.at(-1) : {};
    return { summary: last, monthly: sla };
  }
  if (sla && typeof sla === 'object') {
    const summary =
      sla.summary && typeof sla.summary === 'object' && !Array.isArray(sla.summary) ? sla.summary : sla;
    return { summary, monthly: asArray(sla.monthly) };
  }
  return { summary: {}, monthly: [] };
}

function buildHeatmap(heatmap) {
  const groups = new Map();
  asArray(heatmap).forEach((row, index) => {
    if (!row || typeof row !== 'object') return;
    const rawWeekday = row.ThuTrongTuan;
    const hasWeekday = rawWeekday != null && clean(rawWeekday) !== '';
    const key = String(hasWeekday ? rawWeekday : clean(row.TenThu) || index);
    const shift = shiftColumn(row.KhungCa ?? row.MaCa ?? row.TenCa);
    if (shift < 0) return;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        sort: hasWeekday ? num(rawWeekday) : index,
        order: index,
        label: clean(row.TenThu) || (hasWeekday ? `Thứ ${rawWeekday}` : DAY_FALLBACK[index % 7]),
        cells: [
          { count: 0, revenue: 0 },
          { count: 0, revenue: 0 },
          { count: 0, revenue: 0 },
        ],
      });
    }
    const group = groups.get(key);
    group.cells[shift].count += num(row.SoDonTiepNhan);
    group.cells[shift].revenue += num(row.TongDoanhThu);
  });

  const list = Array.from(groups.values()).sort((a, b) => a.sort - b.sort || a.order - b.order);
  const rows = list.length > 0
    ? list
    : DAY_FALLBACK.map((label) => ({
        key: label,
        label,
        cells: [
          { count: 0, revenue: 0 },
          { count: 0, revenue: 0 },
          { count: 0, revenue: 0 },
        ],
      }));
  const maxCount = Math.max(1, ...rows.flatMap((row) => row.cells.map((cell) => cell.count)));
  return { rows, maxCount };
}

function heatCellClass(count, maxCount) {
  if (count <= 0) return 'bg-surface-subtle text-muted-foreground';
  const ratio = count / Math.max(1, maxCount);
  if (ratio > 0.75) return 'bg-primary text-white';
  if (ratio > 0.5) return 'bg-primary/55 text-ink';
  if (ratio > 0.25) return 'bg-primary/25 text-ink';
  return 'bg-primary/10 text-ink';
}

function OperationsTab({ data, loading }) {
  const serviceMix = asArray(data?.serviceMix);
  const shiftPerformance = asArray(data?.shiftPerformance);
  const { rows: heatRows, maxCount } = useMemo(() => buildHeatmap(data?.heatmap), [data?.heatmap]);
  const { summary: slaSummary, monthly: slaMonthly } = useMemo(() => normalizeSla(data?.sla), [data?.sla]);

  const slaCards = [
    {
      label: 'Đúng hẹn SLA',
      value: fmtPct(slaSummary.TyLeDungHenPct),
      hint: `${fmtNum(slaSummary.SoDonDungHen)}/${fmtNum(slaSummary.TongDonHoanTat)} đơn hoàn tất`,
      tone: num(slaSummary.TyLeDungHenPct) >= 90 ? 'text-emerald-ink' : 'text-amber-ink',
    },
    {
      label: 'TAT trung bình',
      value: `${num(slaSummary.TATGioTrungBinh).toFixed(1)} giờ`,
      hint: 'Thời gian hoàn tất trung bình',
      tone: 'text-primary',
    },
    {
      label: 'TAT trung vị',
      value: `${num(slaSummary.TATGioTrungVi).toFixed(1)} giờ`,
      hint: '50% đơn hoàn tất dưới ngưỡng này',
      tone: 'text-primary',
    },
    {
      label: 'Đơn mở quá hẹn',
      value: fmtNum(slaSummary.SoDonMoQuaHen),
      hint: 'Đơn đang mở cần đẩy nhanh',
      tone: num(slaSummary.SoDonMoQuaHen) > 0 ? 'text-danger-ink' : 'text-emerald-ink',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {slaCards.map((card) => (
          <KpiCard key={card.label} {...card} />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Section
          title="Cơ cấu dịch vụ (Service Mix)"
          subtitle="Sản lượng, doanh thu và tần suất chạm giá sàn theo từng dịch vụ"
          className="xl:col-span-7"
        >
          {serviceMix.length === 0 ? (
            <EmptyNote loading={loading} />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border-soft text-xs">
                <thead className="bg-surface-subtle">
                  <tr>
                    <th className={TH}>Dịch vụ</th>
                    <th className={TH}>ĐVT</th>
                    <th className={TH_R}>Số đơn</th>
                    <th className={TH_R}>Sản lượng</th>
                    <th className={TH_R}>Doanh thu</th>
                    <th className={TH}>Tỷ trọng DT</th>
                    <th className={TH}>Chạm giá sàn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {serviceMix.map((row, index) => {
                    const unit = clean(row?.DonViTinh);
                    const share = Math.min(100, Math.max(0, num(row?.TyTrongDoanhThuPct)));
                    const floorPct = num(row?.TyLeChamGiaSanPct);
                    const floorTone =
                      floorPct >= 50
                        ? 'border-rose-200 bg-rose-50 text-danger-ink'
                        : floorPct > 0
                        ? 'border-amber-200 bg-amber-50 text-amber-ink'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-ink';
                    return (
                      <tr key={`${row?.MaDichVu ?? index}`} className="hover:bg-canvas/60">
                        <td className={TD}>
                          <p className="font-bold text-ink">{clean(row?.TenDichVu) || '—'}</p>
                          <p className="text-[11px] text-muted-foreground">{clean(row?.NhomDichVu)}</p>
                        </td>
                        <td className={TD}>
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                              unit === 'Kg'
                                ? 'border-sky-200 bg-sky-50 text-primary'
                                : 'border-violet-200 bg-violet-50 text-violet-700'
                            }`}
                          >
                            {unit || '—'}
                          </span>
                        </td>
                        <td className={TD_R}>{fmtNum(row?.SoDon)}</td>
                        <td className={TD_R}>{fmtNum(row?.TongSanLuong)}</td>
                        <td className={`${TD_R} font-bold text-primary`}>{formatCurrency(num(row?.TongDoanhThu))}</td>
                        <td className={TD}>
                          <div className="flex min-w-[110px] items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-subtle">
                              <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                            </div>
                            <span className="w-11 shrink-0 text-right font-semibold tabular-nums">
                              {fmtPct(share)}
                            </span>
                          </div>
                        </td>
                        <td className={TD}>
                          <span
                            title={`Nâng giá sàn: ${fmtNum(row?.SoDongNangGiaSan)} · Bằng giá sàn: ${fmtNum(row?.SoDongBangGiaSan)}`}
                            className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums whitespace-nowrap ${floorTone}`}
                          >
                            {fmtPct(floorPct)} {floorPct > 0 ? `(${fmtNum(row?.SoDongNangGiaSan)})` : ''}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section
          title="Heatmap 7×3 khung giờ tiếp nhận"
          subtitle="Số đơn tiếp nhận theo ngày trong tuần và ca làm việc"
          className="xl:col-span-5"
        >
          <div className="grid grid-cols-[2.6rem_repeat(3,minmax(0,1fr))] gap-1.5 text-[11px]">
            <span aria-hidden="true" />
            {SHIFT_COLUMNS.map((label) => (
              <span key={label} className="pb-1 text-center font-bold text-muted-foreground">
                {label}
              </span>
            ))}
            {heatRows.map((row) => (
              <div key={row.key} className="contents">
                <span className="flex items-center font-bold text-ink">{row.label}</span>
                {row.cells.map((cell, cellIndex) => (
                  <div
                    key={`${row.key}-${cellIndex}`}
                    title={`${row.label} · ${SHIFT_COLUMNS[cellIndex]} · ${fmtNum(cell.count)} đơn · ${formatCurrency(cell.revenue)}`}
                    className={`rounded-lg px-1.5 py-2 text-center transition ${heatCellClass(cell.count, maxCount)}`}
                  >
                    <span className="block text-sm font-extrabold tabular-nums">{fmtNum(cell.count)}</span>
                    <span className="block truncate text-[10px] opacity-80 tabular-nums">
                      {formatCurrency(cell.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
            <span>Thấp</span>
            {['bg-surface-subtle', 'bg-primary/10', 'bg-primary/25', 'bg-primary/55', 'bg-primary'].map((tone) => (
              <span key={tone} className={`h-3 w-5 rounded ${tone}`} />
            ))}
            <span>Cao</span>
          </div>
        </Section>
      </div>

      <Section
        title="Hiệu quả ca & Đối soát két"
        subtitle="Tổng hợp tiền mặt theo sổ, thực nhận, chênh lệch két và đi trễ theo ca"
      >
        {shiftPerformance.length === 0 ? (
          <EmptyNote loading={loading} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border-soft text-xs">
              <thead className="bg-surface-subtle">
                <tr>
                  <th className={TH}>Ca làm việc</th>
                  <th className={TH_R}>Số ca đã chốt</th>
                  <th className={TH_R}>Tiền mặt theo sổ</th>
                  <th className={TH_R}>Tiền mặt thực nhận</th>
                  <th className={TH_R}>Tổng chênh lệch két</th>
                  <th className={TH_R}>Số ca lệch két</th>
                  <th className={TH_R}>Số lượt đi trễ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {shiftPerformance.map((row, index) => {
                  const variance = num(row?.TongChenhLechKet);
                  const badShifts = num(row?.SoCaLechKet);
                  return (
                    <tr key={`${row?.MaCa ?? index}`} className="hover:bg-canvas/60">
                      <td className={`${TD} font-bold`}>{clean(row?.TenCa) || clean(row?.MaCa) || '—'}</td>
                      <td className={TD_R}>{fmtNum(row?.SoCaDaChot)}</td>
                      <td className={TD_R}>{formatCurrency(num(row?.TongTienMatTheoSo))}</td>
                      <td className={TD_R}>{formatCurrency(num(row?.TongTienThucNhan))}</td>
                      <td className={`${TD_R} font-bold ${variance < 0 ? 'text-danger-ink' : variance > 0 ? 'text-amber-ink' : 'text-emerald-ink'}`}>
                        {formatCurrency(variance)}
                      </td>
                      <td className={TD_R}>
                        <span className={`font-bold ${badShifts > 0 ? 'text-danger-ink' : 'text-emerald-ink'}`}>
                          {fmtNum(badShifts)}
                        </span>
                      </td>
                      <td className={TD_R}>
                        <span className={`font-bold ${num(row?.SoLuotDiTre) > 0 ? 'text-amber-ink' : 'text-emerald-ink'}`}>
                          {fmtNum(row?.SoLuotDiTre)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {slaMonthly.length > 0 && (
          <p className="text-[11px] text-muted-foreground tabular-nums">
            Theo dõi SLA theo tháng: {slaMonthly.length} kỳ dữ liệu đã tổng hợp.
          </p>
        )}
      </Section>
    </div>
  );
}

const RFM_CANONICAL = [
  {
    key: 'vip',
    label: 'VIP',
    match: (text) => text.includes('vip'),
    tone: 'border-violet-200 bg-violet-50 text-violet-700',
  },
  {
    key: 'loyal',
    label: 'Thân thiết',
    match: (text) => text.includes('than thiet') || text.includes('trung thanh') || text.includes('loyal'),
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-ink',
  },
  {
    key: 'new',
    label: 'Mới',
    match: (text) => text.includes('moi') || text.includes('new'),
    tone: 'border-sky-200 bg-sky-50 text-primary',
  },
  {
    key: 'churn',
    label: 'Nguy cơ rời bỏ',
    match: (text) => text.includes('nguy co') || text.includes('roi bo') || text.includes('churn'),
    tone: 'border-rose-200 bg-rose-50 text-danger-ink',
  },
];

function buildRfmCards(rfmSummary) {
  const rows = asArray(rfmSummary);
  const used = new Set();
  const cards = RFM_CANONICAL.map((def) => {
    let soKhach = 0;
    let tongChiTieu = 0;
    rows.forEach((row, index) => {
      if (used.has(index)) return;
      if (def.match(normalizeText(row?.PhanKhucRFM))) {
        used.add(index);
        soKhach += num(row?.SoKhach);
        tongChiTieu += num(row?.TongChiTieu);
      }
    });
    return { key: def.key, label: def.label, tone: def.tone, soKhach, tongChiTieu };
  });
  rows.forEach((row, index) => {
    if (used.has(index)) return;
    cards.push({
      key: `extra-${index}`,
      label: clean(row?.PhanKhucRFM) || 'Khác',
      tone: 'border-border-soft bg-surface-subtle text-ink',
      soKhach: num(row?.SoKhach),
      tongChiTieu: num(row?.TongChiTieu),
    });
  });
  return cards;
}

function paretoPct(value) {
  const raw = num(value);
  if (raw > 0 && raw <= 1) return raw * 100;
  return raw;
}

function buildCohortRows(cohort) {
  const map = new Map();
  asArray(cohort).forEach((row, index) => {
    if (!row || typeof row !== 'object') return;
    const key = clean(row.ThangCohort) || `Kỳ ${index + 1}`;
    if (!map.has(key)) {
      map.set(key, {
        key,
        order: index,
        soKhachMoi: 0,
        cells: [null, null, null, null],
      });
    }
    const group = map.get(key);
    const initial = num(row.SoKhachMoi);
    if (initial > 0) group.soKhachMoi = Math.max(group.soKhachMoi, initial);
    const offset = Math.min(3, Math.max(0, Math.round(num(row.ThangThu))));
    const previous = group.cells[offset];
    const returning = num(row.SoKhachQuayLai) + (previous?.returning ?? 0);
    const pctValue = num(row.TyLeQuayLaiPct);
    group.cells[offset] = {
      returning,
      pct: pctValue > 0
        ? pctValue
        : group.soKhachMoi > 0
        ? (returning / group.soKhachMoi) * 100
        : 0,
    };
  });
  return Array.from(map.values())
    .sort((a, b) => b.order - a.order)
    .map((group) => {
      const cells = [...group.cells];
      if (!cells[0]) {
        cells[0] = {
          returning: group.soKhachMoi,
          pct: group.soKhachMoi > 0 ? 100 : 0,
        };
      }
      return { ...group, cells };
    });
}

function cohortCellClass(pct) {
  if (pct >= 60) return 'bg-emerald-100 text-emerald-ink';
  if (pct >= 30) return 'bg-amber-100 text-amber-ink';
  if (pct > 0) return 'bg-primary/10 text-primary';
  return 'bg-surface-subtle text-muted-foreground';
}

function formatMonthLabel(value) {
  const text = clean(value);
  const match = text.match(/^(\d{4})-(\d{2})/);
  if (match) return `${match[2]}/${match[1]}`;
  return text || '—';
}

function CustomersTab({ data, loading }) {
  const rfmCards = useMemo(() => buildRfmCards(data?.rfmSummary), [data?.rfmSummary]);
  const rfmTop = asArray(data?.rfmTop);
  const cohortRows = useMemo(() => buildCohortRows(data?.cohort), [data?.cohort]);
  const churnSignals = asArray(data?.churnSignals);
  const promos = asArray(data?.promos);
  const bookingFunnel = asArray(data?.bookingFunnel);
  const quality = asArray(data?.quality);
  const walkIn = data?.walkInStats && typeof data.walkInStats === 'object' ? data.walkInStats : {};
  const maxFunnel = Math.max(1, ...bookingFunnel.map((row) => num(row?.SoLuong)));

  return (
    <div className="space-y-4">
      <Section
        title="Phân khúc khách hàng RFM"
        subtitle="Phân bổ khách hàng và tổng chi tiêu theo phân khúc Recency – Frequency – Monetary"
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-primary">
            Khách vãng lai: {fmtPct(walkIn.TyTrongDonVangLaiPct)}
            <span className="font-semibold text-muted-foreground tabular-nums">
              · {fmtNum(walkIn.SoDonVangLai)} đơn · {formatCurrency(num(walkIn.TongDoanhThuVangLai))}
            </span>
          </span>
        }
      >
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {rfmCards.map((card) => (
            <div key={card.key} className={`rounded-xl border p-3 ${card.tone}`}>
              <p className="text-[11px] font-bold uppercase tracking-wide opacity-80">{card.label}</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{fmtNum(card.soKhach)}</p>
              <p className="text-[11px] font-semibold opacity-80 tabular-nums">
                Chi tiêu {formatCurrency(card.tongChiTieu)}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <div className="grid gap-4 xl:grid-cols-12">
        <Section
          title="Top khách hàng theo Pareto"
          subtitle="Danh sách khách hàng chi tiêu cao nhất và tỷ lệ tích lũy Pareto"
          className="xl:col-span-7"
        >
          {rfmTop.length === 0 ? (
            <EmptyNote loading={loading} />
          ) : (
            <div className="max-h-96 overflow-auto rounded-xl border border-border-soft">
              <table className="min-w-full divide-y divide-border-soft text-xs">
                <thead className="sticky top-0 bg-surface-subtle">
                  <tr>
                    <th className={TH}>Khách hàng</th>
                    <th className={TH_R}>Recency</th>
                    <th className={TH_R}>Số đơn</th>
                    <th className={TH_R}>Tổng chi tiêu</th>
                    <th className={TH}>Phân khúc</th>
                    <th className={TH}>Pareto lũy kế</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {rfmTop.map((row, index) => {
                    const pct = Math.min(100, Math.max(0, paretoPct(row?.TyLeTichLuyPareto)));
                    return (
                      <tr key={`${row?.MaKhachHang ?? index}-${index}`} className="hover:bg-canvas/60">
                        <td className={TD}>
                          <p className="font-bold text-ink">{clean(row?.HoTen) || '—'}</p>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {clean(row?.MaKhachHang)}
                            {row?.SoDienThoai ? ` · ${clean(row.SoDienThoai)}` : ''}
                          </p>
                        </td>
                        <td className={TD_R}>{fmtNum(row?.RecencyNgay)} ngày</td>
                        <td className={TD_R}>{fmtNum(row?.SoDon)}</td>
                        <td className={`${TD_R} font-bold text-primary`}>{formatCurrency(num(row?.TongChiTieu))}</td>
                        <td className={TD}>
                          <span className="inline-block whitespace-nowrap rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-[11px] font-semibold text-ink">
                            {clean(row?.PhanKhucRFM) || '—'}
                          </span>
                        </td>
                        <td className={TD}>
                          <div className="flex min-w-[110px] items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-subtle">
                              <div className="h-full rounded-full bg-violet-500" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="w-12 shrink-0 text-right font-semibold tabular-nums">{fmtPct(pct)}</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section
          title="Ma trận giữ chân khách hàng (Cohort Retention)"
          subtitle="Tỷ lệ khách quay lại theo tháng cohort và độ lệch t+0 → t+3"
          className="xl:col-span-5"
        >
          {cohortRows.length === 0 ? (
            <EmptyNote loading={loading} />
          ) : (
            <div className="overflow-x-auto">
              <div className="grid min-w-[420px] grid-cols-[5.5rem_repeat(4,minmax(0,1fr))] gap-1.5 text-[11px]">
                <span className="font-bold text-muted-foreground">Cohort</span>
                {['t+0', 't+1', 't+2', 't+3'].map((label) => (
                  <span key={label} className="pb-1 text-center font-bold text-muted-foreground">
                    {label}
                  </span>
                ))}
                {cohortRows.map((group) => (
                  <div key={group.key} className="contents">
                    <div className="flex flex-col justify-center rounded-lg bg-surface-subtle px-2 py-1.5">
                      <span className="font-bold text-ink tabular-nums">{formatMonthLabel(group.key)}</span>
                      <span className="text-[10px] text-muted-foreground tabular-nums">
                        {fmtNum(group.soKhachMoi)} KH
                      </span>
                    </div>
                    {group.cells.map((cell, cellIndex) => {
                      const pctValue = cell ? Math.min(100, Math.max(0, num(cell.pct))) : 0;
                      return (
                        <div
                          key={`${group.key}-${cellIndex}`}
                          title={
                            cell
                              ? `${formatMonthLabel(group.key)} · t+${cellIndex}: ${fmtNum(cell.returning)} KH quay lại (${fmtPct(pctValue)})`
                              : `${formatMonthLabel(group.key)} · t+${cellIndex}: chưa có dữ liệu`
                          }
                          className={`flex flex-col items-center justify-center rounded-lg px-1 py-2 text-center ${
                            cell ? cohortCellClass(pctValue) : 'bg-surface-subtle/60 text-muted-foreground'
                          }`}
                        >
                          <span className="text-xs font-extrabold tabular-nums">
                            {cell ? fmtPct(pctValue, 0) : '—'}
                          </span>
                          {cell && (
                            <span className="text-[10px] opacity-80 tabular-nums">{fmtNum(cell.returning)} KH</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Section>
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <Section
          title="Tín hiệu nguy cơ rời bỏ (Churn Signals)"
          subtitle="Khách hàng có hành vi bất thường: trễ hẹn, sự cố hoặc đánh giá thấp"
          className="xl:col-span-6"
        >
          {churnSignals.length === 0 ? (
            <EmptyNote loading={loading} text="Chưa phát hiện khách hàng có tín hiệu rủi ro." />
          ) : (
            <ul className="divide-y divide-border-soft overflow-hidden rounded-xl border border-border-soft">
              {churnSignals.map((row, index) => (
                <li key={`${row?.MaKhachHang ?? index}-${index}`} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate text-xs font-bold text-ink">
                      {clean(row?.HoTen) || '—'}
                      <span className="ml-1.5 font-normal text-muted-foreground tabular-nums">
                        {clean(row?.MaKhachHang)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      {clean(row?.SoDienThoai) || 'Không có SĐT'} · Vắng {fmtNum(row?.RecencyNgay)} ngày ·{' '}
                      {fmtNum(row?.SoDon)} đơn · {formatCurrency(num(row?.TongChiTieu))}
                      {row?.MaDonCuoi ? ` · Đơn cuối ${clean(row.MaDonCuoi)}` : ''}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {row?.CoTreHen && (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-danger-ink">
                          Trễ hẹn
                        </span>
                      )}
                      {row?.CoSuCo && (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-ink">
                          Sự cố
                        </span>
                      )}
                      {row?.CoDanhGiaThap && (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-danger-ink">
                          ≤2 sao
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-bold text-danger-ink tabular-nums">
                    {fmtNum(row?.RecencyNgay)} ngày
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Hiệu quả khuyến mãi & Phễu đặt lịch"
          subtitle="Bội số doanh thu trên giảm giá và trạng thái đặt lịch online"
          className="xl:col-span-6"
        >
          {promos.length === 0 ? (
            <EmptyNote loading={loading} text="Chưa có dữ liệu khuyến mãi." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border-soft text-xs">
                <thead className="bg-surface-subtle">
                  <tr>
                    <th className={TH}>Mã / Chương trình</th>
                    <th className={TH_R}>Lượt dùng</th>
                    <th className={TH_R}>Giảm giá</th>
                    <th className={TH_R}>DT đơn có mã</th>
                    <th className={TH_R}>Bội số DT/Giảm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {promos.map((row, index) => {
                    const multiple = num(row?.BoiSoDoanhThuGiamGia);
                    return (
                      <tr key={`${row?.MaCode ?? index}-${index}`} className="hover:bg-canvas/60">
                        <td className={TD}>
                          <p className="font-data font-bold text-primary">{clean(row?.MaCode) || '—'}</p>
                          <p className="text-[11px] text-muted-foreground">{clean(row?.TenChuongTrinh)}</p>
                        </td>
                        <td className={TD_R}>{fmtNum(row?.SoLuotDung)}</td>
                        <td className={TD_R}>{formatCurrency(num(row?.TongGiamGia))}</td>
                        <td className={TD_R}>{formatCurrency(num(row?.DoanhThuDonCoMa))}</td>
                        <td className={`${TD_R} font-bold ${multiple >= 5 ? 'text-emerald-ink' : 'text-amber-ink'}`}>
                          {multiple > 0 ? `${multiple.toFixed(1)}×` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {bookingFunnel.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-border-soft bg-surface-subtle/60 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Phễu trạng thái đặt lịch online
              </p>
              {bookingFunnel.map((row, index) => {
                const count = num(row?.SoLuong);
                const width = Math.min(100, Math.max(2, (count / maxFunnel) * 100));
                return (
                  <div key={`${row?.TrangThaiDatLich ?? index}-${index}`} className="flex items-center gap-2 text-xs">
                    <span className="w-36 shrink-0 truncate font-semibold text-ink">
                      {clean(row?.TrangThaiDatLich) || '—'}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
                    </div>
                    <span className="w-10 shrink-0 text-right font-bold tabular-nums">{fmtNum(count)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Section>
      </div>

      <Section
        title="Chất lượng dịch vụ & Sự cố theo tháng"
        subtitle="CSAT, độ phủ đánh giá và chi phí bồi thường sự cố"
      >
        {quality.length === 0 ? (
          <EmptyNote loading={loading} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border-soft text-xs">
              <thead className="bg-surface-subtle">
                <tr>
                  <th className={TH}>Tháng</th>
                  <th className={TH_R}>Đơn hoàn tất</th>
                  <th className={TH_R}>Số đánh giá</th>
                  <th className={TH_R}>Độ phủ ĐG</th>
                  <th className={TH_R}>Điểm sao TB</th>
                  <th className={TH_R}>CSAT</th>
                  <th className={TH_R}>Số sự cố</th>
                  <th className={TH_R}>Tiền bồi thường</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {quality.map((row, index) => {
                  const star = num(row?.DiemSaoTrungBinh);
                  const incidents = num(row?.SoDonSuCo);
                  return (
                    <tr key={`${row?.ThangNam ?? index}-${index}`} className="hover:bg-canvas/60">
                      <td className={`${TD} font-bold`}>{formatMonthLabel(row?.ThangNam)}</td>
                      <td className={TD_R}>{fmtNum(row?.TongDonHoanTat)}</td>
                      <td className={TD_R}>{fmtNum(row?.SoDanhGia)}</td>
                      <td className={TD_R}>{fmtPct(row?.DoPhuDanhGiaPct)}</td>
                      <td className={`${TD_R} font-bold ${star >= 4 ? 'text-emerald-ink' : star >= 3 ? 'text-amber-ink' : 'text-danger-ink'}`}>
                        {star > 0 ? `${star.toFixed(2)} ★` : '—'}
                      </td>
                      <td className={TD_R}>{fmtPct(row?.CSATPct)}</td>
                      <td className={TD_R}>
                        <span className={`font-bold ${incidents > 0 ? 'text-danger-ink' : 'text-emerald-ink'}`}>
                          {fmtNum(incidents)}
                        </span>
                      </td>
                      <td className={TD_R}>{formatCurrency(num(row?.TongTienBoiThuong))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

function buildClearanceCards(summary) {
  const rows = asArray(summary);
  const defs = [
    { label: 'Bán thanh lý', match: (text) => text.includes('ban') },
    { label: 'Từ thiện', match: (text) => text.includes('thien') },
    { label: 'Tiêu hủy', match: (text) => text.includes('huy') },
  ];
  const used = new Set();
  const cards = defs.map((def) => {
    let soLuong = 0;
    let tongThuHoi = 0;
    rows.forEach((row, index) => {
      if (used.has(index)) return;
      if (def.match(normalizeText(row?.HinhThucXuLy))) {
        used.add(index);
        soLuong += num(row?.SoLuong);
        tongThuHoi += num(row?.TongThuHoi);
      }
    });
    return { label: def.label, soLuong, tongThuHoi };
  });
  rows.forEach((row, index) => {
    if (used.has(index)) return;
    cards.push({
      label: clean(row?.HinhThucXuLy) || 'Khác',
      soLuong: num(row?.SoLuong),
      tongThuHoi: num(row?.TongThuHoi),
    });
  });
  return cards;
}

function LogisticsTab({ data, loading }) {
  const allShippers = asArray(data?.shippers);
  const rollupShipper = useMemo(
    () => allShippers.find((row) => !row?.MaNhanVien || row?.TenShipper === 'Toàn đội Shipper') || null,
    [allShippers]
  );
  const shippers = useMemo(
    () => allShippers.filter((row) => Boolean(row?.MaNhanVien) && row?.TenShipper !== 'Toàn đội Shipper'),
    [allShippers]
  );
  const b2bAging = asArray(data?.b2bAging);
  const stockForecast = asArray(data?.stockForecast);
  const overdueTiers = asArray(data?.overdueTiers);
  const clearanceCards = useMemo(() => buildClearanceCards(data?.clearanceSummary), [data?.clearanceSummary]);
  const materialCost = data?.materialCostPerKg && typeof data.materialCostPerKg === 'object' ? data.materialCostPerKg : {};

  const shipperTotals = useMemo(() => {
    if (rollupShipper) {
      return {
        lay: num(rollupShipper.SoLuotLayDo),
        giao: num(rollupShipper.SoLuotGiaoTra),
        thanhCong: num(rollupShipper.SoLuotThanhCong),
        thatBai: num(rollupShipper.SoLuotThatBai),
        cod: num(rollupShipper.CODDangGiu),
        luotCod: num(rollupShipper.SoLuotCODDangGiu),
        rate: num(rollupShipper.TyLeThanhCongPct),
      };
    }
    const totals = {
      lay: 0,
      giao: 0,
      thanhCong: 0,
      thatBai: 0,
      cod: 0,
      luotCod: 0,
    };
    shippers.forEach((row) => {
      totals.lay += num(row?.SoLuotLayDo);
      totals.giao += num(row?.SoLuotGiaoTra);
      totals.thanhCong += num(row?.SoLuotThanhCong);
      totals.thatBai += num(row?.SoLuotThatBai);
      totals.cod += num(row?.CODDangGiu);
      totals.luotCod += num(row?.SoLuotCODDangGiu);
    });
    const attempts = totals.thanhCong + totals.thatBai;
    totals.rate = attempts > 0 ? (totals.thanhCong / attempts) * 100 : 0;
    return totals;
  }, [shippers, rollupShipper]);

  const maxTierCount = Math.max(1, ...overdueTiers.map((row) => num(row?.SoDon)));

  return (
    <div className="space-y-4">
      <Section
        title="Hiệu suất Shipper & COD đang giữ"
        subtitle="Số lượt lấy/giao, tỷ lệ thành công và tiền COD tồn theo nhân viên giao hàng"
      >
        {shippers.length === 0 ? (
          <EmptyNote loading={loading} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border-soft text-xs">
              <thead className="bg-surface-subtle">
                <tr>
                  <th className={TH}>Shipper</th>
                  <th className={TH_R}>Lượt lấy đồ</th>
                  <th className={TH_R}>Lượt giao trả</th>
                  <th className={TH_R}>Thành công</th>
                  <th className={TH_R}>Thất bại</th>
                  <th className={TH_R}>Tỷ lệ thành công</th>
                  <th className={TH_R}>COD đang giữ</th>
                  <th className={TH_R}>Số lượt COD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {shippers.map((row, index) => {
                  const rate = num(row?.TyLeThanhCongPct);
                  return (
                    <tr key={`${row?.MaNhanVien ?? index}-${index}`} className="hover:bg-canvas/60">
                      <td className={TD}>
                        <p className="font-bold text-ink">{clean(row?.TenShipper) || '—'}</p>
                        <p className="font-data text-[11px] text-muted-foreground">{clean(row?.MaNhanVien)}</p>
                      </td>
                      <td className={TD_R}>{fmtNum(row?.SoLuotLayDo)}</td>
                      <td className={TD_R}>{fmtNum(row?.SoLuotGiaoTra)}</td>
                      <td className={TD_R}>{fmtNum(row?.SoLuotThanhCong)}</td>
                      <td className={TD_R}>{fmtNum(row?.SoLuotThatBai)}</td>
                      <td className={TD_R}>
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            rate >= 95
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-ink'
                              : rate >= 85
                              ? 'border-amber-200 bg-amber-50 text-amber-ink'
                              : 'border-rose-200 bg-rose-50 text-danger-ink'
                          }`}
                        >
                          {fmtPct(rate)}
                        </span>
                      </td>
                      <td className={`${TD_R} font-bold ${num(row?.CODDangGiu) > 0 ? 'text-amber-ink' : 'text-ink'}`}>
                        {formatCurrency(num(row?.CODDangGiu))}
                      </td>
                      <td className={TD_R}>{fmtNum(row?.SoLuotCODDangGiu)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-surface-subtle">
                <tr className="font-extrabold text-ink">
                  <td className={TD}>Toàn đội Shipper</td>
                  <td className={TD_R}>{fmtNum(shipperTotals.lay)}</td>
                  <td className={TD_R}>{fmtNum(shipperTotals.giao)}</td>
                  <td className={TD_R}>{fmtNum(shipperTotals.thanhCong)}</td>
                  <td className={TD_R}>{fmtNum(shipperTotals.thatBai)}</td>
                  <td className={TD_R}>{fmtPct(shipperTotals.rate)}</td>
                  <td className={`${TD_R} text-amber-ink`}>{formatCurrency(shipperTotals.cod)}</td>
                  <td className={TD_R}>{fmtNum(shipperTotals.luotCod)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Section>

      <Section
        title="Hạn mức & Tuổi nợ B2B (Aging)"
        subtitle="Tỷ lệ sử dụng hạn mức công nợ và phân bổ nợ theo số ngày quá hạn"
      >
        {b2bAging.length === 0 ? (
          <EmptyNote loading={loading} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border-soft text-xs">
              <thead className="bg-surface-subtle">
                <tr>
                  <th className={TH}>Đối tác / Hợp đồng</th>
                  <th className={TH}>Hạn mức công nợ</th>
                  <th className={TH_R}>Chưa lên BK</th>
                  <th className={TH_R}>Trong hạn</th>
                  <th className={TH_R}>1–15d</th>
                  <th className={TH_R}>16–30d</th>
                  <th className={TH_R}>&gt;30d</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {b2bAging.map((row, index) => {
                  const usage = Math.min(100, Math.max(0, num(row?.TyLeDungHanMucPct)));
                  const danger = usage >= 80;
                  return (
                    <tr key={`${row?.MaHopDong ?? row?.SoHopDong ?? index}-${index}`} className="hover:bg-canvas/60">
                      <td className={TD}>
                        <p className="font-bold text-ink">{clean(row?.TenDonVi) || '—'}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {clean(row?.SoHopDong) || clean(row?.MaHopDong)}
                          {row?.LoaiDoiTac ? ` · ${clean(row.LoaiDoiTac)}` : ''}
                        </p>
                      </td>
                      <td className={TD}>
                        <div className="min-w-[150px] space-y-1">
                          <div className="flex items-baseline justify-between gap-2 tabular-nums">
                            <span className={`font-bold ${danger ? 'text-danger-ink' : 'text-ink'}`}>
                              {formatCurrency(num(row?.TongCongNoHienTai))}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              / {formatCurrency(num(row?.HanMucCongNo))}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-surface-subtle">
                            <div
                              className={`h-full rounded-full ${danger ? 'bg-rose-500' : 'bg-primary'}`}
                              style={{ width: `${usage}%` }}
                            />
                          </div>
                          <p className={`text-[11px] font-bold tabular-nums ${danger ? 'text-danger-ink' : 'text-muted-foreground'}`}>
                            Đã dùng {fmtPct(usage)}
                          </p>
                        </div>
                      </td>
                      <td className={TD_R}>{formatCurrency(num(row?.NoChuaLenBangKe))}</td>
                      <td className={TD_R}>{formatCurrency(num(row?.TrongHan))}</td>
                      <td className={`${TD_R} ${num(row?.QuaHan1_15) > 0 ? 'font-bold text-amber-ink' : ''}`}>
                        {formatCurrency(num(row?.QuaHan1_15))}
                      </td>
                      <td className={`${TD_R} ${num(row?.QuaHan16_30) > 0 ? 'font-bold text-orange-700' : ''}`}>
                        {formatCurrency(num(row?.QuaHan16_30))}
                      </td>
                      <td className={`${TD_R} ${num(row?.QuaHanTren30) > 0 ? 'font-bold text-danger-ink' : ''}`}>
                        {formatCurrency(num(row?.QuaHanTren30))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section
        title="Dự báo tiêu thụ vật tư & Chi phí vật tư/kg"
        subtitle="Tốc độ đốt tồn 30 ngày, số ngày còn lại dự kiến và giá nhập tham chiếu"
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-ink tabular-nums">
              Chi phí vật tư / kg: {formatCurrency(num(materialCost.ChiPhiVatTuTrenKg))}
            </span>
            <span className="rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-1 text-[11px] font-semibold text-muted-foreground tabular-nums">
              Tổng chi phí {formatCurrency(num(materialCost.TongChiPhiVatTu))} · {fmtNum(materialCost.TongKgDaCan)} kg
            </span>
          </div>
        }
      >
        {stockForecast.length === 0 ? (
          <EmptyNote loading={loading} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border-soft text-xs">
              <thead className="bg-surface-subtle">
                <tr>
                  <th className={TH}>Vật tư</th>
                  <th className={TH_R}>Tồn kho</th>
                  <th className={TH_R}>Mức tối thiểu</th>
                  <th className={TH_R}>Xuất 30 ngày</th>
                  <th className={TH_R}>Burn rate / ngày</th>
                  <th className={TH_R}>Ngày còn lại</th>
                  <th className={TH_R}>Giá nhập gần nhất</th>
                  <th className={TH_R}>Giá nhập bình quân</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {stockForecast.map((row, index) => {
                  const hasDays = row?.SoNgayConLaiDuKien != null && clean(row.SoNgayConLaiDuKien) !== '';
                  const days = num(row?.SoNgayConLaiDuKien);
                  const daysTone = !hasDays
                    ? 'text-muted-foreground'
                    : days < 7
                    ? 'text-danger-ink'
                    : days < 14
                    ? 'text-amber-ink'
                    : 'text-emerald-ink';
                  return (
                    <tr key={`${row?.MaVatTu ?? index}-${index}`} className="hover:bg-canvas/60">
                      <td className={TD}>
                        <p className="font-bold text-ink">{clean(row?.TenVatTu) || '—'}</p>
                        <p className="font-data text-[11px] text-muted-foreground">
                          {clean(row?.MaVatTu)}
                          {row?.DonViTinh ? ` · ${clean(row.DonViTinh)}` : ''}
                        </p>
                      </td>
                      <td className={TD_R}>{fmtNum(row?.SoLuongTon)}</td>
                      <td className={TD_R}>{fmtNum(row?.MucTonToiThieu)}</td>
                      <td className={TD_R}>{fmtNum(row?.TongXuat30Ngay)}</td>
                      <td className={TD_R}>{num(row?.BurnRate30Ngay).toFixed(2)}</td>
                      <td className={`${TD_R} font-extrabold ${daysTone}`}>
                        {hasDays ? `${days.toFixed(1)} ngày` : '—'}
                      </td>
                      <td className={TD_R}>{formatCurrency(num(row?.DonGiaNhapGanNhat))}</td>
                      <td className={TD_R}>{formatCurrency(num(row?.DonGiaNhapBinhQuan))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="grid gap-4 xl:grid-cols-12">
        <Section
          title="Phễu đồ tồn quá hạn theo mốc"
          subtitle="Số đơn và tổng giá trị đơn theo từng mốc quá hạn"
          className="xl:col-span-6"
        >
          {overdueTiers.length === 0 ? (
            <EmptyNote loading={loading} />
          ) : (
            <div className="space-y-2.5">
              {overdueTiers.map((row, index) => {
                const count = num(row?.SoDon);
                const width = count > 0 ? Math.max(3, (count / maxTierCount) * 100) : 0;
                return (
                  <div key={`${row?.MocQuaHan ?? index}-${index}`} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-ink">{clean(row?.MocQuaHan) || '—'}</span>
                      <span className="tabular-nums text-muted-foreground">
                        <strong className="text-ink">{fmtNum(count)}</strong> đơn ·{' '}
                        {formatCurrency(num(row?.TongGiaTriDon))}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-subtle">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500"
                        style={{ width: `${Math.min(100, width)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Section>

        <Section
          title="Thu hồi từ xử lý đồ tồn (Kệ 2hand)"
          subtitle="Phân bổ số lô và tổng tiền thu hồi theo hình thức xử lý"
          className="xl:col-span-6"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {clearanceCards.map((card) => {
              const tone = card.label.includes('Bán')
                ? 'border-sky-200 bg-sky-50 text-primary'
                : card.label.includes('Từ thiện')
                ? 'border-emerald-200 bg-emerald-50 text-emerald-ink'
                : 'border-rose-200 bg-rose-50 text-danger-ink';
              return (
                <div key={card.label} className={`rounded-xl border p-3 ${tone}`}>
                  <p className="text-[11px] font-bold uppercase tracking-wide opacity-80">{card.label}</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums">{fmtNum(card.soLuong)}</p>
                  <p className="text-[11px] font-semibold opacity-80 tabular-nums">
                    Thu hồi {formatCurrency(card.tongThuHoi)}
                  </p>
                </div>
              );
            })}
          </div>
        </Section>
      </div>
    </div>
  );
}

export default function OwnerAnalyticsPage() {
  const [activeTab, setActiveTab] = useState('operations');
  const [datasets, setDatasets] = useState({});
  const [loadingTab, setLoadingTab] = useState('');
  const [errors, setErrors] = useState({});
  const requestSeqRef = useRef({});

  const loadTab = useCallback(async (tabId, force = false) => {
    const tab = TABS.find((item) => item.id === tabId);
    if (!tab) return;
    const seq = (requestSeqRef.current[tabId] ?? 0) + 1;
    requestSeqRef.current[tabId] = seq;
    setLoadingTab(tabId);
    setErrors((prev) => ({ ...prev, [tabId]: '' }));
    try {
      const res = await api.get(tab.endpoint, { forceRefresh: force });
      if (requestSeqRef.current[tabId] !== seq) return;
      setDatasets((prev) => ({
        ...prev,
        [tabId]: res && typeof res === 'object' && !Array.isArray(res) ? res : {},
      }));
    } catch (err) {
      if (requestSeqRef.current[tabId] !== seq) return;
      setErrors((prev) => ({ ...prev, [tabId]: getErrorMessage(err) }));
    } finally {
      if (requestSeqRef.current[tabId] === seq) {
        setLoadingTab((current) => (current === tabId ? '' : current));
      }
    }
  }, []);

  useEffect(() => {
    loadTab(activeTab, false);
    return () => {
      requestSeqRef.current[activeTab] = (requestSeqRef.current[activeTab] ?? 0) + 1;
    };
  }, [activeTab, loadTab]);

  const data = datasets[activeTab] ?? {};
  const loading = loadingTab === activeTab && !datasets[activeTab];
  const refreshing = loadingTab === activeTab;
  const error = errors[activeTab] || '';
  const activeMeta = TABS.find((item) => item.id === activeTab) || TABS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 aria-hidden="true" className="h-5 w-5 text-primary" />
          <div>
            <h1 className="text-xl font-extrabold text-ink">Phân tích chuyên sâu · 29 bảng BCNF</h1>
            <p className="text-xs text-muted-foreground">
              Vận hành, khách hàng, tài chính – giao nhận – kho trên một màn hình duy nhất
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => loadTab(activeTab, true)}
          disabled={refreshing}
          className="evo-btn-secondary px-3 py-2 text-xs"
        >
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Đang tải…' : 'Làm mới'}
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Nhóm phân tích chuyên sâu"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-border-soft bg-white p-1.5"
      >
        {TABS.map((tab) => {
          const selected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 cursor-pointer rounded-xl px-3 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
                selected
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-muted-foreground hover:bg-surface-subtle hover:text-primary'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <StatusBanner
        type="error"
        message={error}
        onClose={() => setErrors((prev) => ({ ...prev, [activeTab]: '' }))}
      />

      <div role="tabpanel" aria-label={activeMeta.label}>
        {!datasets[activeTab] && loading && (
          <div className="evo-card grid min-h-[220px] place-items-center p-6 text-sm text-muted-foreground">
            Đang tải dữ liệu {activeMeta.label.toLowerCase()}…
          </div>
        )}
        {datasets[activeTab] && activeTab === 'operations' && (
          <OperationsTab data={data} loading={loading} />
        )}
        {datasets[activeTab] && activeTab === 'customers' && (
          <CustomersTab data={data} loading={loading} />
        )}
        {datasets[activeTab] && activeTab === 'logistics' && (
          <LogisticsTab data={data} loading={loading} />
        )}
        {!datasets[activeTab] && !loading && (
          <div className="evo-card p-6 text-center text-sm text-muted-foreground">
            Không tải được dữ liệu phân tích. Nhấn “Làm mới” để thử lại.
          </div>
        )}
      </div>
    </div>
  );
}
