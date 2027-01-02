import { randomUUID } from 'node:crypto';

// Quy ước múi giờ cửa hàng EVO Laundry: Thành phố Huế (Asia/Ho_Chi_Minh, UTC+7)
export const STORE_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const STORE_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

const pad2 = (n) => String(n).padStart(2, '0');

function getHueWallClockParts(epochMs) {
  const shifted = new Date(epochMs + STORE_UTC_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

function buildSqlWallClockDate(year, month, day, hour = 0, minute = 0, second = 0) {
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

export function generateCode(prefix) {
  return `${prefix}${randomUUID().replaceAll('-', '').slice(0, 20 - prefix.length)}`;
}

export function nowHueSqlDate(offsetMs = 0) {
  const p = getHueWallClockParts(Date.now() + offsetMs);
  return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second));
}

/**
 * Chuyển giá trị ngày/giờ đầu vào sang JS Date mang thành phần UTC trùng với giờ địa phương TP. Huế (UTC+7),
 * giúp msnodesqlv8 / tedious lưu đúng DATETIME2(0) khớp với SYSDATETIME() trên SQL Server.
 */
export function parseStrictSqlDate(value) {
  if (value === null || value === undefined || value === '') {
    return { provided: false, valid: true, value: null };
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return { provided: true, valid: false, value: null };
    }
    const p = getHueWallClockParts(value.getTime());
    return {
      provided: true,
      valid: true,
      value: new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)),
    };
  }

  if (typeof value !== 'string') {
    return { provided: true, valid: false, value: null };
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return { provided: false, valid: true, value: null };
  }

  // Trường hợp 1: Chuỗi giờ địa phương cửa hàng (VD từ <input type="datetime-local">: 2026-12-06T18:30 hoặc 2026-12-06 18:30:00)
  const localMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/
  );
  if (localMatch) {
    const [, yStr, mStr, dStr, hStr = '00', minStr = '00', sStr = '00'] = localMatch;
    const d = buildSqlWallClockDate(
      Number(yStr),
      Number(mStr),
      Number(dStr),
      Number(hStr),
      Number(minStr),
      Number(sStr)
    );
    return { provided: true, valid: Boolean(d), value: d };
  }

  // Trường hợp 2: Chuỗi ISO có múi giờ tường minh (Z hoặc +07:00 / -05:00)
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      return { provided: true, valid: false, value: null };
    }
    const p = getHueWallClockParts(parsed.getTime());
    return {
      provided: true,
      valid: true,
      value: new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)),
    };
  }

  return { provided: true, valid: false, value: null };
}

export function toSqlDate(value) {
  return parseStrictSqlDate(value).value;
}

export function parseReportDate(value) {
  if (value === undefined || value === '') return parseStrictSqlDate(value);
  if (typeof value !== 'string' || value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { valid: false, value: null };
  }
  return parseStrictSqlDate(value);
}

/**
 * Định dạng Date tường-giờ Huế (UTC-encoded) thành chuỗi 'YYYY-MM-DDTHH:mm:ss' cho OPENJSON DATETIME2(0).
 */
export function formatSqlWallClockIso(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`;
}

/**
 * JSON replacer thống nhất định dạng Date trả ra từ SQL Server (msnodesqlv8/tedious) sang ISO-8601 +07:00 (giờ Huế),
 * tránh trình duyệt ở múi giờ khác cộng lệch +7 tiếng so với SYSDATETIME() của SQL Server.
 */
export function storeDateJsonReplacer(key, value) {
  const raw = this?.[key];
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getUTCFullYear()}-${pad2(raw.getUTCMonth() + 1)}-${pad2(raw.getUTCDate())}T${pad2(raw.getUTCHours())}:${pad2(raw.getUTCMinutes())}:${pad2(raw.getUTCSeconds())}+07:00`;
  }
  return value;
}

export function parseBoolean(value, defaultValue = false) {
  if (value === undefined || value === null || value === '') {
    return { valid: true, value: defaultValue };
  }
  if (typeof value === 'boolean') return { valid: true, value };
  if (typeof value === 'number') {
    if (value === 1) return { valid: true, value: true };
    if (value === 0) return { valid: true, value: false };
    return { valid: false, value: defaultValue };
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return { valid: true, value: true };
    if (normalized === 'false' || normalized === '0') return { valid: true, value: false };
    return { valid: false, value: defaultValue };
  }
  return { valid: false, value: defaultValue };
}

export function parseStrictNumber(value) {
  if (value === undefined || value === null || value === '') {
    return { provided: false, valid: false, value: NaN };
  }
  if (typeof value === 'boolean') {
    return { provided: true, valid: false, value: NaN };
  }
  const num = Number(value);
  return { provided: true, valid: Number.isFinite(num), value: num };
}

export function toNullableString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length === 0 ? null : trimmed;
}
