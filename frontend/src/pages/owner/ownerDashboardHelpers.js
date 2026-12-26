import { peekGetCache } from '../../api/client.js';
import { parseDateYmd } from '../../utils/format.js';

export const REVENUE_FIELDS = [
  'DoanhThuB2C', 'DoanhThuLuuKho', 'DoanhThuThanhLy',
];
export const PENDING_IMPORTS_PARAMS = { paged: 1, status: 'Chờ duyệt', limit: 10 };
export const PENDING_INCIDENTS_PARAMS = { status: 'Chờ duyệt', limit: 10 };

const DAY_MS = 86_400_000;

function dateKey(date) {
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dayLabel(key) {
  return key.slice(5).split('-').reverse().join('/');
}

export function groupRevenue(daily, mode) {
  if (!Array.isArray(daily)) return [];
  const days = daily.flatMap((row) => {
    if (!row || typeof row !== 'object') return [];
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
    const sundayKey = dateKey(new Date(monday.getTime() + 6 * DAY_MS));
    const key = mode === 'month' ? day.slice(0, 7) : mode === 'week' ? dateKey(monday) : day;
    if (!groups.has(key)) {
      const startLabel = dayLabel(key);
      const endLabel = dayLabel(sundayKey);
      const shortLabel = mode === 'month'
        ? key.slice(5) + '/' + key.slice(2, 4)
        : mode === 'week'
        ? `${startLabel} – ${endLabel}`
        : startLabel;
      const fullLabel = mode === 'week'
        ? 'Tuần ' + key.split('-').reverse().join('/') + ' – ' +
          sundayKey.split('-').reverse().join('/')
        : mode === 'month' ? 'Tháng ' + key : key.split('-').reverse().join('/');
      groups.set(key, { key, shortLabel, startLabel, endLabel, fullLabel });
    }
    const group = groups.get(key);
    for (const field of REVENUE_FIELDS) {
      group[field] = (group[field] ?? 0) + Number(row[field] ?? 0);
    }
  }
  const list = [...groups.values()];
  return mode === 'week' ? list.slice(-12) : list;
}

export function normalizePnlMonths(rows) {
  if (!Array.isArray(rows)) return null;
  // The current SQL view exposes net profit as LaiRong.
  return rows
    .filter((row) => row && typeof row === 'object' && typeof row.ThangNam === 'string')
    .map((row) => ({ ...row, LoiNhuanRong: row.LoiNhuanRong ?? row.LaiRong }))
    .sort((a, b) => a.ThangNam.localeCompare(b.ThangNam));
}

function unwrapCacheHit(entry) {
  return entry && typeof entry === 'object' && entry.hit === true
    ? { hit: true, data: entry.data }
    : { hit: false, data: undefined };
}

export function readDashboardCacheSnapshot(peek = peekGetCache) {
  const cachedKpi = unwrapCacheHit(peek('/admin/dashboard'));
  const cachedDaily = unwrapCacheHit(peek('/admin/reports/daily'));
  const cachedPnl = unwrapCacheHit(peek('/finance/pnl'));
  const cachedImports = unwrapCacheHit(peek('/inventory/imports', { params: PENDING_IMPORTS_PARAMS }));
  const cachedIncidents = unwrapCacheHit(peek('/incidents', { params: PENDING_INCIDENTS_PARAMS }));

  const kpi = cachedKpi.hit && cachedKpi.data && typeof cachedKpi.data === 'object' && !Array.isArray(cachedKpi.data)
    ? cachedKpi.data
    : null;
  const daily = cachedDaily.hit && Array.isArray(cachedDaily.data)
    ? cachedDaily.data
    : [];
  const months = cachedPnl.hit ? normalizePnlMonths(cachedPnl.data) : null;
  const pendingImports = cachedImports.hit && Array.isArray(cachedImports.data?.items)
    ? cachedImports.data.items
    : null;
  const pendingIncidents = cachedIncidents.hit && Array.isArray(cachedIncidents.data)
    ? cachedIncidents.data
    : null;

  const hasWarmSnapshot = Boolean(
    cachedKpi.hit && kpi !== null &&
    cachedDaily.hit && Array.isArray(cachedDaily.data) &&
    cachedPnl.hit && Array.isArray(months)
  );

  return {
    kpi,
    daily,
    months,
    pendingImports,
    pendingIncidents,
    hasWarmSnapshot,
  };
}
