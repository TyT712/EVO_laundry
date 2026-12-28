// Quy ước múi giờ duy nhất của cửa hàng EVO Laundry (TP. Huế, UTC+7 - R11)
export const STORE_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function formatCleanNote(value) {
  return String(value ?? '').replace(/\[(?:DV|KM|KM_DATLICH):[^\]\r\n]*\]/gi, ' ').replace(/\s{2,}/g, ' ').trim();
}

const pad2 = (n) => String(n).padStart(2, '0');

function getHueParts(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: STORE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(hour),
    minute: Number(map.minute),
    second: Number(map.second),
    yearStr: map.year,
    monthStr: map.month,
    dayStr: map.day,
    hourStr: hour,
    minuteStr: map.minute,
    secondStr: map.second,
  };
}

export function getHueDateString(offsetDays = 0) {
  const { yearStr, monthStr, dayStr } = getHueParts(new Date(Date.now() + offsetDays * 86400000));
  return `${yearStr}-${monthStr}-${dayStr}`;
}

export function getHueMonthString() {
  const { yearStr, monthStr } = getHueParts(new Date());
  return `${yearStr}-${monthStr}`;
}

/**
 * Tách phần ngày lịch (YYYY, MM, DD) ổn định cho các cột SQL DATE (NgayBaoCao, NgayLamViec)
 * không phụ thuộc múi giờ máy khách.
 */
export function parseDateYmd(val) {
  if (!val) return null;
  if (typeof val === 'string') {
    const match = val.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return {
        year: Number(match[1]),
        month: Number(match[2]),
        day: Number(match[3]),
      };
    }
  }
  const p = getHueParts(val);
  if (!p) return null;
  return { year: p.year, month: p.month, day: p.day };
}

function randomBase36Suffix(length = 4) {
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generateClientOrderCode(prefix = 'DG') {
  const p = getHueParts(new Date());
  const yy = String(p?.year ?? new Date().getFullYear()).slice(-2);
  // 4 ký tự Base36 mật mã (1.679.616 tổ hợp/giây), tổng độ dài 18 <= VARCHAR(20)
  const rand = randomBase36Suffix(4);
  if (!p) return `${prefix}${Date.now().toString().slice(-12)}${rand}`;
  return `${prefix}${yy}${p.monthStr}${p.dayStr}${p.hourStr}${p.minuteStr}${p.secondStr}${rand}`;
}

export function formatCurrency(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0đ';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(num))}đ`;
}

export function formatDateTime(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: STORE_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatDate(val) {
  if (!val) return '—';
  const ymd = parseDateYmd(val);
  if (ymd && typeof val === 'string' && /^\d{4}-\d{2}-\d{2}(?:$|T00:00:00)/.test(val.trim())) {
    return `${pad2(ymd.day)}/${pad2(ymd.month)}/${ymd.year}`;
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: STORE_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatTime(val) {
  if (!val) return '';
  if (typeof val === 'string') {
    const match = val.match(/(\d{2}:\d{2})/);
    if (match && val.includes('T')) {
      const idx = val.indexOf('T');
      return val.slice(idx + 1, idx + 6);
    }
    if (/^\d{2}:\d{2}/.test(val)) {
      return val.slice(0, 5);
    }
  }
  const p = getHueParts(val);
  if (!p) return String(val);
  return `${p.hourStr}:${p.minuteStr}`;
}

export function getRealtimeShift(date = new Date()) {
  const p = getHueParts(date);
  const h = p ? p.hour : new Date().getHours();
  const timeText = p ? `${p.hourStr}:${p.minuteStr}` : '00:00';
  const dateStr = p ? `${p.yearStr}-${p.monthStr}-${p.dayStr}` : '';

  if (h >= 7 && h < 12) {
    return {
      maCa: 'CA_SANG',
      tenCa: 'Ca sáng',
      khungGio: '07:00–12:00',
      isOperatingHours: true,
      timeText,
      dateStr,
    };
  }
  if (h >= 12 && h < 17) {
    return {
      maCa: 'CA_CHIEU',
      tenCa: 'Ca chiều',
      khungGio: '12:00–17:00',
      isOperatingHours: true,
      timeText,
      dateStr,
    };
  }
  if (h >= 17 && h < 22) {
    return {
      maCa: 'CA_TOI',
      tenCa: 'Ca tối',
      khungGio: '17:00–22:00',
      isOperatingHours: true,
      timeText,
      dateStr,
    };
  }
  return {
    maCa: 'CA_SANG',
    tenCa: 'Ngoài giờ',
    khungGio: '22:00–07:00',
    isOperatingHours: false,
    timeText,
    dateStr,
  };
}

export function toLocalDateTimeInputValue(date) {
  const p = getHueParts(date);
  if (!p) return '';
  return `${p.yearStr}-${p.monthStr}-${p.dayStr}T${p.hourStr}:${p.minuteStr}`;
}

export function calcLineAmount(soLuong, donGia, mucGiaToiThieu, donViTinh) {
  const qty = Number(soLuong) || 0;
  const price = Number(donGia) || 0;
  const minCharge = Number(mucGiaToiThieu) || 0;
  if (qty <= 0) return 0;
  if (donViTinh === 'Kg') {
    return Math.max(Math.round(qty * price), minCharge);
  }
  return Math.round(qty * price);
}

export function getOrderStatusBadge(status) {
  switch (status) {
    case 'Tiếp nhận':
      return 'bg-amber-50 text-amber-ink border-amber-300';
    case 'Đang giặt':
      return 'bg-sky-50 text-primary border-sky-300';
    case 'Đang sấy/là':
      return 'bg-cyan-50 text-cyan-ink border-cyan-300';
    case 'Chờ trả hàng':
      return 'bg-emerald-50 text-emerald-ink border-emerald-300';
    case 'Đã trả hàng':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    case 'Đã hủy':
      return 'bg-rose-50 text-danger-ink border-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export function getPaymentStatusBadge(status) {
  if (status === 'Đã thanh toán') {
    return 'bg-emerald-50 text-emerald-ink border-emerald-300';
  }
  if (status === 'Ghi nợ B2B') {
    return 'bg-sky-50 text-sky-800 border-sky-300';
  }
  return 'bg-amber-50 text-amber-ink border-amber-300';
}

export function getDeliveryStatusBadge(status) {
  switch (status) {
    case 'Chờ điều phối':
      return 'bg-amber-50 text-amber-ink border-amber-300';
    case 'Đã nhận lượt':
      return 'bg-sky-50 text-primary border-sky-300';
    case 'Đang thực hiện':
      return 'bg-cyan-50 text-cyan-ink border-cyan-300';
    case 'Giao thành công':
      return 'bg-emerald-50 text-emerald-ink border-emerald-300';
    case 'Giao thất bại':
    case 'Đã hủy':
      return 'bg-rose-50 text-danger-ink border-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export function getShiftStatusBadge(status) {
  switch (status) {
    case 'Đang mở':
      return 'bg-emerald-50 text-emerald-ink border-emerald-300';
    case 'Đã chốt ca':
      return 'bg-sky-50 text-primary border-sky-300';
    case 'Đã đối soát':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    case 'Không giữ két':
      return 'bg-cyan-50 text-cyan-ink border-cyan-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}
