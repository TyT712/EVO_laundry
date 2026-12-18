#!/usr/bin/env node
/**
 * EVO Laundry — Realistic Seed & Daily Incremental Data Generator (TP. Huế)
 * Target Schema: 26 Tables · 216 Columns · 37 FKs · 100% BCNF
 *
 * Modes:
 *   1) Full seed regeneration (rewrites database/07_seed_data.sql):
 *      node generate-seed-data.mjs --mode full --customers 120 --start-date 2026-01-01 --end-date 2026-12-18 [--seed 20261218]
 *
 *   2) Daily incremental SQL generation:
 *      node generate-seed-data.mjs --mode daily --date 2026-12-19 [--orders 9] [--out daily.sql] [--apply]
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const BCRYPT_123456 = '$2b$10$dKnysuNkae.Z/05jnojTjO9NJkEQ9AbrCVlZ8jIop1vNLVenoDSa.';

function parseArgs(argv) {
  const opts = {
    mode: 'full',
    customers: 120,
    startDate: '2026-01-01',
    endDate: '2026-12-18',
    date: '2026-12-18',
    seed: 20261218,
    orders: null,
    out: null,
    apply: false,
    serverInstance: '.\\SQLEXPRESS',
  };

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') opts.apply = true;
    else if (arg === '--mode' && argv[i + 1]) opts.mode = argv[++i];
    else if (arg === '--customers' && argv[i + 1]) opts.customers = Math.max(30, parseInt(argv[++i], 10));
    else if (arg === '--start-date' && argv[i + 1]) opts.startDate = argv[++i];
    else if (arg === '--end-date' && argv[i + 1]) opts.endDate = argv[++i];
    else if (arg === '--date' && argv[i + 1]) opts.date = argv[++i];
    else if (arg === '--orders' && argv[i + 1]) opts.orders = Math.max(1, parseInt(argv[++i], 10));
    else if (arg === '--seed' && argv[i + 1]) opts.seed = parseInt(argv[++i], 10);
    else if (arg === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (arg === '--server' && argv[i + 1]) opts.serverInstance = argv[++i];
  }
  return opts;
}

function createRng(seedInput) {
  let state = (seedInput >>> 0) || 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(min, max) {
      return Math.floor(next() * (max - min + 1)) + min;
    },
    float(min, max, decimals = 1) {
      const f = 10 ** decimals;
      return Math.round((min + next() * (max - min)) * f) / f;
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    weightedPick(items, weightFn) {
      const weights = items.map(weightFn);
      const total = weights.reduce((a, b) => a + b, 0);
      let r = next() * total;
      for (let i = 0; i < items.length; i += 1) {
        r -= weights[i];
        if (r <= 0) return items[i];
      }
      return items[items.length - 1];
    },
    shuffle(arr) {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

// ----------------------------------------------------------------------------
// TP. Huế Data Pools
// ----------------------------------------------------------------------------
const LAST_NAMES = [
  'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ',
  'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý', 'Trương', 'Đoàn', 'Đinh', 'Tôn',
];
const MIDDLE_NAMES = [
  'Văn', 'Thị', 'Hữu', 'Minh', 'Quốc', 'Thanh', 'Ngọc', 'Đức', 'Gia', 'Bảo',
  'Phương', 'Thu', 'Hoài', 'Khánh', 'Nhật', 'Xuân', 'Đình', 'Phúc', 'Thảo', 'Anh',
];
const FIRST_NAMES = [
  'An', 'Anh', 'Bình', 'Châu', 'Chi', 'Cường', 'Đạt', 'Đăng', 'Diệp', 'Dũng',
  'Duy', 'Giang', 'Hà', 'Hải', 'Hân', 'Hiếu', 'Hoàng', 'Hùng', 'Huyền', 'Huy',
  'Khang', 'Khánh', 'Khoa', 'Kiệt', 'Lam', 'Lan', 'Linh', 'Long', 'Mai', 'Mạnh',
  'My', 'Nam', 'Ngân', 'Nghĩa', 'Ngọc', 'Nhân', 'Nhi', 'Nhung', 'Oanh', 'Phát',
  'Phong', 'Phúc', 'Phương', 'Quân', 'Quang', 'Quyên', 'Quỳnh', 'Sơn', 'Tâm', 'Tân',
  'Thắng', 'Thảo', 'Thiện', 'Thịnh', 'Thư', 'Thủy', 'Tiến', 'Toàn', 'Trang', 'Trí',
  'Trinh', 'Trung', 'Tú', 'Tuấn', 'Tùng', 'Uyên', 'Vân', 'Việt', 'Vinh', 'Vy', 'Yến',
];

const HUE_STREETS = [
  { street: 'Lê Lợi', ward: 'Vĩnh Ninh' },
  { street: 'Hùng Vương', ward: 'Phú Hội' },
  { street: 'Nguyễn Huệ', ward: 'Vĩnh Ninh' },
  { street: 'Bà Triệu', ward: 'Xuân Phú' },
  { street: 'Bến Nghé', ward: 'Phú Hội' },
  { street: 'Đống Đa', ward: 'Phú Nhuận' },
  { street: 'Hai Bà Trưng', ward: 'Vĩnh Ninh' },
  { street: 'Chu Văn An', ward: 'Phú Hội' },
  { street: 'Phạm Ngũ Lão', ward: 'Phú Hội' },
  { street: 'Võ Thị Sáu', ward: 'Phú Hội' },
  { street: 'Phan Chu Trinh', ward: 'Phước Vĩnh' },
  { street: 'Điện Biên Phủ', ward: 'Trường An' },
  { street: 'Phan Bội Châu', ward: 'Trường An' },
  { street: 'Trường Chinh', ward: 'An Đông' },
  { street: 'An Dương Vương', ward: 'An Cựu' },
  { street: 'Nguyễn Công Trứ', ward: 'Phú Hội' },
  { street: 'Nguyễn Khuyến', ward: 'Phú Nhuận' },
  { street: 'Duy Tân', ward: 'An Cựu' },
  { street: 'Ngự Bình', ward: 'An Cựu' },
  { street: 'Nguyễn Sinh Cung', ward: 'Vỹ Dạ' },
  { street: 'Hàn Mặc Tử', ward: 'Vỹ Dạ' },
  { street: 'Phạm Văn Đồng', ward: 'Vỹ Dạ' },
  { street: 'Trần Hưng Đạo', ward: 'Phú Hòa' },
  { street: 'Mai Thúc Loan', ward: 'Thuận Thành' },
  { street: 'Đinh Tiên Hoàng', ward: 'Thuận Thành' },
  { street: 'Nguyễn Trãi', ward: 'Tây Lộc' },
  { street: 'Lê Huân', ward: 'Thuận Hòa' },
  { street: 'Kim Long', ward: 'Kim Long' },
];

const HUE_LANDMARKS = [
  'KTX Trường Bia, Trường An, TP. Huế',
  'KTX Đống Đa, Phú Nhuận, TP. Huế',
  'KTX Tây Lộc, Tây Lộc, TP. Huế',
  'KTX ĐH Y Dược Huế, Vĩnh Ninh, TP. Huế',
  'Chung cư Aranya, Xuân Phú, TP. Huế',
  'Chung cư The Manor Crown, Xuân Phú, TP. Huế',
  'Chung cư Vicoland, Xuân Phú, TP. Huế',
  'Khu đô thị An Cựu City, An Đông, TP. Huế',
  'KQH Bàu Vá, Thủy Xuân, TP. Huế',
  'KQH Kiểm Huệ, Xuân Phú, TP. Huế',
];

const MOBILE_PREFIXES = [
  '0905', '0935', '0906', '0934', '0702', '0766', '0777', '0796',
  '0914', '0945', '0913', '0834', '0846', '0855', '0886',
  '0983', '0974', '0968', '0988', '0356', '0368', '0389', '0395', '0868',
];

const SERVICES = [
  { code: 'DV_AQ_GIAT', group: 'Áo quần', unit: 'Kg', name: 'Giặt áo quần', price: 7000, minFee: 25000, weight: 16 },
  { code: 'DV_AQ_SAY', group: 'Áo quần', unit: 'Kg', name: 'Sấy áo quần', price: 12000, minFee: 30000, weight: 12 },
  { code: 'DV_AQ_GS', group: 'Áo quần', unit: 'Kg', name: 'Giặt và Sấy áo quần', price: 17000, minFee: 50000, weight: 28 },
  { code: 'DV_AQ_NHANH', group: 'Áo quần', unit: 'Kg', name: 'Giặt Sấy NHANH < 4H (Áo quần)', price: 25000, minFee: 60000, weight: 14 },
  { code: 'DV_CG_GIAT', group: 'Chăn ga', unit: 'Kg', name: 'Giặt chăn ga', price: 10000, minFee: 30000, weight: 7 },
  { code: 'DV_CG_SAY', group: 'Chăn ga', unit: 'Kg', name: 'Sấy chăn ga', price: 15000, minFee: 35000, weight: 7 },
  { code: 'DV_CG_GS_MONG', group: 'Chăn ga', unit: 'Kg', name: 'Giặt và Sấy chăn ga mỏng', price: 20000, minFee: 50000, weight: 13 },
  { code: 'DV_CG_GS_DAY', group: 'Chăn ga', unit: 'Kg', name: 'Giặt và Sấy chăn ga dày/ruột bông', price: 25000, minFee: 50000, weight: 14 },
  { code: 'DV_CG_NHANH', group: 'Chăn ga', unit: 'Kg', name: 'Giặt Sấy NHANH < 4H (Chăn ga)', price: 30000, minFee: 60000, weight: 8 },
  { code: 'DV_LH_SOMI', group: 'Là hơi', unit: 'Chiếc', name: 'Là hơi Áo sơ mi', price: 15000, minFee: 0, weight: 14 },
  { code: 'DV_LH_PHONG', group: 'Là hơi', unit: 'Chiếc', name: 'Là hơi Áo phông', price: 15000, minFee: 0, weight: 8 },
  { code: 'DV_LH_VEST', group: 'Là hơi', unit: 'Chiếc', name: 'Là hơi Áo vest / Áo khoác', price: 30000, minFee: 0, weight: 10 },
  { code: 'DV_LH_QUAN', group: 'Là hơi', unit: 'Chiếc', name: 'Là hơi Quần vest / kaki / jeans', price: 25000, minFee: 0, weight: 10 },
  { code: 'DV_LH_SHORT', group: 'Là hơi', unit: 'Chiếc', name: 'Là hơi Quần short', price: 20000, minFee: 0, weight: 5 },
];

const CUSTOMER_NOTES = [
  null, null, null,
  'Khách quen gửi đồ hàng tuần',
  'Dặn giặt riêng áo sơ mi trắng',
  'Dùng ít nước xả vải, da nhạy cảm',
  'Sinh viên trọ gần tiệm',
  'Hay đặt lấy & giao tận nơi giờ chiều',
  'Nhân viên văn phòng hay là hơi đồ âu',
  'Khách ưu tiên chuyển khoản QR',
  'Gấp gọn bỏ túi riêng từng bộ',
];

const ORDER_NOTES = [
  null, null, null, null,
  'Phân loại riêng áo màu sẫm',
  'Không sấy nhiệt cao với áo len mỏng',
  'Khách hẹn lấy sau giờ tan làm',
  'Chăn mền dày giặt túi lưới riêng',
  'Gấp gọn cho vào 2 túi nilon',
  'Kiểm tra kỹ cổ áo sơ mi trước khi là hơi',
];

const REVIEW_TAGS = [
  'Thơm sạch, Gấp gọn đẹp',
  'Giao đúng hẹn, Nhân viên thân thiện',
  'Thơm sạch, Giá hợp lý',
  'Giặt nhanh, Sấy khô ráo mùa mưa Huế',
  'Là hơi phẳng đẹp, Đóng gói kỹ',
];

const REVIEW_COMMENTS = [
  'Đồ giặt sạch thơm lâu, gấp gọn gàng rất ưng ý!',
  'Mùa mưa Huế có EVO sấy khô thơm phức, giao nhận đúng giờ.',
  'Nhân viên quầy tư vấn nhiệt tình, cân sau giặt minh bạch.',
  'Áo sơ mi là hơi rất phẳng, sẽ tiếp tục ủng hộ tiệm.',
  'Chăn mền bông giặt xong mềm mịn, thơm nhẹ không bị nồng.',
  'Shipper giao tận phòng rất chu đáo, đóng gói sạch sẽ.',
  'Quét QR tra tiến độ đơn tiện lợi, không cần gọi hỏi nhiều lần.',
  'Giá cả rõ ràng theo bảng giá niêm yết, tích điểm đổi quà thích lắm.',
  'Đồ sạch nhưng chiều mưa giao hơi trễ khoảng 15 phút, tạm ổn.',
];

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------
function sqlN(val) {
  if (val === null || val === undefined) return 'NULL';
  return `N'${String(val).replace(/'/g, "''")}'`;
}

function sqlV(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function dtSql(dateStr, h, m, s) {
  return `${dateStr} ${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function listDatesBetween(startIso, endIso) {
  const res = [];
  const cur = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  while (cur <= end) {
    res.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return res;
}

function calcLine(svc, qty, discountPct = 0) {
  if (qty <= 0) return 0;
  const price = Math.round(svc.price * (100 - discountPct) / 100);
  const raw = Math.round(qty * price);
  if (svc.unit === 'Kg' && raw < svc.minFee) return svc.minFee;
  return raw;
}

function hasBadPhonePattern(six) {
  if (/(\d)\1\1/.test(six)) return true;
  for (let i = 0; i <= six.length - 4; i += 1) {
    const a = +six[i], b = +six[i + 1], c = +six[i + 2], d = +six[i + 3];
    if (b === a + 1 && c === b + 1 && d === c + 1) return true;
    if (b === a - 1 && c === b - 1 && d === c - 1) return true;
  }
  return false;
}

function generateUniquePhone(rng, usedSet, forcedPrefix = null) {
  for (let i = 0; i < 600; i += 1) {
    const prefix = forcedPrefix || rng.pick(MOBILE_PREFIXES);
    let tail = '';
    for (let k = 0; k < 6; k += 1) tail += String(rng.int(0, 9));
    if (hasBadPhonePattern(tail)) continue;
    const phone = prefix + tail;
    if (!usedSet.has(phone)) {
      usedSet.add(phone);
      return phone;
    }
  }
  throw new Error('Cannot generate unique non-sequential phone');
}

function generateFullName(rng) {
  const ln = rng.pick(LAST_NAMES);
  if (ln === 'Tôn' && rng.next() < 0.5) {
    const mid = rng.pick(['Bảo', 'Khánh', 'Thanh', 'Phương', 'Ngọc', 'Thảo']);
    let fn = rng.pick(FIRST_NAMES);
    while (fn === mid) fn = rng.pick(FIRST_NAMES);
    return `Tôn Nữ ${mid} ${fn}`;
  }
  const mid = rng.pick(MIDDLE_NAMES);
  let fn = rng.pick(FIRST_NAMES);
  while (fn === mid || fn === ln) fn = rng.pick(FIRST_NAMES);
  return `${ln} ${mid} ${fn}`;
}

function generateHueAddress(rng) {
  const roll = rng.next();
  if (roll < 0.22) {
    const lm = rng.pick(HUE_LANDMARKS);
    if (lm.startsWith('Chung cư')) return `P${rng.int(2, 12)}${pad2(rng.int(1, 16))} ${lm}`;
    if (lm.startsWith('KTX')) return `Phòng ${rng.int(1, 4)}${pad2(rng.int(1, 18))} ${lm}`;
    return `Số ${rng.int(2, 68)} ${lm}`;
  }
  const loc = rng.pick(HUE_STREETS);
  if (roll < 0.62) return `Số ${rng.int(1, 45)} Kiệt ${rng.int(6, 186)} ${loc.street}, ${loc.ward}, TP. Huế`;
  return `${rng.int(3, 285)} ${loc.street}, ${loc.ward}, TP. Huế`;
}

function generateTrackingCode(rng, usedSet) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let a = 0; a < 200; a += 1) {
    let s = 'EVO';
    for (let i = 0; i < 11; i += 1) s += chars[rng.int(0, chars.length - 1)];
    if (!usedSet.has(s)) {
      usedSet.add(s);
      return s;
    }
  }
  throw new Error('Cannot generate tracking token');
}

function pushChunkedInserts(lines, header, rows, chunkSize = 150) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    lines.push(header);
    lines.push(chunk.join(',\n') + ';');
  }
  lines.push('GO\n');
}

function generateDailySchedule(dates, rng) {
  const rainySet = new Set();
  let idx = rng.int(2, 5);
  while (idx < dates.length - 1) {
    const m = parseInt(dates[idx].slice(5, 7), 10);
    const rainySeason = m <= 2 || m >= 9;
    const dur = rainySeason ? rng.int(2, 5) : rng.int(1, 3);
    for (let d = 0; d < dur && idx + d < dates.length; d += 1) rainySet.add(dates[idx + d]);
    idx += dur + (rainySeason ? rng.int(3, 6) : rng.int(7, 13));
  }

  const out = [];
  let prev = -1;
  for (const dateStr of dates) {
    const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    const m = parseInt(dateStr.slice(5, 7), 10);
    const season = m >= 5 && m <= 8 ? 0.85 : (m >= 9 || m <= 2 ? 1.15 : 1.0);
    let minO = 5, maxO = 9;
    if (dow === 2 || dow === 3) { minO = 4; maxO = 7; }
    else if (dow === 4 || dow === 5) { minO = 6; maxO = 10; }
    else if (dow === 0 || dow === 6) { minO = 9; maxO = 14; }
    const isRainy = rainySet.has(dateStr);
    if (isRainy) { minO += 2; maxO += 3; }

    let count = Math.max(3, Math.round(rng.int(minO, maxO) * season));
    if (count === prev && rng.next() < 0.85) count = Math.max(3, count + (rng.next() < 0.5 ? -1 : 1));
    prev = count;
    out.push({ dateStr, count, isRainy, dow });
  }
  return out;
}

// ----------------------------------------------------------------------------
// Build Full Seed SQL (26/26 tables, up to endDate = 2026-12-18)
// ----------------------------------------------------------------------------
function buildFullSeedSql(opts, rng) {
  const usedPhones = new Set(['0919888777', '0909888777']);
  const usedTrack = new Set();

  // 1. Staff (6 người, cấu hình lương tích hợp trực tiếp trong NHANVIEN)
  const staff = [
    { id: 'NV001', name: 'Nguyễn Văn Thắng', phone: '0905482719', cccd: '046099004729', user: 'chutiem', role: 'Chủ tiệm', lcb: 0, ca: 0, hhDon: 0, hhShip: 0 },
    { id: 'NV002', name: 'Lê Khánh Linh', phone: '0935719462', cccd: '046103008361', user: 'nvquay01', role: 'Nhân viên tại quầy', lcb: 1500000, ca: 150000, hhDon: 1.00, hhShip: 0 },
    { id: 'NV003', name: 'Trần Thị Cẩm Nhung', phone: '0779384615', cccd: '046104012947', user: 'nvquay02', role: 'Nhân viên tại quầy', lcb: 1500000, ca: 150000, hhDon: 1.00, hhShip: 0 },
    { id: 'NV004', name: 'Nguyễn Thúy Anh', phone: '0983629174', cccd: '046102005813', user: 'shipper01', role: 'Nhân viên giao hàng', lcb: 1000000, ca: 100000, hhDon: 0, hhShip: 8000 },
    { id: 'NV005', name: 'Đặng Nguyễn Như Quỳnh', phone: '0914853296', cccd: '046104009472', user: 'nvquay03', role: 'Nhân viên tại quầy', lcb: 1500000, ca: 150000, hhDon: 1.00, hhShip: 0 },
    { id: 'NV006', name: 'Phan Thị Thùy Linh', phone: '0368491725', cccd: '046103016284', user: 'shipper02', role: 'Nhân viên giao hàng', lcb: 1000000, ca: 100000, hhDon: 0, hhShip: 8000 },
  ];
  staff.forEach((s) => usedPhones.add(s.phone));

  // 2. Suppliers
  const suppliers = [
    { id: 'NCC01', name: 'Đại lý Hóa phẩm Giặt là Minh Tâm', phone: '0905371846', addr: '120 Hùng Vương, Phú Hội, TP. Huế', note: 'Chuyên nước giặt, nước xả, tẩy điểm chuyên dụng' },
    { id: 'NCC02', name: 'Xưởng Bao bì Nhựa Thành Công', phone: '0914628395', addr: '45 An Dương Vương, An Đông, TP. Huế', note: 'Túi nilon, giấy in nhiệt K80, màng bọc PE' },
    { id: 'NCC03', name: 'Công ty Vật tư Vệ sinh Cố Đô', phone: '0935814279', addr: '86 Điện Biên Phủ, Trường An, TP. Huế', note: 'Găng tay, móc áo, dung dịch vệ sinh lồng giặt' },
  ];
  suppliers.forEach((s) => usedPhones.add(s.phone));

  // 3. B2C Customers (~120, trong đó ~12% khách vãng lai: bắt buộc HoTen đầy đủ, SoDienThoai = NULL, DiemTichLuy = 0)
  const b2cCustomers = [
    { id: 'KH0001', name: 'Phạm Minh Tuấn', phone: generateUniquePhone(rng, usedPhones, '0988'), addr: 'Số 18 Kiệt 42 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', note: 'Khách quen ĐH Khoa học Huế', loai: 'Cá nhân', mst: null, email: 'minhtuan.hue@gmail.com', w: 10 },
    { id: 'KH0002', name: 'Hoàng Thu Trang', phone: generateUniquePhone(rng, usedPhones, '0974'), addr: 'P502 Chung cư Aranya, Xuân Phú, TP. Huế', note: 'Hay đặt lấy & giao tận nơi', loai: 'Cá nhân', mst: null, email: 'thutrang.aranya@gmail.com', w: 10 },
    { id: 'KH0003', name: 'Nguyễn Quốc Bảo', phone: null, addr: null, note: 'Khách vãng lai tại quầy không để lại SĐT', loai: 'Cá nhân', mst: null, email: null, w: 1 },
    { id: 'KH0004', name: 'Lê Hoàng Nam', phone: generateUniquePhone(rng, usedPhones, '0935'), addr: 'Phòng 208 KTX Trường Bia, Trường An, TP. Huế', note: 'Sinh viên trọ xa', loai: 'Cá nhân', mst: null, email: null, w: 3 },
    { id: 'KH0005', name: 'Vũ Thị Mai', phone: generateUniquePhone(rng, usedPhones, '0914'), addr: '88 Bà Triệu, Xuân Phú, TP. Huế', note: 'Đi công tác dài ngày', loai: 'Cá nhân', mst: null, email: null, w: 1 },
  ];
  for (let i = 6; i <= opts.customers; i += 1) {
    const id = `KH${String(i).padStart(4, '0')}`;
    const isWalkIn = rng.next() < 0.11;
    if (isWalkIn) {
      b2cCustomers.push({
        id,
        name: generateFullName(rng),
        phone: null,
        addr: rng.next() < 0.3 ? generateHueAddress(rng) : null,
        note: 'Khách vãng lai gửi trực tiếp tại quầy (không lưu SĐT)',
        loai: 'Cá nhân',
        mst: null,
        email: null,
        w: 1,
      });
    } else {
      const r = rng.next();
      const w = r < 0.2 ? rng.int(7, 12) : r < 0.7 ? rng.int(2, 4) : 1;
      b2cCustomers.push({
        id,
        name: generateFullName(rng),
        phone: generateUniquePhone(rng, usedPhones),
        addr: rng.next() < 0.88 ? generateHueAddress(rng) : null,
        note: rng.pick(CUSTOMER_NOTES),
        loai: 'Cá nhân',
        mst: null,
        email: null,
        w,
      });
    }
  }

  // 4. B2B Customers & Contracts (5 đối tác thực tế tại TP. Huế)
  const b2bCustomers = [
    { id: 'KH_B2B_01', name: 'Trần Quang Huy (Kế toán)', phone: generateUniquePhone(rng, usedPhones, '0905'), addr: '51 Lê Lợi, Phú Hội, TP. Huế', note: 'Giặt ga trải giường & khăn tắm khách sạn hàng tuần', loai: 'Doanh nghiệp B2B', mst: '3300101284', email: 'ketoan@huonggianghotel.vn' },
    { id: 'KH_B2B_02', name: 'Lê Thị Mỹ Duyên (Quản lý Spa)', phone: generateUniquePhone(rng, usedPhones, '0914'), addr: '12 Nguyễn Văn Cừ, Vĩnh Ninh, TP. Huế', note: 'Khăn spa & áo choàng cotton', loai: 'Doanh nghiệp B2B', mst: '3301528471', email: 'ops@albaspahue.vn' },
    { id: 'KH_B2B_03', name: 'Phan Đức Thành (Chủ Homestay)', phone: generateUniquePhone(rng, usedPhones, '0935'), addr: '28 Chu Văn An, Phú Hội, TP. Huế', note: 'Ga gối homestay khu phố Tây Huế', loai: 'Doanh nghiệp B2B', mst: '3301649203', email: 'codogarden.hue@gmail.com' },
    { id: 'KH_B2B_04', name: 'Ngô Minh Châu (Quản lý Nhà hàng)', phone: generateUniquePhone(rng, usedPhones, '0983'), addr: '08 Bến Nghé, Phú Hội, TP. Huế', note: 'Khăn bàn & đồng phục nhân viên nhà hàng', loai: 'Doanh nghiệp B2B', mst: '3301482915', email: 'admin@nhahangsonghuong.vn' },
    { id: 'KH_B2B_05', name: 'Đặng Hoài Sơn (Giám đốc)', phone: generateUniquePhone(rng, usedPhones, '0974'), addr: '104 Kim Long, Kim Long, TP. Huế', note: 'Hợp đồng mùa du lịch đã hết hạn', loai: 'Doanh nghiệp B2B', mst: '3301712048', email: 'hoangthanhspa@gmail.com' },
  ];

  const b2bContracts = [
    { id: 'HD_B2B_01', kh: 'KH_B2B_01', so: 'HD-2026/EVO-HGR', ten: 'Khách sạn Hương Giang Riverside', loai: 'Khách sạn', dd: 'Trần Quang Huy', sdt: b2bCustomers[0].phone, ck: 18.00, chuKy: 'Hàng tháng', ngayChot: 25, hanMuc: 30000000, bd: '2026-01-01', kt: '2026-12-31', tt: 'Đang hiệu lực', note: 'Lấy đồ 08:00, giao trả trước 17:00 cùng ngày' },
    { id: 'HD_B2B_02', kh: 'KH_B2B_02', so: 'HD-2026/EVO-ALBA', ten: 'Alba Wellness & Spa Huế', loai: 'Spa', dd: 'Lê Thị Mỹ Duyên', sdt: b2bCustomers[1].phone, ck: 15.00, chuKy: 'Hàng tháng', ngayChot: 28, hanMuc: 20000000, bd: '2026-01-01', kt: '2026-12-31', tt: 'Đang hiệu lực', note: 'Giặt xả tinh dầu sả chanh riêng cho khăn spa' },
    { id: 'HD_B2B_03', kh: 'KH_B2B_03', so: 'HD-2026/EVO-CODO', ten: 'Cố Đô Garden Homestay', loai: 'Homestay', dd: 'Phan Đức Thành', sdt: b2bCustomers[2].phone, ck: 12.00, chuKy: 'Hàng tháng', ngayChot: 25, hanMuc: 12000000, bd: '2026-01-01', kt: '2026-12-31', tt: 'Đang hiệu lực', note: 'Ưu tiên giặt nhanh các ngày cuối tuần' },
    { id: 'HD_B2B_04', kh: 'KH_B2B_04', so: 'HD-2026/EVO-SH', ten: 'Nhà hàng Sông Hương Huế', loai: 'Nhà hàng', dd: 'Ngô Minh Châu', sdt: b2bCustomers[3].phone, ck: 10.00, chuKy: 'Hàng tháng', ngayChot: 28, hanMuc: 15000000, bd: '2026-02-01', kt: '2026-12-31', tt: 'Đang hiệu lực', note: 'Tẩy sạch vết dầu mỡ trên khăn trải bàn trắng' },
    { id: 'HD_B2B_05', kh: 'KH_B2B_05', so: 'HD-2025/EVO-HT', ten: 'Spa Hoàng Thành Huế', loai: 'Spa', dd: 'Đặng Hoài Sơn', sdt: b2bCustomers[4].phone, ck: 10.00, chuKy: 'Hàng tháng', ngayChot: 25, hanMuc: 10000000, bd: '2025-06-01', kt: '2026-05-31', tt: 'Hết hạn', note: 'Đã hoàn tất đối soát và kết thúc hợp đồng' },
  ];

  // 5. Promotions (5 mã giảm giá B2C)
  const promos = [
    { id: 'KM001', code: 'THAPDIEM15', name: 'Giảm 15% khung giờ thấp điểm (09h-14h)', loai: 'Phần trăm', val: 15, max: 30000, minOrd: 50000, gbd: '09:00:00', gkt: '14:00:00', bd: '2026-01-01', kt: '2026-12-31', limit: null, used: 0, tt: 'Đang áp dụng' },
    { id: 'KM002', code: 'GIAM20K', name: 'Giảm thẳng 20.000đ cho đơn từ 100.000đ', loai: 'Số tiền cố định', val: 20000, max: null, minOrd: 100000, gbd: null, gkt: null, bd: '2026-01-01', kt: '2026-12-31', limit: 800, used: 0, tt: 'Đang áp dụng' },
    { id: 'KM003', code: 'MUAMUAHUE10', name: 'Ưu đãi mùa mưa Huế giảm 10% (tối đa 25k)', loai: 'Phần trăm', val: 10, max: 25000, minOrd: 60000, gbd: null, gkt: null, bd: '2026-09-01', kt: '2026-12-31', limit: 500, used: 0, tt: 'Đang áp dụng' },
    { id: 'KM004', code: 'CHAOMUNG15K', name: 'Ưu đãi khách mới giảm 15.000đ', loai: 'Số tiền cố định', val: 15000, max: null, minOrd: 50000, gbd: null, gkt: null, bd: '2026-01-01', kt: '2026-12-31', limit: 300, used: 0, tt: 'Đang áp dụng' },
    { id: 'KM005', code: 'TET2026', name: 'Ưu đãi Tết Nguyên Đán 2026 giảm 20%', loai: 'Phần trăm', val: 20, max: 40000, minOrd: 100000, gbd: null, gkt: null, bd: '2026-01-15', kt: '2026-02-20', limit: 150, used: 0, tt: 'Đã kết thúc' },
  ];

  // 6. Dates & Shifts (2026-01-01 -> 2026-12-17 historical; 2026-12-18 = today live operational snapshot)
  const todayIso = opts.endDate; // '2026-12-18'
  const yesterdayIso = addDaysIso(todayIso, -1); // '2026-12-17'
  const histDates = listDatesBetween(opts.startDate, yesterdayIso);
  const dailySchedule = generateDailySchedule(histDates, rng);

  const shifts = [];
  const shiftByDateCa = new Map();
  const posStaff = ['NV002', 'NV003', 'NV005'];
  const shippers = ['NV004', 'NV006'];

  for (let dIdx = 0; dIdx < histDates.length; dIdx += 1) {
    const dateStr = histDates[dIdx];
    const tag = dateStr.replace(/-/g, '').slice(2); // YYMMDD
    const rot = dIdx % 3;
    const dayShiftDefs = [
      { ca: 'CA_SANG', suf: 'S', staff: posStaff[rot], startH: 7, endH: 12 },
      { ca: 'CA_CHIEU', suf: 'C', staff: posStaff[(rot + 1) % 3], startH: 12, endH: 17 },
      { ca: 'CA_TOI', suf: 'T', staff: posStaff[(rot + 2) % 3], startH: 17, endH: 22 },
    ];
    for (const s of dayShiftDefs) {
      const lateRoll = rng.next();
      const lateMin = lateRoll < 0.08 ? rng.int(8, 22) : rng.int(-3, 4);
      const inH = lateMin < 0 ? s.startH - 1 : s.startH;
      const inM = lateMin < 0 ? 60 + lateMin : lateMin;
      const outM = rng.int(1, 10);
      const id = `CLV${tag}_${s.suf}`;
      const row = {
        id,
        date: dateStr,
        ca: s.ca,
        staff: s.staff,
        gioVao: dtSql(dateStr, inH, inM, rng.int(0, 59)),
        gioRa: dtSql(dateStr, s.endH, outM, rng.int(0, 59)),
        ttCong: lateMin > 5 ? 'Đi trễ' : 'Đúng giờ',
        theoSo: 0,
        thucNhan: 0,
        banGiao: dtSql(dateStr, s.endH, outM, rng.int(0, 59)),
        ttChot: 'Đã đối soát',
        note: lateMin > 5 ? `Đi trễ ${lateMin} phút do kẹt xe/mưa Huế` : null,
      };
      shifts.push(row);
      shiftByDateCa.set(`${dateStr}|${s.ca}`, row);
    }

    // Shipper attendance shifts (Không giữ két) — mỗi ngày 2 ca cho NV004 & NV006 (nghỉ luân phiên 1 ngày/tuần)
    const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    if (dow !== 1) {
      const shCa = dIdx % 2 === 0 ? { ca: 'CA_SANG', suf: 'SH1', sh: 7, eh: 12 } : { ca: 'CA_CHIEU', suf: 'SH1', sh: 12, eh: 17 };
      const lateM = rng.next() < 0.06 ? rng.int(7, 16) : rng.int(0, 4);
      shifts.push({
        id: `CLV${tag}_${shCa.suf}`,
        date: dateStr,
        ca: shCa.ca,
        staff: 'NV004',
        gioVao: dtSql(dateStr, shCa.sh, lateM, rng.int(0, 59)),
        gioRa: dtSql(dateStr, shCa.eh, rng.int(0, 8), rng.int(0, 59)),
        ttCong: lateM > 5 ? 'Đi trễ' : 'Đúng giờ',
        theoSo: 0,
        thucNhan: null,
        banGiao: null,
        ttChot: 'Không giữ két',
        note: null,
      });
    }
    if (dow !== 3) {
      const shCa = dIdx % 2 === 0 ? { ca: 'CA_TOI', suf: 'SH2', sh: 17, eh: 22 } : { ca: 'CA_CHIEU', suf: 'SH2', sh: 12, eh: 17 };
      const lateM = rng.next() < 0.06 ? rng.int(7, 18) : rng.int(0, 4);
      shifts.push({
        id: `CLV${tag}_${shCa.suf}`,
        date: dateStr,
        ca: shCa.ca,
        staff: 'NV006',
        gioVao: dtSql(dateStr, shCa.sh, lateM, rng.int(0, 59)),
        gioRa: dtSql(dateStr, shCa.eh, rng.int(0, 8), rng.int(0, 59)),
        ttCong: lateM > 5 ? 'Đi trễ' : 'Đúng giờ',
        theoSo: 0,
        thucNhan: null,
        banGiao: null,
        ttChot: 'Không giữ két',
        note: null,
      });
    }
  }

  // Today (2026-12-18) shifts: Morning closed (Đã chốt ca), Afternoon OPEN (Đang mở), Shipper shifts
  const clvTodayS = {
    id: 'CLV_HOMNAY_S', date: todayIso, ca: 'CA_SANG', staff: 'NV002',
    gioVao: dtSql(todayIso, 6, 58, 12), gioRa: dtSql(todayIso, 12, 4, 30), ttCong: 'Đúng giờ',
    theoSo: 0, thucNhan: 0, banGiao: dtSql(todayIso, 12, 4, 30), ttChot: 'Đã chốt ca',
    note: 'Bàn giao ca sáng 18/12 đầy đủ tiền mặt',
  };
  const clvTodayC = {
    id: 'CLV_HOMNAY_C', date: todayIso, ca: 'CA_CHIEU', staff: 'NV003',
    gioVao: dtSql(todayIso, 12, 2, 18), gioRa: null, ttCong: 'Đúng giờ',
    theoSo: 0, thucNhan: null, banGiao: null, ttChot: 'Đang mở',
    note: 'Ca chiều đang trực tại quầy',
  };
  const clvTodaySh1 = {
    id: 'CLV_HOMNAY_SH1', date: todayIso, ca: 'CA_SANG', staff: 'NV004',
    gioVao: dtSql(todayIso, 7, 3, 10), gioRa: dtSql(todayIso, 12, 1, 40), ttCong: 'Đúng giờ',
    theoSo: 0, thucNhan: null, banGiao: null, ttChot: 'Không giữ két', note: null,
  };
  const clvTodaySh2 = {
    id: 'CLV_HOMNAY_SH2', date: todayIso, ca: 'CA_CHIEU', staff: 'NV006',
    gioVao: dtSql(todayIso, 12, 4, 5), gioRa: null, ttCong: 'Đúng giờ',
    theoSo: 0, thucNhan: null, banGiao: null, ttChot: 'Không giữ két', note: 'Đang đi giao lượt chiều',
  };
  shifts.push(clvTodayS, clvTodayC, clvTodaySh1, clvTodaySh2);

  // 7. Historical B2C Orders + Details + Deliveries
  const orders = [];
  const orderDetails = [];
  const deliveries = [];
  const custPointsTracker = new Map(); // Track earned points to allow realistic point redemption!
  b2cCustomers.forEach((c) => custPointsTracker.set(c.id, 0));

  let ordSeq = 1;
  let gnSeq = 1;

  for (const day of dailySchedule) {
    const tag = day.dateStr.replace(/-/g, '').slice(2);
    const sSang = shiftByDateCa.get(`${day.dateStr}|CA_SANG`);
    const sChieu = shiftByDateCa.get(`${day.dateStr}|CA_CHIEU`);
    const sToi = shiftByDateCa.get(`${day.dateStr}|CA_TOI`);

    for (let k = 1; k <= day.count; k += 1) {
      const ordId = `DG${tag}${String(k).padStart(3, '0')}`;
      const rShift = rng.next();
      const shift = rShift < 0.28 ? sSang : rShift < 0.62 ? sChieu : sToi;
      const createH = shift.ca === 'CA_SANG' ? rng.int(7, 10) : shift.ca === 'CA_CHIEU' ? rng.int(12, 15) : rng.int(17, 20);
      const createM = rng.int(0, 58);
      const createS = rng.int(0, 59);
      const createDt = dtSql(day.dateStr, createH, createM, createS);
      const henH = Math.min(21, createH + rng.int(2, 4));
      const henDt = dtSql(day.dateStr, henH, rng.int(0, 59), 0);
      const payH = Math.min(21, createH + rng.int(2, 4));
      const payDt = dtSql(day.dateStr, payH, rng.int(createM, 59), rng.int(0, 59));

      const cust = rng.weightedPick(b2cCustomers, (c) => c.w);
      const numSvc = rng.next() < 0.5 ? 1 : rng.next() < 0.85 ? 2 : 3;
      const pickedSvcs = [];
      const usedSvc = new Set();
      while (pickedSvcs.length < numSvc) {
        const svc = rng.weightedPick(SERVICES, (s) => (day.isRainy && s.unit === 'Kg' ? s.weight * 1.4 : s.weight));
        if (!usedSvc.has(svc.code)) {
          usedSvc.add(svc.code);
          const qty = svc.unit === 'Kg' ? rng.float(1.6, 8.2, 1) : rng.int(1, 4);
          pickedSvcs.push({ svc, qty });
        }
      }

      const svcTotal = pickedSvcs.reduce((s, it) => s + calcLine(it.svc, it.qty), 0);
      let shipFee = 0;

      // ~22% có giao nhận tận nơi (chỉ khách có SĐT & địa chỉ)
      if (cust.phone && cust.addr && rng.next() < 0.22) {
        const twoWay = rng.next() < 0.45;
        const sh1 = rng.pick(shippers);
        if (twoWay) {
          deliveries.push({
            id: `GN${String(gnSeq++).padStart(5, '0')}`,
            loai: 'Lấy đồ tận nơi',
            addr: cust.addr,
            phone: cust.phone,
            hen: createDt,
            phi: 20000,
            cod: 0,
            tt: 'Giao thành công',
            capNhat: createDt,
            note: null,
            ordId,
            shipper: sh1,
          });
          shipFee += 20000;
        }
        deliveries.push({
          id: `GN${String(gnSeq++).padStart(5, '0')}`,
          loai: 'Giao trả tận nơi',
          addr: cust.addr,
          phone: cust.phone,
          hen: henDt,
          phi: 20000,
          cod: 0,
          tt: 'Giao thành công',
          capNhat: payDt,
          note: null,
          ordId,
          shipper: rng.pick(shippers),
        });
        shipFee += 20000;
      }

      // ~14% áp mã khuyến mãi hợp lệ
      let kmId = null;
      let giamKm = 0;
      if (rng.next() < 0.14) {
        const candidates = promos.filter((p) => {
          if (day.dateStr < p.bd || day.dateStr > p.kt) return false;
          if (svcTotal < p.minOrd) return false;
          if (p.limit !== null && p.used >= p.limit) return false;
          if (p.gbd && (createH < 9 || createH >= 14)) return false;
          return true;
        });
        if (candidates.length > 0) {
          const p = rng.pick(candidates);
          kmId = p.id;
          giamKm = p.loai === 'Phần trăm'
            ? Math.min(p.max || 9999999, Math.round(svcTotal * p.val / 100))
            : p.val;
          giamKm = Math.min(giamKm, svcTotal);
          p.used += 1;
        }
      }

      // ~10% khách thường (có SĐT) có sẵn >= 200 điểm yêu cầu đổi điểm (bội số 100)
      let diemDung = 0;
      const curPts = custPointsTracker.get(cust.id) || 0;
      const truocDiem = Math.max(0, svcTotal + shipFee - giamKm);
      if (cust.phone && curPts >= 200 && truocDiem >= 30000 && rng.next() < 0.1) {
        const maxRedeemByPts = Math.floor(curPts / 100) * 100;
        const maxRedeemByBill = Math.floor((truocDiem * 0.4) / 1000) * 100;
        const cap = Math.min(maxRedeemByPts, maxRedeemByBill, 1000);
        if (cap >= 100) {
          diemDung = Math.max(100, Math.floor(rng.int(100, cap) / 100) * 100);
        }
      }

      const finalPay = Math.max(0, truocDiem - diemDung * 10);
      const payMethod = rng.next() < 0.46 ? 'Tiền mặt' : 'Chuyển khoản';

      // Cập nhật số dư điểm dự kiến cho khách thường (không tích cho khách vãng lai SoDienThoai IS NULL)
      if (cust.phone) {
        custPointsTracker.set(cust.id, curPts - diemDung + Math.floor(finalPay / 1000));
      }

      if (payMethod === 'Tiền mặt') shift.theoSo += finalPay;

      orders.push({
        id: ordId,
        tao: createDt,
        hen: henDt,
        tra: payDt,
        ttDon: 'Đã trả hàng',
        ttTT: 'Đã thanh toán',
        pttt: payMethod,
        tgTT: payDt,
        note: rng.pick(ORDER_NOTES),
        kh: cust.id,
        nv: shift.staff,
        ca: shift.id,
        track: generateTrackingCode(rng, usedTrack),
        idem: null,
        km: kmId,
        giam: giamKm,
        diemDung,
        svcTotal,
        finalPay,
        isB2B: false,
      });

      for (const it of pickedSvcs) {
        orderDetails.push({
          ordId,
          dv: it.svc.code,
          qty: it.qty,
          price: it.svc.price,
          minFee: it.svc.minFee,
        });
      }
      ordSeq += 1;
    }
  }

  // 8. B2B Orders (2026-01 -> 2026-12-18) + Statements (BANGKECONGNOB2B + CHITIETBANGKEB2B)
  const b2bOrderLinks = [];
  const b2bStatements = [];
  const b2bStatementDetails = [];
  const activeContracts = b2bContracts.slice(0, 4);

  for (let month = 1; month <= 12; month += 1) {
    const ym = `2026-${pad2(month)}`;
    const maxDay = month === 12 ? 17 : (month === 2 ? 28 : [4, 6, 9, 11].includes(month) ? 30 : 31);
    for (const hd of activeContracts) {
      if (hd.id === 'HD_B2B_04' && month === 1) continue; // HĐ 04 bắt đầu từ T2/2026
      const numOrders = hd.loai === 'Khách sạn' ? 5 : 4;
      const monthOrders = [];

      for (let i = 1; i <= numOrders; i += 1) {
        const dayNum = Math.min(maxDay, Math.max(2, Math.round((i * (maxDay - 2)) / numOrders)));
        const dateStr = `${ym}-${pad2(dayNum)}`;
        const ordId = `B2B_${hd.id.slice(-2)}_${pad2(month)}${pad2(i)}`;
        const taoDt = dtSql(dateStr, rng.int(8, 10), rng.int(5, 55), rng.int(0, 59));
        const henDt = dtSql(dateStr, 17, 30, 0);
        const traDt = dtSql(dateStr, 16, rng.int(10, 50), rng.int(0, 59));
        const nvLap = rng.pick(posStaff);

        const svcPool = hd.loai === 'Spa'
          ? [SERVICES[2], SERVICES[6]]
          : hd.loai === 'Nhà hàng'
          ? [SERVICES[0], SERVICES[9]]
          : [SERVICES[6], SERVICES[7], SERVICES[2]];
        const chosen = svcPool.slice(0, 2);
        let svcTot = 0;
        for (const s of chosen) {
          const qty = s.unit === 'Kg' ? rng.float(14.0, 32.0, 1) : rng.int(8, 20);
          const discPrice = Math.round(s.price * (100 - hd.ck) / 100);
          svcTot += calcLine(s, qty, hd.ck);
          orderDetails.push({ ordId, dv: s.code, qty, price: discPrice, minFee: s.minFee });
        }

        // 1 lượt giao trả B2B (20.000đ)
        const custObj = b2bCustomers.find((c) => c.id === hd.kh);
        deliveries.push({
          id: `GN${String(gnSeq++).padStart(5, '0')}`,
          loai: 'Giao trả tận nơi',
          addr: custObj.addr,
          phone: custObj.phone,
          hen: henDt,
          phi: 20000,
          cod: 0,
          tt: 'Giao thành công',
          capNhat: traDt,
          note: `Giao đơn lô ${hd.ten}`,
          ordId,
          shipper: rng.pick(shippers),
        });

        const isBilled = month <= 11;
        // T1..T10 đã thanh toán hết; T11: HD_01 & HD_02 đã thanh toán, HD_03 & HD_04 CHƯA thanh toán (demo công nợ!)
        const isPaid = month <= 10 || (month === 11 && (hd.id === 'HD_B2B_01' || hd.id === 'HD_B2B_02'));
        const payDate = month === 11 ? '2026-12-08' : addDaysIso(`${ym}-${pad2(maxDay)}`, 5);
        const payDt = isPaid ? dtSql(payDate, 10, rng.int(10, 50), 0) : null;

        orders.push({
          id: ordId,
          tao: taoDt,
          hen: henDt,
          tra: traDt,
          ttDon: 'Đã trả hàng',
          ttTT: isPaid ? 'Đã thanh toán' : 'Ghi nợ B2B',
          pttt: 'Ghi nợ B2B',
          tgTT: payDt,
          note: `Đơn lô định kỳ ${hd.ten}`,
          kh: hd.kh,
          nv: nvLap,
          ca: null,
          track: generateTrackingCode(rng, usedTrack),
          idem: null,
          km: null,
          giam: 0,
          diemDung: 0,
          svcTotal: svcTot,
          finalPay: svcTot + 20000,
          isB2B: true,
        });
        b2bOrderLinks.push({ ordId, hdId: hd.id });
        monthOrders.push({ ordId, svcTot, shipFee: 20000, payDt, isPaid });
      }

      // Chốt bảng kê cho T1..T11 (để T12 chưa chốt bảng kê sẵn sàng demo nút Chốt bảng kê!)
      if (month <= 11 && monthOrders.length > 0) {
        const bkId = `BK2026${pad2(month)}_${hd.id.slice(-2)}`;
        const isPaid = month <= 10 || (month === 11 && (hd.id === 'HD_B2B_01' || hd.id === 'HD_B2B_02'));
        const totDV = monthOrders.reduce((s, o) => s + o.svcTot, 0);
        const totGN = monthOrders.reduce((s, o) => s + o.shipFee, 0);
        const chotDate = `${ym}-${pad2(maxDay)}`;
        const hanTT = addDaysIso(chotDate, 10);
        const payDate = month === 11 ? '2026-12-08' : addDaysIso(chotDate, 5);
        const useCash = isPaid && hd.id === 'HD_B2B_03' && month % 4 === 0;
        const cashShift = useCash ? shiftByDateCa.get(`${payDate}|CA_SANG`) : null;
        if (cashShift) cashShift.theoSo += (totDV + totGN);

        b2bStatements.push({
          id: bkId,
          hdId: hd.id,
          tu: `${ym}-01`,
          den: chotDate,
          soDon: monthOrders.length,
          totDV,
          totGN,
          hanTT,
          chotDt: dtSql(chotDate, 18, 0, 0),
          nvChot: 'NV001',
          ttTT: isPaid ? 'Đã thanh toán' : 'Chưa thanh toán',
          pttt: isPaid ? (useCash ? 'Tiền mặt' : 'Chuyển khoản') : null,
          tgTT: isPaid ? dtSql(payDate, 10, 30, 0) : null,
          ca: cashShift ? cashShift.id : null,
          nvThu: isPaid ? (useCash ? cashShift.staff : 'NV001') : null,
          note: isPaid ? (useCash ? 'Thu tiền mặt tại quầy' : `CK Vietcombank ${bkId}`) : (hd.id === 'HD_B2B_03' ? 'Đã quá hạn thanh toán 8 ngày - cần nhắc kế toán' : 'Chờ đối soát chuyển khoản'),
        });
        for (const o of monthOrders) {
          b2bStatementDetails.push({ ordId: o.ordId, bkId });
        }
      }
    }
  }

  // 9. Overdue Orders (6 mốc thời gian + Gia hạn lưu kho + 3 ngày liên hệ trong NHATKYTHAOTAC + Đã thanh lý THANHLYDOTON)
  const auditLogs = [];
  const storageExts = [];
  const clearances = [];

  const overdueSpecs = [
    { id: 'DG_QH_10N', kh: 'KH0004', daysAgo: 15, dv: SERVICES[2], qty: 3.2, ttTT: 'Chưa thanh toán', note: 'Khách sinh viên chưa ghé lấy - mốc 10 ngày' },
    { id: 'DG_QH_1TH', kh: 'KH0006', daysAgo: 44, dv: SERVICES[6], qty: 2.8, ttTT: 'Chưa thanh toán', note: 'Đồ tồn mốc 1 tháng - bắt đầu tính phí lưu kho' },
    { id: 'DG_QH_3TH', kh: 'KH0007', daysAgo: 108, dv: SERVICES[7], qty: 4.5, ttTT: 'Đã thanh toán', note: 'Khách đã gia hạn lưu kho qua quầy' },
    { id: 'DG_QH_5TH', kh: 'KH0008', daysAgo: 158, dv: SERVICES[2], qty: 5.0, ttTT: 'Chưa thanh toán', note: 'Đồ tồn mốc 5 tháng' },
    { id: 'DG_QH_6TH', kh: 'KH0005', daysAgo: 196, dv: SERVICES[7], qty: 3.6, ttTT: 'Chưa thanh toán', note: 'Mốc 6 tháng - đã gọi nhắc 2 lần' },
    { id: 'DG_QH_1NAM_SAN1', kh: 'KH0009', daysAgo: 392, dv: SERVICES[2], qty: 4.0, ttTT: 'Chưa thanh toán', note: 'Quá 1 năm, đủ 3 ngày liên hệ - Sẵn sàng thanh lý' },
    { id: 'DG_QH_1NAM_SAN2', kh: 'KH0010', daysAgo: 405, dv: SERVICES[7], qty: 3.4, ttTT: 'Chưa thanh toán', note: 'Quá 1 năm, khách xác nhận bỏ đồ - Sẵn sàng thanh lý' },
    { id: 'DG_QH_1NAM_CHUADU', kh: 'KH0011', daysAgo: 378, dv: SERVICES[2], qty: 2.5, ttTT: 'Chưa thanh toán', note: 'Quá 1 năm nhưng mới liên hệ 1 lần - Bị khóa 3 lớp' },
    { id: 'DG_QH_DATL_01', kh: 'KH0012', daysAgo: 445, dv: SERVICES[7], qty: 4.2, ttTT: 'Chưa thanh toán', note: 'Đồ tồn 2025 đã bán thanh lý tiền mặt' },
    { id: 'DG_QH_DATL_02', kh: 'KH0013', daysAgo: 430, dv: SERVICES[2], qty: 5.5, ttTT: 'Chưa thanh toán', note: 'Đồ tồn 2025 đã bán thanh lý chuyển khoản' },
    { id: 'DG_QH_DATL_03', kh: 'KH0014', daysAgo: 420, dv: SERVICES[6], qty: 3.0, ttTT: 'Chưa thanh toán', note: 'Đồ tồn 2025 đã chuyển từ thiện' },
  ];

  for (const ov of overdueSpecs) {
    const taoDate = addDaysIso(todayIso, -ov.daysAgo);
    const taoDt = dtSql(taoDate, 10, 15, 0);
    const henDt = dtSql(addDaysIso(taoDate, 1), 17, 0, 0);
    const svcTot = calcLine(ov.dv, ov.qty);
    orders.push({
      id: ov.id,
      tao: taoDt,
      hen: henDt,
      tra: null,
      ttDon: 'Chờ trả hàng',
      ttTT: ov.ttTT,
      pttt: ov.ttTT === 'Đã thanh toán' ? 'Chuyển khoản' : null,
      tgTT: ov.ttTT === 'Đã thanh toán' ? dtSql(taoDate, 11, 0, 0) : null,
      note: ov.note,
      kh: ov.kh,
      nv: 'NV002',
      ca: null,
      track: generateTrackingCode(rng, usedTrack),
      idem: null,
      km: null,
      giam: 0,
      diemDung: 0,
      svcTotal: svcTot,
      finalPay: svcTot,
      isB2B: false,
    });
    orderDetails.push({ ordId: ov.id, dv: ov.dv.code, qty: ov.qty, price: ov.dv.price, minFee: ov.dv.minFee });
  }

  // Gia hạn lưu kho (GIAHANLUUKHO)
  const ghShift1 = shiftByDateCa.get('2026-10-15|CA_SANG');
  if (ghShift1) ghShift1.theoSo += 20000;
  const ghShift2 = shiftByDateCa.get('2026-11-20|CA_CHIEU');
  if (ghShift2) ghShift2.theoSo += 30000;

  storageExts.push(
    { id: 'GH20261001', ord: 'DG_QH_3TH', tu: '2026-10-05', den: '2026-11-02', phi: 20000, pttt: 'Tiền mặt', tt: 'Đã thanh toán', kenh: 'Tại quầy', tao: '2026-10-15 09:20:00', ca: ghShift1.id, nv: ghShift1.staff, note: 'Gia hạn 4 tuần - khách đi công tác Đà Nẵng' },
    { id: 'GH20261101', ord: 'DG_QH_3TH', tu: '2026-11-03', den: '2026-12-30', phi: 45000, pttt: 'Chuyển khoản', tt: 'Đã thanh toán', kenh: 'Điện thoại/Zalo', tao: '2026-11-05 15:10:00', ca: null, nv: 'NV003', note: 'Gia hạn tiếp tới cuối tháng 12' },
    { id: 'GH20261102', ord: 'DG_QH_5TH', tu: '2026-11-01', den: '2026-12-10', phi: 30000, pttt: 'Tiền mặt', tt: 'Đã thanh toán', kenh: 'Tại quầy', tao: '2026-11-20 14:35:00', ca: ghShift2.id, nv: ghShift2.staff, note: 'Người nhà tới đóng phí giữ đồ' },
    { id: 'GH20261201', ord: 'DG_QH_1TH', tu: '2026-12-18', den: '2027-01-08', phi: 15000, pttt: null, tt: 'Chờ thanh toán', kenh: 'Cổng khách hàng', tao: '2026-12-18 08:40:00', ca: null, nv: null, note: 'Khách gửi yêu cầu gia hạn 3 tuần qua Portal' },
    { id: 'GH20251201', ord: 'DG_QH_1NAM_SAN1', tu: '2026-01-10', den: '2026-02-10', phi: 25000, pttt: 'Chuyển khoản', tt: 'Đã thanh toán', kenh: 'Điện thoại/Zalo', tao: '2026-01-12 10:00:00', ca: null, nv: 'NV002', note: 'Kỳ gia hạn cũ đã hết hạn từ tháng 2/2026' }
  );

  // Bằng chứng liên hệ nhắc khách trong NHATKYTHAOTAC (HanhDong = N'LIEN_HE_QUA_HAN')
  auditLogs.push(
    // DG_QH_6TH: 2 ngày liên hệ
    { dt: '2026-10-12 10:15:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_6TH', detail: 'Kênh: Gọi điện | Kết quả: Không nghe máy | Nhắc mốc 4 tháng', nv: 'NV002' },
    { dt: '2026-12-05 15:30:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_6TH', detail: 'Kênh: Zalo | Kết quả: Đã xem chưa phản hồi | Nhắc lần cuối mốc 6 tháng', nv: 'NV003' },
    // DG_QH_1NAM_SAN1: 3 ngày khác nhau -> ĐỦ điều kiện thanh lý!
    { dt: '2026-11-25 09:30:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_1NAM_SAN1', detail: 'Kênh: Gọi điện | Kết quả: Thuê bao không liên lạc được | Lần 1', nv: 'NV002' },
    { dt: '2026-12-03 14:20:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_1NAM_SAN1', detail: 'Kênh: SMS | Kết quả: Đã gửi thông báo quá 1 năm | Lần 2', nv: 'NV003' },
    { dt: '2026-12-12 16:45:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_1NAM_SAN1', detail: 'Kênh: Zalo | Kết quả: Không phản hồi sau 3 ngày | Lần 3', nv: 'NV005' },
    // DG_QH_1NAM_SAN2: Khách xác nhận bỏ đồ -> ĐỦ điều kiện thanh lý!
    { dt: '2026-12-10 11:05:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_1NAM_SAN2', detail: 'Kênh: Gọi điện | Kết quả: Khách xác nhận bỏ đồ | Khách đã chuyển vào TP.HCM không lấy nữa', nv: 'NV002' },
    // DG_QH_1NAM_CHUADU: chỉ 1 ngày liên hệ -> Chưa đủ 3 ngày (test khóa cứng SQL_50281)
    { dt: '2026-12-14 09:45:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_1NAM_CHUADU', detail: 'Kênh: Gọi điện | Kết quả: Không nghe máy | Mới liên hệ lần 1', nv: 'NV002' },
    // 3 đơn đã xử lý trong THANHLYDOTON (mỗi đơn đủ 3 ngày liên hệ TRƯỚC ThoiDiemXuLy)
    { dt: '2026-10-05 09:10:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_DATL_01', detail: 'Kênh: Gọi điện | Kết quả: Không nghe máy | Lần 1', nv: 'NV002' },
    { dt: '2026-10-12 14:15:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_DATL_01', detail: 'Kênh: SMS | Kết quả: Đã gửi thông báo | Lần 2', nv: 'NV003' },
    { dt: '2026-10-19 16:00:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_DATL_01', detail: 'Kênh: Zalo | Kết quả: Không phản hồi | Lần 3', nv: 'NV002' },
    { dt: '2026-11-02 10:00:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_DATL_02', detail: 'Kênh: Gọi điện | Kết quả: Thuê bao khóa máy | Lần 1', nv: 'NV003' },
    { dt: '2026-11-08 15:20:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_DATL_02', detail: 'Kênh: SMS | Kết quả: Đã gửi thông báo | Lần 2', nv: 'NV005' },
    { dt: '2026-11-15 11:30:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_DATL_02', detail: 'Kênh: Zalo | Kết quả: Không phản hồi | Lần 3', nv: 'NV002' },
    { dt: '2026-11-28 09:40:00', act: 'LIEN_HE_QUA_HAN', obj: 'DG_QH_DATL_03', detail: 'Kênh: Gọi điện | Kết quả: Khách xác nhận bỏ đồ | Đồng ý tặng từ thiện', nv: 'NV002' },
    // Một số nhật ký kiểm toán quản trị tiêu biểu
    { dt: '2026-01-02 08:05:00', act: 'Khởi tạo hệ thống', obj: 'EVO_LAUNDRY', detail: 'Áp dụng bảng giá chuẩn 10/07/2025 và cấu hình 3 ca làm việc', nv: 'NV001' },
    { dt: '2026-11-30 18:10:00', act: 'Chốt bảng kê công nợ B2B', obj: 'BANGKECONGNOB2B:BK202611_01', detail: 'Chốt bảng kê tháng 11/2026 Khách sạn Hương Giang Riverside', nv: 'NV001' },
    { dt: '2026-12-05 16:00:00', act: 'Xử lý thanh lý đồ tồn', obj: 'THANHLYDOTON:TL20261201', detail: 'Chuyển lô chăn ga quá 1 năm tặng Mái ấm Đức Sơn TP. Huế', nv: 'NV001' }
  );

  // THANHLYDOTON (3 bản ghi: 2 Bán thanh lý + 1 Từ thiện)
  const tlShift = shiftByDateCa.get('2026-10-25|CA_CHIEU');
  if (tlShift) tlShift.theoSo += 180000;
  clearances.push(
    { id: 'TL20261001', ord: 'DG_QH_DATL_01', ht: 'Bán thanh lý', mota: 'Lô chăn bông + ga giường đã giặt sạch (4.2kg)', gia: 180000, pttt: 'Tiền mặt', chu: 'NV001', ca: tlShift.id, dt: '2026-10-25 15:10:00', note: 'Bán thanh lý tại quầy cho sinh viên Huế' },
    { id: 'TL20261101', ord: 'DG_QH_DATL_02', ht: 'Bán thanh lý', mota: 'Lô áo khoác gió + quần áo đông (5.5kg)', gia: 240000, pttt: 'Chuyển khoản', chu: 'NV001', ca: null, dt: '2026-11-22 10:45:00', note: 'Khách mua sỉ đồ 2hand chuyển khoản QR' },
    { id: 'TL20261201', ord: 'DG_QH_DATL_03', ht: 'Từ thiện', mota: 'Mền mỏng & quần áo thường gửi Mái ấm Đức Sơn (TP. Huế)', gia: 0, pttt: null, chu: 'NV001', ca: null, dt: '2026-12-05 16:00:00', note: 'Có biên bản bàn giao từ thiện tại Thủy Xuân, TP. Huế' }
  );

  // 10. Today 2026-12-18 Live Operational Orders (đầy đủ mọi trạng thái POS để demo/test)
  const todayOrders = [
    // 2 đơn sáng đã thanh toán tiền mặt -> CLV_HOMNAY_S
    { id: 'DG_TODAY_01', kh: 'KH0001', tao: dtSql(todayIso, 7, 35, 10), hen: dtSql(todayIso, 11, 30, 0), tra: dtSql(todayIso, 11, 15, 20), ttDon: 'Đã trả hàng', ttTT: 'Đã thanh toán', pttt: 'Tiền mặt', tgTT: dtSql(todayIso, 11, 15, 20), nv: 'NV002', ca: 'CLV_HOMNAY_S', km: null, giam: 0, diem: 0, items: [{ svc: SERVICES[2], qty: 3.5 }], note: 'Áo quần thường - khách quen sáng' },
    { id: 'DG_TODAY_02', kh: 'KH0003', tao: dtSql(todayIso, 8, 20, 45), hen: dtSql(todayIso, 12, 0, 0), tra: dtSql(todayIso, 11, 40, 12), ttDon: 'Đã trả hàng', ttTT: 'Đã thanh toán', pttt: 'Tiền mặt', tgTT: dtSql(todayIso, 11, 40, 12), nv: 'NV002', ca: 'CLV_HOMNAY_S', km: null, giam: 0, diem: 0, items: [{ svc: SERVICES[0], qty: 2.2 }, { svc: SERVICES[9], qty: 2 }], note: 'Khách vãng lai không SĐT - không tích điểm' },
    // 1 đơn sáng đã thanh toán CK có áp mã THAPDIEM15 & đổi 200 điểm
    { id: 'DG_TODAY_03', kh: 'KH0002', tao: dtSql(todayIso, 9, 45, 0), hen: dtSql(todayIso, 13, 30, 0), tra: dtSql(todayIso, 11, 50, 0), ttDon: 'Đã trả hàng', ttTT: 'Đã thanh toán', pttt: 'Chuyển khoản', tgTT: dtSql(todayIso, 11, 50, 0), nv: 'NV002', ca: 'CLV_HOMNAY_S', km: 'KM001', giam: 15000, diem: 200, items: [{ svc: SERVICES[7], qty: 4.0 }], note: 'Áp mã THAPDIEM15 + khách yêu cầu đổi 200 điểm' },
    // 1 đơn chiều đã thanh toán tiền mặt -> CLV_HOMNAY_C (ca Đang mở)
    { id: 'DG_TODAY_04', kh: 'KH0015', tao: dtSql(todayIso, 12, 25, 18), hen: dtSql(todayIso, 16, 0, 0), tra: dtSql(todayIso, 15, 20, 5), ttDon: 'Đã trả hàng', ttTT: 'Đã thanh toán', pttt: 'Tiền mặt', tgTT: dtSql(todayIso, 15, 20, 5), nv: 'NV003', ca: 'CLV_HOMNAY_C', km: null, giam: 0, diem: 0, items: [{ svc: SERVICES[3], qty: 3.0 }], note: 'Giặt nhanh lấy trong chiều' },
    // 1 đơn đang chờ trả hàng chưa thanh toán (sẵn sàng bấm Thanh toán)
    { id: 'DG_TODAY_05', kh: 'KH0001', tao: dtSql(todayIso, 13, 10, 0), hen: dtSql(todayIso, 18, 0, 0), tra: null, ttDon: 'Chờ trả hàng', ttTT: 'Chưa thanh toán', pttt: null, tgTT: null, nv: 'NV003', ca: null, km: null, giam: 0, diem: 0, items: [{ svc: SERVICES[2], qty: 4.2 }, { svc: SERVICES[11], qty: 1 }], note: 'Đã cân đủ Kg, chờ khách tới lấy & thanh toán' },
    // 1 đơn đang Tiếp nhận chưa cân (SoLuong = 0) để demo quy trình cân sau giặt!
    { id: 'DG_TODAY_06', kh: 'KH0002', tao: dtSql(todayIso, 14, 40, 22), hen: dtSql(todayIso, 19, 30, 0), tra: null, ttDon: 'Tiếp nhận', ttTT: 'Chưa thanh toán', pttt: null, tgTT: null, nv: 'NV003', ca: null, km: null, giam: 0, diem: 0, items: [{ svc: SERVICES[2], qty: 0 }, { svc: SERVICES[9], qty: 2 }], note: 'Áo quần chờ cân sau giặt; là hơi 2 sơ mi' },
    // 1 đơn đang giặt
    { id: 'DG_TODAY_07', kh: 'KH0016', tao: dtSql(todayIso, 15, 5, 11), hen: dtSql(todayIso, 20, 0, 0), tra: null, ttDon: 'Đang giặt', ttTT: 'Chưa thanh toán', pttt: null, tgTT: null, nv: 'NV003', ca: null, km: null, giam: 0, diem: 0, items: [{ svc: SERVICES[7], qty: 0 }], note: 'Chăn dày 2 lớp đang giặt lồng số 3' },
    // 1 đơn đang sấy/là có giao trả tận nơi COD chờ Shipper NV006 giao
    { id: 'DG_TODAY_08', kh: 'KH0017', tao: dtSql(todayIso, 13, 50, 0), hen: dtSql(todayIso, 18, 30, 0), tra: null, ttDon: 'Đang sấy/là', ttTT: 'Chưa thanh toán', pttt: null, tgTT: null, nv: 'NV003', ca: null, km: null, giam: 0, diem: 0, items: [{ svc: SERVICES[2], qty: 3.8 }], note: 'Giao tận nơi chiều nay thu hộ COD' },
  ];

  for (const t of todayOrders) {
    const svcTot = t.items.reduce((s, it) => s + calcLine(it.svc, it.qty), 0);
    const shipFee = t.id === 'DG_TODAY_08' ? 20000 : 0;
    const finalPay = Math.max(0, svcTot + shipFee - t.giam - t.diem * 10);
    if (t.km === 'KM001') promos[0].used += 1;
    if (t.pttt === 'Tiền mặt' && t.ca === 'CLV_HOMNAY_S') clvTodayS.theoSo += finalPay;
    if (t.pttt === 'Tiền mặt' && t.ca === 'CLV_HOMNAY_C') clvTodayC.theoSo += finalPay;

    orders.push({
      id: t.id, tao: t.tao, hen: t.hen, tra: t.tra, ttDon: t.ttDon, ttTT: t.ttTT, pttt: t.pttt, tgTT: t.tgTT,
      note: t.note, kh: t.kh, nv: t.nv, ca: t.ca, track: generateTrackingCode(rng, usedTrack),
      idem: `IDEM_${t.id}`, km: t.km, giam: t.giam, diemDung: t.diem, svcTotal: svcTot, finalPay, isB2B: false,
    });
    for (const it of t.items) {
      orderDetails.push({ ordId: t.id, dv: it.svc.code, qty: it.qty, price: it.svc.price, minFee: it.svc.minFee });
    }
    if (t.id === 'DG_TODAY_08') {
      const khObj = b2cCustomers.find((c) => c.id === t.kh);
      deliveries.push({
        id: 'GN_TODAY_01', loai: 'Giao trả tận nơi',
        addr: khObj.addr || '24 Lê Lợi, Vĩnh Ninh, TP. Huế',
        phone: khObj.phone || '0905112233',
        hen: dtSql(todayIso, 18, 30, 0), phi: 20000, cod: finalPay,
        tt: 'Đang thực hiện', capNhat: dtSql(todayIso, 16, 40, 0),
        note: 'Gọi trước khi tới cổng chung cư', ordId: t.id, shipper: 'NV006',
      });
    }
  }

  // Reconcile shift actual cash: ~93% exact match, ~7% small shortage (-5k / -10k / -20k) for payroll deduction demo
  for (const s of shifts) {
    if (s.ttChot === 'Đã đối soát') {
      if (s.theoSo >= 30000 && rng.next() < 0.06) {
        const diff = rng.pick([-5000, -10000, -20000]);
        s.thucNhan = Math.max(0, s.theoSo + diff);
        s.note = s.note ? `${s.note}; Thiếu két ${Math.abs(diff).toLocaleString('vi-VN')}đ khi kiểm đếm` : `Thiếu két ${Math.abs(diff).toLocaleString('vi-VN')}đ khi bàn giao`;
      } else {
        s.thucNhan = s.theoSo;
      }
    } else if (s.ttChot === 'Đã chốt ca') {
      s.thucNhan = s.theoSo;
    }
  }

  // 11. Inventory Imports (12 months balanced + 1 pending) & Usage
  const imports = [];
  const importDetails = [];
  const usages = [];
  const importedTotals = new Map();
  const addImport = (id, dt, ncc, tt, items) => {
    imports.push({ id, dt, tt, ncc });
    for (const it of items) {
      importDetails.push({ vt: it.vt, pn: id, qty: it.qty, price: it.price });
      if (tt === 'Đã duyệt') importedTotals.set(it.vt, (importedTotals.get(it.vt) || 0) + it.qty);
    }
  };

  for (let m = 1; m <= 12; m += 1) {
    const ym = `2026-${pad2(m)}`;
    const tag = `26${pad2(m)}`;
    addImport(`PN${tag}01`, `${ym}-03 09:25:00`, 'NCC01', 'Đã duyệt', [
      { vt: 'VT001', qty: rng.int(10, 14), price: 145000 },
      { vt: 'VT002', qty: rng.int(7, 10), price: 135000 },
      { vt: 'VT003', qty: rng.int(3, 5), price: 48000 },
    ]);
    addImport(`PN${tag}02`, `${ym}-12 14:15:00`, 'NCC02', 'Đã duyệt', [
      { vt: 'VT004', qty: rng.int(9, 13), price: 52000 },
      { vt: 'VT005', qty: rng.int(4, 6), price: 95000 },
    ]);
    if (m < 12) {
      addImport(`PN${tag}03`, `${ym}-22 10:40:00`, 'NCC03', 'Đã duyệt', [
        { vt: 'VT006', qty: rng.int(5, 8), price: 35000 },
        { vt: 'VT007', qty: rng.int(3, 5), price: 65000 },
      ]);
    }
  }
  // 1 phiếu nhập đang Chờ duyệt ngày 18/12/2026
  addImport('PN_CHO_DUYET_01', dtSql(todayIso, 10, 15, 0), 'NCC01', 'Chờ duyệt', [
    { vt: 'VT001', qty: 10, price: 145000 },
    { vt: 'VT002', qty: 8, price: 135000 },
  ]);

  let sdSeq = 1;
  for (const [vt, totalQty] of importedTotals.entries()) {
    let rem = totalQty;
    while (rem > 0) {
      const q = rem <= 2 ? rem : rng.int(1, Math.min(3, rem));
      rem -= q;
      const d = rng.pick(histDates);
      usages.push({ id: `SD${String(sdSeq++).padStart(5, '0')}`, vt, qty: q, dt: dtSql(d, rng.int(8, 20), rng.int(0, 59), rng.int(0, 59)), nv: rng.pick(posStaff) });
    }
  }
  usages.sort((a, b) => a.dt.localeCompare(b.dt));

  // 12. Compensation Incidents (4 sự cố: 2 Đã bồi thường, 1 Đã duyệt, 1 Chờ duyệt — tất cả <= 10x TongTienDichVu)
  const paidB2C = orders.filter((o) => !o.isB2B && o.ttTT === 'Đã thanh toán' && o.svcTotal >= 50000);
  const incidents = [
    { id: 'SC20260401', ord: paidB2C[40].id, hangMuc: 'Áo sơ mi trắng bị lem màu nhẹ ở cổ áo', nguyenNhan: 'Sót phụ kiện kim loại trong mẻ giặt chung', tien: 120000, dt: '2026-04-18 15:20:00', tt: 'Đã bồi thường' },
    { id: 'SC20260801', ord: paidB2C[Math.floor(paidB2C.length * 0.55)].id, hangMuc: 'Vỏ gối cotton bị sờn rách mép khóa kéo', nguyenNhan: 'Khóa kéo bị kẹt trong lồng sấy nhiệt cao', tien: 150000, dt: '2026-08-22 10:45:00', tt: 'Đã bồi thường' },
    { id: 'SC20261101', ord: paidB2C[Math.floor(paidB2C.length * 0.85)].id, hangMuc: 'Thất lạc 1 đôi tất len trong giỏ đồ', nguyenNhan: 'Nhầm túi phân loại ca tối đông khách', tien: 80000, dt: '2026-11-19 19:10:00', tt: 'Đã duyệt' },
    { id: 'SC20261201', ord: 'DG_TODAY_01', hangMuc: 'Khuy áo khoác bị nứt nhẹ sau khi sấy', nguyenNhan: 'Khuy nhựa giòn gặp nhiệt, chờ Chủ tiệm duyệt đền bù', tien: 60000, dt: dtSql(todayIso, 11, 30, 0), tt: 'Chờ duyệt' },
  ];

  // 13. Online Bookings (DATLICHONLINE: 6 Đã xác nhận + 1 Đã hủy + 3 Chờ xác nhận 18-19/12)
  const confirmedPool = paidB2C.slice(-30, -20);
  const bookings = [];
  for (let i = 0; i < 6; i += 1) {
    const o = confirmedPool[i];
    const khObj = b2cCustomers.find((c) => c.id === o.kh);
    bookings.push({
      id: `DL202612${pad2(i + 1)}`,
      ten: khObj.name,
      sdt: khObj.phone || '0905234871',
      addr: khObj.addr || generateHueAddress(rng),
      hen: o.tao,
      nhom: 'Áo quần + Chăn ga',
      note: 'Đặt qua Cổng Khách hàng /portal',
      tt: 'Đã xác nhận',
      ordId: o.id,
      nv: 'NV002',
      tao: o.tao,
      cn: o.tao,
    });
  }
  bookings.push(
    { id: 'DL20261207', ten: 'Trương Minh Khoa', sdt: '0935619284', addr: '42 Phan Chu Trinh, Phước Vĩnh, TP. Huế', hen: '2026-12-16 14:00:00', nhom: 'Chăn ga', note: 'Khách báo hủy do về quê đột xuất', tt: 'Đã hủy', ordId: null, nv: 'NV003', tao: '2026-12-15 20:10:00', cn: '2026-12-16 09:00:00' },
    { id: 'DL20261208', ten: 'Hồ Ngọc Bích', sdt: '0914728391', addr: 'P804 Chung cư The Manor Crown, Xuân Phú, TP. Huế', hen: '2026-12-18 18:30:00', nhom: 'Áo quần + Là hơi sơ mi', note: 'Gọi trước khi tới sảnh B', tt: 'Chờ xác nhận', ordId: null, nv: null, tao: '2026-12-18 15:20:00', cn: '2026-12-18 15:20:00' },
    { id: 'DL20261209', ten: 'Nguyễn Đình Quân', sdt: '0983519462', addr: 'Số 14 Kiệt 68 Đống Đa, Phú Nhuận, TP. Huế', hen: '2026-12-19 08:30:00', nhom: 'Chăn ga dày (2 cái)', note: 'Sấy thật khô giúp mình nhé', tt: 'Chờ xác nhận', ordId: null, nv: null, tao: '2026-12-18 16:05:00', cn: '2026-12-18 16:05:00' },
    { id: 'DL20261210', ten: 'Lê Thảo Vy', sdt: '0779462813', addr: 'Phòng 305 KTX ĐH Y Dược Huế, Vĩnh Ninh, TP. Huế', hen: '2026-12-19 14:00:00', nhom: 'Áo quần sinh viên (~5kg)', note: 'Nhờ shipper gọi trước 10 phút', tt: 'Chờ xác nhận', ordId: null, nv: null, tao: '2026-12-18 16:45:00', cn: '2026-12-18 16:45:00' }
  );

  // 14. Service Reviews (DANHGIADICHVU: 28 đánh giá trải đều 2026)
  const reviews = [];
  const reviewPool = rng.shuffle(paidB2C).slice(0, 28);
  for (let i = 0; i < reviewPool.length; i += 1) {
    const o = reviewPool[i];
    const sao = i < 20 ? 5 : i < 26 ? 4 : 3;
    reviews.push({
      id: `DGIA${String(i + 1).padStart(4, '0')}`,
      ordId: o.id,
      sao,
      tags: rng.pick(REVIEW_TAGS),
      cmt: sao === 3 ? REVIEW_COMMENTS[REVIEW_COMMENTS.length - 1] : rng.pick(REVIEW_COMMENTS.slice(0, -1)),
      dt: o.tgTT,
    });
  }

  // 15. Operating Expenses (CHIPHIVANHANH: 12 tháng vận hành — lương T1..T11 sẽ tự đổ trực tiếp từ vw_BangLuongThang!)
  const expenses = [];
  let cpSeq = 1;
  for (let m = 1; m <= 12; m += 1) {
    const ym = `2026-${pad2(m)}`;
    const isRainy = m <= 2 || m >= 9;
    expenses.push(
      { id: `CP${String(cpSeq++).padStart(5, '0')}`, nhom: 'Mặt bằng', ten: `Tiền thuê mặt bằng cửa hàng tháng ${pad2(m)}/2026`, tien: 8500000, ngay: `${ym}-05`, pttt: 'Chuyển khoản', ct: `MB-2026${pad2(m)}`, note: 'Mặt bằng trung tâm TP. Huế', nv: 'NV001' },
      { id: `CP${String(cpSeq++).padStart(5, '0')}`, nhom: 'Điện', ten: `Hóa đơn điện 3 pha máy giặt sấy tháng ${pad2(m)}/2026`, tien: (isRainy ? rng.int(42, 54) : rng.int(30, 40)) * 100000, ngay: `${ym}-15`, pttt: 'Chuyển khoản', ct: `EVN-2026${pad2(m)}`, note: 'Điện lực Thừa Thiên Huế', nv: 'NV001' },
      { id: `CP${String(cpSeq++).padStart(5, '0')}`, nhom: 'Nước', ten: `Tiền nước máy HueWACO tháng ${pad2(m)}/2026`, tien: rng.int(11, 17) * 100000, ngay: `${ym}-15`, pttt: 'Chuyển khoản', ct: `WACO-2026${pad2(m)}`, note: 'Cấp nước Thừa Thiên Huế', nv: 'NV001' }
    );
    if (m % 2 === 0) {
      expenses.push({ id: `CP${String(cpSeq++).padStart(5, '0')}`, nhom: 'Bảo trì máy', ten: `Vệ sinh lồng giặt & kiểm tra dây curoa máy sấy T${pad2(m)}`, tien: rng.int(6, 14) * 100000, ngay: `${ym}-16`, pttt: 'Tiền mặt', ct: `BT-2026${pad2(m)}`, note: 'Bảo trì định kỳ 2 tháng/lần', nv: 'NV001' });
    }
    if (m % 3 === 0 || m === 12) {
      expenses.push({ id: `CP${String(cpSeq++).padStart(5, '0')}`, nhom: 'Marketing', ten: `Chạy quảng cáo Facebook/Zalo khu vực ĐH Huế T${pad2(m)}`, tien: rng.int(8, 15) * 100000, ngay: `${ym}-10`, pttt: 'Chuyển khoản', ct: `MKT-2026${pad2(m)}`, note: 'Thu hút khách sinh viên & hộ gia đình Huế', nv: 'NV001' });
    }
  }

  // --------------------------------------------------------------------------
  // Assemble SQL Script
  // --------------------------------------------------------------------------
  const lines = [];
  lines.push('-- ============================================================================');
  lines.push('-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)');
  lines.push(`-- FILE 07: DỮ LIỆU MẪU THỰC TẾ ĐỦ 26/26 BẢNG (${opts.startDate} -> ${opts.endDate})`);
  lines.push('-- Sinh tự động bởi skill: evo-realistic-seed-generator');
  lines.push('-- ============================================================================');
  lines.push('USE [EVO_Laundry];');
  lines.push('GO');
  lines.push('SET NOCOUNT ON;');
  lines.push('SET ANSI_NULLS ON;');
  lines.push('SET QUOTED_IDENTIFIER ON;');
  lines.push('GO\n');

  // Tắt tạm trigger audit đại trà trong quá trình nạp hàng nghìn đơn lịch sử
  lines.push("EXEC sys.sp_set_session_context @key = N'SkipAuditLog', @value = 1;");
  lines.push("EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV001';");
  lines.push('GO\n');

  // 1. NHOMDICHVU
  lines.push('-- 1. NHOMDICHVU (3 nhóm chuẩn BCNF)');
  lines.push('INSERT INTO dbo.NHOMDICHVU (NhomDichVu, DonViTinh) VALUES');
  lines.push("(N'Áo quần', N'Kg'),\n(N'Chăn ga', N'Kg'),\n(N'Là hơi', N'Chiếc');\nGO\n");

  // 2. DICHVU
  lines.push('-- 2. DICHVU (14 dịch vụ chuẩn Bảng giá EVO Laundry 10/07/2025)');
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.DICHVU (MaDichVu, NhomDichVu, TenDichVu, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung) VALUES',
    SERVICES.map((s) => `(${sqlV(s.code)}, ${sqlN(s.group)}, ${sqlN(s.name)}, ${s.price}, ${s.minFee}, '2025-07-10', N'Đang áp dụng')`)
  );

  // 3. CA
  lines.push('-- 3. CA (3 khung ca chuẩn 07:00 - 22:00)');
  lines.push('INSERT INTO dbo.CA (MaCa, TenCa, GioBatDau, GioKetThuc) VALUES');
  lines.push("('CA_SANG', N'Ca Sáng', '07:00:00', '12:00:00'),\n('CA_CHIEU', N'Ca Chiều', '12:00:00', '17:00:00'),\n('CA_TOI', N'Ca Tối', '17:00:00', '22:00:00');\nGO\n");

  // 4. NHANVIEN
  lines.push("-- 4. NHANVIEN (6 nhân sự TP. Huế, bcrypt '123456', kèm cấu hình lương 4 tham số)");
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.NHANVIEN (MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, MatKhau, VaiTro, TrangThaiLamViec, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip) VALUES',
    staff.map((s) => `(${sqlV(s.id)}, ${sqlN(s.name)}, ${sqlV(s.phone)}, ${sqlV(s.cccd)}, ${sqlV(s.user)}, '${BCRYPT_123456}', ${sqlN(s.role)}, N'Đang làm việc', ${s.lcb}, ${s.ca}, ${s.hhDon.toFixed(2)}, ${s.hhShip})`)
  );

  // 5. KHACHHANG (B2C + B2B)
  const allCustomers = [...b2cCustomers, ...b2bCustomers];
  lines.push(`-- 5. KHACHHANG (${b2cCustomers.length} khách B2C gồm khách vãng lai SoDienThoai=NULL + ${b2bCustomers.length} đối tác B2B Huế)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu, LoaiKhachHang, MaSoThue, Email, DiemTichLuy) VALUES',
    allCustomers.map((c) => `(${sqlV(c.id)}, ${sqlN(c.name)}, ${sqlV(c.phone)}, ${sqlN(c.addr)}, ${sqlN(c.note)}, ${sqlN(c.loai)}, ${sqlV(c.mst)}, ${sqlV(c.email)}, 0)`)
  );

  // 6. VATTU & 7. NHACUNGCAP
  lines.push('-- 6. VATTU (7 vật tư tiêu hao — có VT002 & VT007 ở ngưỡng cảnh báo tồn tối thiểu)');
  lines.push('INSERT INTO dbo.VATTU (MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu) VALUES');
  lines.push("('VT001', N'Nước giặt công nghiệp chuyên dụng', N'Can 3.6L', 8.00, 3.00),");
  lines.push("('VT002', N'Nước xả vải hương hoa thiên nhiên', N'Can 3.5L', 3.00, 3.00),");
  lines.push("('VT003', N'Dung dịch tẩy điểm cổ áo',          N'Chai 1L',  6.00, 2.00),");
  lines.push("('VT004', N'Túi nilon đóng gói đồ giặt',        N'Kg',       12.00, 4.00),");
  lines.push("('VT005', N'Giấy in nhiệt hóa đơn K80',         N'Cuộn',     14.00, 5.00),");
  lines.push("('VT006', N'Móc treo áo sơ mi & vest',          N'Chục cái', 18.00, 5.00),");
  lines.push("('VT007', N'Dung dịch vệ sinh lồng giặt',       N'Chai 1L',  2.00, 3.00);\nGO\n");

  lines.push('-- 7. NHACUNGCAP (3 nhà cung cấp tại TP. Huế)');
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai, DiaChi, GhiChu) VALUES',
    suppliers.map((n) => `(${sqlV(n.id)}, ${sqlN(n.name)}, ${sqlV(n.phone)}, ${sqlN(n.addr)}, ${sqlN(n.note)})`)
  );

  // 8. KHUYENMAI
  lines.push('-- 8. KHUYENMAI (5 chương trình mã giảm giá B2C)');
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.KHUYENMAI (MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa, DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc, GioiHanLuot, DaSuDung, TrangThai) VALUES',
    promos.map((p) => `(${sqlV(p.id)}, ${sqlV(p.code)}, ${sqlN(p.name)}, ${sqlN(p.loai)}, ${p.val}, ${p.max === null ? 'NULL' : p.max}, ${p.minOrd}, ${sqlV(p.gbd)}, ${sqlV(p.gkt)}, '${p.bd}', '${p.kt}', ${p.limit === null ? 'NULL' : p.limit}, ${p.used}, ${sqlN(p.tt)})`)
  );

  // 9. HOPDONGB2B
  lines.push('-- 9. HOPDONGB2B (5 hợp đồng đối tác doanh nghiệp tại TP. Huế)');
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.HOPDONGB2B (MaHopDong, MaKhachHang, SoHopDong, TenDonVi, LoaiDoiTac, NguoiDaiDien, SoDienThoaiLienHe, TyLeChietKhau, ChuKyDoiSoat, NgayChotSo, HanMucCongNo, NgayBatDau, NgayKetThuc, TrangThaiHopDong, GhiChu, ThoiDiemTao) VALUES',
    b2bContracts.map((h) => `(${sqlV(h.id)}, ${sqlV(h.kh)}, ${sqlV(h.so)}, ${sqlN(h.ten)}, ${sqlN(h.loai)}, ${sqlN(h.dd)}, ${sqlV(h.sdt)}, ${h.ck.toFixed(2)}, ${sqlN(h.chuKy)}, ${h.ngayChot}, ${h.hanMuc}, '${h.bd}', '${h.kt}', ${sqlN(h.tt)}, ${sqlN(h.note)}, '${h.bd} 08:30:00')`)
  );

  // 10. CALAMVIEC
  lines.push(`-- 10. CALAMVIEC (${shifts.length} phiên ca két quầy + chấm công Shipper từ ${opts.startDate} tới ${opts.endDate})`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, MaCa, MaNhanVien, GioVao, GioRa, TrangThaiCong, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, GhiChu) VALUES',
    shifts.map((s) => `(${sqlV(s.id)}, '${s.date}', ${sqlV(s.ca)}, ${sqlV(s.staff)}, ${sqlV(s.gioVao)}, ${sqlV(s.gioRa)}, ${sqlN(s.ttCong)}, ${s.theoSo}, ${s.thucNhan === null ? 'NULL' : s.thucNhan}, ${sqlV(s.banGiao)}, ${sqlN(s.ttChot)}, ${sqlN(s.note)})`)
  );

  // 11. DONGIATSAY (chèn trước DONGIATB2B, tạm đặt TrangThaiThanhToan='Chưa thanh toán' với đơn B2B đang ghi nợ? Không! DONGIATB2B cần DONGIATSAY trước, còn trg_DonGiat_ToanVenNghiepVu chặn Ghi nợ B2B nếu chưa có DONGIATB2B!
  // -> Chèn đơn B2B với TrangThaiThanhToan=N'Chưa thanh toán' tạm, gắn DONGIATB2B, rồi UPDATE sang N'Ghi nợ B2B' cho đơn chưa thanh toán!)
  lines.push(`-- 11. DONGIATSAY (${orders.length} đơn B2C, B2B, đồ tồn 6 mốc & đơn ngày ${opts.endDate})`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec, MaTraCuu, MaIdempotency, MaKhuyenMai, SoTienGiam, DiemSuDung) VALUES',
    orders.map((o) => {
      const initTT = o.isB2B && o.ttTT === 'Ghi nợ B2B' ? 'Chưa thanh toán' : o.ttTT;
      const initPTTT = o.isB2B && o.ttTT === 'Ghi nợ B2B' ? null : o.pttt;
      return `(${sqlV(o.id)}, ${sqlV(o.tao)}, ${sqlV(o.hen)}, ${sqlV(o.tra)}, ${sqlN(o.ttDon)}, ${sqlN(initTT)}, ${sqlN(initPTTT)}, ${sqlV(o.tgTT)}, ${sqlN(o.note)}, ${sqlV(o.kh)}, ${sqlV(o.nv)}, ${sqlV(o.ca)}, ${sqlV(o.track)}, ${sqlV(o.idem)}, ${sqlV(o.km)}, ${o.giam}, ${o.diemDung})`;
    })
  );

  // 12. DONGIATB2B (gắn TRƯỚC CHITIETDONGIAT theo trg_DonGiatB2B_ToanVen!)
  lines.push(`-- 12. DONGIATB2B (${b2bOrderLinks.length} liên kết đơn giặt B2B)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.DONGIATB2B (MaDonGiat, MaHopDong) VALUES',
    b2bOrderLinks.map((l) => `(${sqlV(l.ordId)}, ${sqlV(l.hdId)})`)
  );

  // Cập nhật lại trạng thái Ghi nợ B2B sau khi DONGIATB2B đã tồn tại
  const b2bDebtIds = orders.filter((o) => o.isB2B && o.ttTT === 'Ghi nợ B2B').map((o) => sqlV(o.id));
  if (b2bDebtIds.length > 0) {
    lines.push('-- Kích hoạt trạng thái Ghi nợ B2B cho các đơn B2B chưa tất toán');
    lines.push(`UPDATE dbo.DONGIATSAY SET TrangThaiThanhToan = N'Ghi nợ B2B', PhuongThucThanhToan = N'Ghi nợ B2B' WHERE MaDonGiat IN (${b2bDebtIds.join(', ')});\nGO\n`);
  }

  // 13. CHITIETDONGIAT
  lines.push(`-- 13. CHITIETDONGIAT (${orderDetails.length} dòng chi tiết kèm snapshot DonGiaApDung & MucGiaToiThieuApDung)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES',
    orderDetails.map((d) => `(${sqlV(d.ordId)}, ${sqlV(d.dv)}, ${d.qty.toFixed(2)}, ${d.price}, ${d.minFee})`)
  );

  // 14. YEUCAUGIAONHAN
  lines.push(`-- 14. YEUCAUGIAONHAN (${deliveries.length} lượt giao nhận tận nơi)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien) VALUES',
    deliveries.map((g) => `(${sqlV(g.id)}, ${sqlN(g.loai)}, ${sqlN(g.addr)}, ${sqlV(g.phone)}, ${sqlV(g.hen)}, ${g.phi}, ${g.cod}, ${sqlN(g.tt)}, ${sqlV(g.capNhat)}, ${sqlN(g.note)}, ${sqlV(g.ordId)}, ${sqlV(g.shipper)})`)
  );

  // 15. BANGKECONGNOB2B & 16. CHITIETBANGKEB2B
  lines.push(`-- 15. BANGKECONGNOB2B (${b2bStatements.length} bảng kê đối soát công nợ B2B T1..T11/2026)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.BANGKECONGNOB2B (MaBangKe, MaHopDong, TuNgay, DenNgay, SoDonTrongKy, TongTienDichVu, TongPhiGiaoNhan, HanThanhToan, ThoiDiemChot, MaNhanVienChot, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, MaCaLamViec, MaNhanVienThu, GhiChu) VALUES',
    b2bStatements.map((b) => `(${sqlV(b.id)}, ${sqlV(b.hdId)}, '${b.tu}', '${b.den}', ${b.soDon}, ${b.totDV}, ${b.totGN}, '${b.hanTT}', ${sqlV(b.chotDt)}, ${sqlV(b.nvChot)}, ${sqlN(b.ttTT)}, ${sqlN(b.pttt)}, ${sqlV(b.tgTT)}, ${sqlV(b.ca)}, ${sqlV(b.nvThu)}, ${sqlN(b.note)})`)
  );

  lines.push(`-- 16. CHITIETBANGKEB2B (${b2bStatementDetails.length} liên kết đơn B2B -> bảng kê)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.CHITIETBANGKEB2B (MaDonGiat, MaBangKe) VALUES',
    b2bStatementDetails.map((d) => `(${sqlV(d.ordId)}, ${sqlV(d.bkId)})`)
  );

  // 17. SUCOBOITHUONG
  lines.push('-- 17. SUCOBOITHUONG (4 hồ sơ sự cố bồi thường hợp lệ <= 10x phí dịch vụ)');
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.SUCOBOITHUONG (MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, ThoiDiemGhiNhan, TrangThaiXuLy, MaDonGiat) VALUES',
    incidents.map((s) => `(${sqlV(s.id)}, ${sqlN(s.hangMuc)}, ${sqlN(s.nguyenNhan)}, ${s.tien}, ${sqlV(s.dt)}, ${sqlN(s.tt)}, ${sqlV(s.ord)})`)
  );

  // 18. PHIEUNHAPVATTU + 19. CHITIETPHIEUNHAP (nhập với Chờ duyệt rồi duyệt hàng loạt để trigger cộng tồn kho) + 20. SUDUNGVATTU
  lines.push(`-- 18 & 19. PHIEUNHAPVATTU & CHITIETPHIEUNHAP (${imports.length} phiếu nhập kho; 1 phiếu Chờ duyệt ngày ${opts.endDate})`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap) VALUES',
    imports.map((p) => `(${sqlV(p.id)}, ${sqlV(p.dt)}, N'Chờ duyệt', ${sqlV(p.ncc)})`)
  );
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap) VALUES',
    importDetails.map((d) => `(${sqlV(d.vt)}, ${sqlV(d.pn)}, ${d.qty.toFixed(2)}, ${d.price})`)
  );
  lines.push("-- Duyệt toàn bộ phiếu nhập lịch sử (Trigger tự động cộng VATTU.SoLuongTon)");
  lines.push("UPDATE dbo.PHIEUNHAPVATTU SET TrangThaiDuyet = N'Đã duyệt' WHERE MaPhieuNhap <> 'PN_CHO_DUYET_01';\nGO\n");

  lines.push(`-- 20. SUDUNGVATTU (${usages.length} lượt xuất dùng cân bằng tồn kho)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien) VALUES',
    usages.map((u) => `(${sqlV(u.id)}, ${u.qty.toFixed(2)}, ${sqlV(u.dt)}, ${sqlV(u.vt)}, ${sqlV(u.nv)})`)
  );

  // 21. NHATKYTHAOTAC (chèn TRƯỚC THANHLYDOTON để thỏa trigger kiểm tra 3 ngày liên hệ!)
  lines.push(`-- 21. NHATKYTHAOTAC (${auditLogs.length} bản ghi bằng chứng liên hệ quá hạn & kiểm toán)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien) VALUES',
    auditLogs.map((a) => `(${sqlV(a.dt)}, ${sqlN(a.act)}, ${sqlN(a.obj)}, ${sqlN(a.detail)}, ${sqlV(a.nv)})`)
  );

  // 22. GIAHANLUUKHO
  lines.push(`-- 22. GIAHANLUUKHO (${storageExts.length} phiếu gia hạn lưu kho)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.GIAHANLUUKHO (MaGiaHan, MaDonGiat, TuNgay, DenNgay, PhiLuuKho, PhuongThucThanhToan, TrangThaiThanhToan, KenhYeuCau, ThoiDiemTao, MaCaLamViec, MaNhanVien, GhiChu) VALUES',
    storageExts.map((g) => `(${sqlV(g.id)}, ${sqlV(g.ord)}, '${g.tu}', '${g.den}', ${g.phi}, ${sqlN(g.pttt)}, ${sqlN(g.tt)}, ${sqlN(g.kenh)}, ${sqlV(g.tao)}, ${sqlV(g.ca)}, ${sqlV(g.nv)}, ${sqlN(g.note)})`)
  );

  // 23. THANHLYDOTON
  lines.push(`-- 23. THANHLYDOTON (${clearances.length} biên bản xử lý đồ tồn quá 1 năm bởi Chủ tiệm)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.THANHLYDOTON (MaThanhLy, MaDonGiat, HinhThucXuLy, MoTaDoTon, GiaThanhLy, PhuongThucThanhToan, MaChuTiem, MaCaLamViec, ThoiDiemXuLy, GhiChu) VALUES',
    clearances.map((t) => `(${sqlV(t.id)}, ${sqlV(t.ord)}, ${sqlN(t.ht)}, ${sqlN(t.mota)}, ${t.gia}, ${sqlN(t.pttt)}, ${sqlV(t.chu)}, ${sqlV(t.ca)}, ${sqlV(t.dt)}, ${sqlN(t.note)})`)
  );

  // 24. DATLICHONLINE
  lines.push(`-- 24. DATLICHONLINE (${bookings.length} yêu cầu đặt lịch online qua /portal)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.DATLICHONLINE (MaDatLich, HoTenKhach, SoDienThoai, DiaChiLayDo, ThoiGianHenLay, NhomDichVuDuKien, GhiChu, TrangThaiDatLich, MaDonGiat, MaNhanVienXuLy, ThoiDiemTao, ThoiDiemCapNhat) VALUES',
    bookings.map((b) => `(${sqlV(b.id)}, ${sqlN(b.ten)}, ${sqlV(b.sdt)}, ${sqlN(b.addr)}, ${sqlV(b.hen)}, ${sqlN(b.nhom)}, ${sqlN(b.note)}, ${sqlN(b.tt)}, ${sqlV(b.ordId)}, ${sqlV(b.nv)}, ${sqlV(b.tao)}, ${sqlV(b.cn)})`)
  );

  // 25. DANHGIADICHVU
  lines.push(`-- 25. DANHGIADICHVU (${reviews.length} đánh giá dịch vụ từ khách hàng)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.DANHGIADICHVU (MaDanhGia, MaDonGiat, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia) VALUES',
    reviews.map((r) => `(${sqlV(r.id)}, ${sqlV(r.ordId)}, ${r.sao}, ${sqlN(r.tags)}, ${sqlN(r.cmt)}, ${sqlV(r.dt)})`)
  );

  // 26. CHIPHIVANHANH (chi phí vận hành 12 tháng + tự động đổ chi trả lương T1..T11/2026 từ vw_BangLuongThang!)
  lines.push(`-- 26. CHIPHIVANHANH (${expenses.length} khoản chi vận hành T1..T12/2026 + tự động chốt chi trả lương T1..T11/2026)`);
  pushChunkedInserts(
    lines,
    'INSERT INTO dbo.CHIPHIVANHANH (MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi, PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan, ThoiDiemTao) VALUES',
    expenses.map((e) => `(${sqlV(e.id)}, ${sqlN(e.nhom)}, ${sqlN(e.ten)}, ${e.tien}, '${e.ngay}', ${sqlN(e.pttt)}, ${sqlV(e.ct)}, ${sqlN(e.note)}, ${sqlV(e.nv)}, '${e.ngay} 16:00:00')`)
  );

  // Đồng bộ điểm tích lũy chính xác theo đơn đã thanh toán cho khách cá nhân có SĐT (khách vãng lai = 0)
  lines.push(`-- Đồng bộ chính xác DiemTichLuy cho khách hàng cá nhân có SĐT (khách vãng lai luôn = 0)
;WITH DiemTongHop AS (
    SELECT
        dg.MaKhachHang,
        SUM(CAST(FLOOR(dg.TongTienThanhToan / 1000.0) AS INT)) - SUM(dg.DiemSuDung) AS SoDuDiem
    FROM dbo.vw_DonGiatSay_Nguon dg
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.TrangThaiDon <> N'Đã hủy'
      AND dg.MaHopDong IS NULL
    GROUP BY dg.MaKhachHang
)
UPDATE kh
SET kh.DiemTichLuy = CASE WHEN ISNULL(d.SoDuDiem, 0) > 0 THEN d.SoDuDiem ELSE 0 END
FROM dbo.KHACHHANG kh
LEFT JOIN DiemTongHop d ON d.MaKhachHang = kh.MaKhachHang
WHERE kh.LoaiKhachHang = N'Cá nhân'
  AND kh.SoDienThoai IS NOT NULL;
GO

-- Đồng bộ chính xác SoTienTheoSo & SoTienThucNhan các ca đã chốt/đối soát theo vw_DoiSoatCaLamViec (4 nguồn thu tiền mặt)
EXEC sys.sp_set_session_context @key = N'AllowSeedBackfill', @value = 1;
UPDATE clv
SET clv.SoTienTheoSo = ds.DoanhThuTienMatTinhToan,
    clv.SoTienThucNhan = CASE
        WHEN clv.SoTienThucNhan IS NOT NULL AND clv.SoTienThucNhan < clv.SoTienTheoSo
            THEN CASE WHEN ds.DoanhThuTienMatTinhToan - (clv.SoTienTheoSo - clv.SoTienThucNhan) >= 0
                      THEN ds.DoanhThuTienMatTinhToan - (clv.SoTienTheoSo - clv.SoTienThucNhan)
                      ELSE ds.DoanhThuTienMatTinhToan END
        ELSE ds.DoanhThuTienMatTinhToan
    END
FROM dbo.CALAMVIEC clv
INNER JOIN dbo.vw_DoiSoatCaLamViec ds ON ds.MaCaLamViec = clv.MaCaLamViec
WHERE clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát');
EXEC sys.sp_set_session_context @key = N'AllowSeedBackfill', @value = 0;
GO

-- Đổ tự động phiếu chi trả lương thực tế cho 11 tháng đầu năm (2026-01 -> 2026-11) từ vw_BangLuongThang
-- Để riêng tháng 12/2026 ở trạng thái N'Chưa chi trả' phục vụ demo Chủ tiệm chi trả lương
INSERT INTO dbo.CHIPHIVANHANH (
    MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi,
    PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan, ThoiDiemTao
)
SELECT
    CONCAT('CPL_', REPLACE(bl.ThangNam, '-', ''), '_', bl.MaNhanVien),
    N'Lương nhân viên',
    CONCAT(N'Chi lương tháng ', RIGHT(bl.ThangNam, 2), N'/', LEFT(bl.ThangNam, 4), N' - ', bl.HoTen, N' (', bl.MaNhanVien, N')'),
    bl.TongThucLinh,
    EOMONTH(CAST(CONCAT(bl.ThangNam, '-01') AS DATE)),
    N'Chuyển khoản',
    bl.MaChungTuLuongDuKien,
    CONCAT(N'Lương tính động (', bl.SoCaLam, N' ca, HH: ', FORMAT(bl.TienHoaHong, 'N0'), N'đ, Khấu trừ két: ', FORMAT(bl.KhauTruChenhLechKet, 'N0'), N'đ)'),
    'NV001',
    DATEADD(HOUR, 17, CAST(EOMONTH(CAST(CONCAT(bl.ThangNam, '-01') AS DATE)) AS DATETIME2(0)))
FROM dbo.vw_BangLuongThang bl
WHERE bl.ThangNam BETWEEN '2026-01' AND '2026-11'
  AND bl.TongThucLinh > 0;
GO

EXEC sys.sp_set_session_context @key = N'SkipAuditLog', @value = 0;
PRINT N'==> [07] Đã nạp thành công bộ dữ liệu mẫu thực tế EVO Laundry (TP. Huế) phủ kín 26/26 bảng tới ngày ${opts.endDate}.';
GO
`);

  return {
    sql: lines.join('\n'),
    summary: {
      tablesPopulated: 26,
      dateRange: `${opts.startDate} -> ${opts.endDate}`,
      b2cCustomers: b2cCustomers.length,
      walkInCustomers: b2cCustomers.filter((c) => !c.phone).length,
      b2bCustomers: b2bCustomers.length,
      shifts: shifts.length,
      totalOrders: orders.length,
      orderDetails: orderDetails.length,
      deliveries: deliveries.length,
      b2bStatements: b2bStatements.length,
      onlineBookings: bookings.length,
      reviews: reviews.length,
      storageExtensions: storageExts.length,
      clearances: clearances.length,
    },
  };
}

function buildDailyIncrementalSql(opts, rng) {
  const dateStr = opts.date;
  const tag = dateStr.replace(/-/g, '').slice(2);
  const count = opts.orders ?? rng.int(6, 11);
  const lines = [
    `-- Bổ sung dữ liệu ngày ${dateStr} (Lược đồ 26 bảng BCNF)`,
    'USE [EVO_Laundry];',
    'GO',
    'SET NOCOUNT ON; SET XACT_ABORT ON;',
    'BEGIN TRANSACTION;',
    "EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV002';",
    `IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE NgayLamViec = '${dateStr}' AND MaCa = 'CA_SANG' AND MaNhanVien = 'NV002')`,
    `    INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, MaCa, MaNhanVien, GioVao, GioRa, TrangThaiCong, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa)`,
    `    VALUES ('CLV${tag}_S', '${dateStr}', 'CA_SANG', 'NV002', '${dateStr} 07:01:00', '${dateStr} 12:04:00', N'Đúng giờ', 0, 0, '${dateStr} 12:04:00', N'Đã chốt ca');`,
  ];
  const usedTrack = new Set();
  for (let i = 1; i <= count; i += 1) {
    const ordId = `DG${tag}D${pad2(i)}`;
    const svc = rng.pick(SERVICES);
    const qty = svc.unit === 'Kg' ? rng.float(2.0, 6.5, 1) : rng.int(1, 3);
    const h = rng.int(8, 11);
    lines.push(
      `DECLARE @Kh${i} VARCHAR(20) = (SELECT TOP 1 MaKhachHang FROM dbo.KHACHHANG WHERE LoaiKhachHang = N'Cá nhân' ORDER BY NEWID());`,
      `INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, MaKhachHang, MaNhanVien, MaCaLamViec, MaTraCuu)`,
      `VALUES ('${ordId}', '${dtSql(dateStr, h, rng.int(0, 50), 0)}', '${dtSql(dateStr, h + 3, 0, 0)}', '${dtSql(dateStr, h + 2, 30, 0)}', N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt', '${dtSql(dateStr, h + 2, 30, 0)}', @Kh${i}, 'NV002', 'CLV${tag}_S', '${generateTrackingCode(rng, usedTrack)}');`,
      `INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) SELECT '${ordId}', MaDichVu, ${qty.toFixed(2)}, DonGiaNiemYet, MucGiaToiThieu FROM dbo.DICHVU WHERE MaDichVu = '${svc.code}';`
    );
  }
  lines.push('COMMIT TRANSACTION;', 'GO');
  return { sql: lines.join('\n'), summary: { date: dateStr, ordersGenerated: count } };
}

function main() {
  const opts = parseArgs(process.argv);
  const rng = createRng(opts.seed);
  if (opts.mode === 'full') {
    const outPath = opts.out ? path.resolve(process.cwd(), opts.out) : path.join(REPO_ROOT, 'database', '07_seed_data.sql');
    const { sql, summary } = buildFullSeedSql(opts, rng);
    fs.writeFileSync(outPath, sql, 'utf8');
    console.log('[evo-realistic-seed-generator] Generated 26-table FULL seed:', outPath);
    console.log(JSON.stringify(summary, null, 2));
    if (opts.apply) {
      const setupScript = path.join(REPO_ROOT, 'database', 'setup_db.ps1');
      const res = spawnSync('powershell', ['-ExecutionPolicy', 'Bypass', '-File', setupScript, '-ServerInstance', opts.serverInstance, '-Force'], { stdio: 'inherit' });
      if (res.status !== 0) process.exit(res.status ?? 1);
    }
  } else if (opts.mode === 'daily') {
    const outPath = opts.out ? path.resolve(process.cwd(), opts.out) : path.join(REPO_ROOT, 'database', `daily_seed_${opts.date.replace(/-/g, '_')}.sql`);
    const { sql, summary } = buildDailyIncrementalSql(opts, rng);
    fs.writeFileSync(outPath, sql, 'utf8');
    console.log('[evo-realistic-seed-generator] Generated DAILY seed:', outPath, summary);
  } else {
    console.error(`Unknown --mode "${opts.mode}"`);
    process.exit(1);
  }
}

main();
