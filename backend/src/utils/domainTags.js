import { toNullableString } from './helpers.js';

export function maskPhone(phone) {
  const s = String(phone || '').trim();
  if (s.length < 7) return s ? '***' : 'Khách vãng lai';
  return `${s.slice(0, 4)}***${s.slice(-3)}`;
}

export function maskAddress(addr) {
  const s = String(addr || '').trim();
  if (!s) return null;
  const parts = s.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return `***, ${parts.slice(-1)[0]}`;
  }
  return 'TP. Huế';
}

export function maskReviewName(name) {
  const words = name?.trim() ? name.trim().split(/\s+/u) : [];
  if (words.length === 0) return 'Khách hàng EVO';
  const initial = (word) => [...word][0];
  if (words.length === 1) return `${initial(words[0])}***`;
  if (words.length === 2) return `${words[0]} ${initial(words[1])}***`;
  return [words[0], ...words.slice(1, -1).map((word) => `${initial(word)}.`), words.at(-1)].join(' ');
}

export function stripBookingMetaTags(ghiChu) {
  if (ghiChu == null) return null;
  return String(ghiChu).replace(/\[(?:DV|KM|KM_DATLICH):[^\]\r\n]*\]/gi, ' ').replace(/\s{2,}/g, ' ').trim() || null;
}

export function parseBookingMeta(ghiChu) {
  const [, services, promo, note] =
    /^(?:\[DV:([^\]\r\n]+)\][ \t]*)?(?:\[KM:([^\]\r\n]+)\])?([\s\S]*)$/.exec(ghiChu?.trim() ?? '');
  const dichVuKhachChon = [];
  for (const item of services?.split(',') ?? []) {
    const [MaDichVu, quantity, extra] = item.split(':');
    const SoLuong = Number(quantity);
    if (MaDichVu && quantity && extra === undefined && Number.isFinite(SoLuong) && SoLuong >= 0) {
      dichVuKhachChon.push({ MaDichVu, SoLuong });
    }
  }
  return { dichVuKhachChon, maCodeKhuyenMai: promo ?? null, ghiChuSach: note.trim() };
}

export function withBookingMeta(booking) {
  if (!booking) return null;
  const { dichVuKhachChon, maCodeKhuyenMai, ghiChuSach } = parseBookingMeta(booking.GhiChu);
  return { ...booking, DichVuKhachChon: dichVuKhachChon, MaCodeKhuyenMai: maCodeKhuyenMai, GhiChuSach: ghiChuSach };
}

export function formatBookingMeta(services, promo, note) {
  const serviceTag = services.length
    ? `[DV:${services.map(({ MaDichVu, SoLuong }) => `${MaDichVu}:${SoLuong}`).join(',')}]`
    : '';
  const prefix = serviceTag + (promo ? `[KM:${promo}]` : '');
  if (prefix.length > 400) return null;
  // Các tag đầu ghi chú được dành riêng cho dữ liệu do backend tạo.
  const cleanNote = (note ?? '')
    .replace(/\[KM_DATLICH:[^\]\r\n]*\]/g, '')
    .trim()
    .replace(/^(?:\[(?:DV|KM):[^\]\r\n]*\]\s*)+/, '');
  return [prefix, cleanNote].filter(Boolean).join(' ').slice(0, 400);
}

export function normalizePromoCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[^\[\]\r\n]{1,30}$/.test(code) ? code : null;
}

// ============================================================================
// Khung giờ giao nhận cố định của Hợp đồng Doanh nghiệp B2B
// Quy ước (không thêm bảng/cột): lưu tag ở đầu HOPDONGB2B.GhiChu
//   [LICH_B2B:LAY=09:00|GIAO=16:00|SHIPPER=NV03]
// Mỗi thành phần có thể vắng mặt khi chưa cấu hình, VD: [LICH_B2B:LAY=09:00|GIAO=16:00]
// ============================================================================
const SCHEDULE_TAG_PATTERN = /\[LICH_B2B:([^\]]*)\]/i;
const SCHEDULE_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const SCHEDULE_NOTE_MAX_LENGTH = 400;
const SCHEDULE_SHIPPER_MAX_LENGTH = 20;

export function isValidScheduleTime(value) {
  return typeof value === 'string' && SCHEDULE_TIME_PATTERN.test(value);
}

function buildInvalidScheduleTimeError() {
  const err = new Error('Khung giờ cố định phải đúng định dạng HH:MM (00:00–23:59).');
  err.statusCode = 400;
  err.code = 'INVALID_SCHEDULE_TIME';
  return err;
}

function normalizeScheduleTime(value) {
  const raw = toNullableString(value);
  if (raw === null) return null;
  if (!isValidScheduleTime(raw)) throw buildInvalidScheduleTimeError();
  return raw;
}

function normalizeScheduleShipper(value) {
  const raw = toNullableString(value);
  return raw === null ? null : raw.slice(0, SCHEDULE_SHIPPER_MAX_LENGTH);
}

/**
 * Tách GhiChu của hợp đồng B2B thành khung giờ lấy/giao cố định + shipper mặc định + ghi chú sạch.
 * Giá trị giờ không đúng HH:MM bị coi như chưa cấu hình để không làm hỏng dữ liệu cũ.
 */
export function parseB2BSchedule(ghiChu) {
  const raw = ghiChu === null || ghiChu === undefined ? '' : String(ghiChu);
  const schedule = {
    gioLayCoDinh: null,
    gioGiaoCoDinh: null,
    maShipperMacDinh: null,
    ghiChuSach: toNullableString(raw.replace(SCHEDULE_TAG_PATTERN, ' ')),
  };

  const tagMatch = raw.match(SCHEDULE_TAG_PATTERN);
  if (!tagMatch) return schedule;

  for (const segment of tagMatch[1].split('|')) {
    const separatorIndex = segment.indexOf('=');
    if (separatorIndex < 0) continue;
    const key = segment.slice(0, separatorIndex).trim().toUpperCase();
    const value = toNullableString(segment.slice(separatorIndex + 1));
    if (value === null) continue;
    if (key === 'LAY' && isValidScheduleTime(value)) {
      schedule.gioLayCoDinh = value;
    } else if (key === 'GIAO' && isValidScheduleTime(value)) {
      schedule.gioGiaoCoDinh = value;
    } else if (key === 'SHIPPER') {
      schedule.maShipperMacDinh = value.slice(0, SCHEDULE_SHIPPER_MAX_LENGTH);
    }
  }

  return schedule;
}

/**
 * Ghép tag [LICH_B2B:...] với ghi chú tự do, tối đa 400 ký tự (đúng NVARCHAR(400) của HOPDONGB2B.GhiChu).
 * Không cấu hình thành phần nào -> chỉ giữ ghi chú tự do (hoặc null).
 * Ném lỗi INVALID_SCHEDULE_TIME (HTTP 400) nếu giờ truyền vào sai định dạng.
 */
export function formatB2BNoteWithSchedule({
  gioLayCoDinh = null,
  gioGiaoCoDinh = null,
  maShipperMacDinh = null,
  userNote = null,
} = {}) {
  const gioLay = normalizeScheduleTime(gioLayCoDinh);
  const gioGiao = normalizeScheduleTime(gioGiaoCoDinh);
  const shipper = normalizeScheduleShipper(maShipperMacDinh);
  const noteSach = toNullableString(
    userNote === null || userNote === undefined
      ? null
      : String(userNote).replace(SCHEDULE_TAG_PATTERN, ' ')
  );

  const segments = [];
  if (gioLay) segments.push(`LAY=${gioLay}`);
  if (gioGiao) segments.push(`GIAO=${gioGiao}`);
  if (shipper) segments.push(`SHIPPER=${shipper}`);
  if (segments.length === 0) return noteSach;

  const tag = `[LICH_B2B:${segments.join('|')}]`;
  return (noteSach ? `${tag} ${noteSach}` : tag).slice(0, SCHEDULE_NOTE_MAX_LENGTH);
}
