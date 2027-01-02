const PATTERNS = [
  ['phone', /(?<!\d)(?:\+?84|0)(?:[\s.-]?\d){8,10}(?!\d)/gu, 'Có số điện thoại trong nội dung công khai.'],
  ['email', /[\w.!#$%&'*+/=?^_{}|~-]+@(?:[\p{L}\d-]+\.)+[\p{L}]{2,}/giu, 'Có email trong nội dung công khai.'],
  ['tracking_token', /\b(?:[a-f0-9]{32}|[a-f0-9]{16})\b/gi, 'Có mã tra cứu đơn trong nội dung công khai.'],
];

const OWNER_FIELDS = [
  ['HoTen', 'owner_name', 'Có họ tên của khách trong nội dung công khai.'],
  ['SoDienThoai', 'phone', 'Có số điện thoại của khách trong nội dung công khai.'],
  ['DiaChi', 'owner_address', 'Có địa chỉ của khách trong nội dung công khai.'],
  ['MaTraCuu', 'tracking_token', 'Có mã tra cứu đơn trong nội dung công khai.'],
];

function normalize(text) {
  return typeof text === 'string'
    ? text.normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/gu, '').replace(/\s+/gu, ' ').trim()
    : '';
}

export function scanPublicSecondhandPii({ tieuDeCongKhai, moTaCongKhai, tinhTrangDo, ownerContext }) {
  const ownerPatterns = OWNER_FIELDS.flatMap(([key, type, message]) => {
    const value = normalize(ownerContext?.[key]);
    if (!value) return [];
    const literal = value.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
    return [[type, new RegExp('(?<![\\p{L}\\p{N}])' + literal + '(?![\\p{L}\\p{N}])', 'giu'), message]];
  });
  const violations = [];
  const publicPreview = {};
  for (const [field, value] of Object.entries({ tieuDeCongKhai, moTaCongKhai, tinhTrangDo })) {
    const normalized = normalize(value);
    const seen = new Set();
    for (const [type, pattern, message] of [...ownerPatterns, ...PATTERNS]) {
      for (const [match] of normalized.matchAll(pattern)) {
        const key = type + ':' + match.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        violations.push({ field, type, match, message });
      }
    }
    const previewField = field[0].toUpperCase() + field.slice(1);
    publicPreview[previewField] = seen.size || typeof value !== 'string' ? null : value.trim() || null;
  }
  return { safe: violations.length === 0, violations, publicPreview };
}
