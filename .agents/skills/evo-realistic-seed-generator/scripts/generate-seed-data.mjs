#!/usr/bin/env node
/**
 * EVO Laundry — Realistic Seed & Daily Incremental Data Generator (TP. Huế)
 *
 * Modes:
 *   1) Full seed regeneration (rewrites database/07_seed_data.sql):
 *      node generate-seed-data.mjs --mode full --customers 100 --target-profit 50000000 [--seed 202611] [--apply]
 *
 *   2) Daily incremental SQL generation (appends a single day's realistic activity):
 *      node generate-seed-data.mjs --mode daily --date 2026-12-02 [--orders 9] [--out daily.sql] [--apply]
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

// ----------------------------------------------------------------------------
// CLI Argument Parser
// ----------------------------------------------------------------------------
function parseArgs(argv) {
  const opts = {
    mode: 'full', // 'full' | 'daily'
    customers: 120,
    startDate: '2026-01-01',
    endDate: '2026-12-16',
    date: new Date().toISOString().slice(0, 10),
    targetProfit: 600000000,
    orders: null,
    seed: null,
    out: null,
    apply: false,
    serverInstance: '.\\SQLEXPRESS',
  };

  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') {
      opts.apply = true;
    } else if (arg === '--mode' && argv[i + 1]) {
      opts.mode = argv[++i];
    } else if (arg === '--customers' && argv[i + 1]) {
      opts.customers = Math.max(20, parseInt(argv[++i], 10));
    } else if (arg === '--start-date' && argv[i + 1]) {
      opts.startDate = argv[++i];
    } else if (arg === '--end-date' && argv[i + 1]) {
      opts.endDate = argv[++i];
    } else if (arg === '--date' && argv[i + 1]) {
      opts.date = argv[++i];
    } else if (arg === '--target-profit' && argv[i + 1]) {
      opts.targetProfit = Math.max(5000000, parseInt(argv[++i], 10));
    } else if (arg === '--orders' && argv[i + 1]) {
      opts.orders = Math.max(1, parseInt(argv[++i], 10));
    } else if (arg === '--seed' && argv[i + 1]) {
      opts.seed = parseInt(argv[++i], 10);
    } else if (arg === '--out' && argv[i + 1]) {
      opts.out = argv[++i];
    } else if (arg === '--server' && argv[i + 1]) {
      opts.serverInstance = argv[++i];
    }
  }
  return opts;
}

// ----------------------------------------------------------------------------
// Mulberry32 PRNG (reproducible when --seed given, fresh entropy otherwise)
// ----------------------------------------------------------------------------
function createRng(seedInput) {
  let state =
    seedInput !== null && !Number.isNaN(seedInput)
      ? seedInput >>> 0
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 0x9e3779b9;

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
      const val = min + next() * (max - min);
      const factor = 10 ** decimals;
      return Math.round(val * factor) / factor;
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
// Realistic Huế City Data Pools
// ----------------------------------------------------------------------------
const LAST_NAMES = [
  'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ',
  'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý', 'Trương', 'Đoàn', 'Đinh', 'Tôn',
];

const MIDDLE_NAMES = [
  'Văn', 'Thị', 'ữu', 'Minh', 'Quốc', 'Thanh', 'Ngọc', 'Đức', 'Gia', 'Bảo',
  'Phương', 'Thu', 'Hoài', 'Khánh', 'Nhật', 'Xuân', 'Đình', 'Phúc', 'Thảo', ' Anh',
].map((s) => (s === 'ữu' ? 'Hữu' : s.trim()));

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
  { street: 'Hoàng Hoa Thám', ward: 'Vĩnh Ninh' },
  { street: 'Lý Thường Kiệt', ward: 'Phú Nhuận' },
];

const HUE_LANDMARKS = [
  'KTX Trường Bia, Trường An, TP. Huế',
  'KTX Đống Đa, Phú Nhuận, TP. Huế',
  'KTX Tây Lộc, Tây Lộc, TP. Huế',
  'KTX ĐH Y Dược Huế, Vĩnh Ninh, TP. Huế',
  'Chung cư Aranya, Xuân Phú, TP. Huế',
  'Chung cư The Manor Crown, Xuân Phú, TP. Huế',
  'Chung cư Xuân Phú, Xuân Phú, TP. Huế',
  'Chung cư Vicoland, Xuân Phú, TP. Huế',
  'Khu đô thị An Cựu City, An Đông, TP. Huế',
  'KQH Bàu Vá, Thủy Xuân, TP. Huế',
  'KQH Kiểm Huệ, Xuân Phú, TP. Huế',
];

const MOBILE_PREFIXES = [
  // MobiFone (đậm chất miền Trung / Huế)
  '0905', '0935', '0906', '0934', '0702', '0766', '0777', '0796',
  // VinaPhone
  '0914', '0945', '0913', '0834', '0846', '0855', '0886',
  // Viettel
  '0983', '0974', '0968', '0988', '0356', '0368', '0389', '0395', '0868',
];

const CUSTOMER_NOTES = [
  null,
  null,
  null,
  'Khách quen gửi đồ hàng tuần',
  'Dặn giặt riêng áo sơ mi trắng',
  'Dùng ít nước xả vải, dị ứng mùi đậm',
  'Sinh viên trọ gần tiệm',
  'Hay gọi lấy & giao tận nơi giờ chiều',
  'Chủ homestay gửi ga giường định kỳ',
  'Nhân viên văn phòng hay là hơi đồ âu',
  'Khách ưu tiên chuyển khoản QR',
  'Gấp gọn bỏ túi riêng từng bộ',
];

const ORDER_NOTES = [
  null,
  null,
  null,
  null,
  'Phân loại riêng áo màu sẫm',
  'Không sấy nhiệt cao với áo len mỏng',
  'Khách hẹn lấy sau giờ tan làm',
  'Chăn mền dày giặt túi lưới riêng',
  'Gấp gọn cho vào 2 túi nilon',
  'Kiểm tra kỹ cổ áo sơ mi trước khi là hơi',
];

const SERVICES = [
  { code: 'DV_AQ_GIAT', group: 'Áo quần', unit: 'Kg', price: 7000, minFee: 25000, weight: 16 },
  { code: 'DV_AQ_SAY', group: 'Áo quần', unit: 'Kg', price: 12000, minFee: 30000, weight: 12 },
  { code: 'DV_AQ_GS', group: 'Áo quần', unit: 'Kg', price: 17000, minFee: 50000, weight: 28 },
  { code: 'DV_AQ_NHANH', group: 'Áo quần', unit: 'Kg', price: 25000, minFee: 60000, weight: 14 },
  { code: 'DV_CG_GIAT', group: 'Chăn ga', unit: 'Kg', price: 10000, minFee: 30000, weight: 7 },
  { code: 'DV_CG_SAY', group: 'Chăn ga', unit: 'Kg', price: 15000, minFee: 35000, weight: 7 },
  { code: 'DV_CG_GS_MONG', group: 'Chăn ga', unit: 'Kg', price: 20000, minFee: 50000, weight: 13 },
  { code: 'DV_CG_GS_DAY', group: 'Chăn ga', unit: 'Kg', price: 25000, minFee: 50000, weight: 14 },
  { code: 'DV_CG_NHANH', group: 'Chăn ga', unit: 'Kg', price: 30000, minFee: 60000, weight: 8 },
  { code: 'DV_LH_SOMI', group: 'Là hơi', unit: 'Chiếc', price: 15000, minFee: 0, weight: 14 },
  { code: 'DV_LH_PHONG', group: 'Là hơi', unit: 'Chiếc', price: 15000, minFee: 0, weight: 8 },
  { code: 'DV_LH_VEST', group: 'Là hơi', unit: 'Chiếc', price: 30000, minFee: 0, weight: 10 },
  { code: 'DV_LH_QUAN', group: 'Là hơi', unit: 'Chiếc', price: 25000, minFee: 0, weight: 10 },
  { code: 'DV_LH_SHORT', group: 'Là hơi', unit: 'Chiếc', price: 20000, minFee: 0, weight: 5 },
];

// ----------------------------------------------------------------------------
// Formatting & Non-Sequential Generators
// ----------------------------------------------------------------------------
function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `N'${String(val).replace(/'/g, "''")}'`;
}

function sqlVar(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDateTimeSql(dateStr, hour, min, sec) {
  return `${dateStr} ${pad2(hour)}:${pad2(min)}:${pad2(sec)}`;
}

function calcLineTotal(svc, qty) {
  if (qty <= 0) return 0;
  const raw = Math.round(qty * svc.price);
  if (svc.unit === 'Kg' && raw < svc.minFee) return svc.minFee;
  return raw;
}

function hasBadPhonePattern(sixDigits) {
  // Reject 000xxx, 1111, ascending 1234, descending 4321
  if (/(\d)\1\1/.test(sixDigits)) return true;
  for (let i = 0; i <= sixDigits.length - 4; i += 1) {
    const a = Number(sixDigits[i]);
    const b = Number(sixDigits[i + 1]);
    const c = Number(sixDigits[i + 2]);
    const d = Number(sixDigits[i + 3]);
    if (b === a + 1 && c === b + 1 && d === c + 1) return true;
    if (b === a - 1 && c === b - 1 && d === c - 1) return true;
  }
  return false;
}

function generateUniquePhone(rng, usedSet, forcedPrefix = null) {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const prefix = forcedPrefix || rng.pick(MOBILE_PREFIXES);
    let tail = '';
    for (let k = 0; k < 6; k += 1) {
      tail += String(rng.int(0, 9));
    }
    if (hasBadPhonePattern(tail)) continue;
    const phone = prefix + tail;
    if (!usedSet.has(phone)) {
      usedSet.add(phone);
      return phone;
    }
  }
  throw new Error('Unable to generate unique non-sequential phone number.');
}

function generateHueAddress(rng) {
  const roll = rng.next();
  if (roll < 0.22) {
    const lm = rng.pick(HUE_LANDMARKS);
    if (lm.startsWith('Chung cư')) {
      return `P${rng.int(2, 12)}${pad2(rng.int(1, 16))} ${lm}`;
    }
    if (lm.startsWith('KTX')) {
      return `Phòng ${rng.int(1, 4)}${pad2(rng.int(1, 18))} ${lm}`;
    }
    return `Số ${rng.int(2, 68)} ${lm}`;
  }

  const loc = rng.pick(HUE_STREETS);
  if (roll < 0.62) {
    // Đặc trưng "Kiệt" của Huế
    const kiet = rng.int(6, 186);
    const soNha = rng.int(1, 45);
    return `Số ${soNha} Kiệt ${kiet} ${loc.street}, ${loc.ward}, TP. Huế`;
  }
  const soMatTien = rng.int(3, 285);
  return `${soMatTien} ${loc.street}, ${loc.ward}, TP. Huế`;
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

function listDatesBetween(startIso, endIso) {
  const dates = [];
  const cur = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  while (cur <= end) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

// ----------------------------------------------------------------------------
// Natural Daily Order Count Model (Never Flat!)
// ----------------------------------------------------------------------------
function generateDailyOrderCounts(dates, rng) {
  // Simulate realistic Huế rainy spells (more frequent in Jan-Feb and Sep-Dec)
  const rainySet = new Set();
  let idx = rng.int(2, 5);
  while (idx < dates.length - 1) {
    const month = parseInt(dates[idx].slice(5, 7), 10);
    const isRainySeason = month <= 2 || month >= 9;
    const duration = isRainySeason ? rng.int(2, 5) : rng.int(1, 3);
    for (let d = 0; d < duration && idx + d < dates.length; d += 1) {
      rainySet.add(dates[idx + d]);
    }
    idx += duration + (isRainySeason ? rng.int(3, 6) : rng.int(7, 13));
  }

  const counts = [];
  let prevCount = -1;

  for (const dateStr of dates) {
    const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
    const month = parseInt(dateStr.slice(5, 7), 10);

    // Huế seasonal demand factor: summer (May-Aug) slightly lighter, rainy season (Sep-Dec) & Tet/winter (Jan-Feb) busier
    let seasonFactor = 1.0;
    if (month >= 5 && month <= 8) seasonFactor = 0.85;
    else if (month >= 9 && month <= 12) seasonFactor = 1.18;
    else if (month <= 2) seasonFactor = 1.05;

    let baseMin = 5;
    let baseMax = 9;
    if (dow === 2 || dow === 3) {
      baseMin = 4;
      baseMax = 7;
    } else if (dow === 4 || dow === 5) {
      baseMin = 6;
      baseMax = 11;
    } else if (dow === 0 || dow === 6) {
      baseMin = 10;
      baseMax = 15;
    }

    const isRainy = rainySet.has(dateStr);
    if (isRainy) {
      baseMin += 2;
      baseMax += 3;
    }

    let count = Math.round(rng.int(baseMin, baseMax) * seasonFactor);
    count = Math.max(3, count);
    // Avoid consecutive days having the exact same order count too often
    if (count === prevCount && rng.next() < 0.85) {
      count += rng.next() < 0.5 ? -1 : 1;
      count = Math.max(3, count);
    }
    prevCount = count;
    counts.push({ dateStr, count, isRainy, dow });
  }
  return counts;
}

// ----------------------------------------------------------------------------
// Build Full 07_seed_data.sql
// ----------------------------------------------------------------------------
function buildFullSeedSql(opts, rng) {
  const usedPhones = new Set([
    // Reserve E2E / Verification test phones so there is zero collision
    '0919888777',
    '0909888777',
  ]);

  // 1. Staff (realistic non-sequential Hue phones & 046 CCCDs)
  const staff = [
    { id: 'NV001', name: 'Nguyễn Văn Thắng', phone: '0905482719', cccd: '046099004729', user: 'chutiem', role: 'Chủ tiệm' },
    { id: 'NV002', name: 'Lê Khánh Linh', phone: '0935719462', cccd: '046103008361', user: 'nvquay01', role: 'Nhân viên tại quầy' },
    { id: 'NV003', name: 'Trần Thị Cẩm Nhung', phone: '0779384615', cccd: '046104012947', user: 'nvquay02', role: 'Nhân viên tại quầy' },
    { id: 'NV004', name: 'Nguyễn Thúy Anh', phone: '0983629174', cccd: '046102005813', user: 'shipper01', role: 'Nhân viên giao hàng' },
    { id: 'NV005', name: 'Đặng Nguyễn Như Quỳnh', phone: '0914853296', cccd: '046104009472', user: 'nvquay03', role: 'Nhân viên tại quầy' },
    { id: 'NV006', name: 'Phan Thị Thùy Linh', phone: '0368491725', cccd: '046103016284', user: 'shipper02', role: 'Nhân viên giao hàng' },
  ];
  staff.forEach((s) => usedPhones.add(s.phone));

  // 2. Suppliers in Huế
  const suppliers = [
    { id: 'NCC01', name: 'Đại lý Hóa phẩm Giặt là Minh Tâm', phone: '0905371846', addr: '120 Hùng Vương, Phú Hội, TP. Huế', note: 'Chuyên nước giặt, nước xả, tẩy chuyên dụng' },
    { id: 'NCC02', name: 'Xưởng Bao bì Nhựa Thành Công', phone: '0914628395', addr: '45 An Dương Vương, An Đông, TP. Huế', note: 'Chuyên túi nilon, màng bọc PE cỡ lớn' },
    { id: 'NCC03', name: 'Công ty Vật tư Vệ sinh Cố Đô', phone: '0935814279', addr: '86 Điện Biên Phủ, Trường An, TP. Huế', note: 'Cung cấp găng tay cao su, dung dịch vệ sinh lồng giặt' },
  ];
  suppliers.forEach((s) => usedPhones.add(s.phone));

  // 3. Customers (Default: 100 customers at TP. Huế, Pareto weights, ~11% walk-ins)
  const totalCustomers = opts.customers;
  const customers = [
    {
      id: 'KH0001',
      name: 'Phạm Minh Tuấn',
      phone: generateUniquePhone(rng, usedPhones, '0988'),
      addr: 'Số 18 Kiệt 42 Nguyễn Huệ, Vĩnh Ninh, TP. Huế',
      note: 'Khách quen sinh viên ĐH Khoa học Huế',
      tierWeight: 8,
    },
    {
      id: 'KH0002',
      name: 'Hoàng Thu Trang',
      phone: generateUniquePhone(rng, usedPhones, '0974'),
      addr: 'P502 Chung cư Aranya, Xuân Phú, TP. Huế',
      note: 'Hay đặt lấy & giao tận nơi',
      tierWeight: 9,
    },
    {
      id: 'KH0003',
      name: 'Khách vãng lai #1',
      phone: null,
      addr: null,
      note: 'Khách gửi trực tiếp tại quầy không lưu SĐT',
      tierWeight: 1,
    },
    {
      id: 'KH0004',
      name: 'Lê Hoàng Nam',
      phone: generateUniquePhone(rng, usedPhones, '0935'),
      addr: 'Phòng 208 KTX Trường Bia, Trường An, TP. Huế',
      note: 'Sinh viên trọ xa',
      tierWeight: 2,
    },
    {
      id: 'KH0005',
      name: 'Vũ Thị Mai',
      phone: generateUniquePhone(rng, usedPhones, '0914'),
      addr: '88 Bà Triệu, Xuân Phú, TP. Huế',
      note: 'Chuyển công tác chưa nhận đồ cũ',
      tierWeight: 1,
    },
  ];

  let walkInCounter = 2;
  for (let i = 6; i <= totalCustomers; i += 1) {
    const id = `KH${String(i).padStart(4, '0')}`;
    const isWalkIn = rng.next() < 0.11;
    if (isWalkIn) {
      customers.push({
        id,
        name: `${generateFullName(rng)} (Khách lẻ #${walkInCounter++})`,
        phone: null,
        addr: rng.next() < 0.35 ? generateHueAddress(rng) : null,
        note: 'Khách vãng lai tại quầy không cung cấp SĐT',
        tierWeight: 1,
      });
    } else {
      const r = rng.next();
      // Pareto: top 20% loyal (weight 7-12), 50% regular (weight 2-4), 30% occasional (weight 1)
      const tierWeight = r < 0.2 ? rng.int(7, 12) : r < 0.7 ? rng.int(2, 4) : 1;
      customers.push({
        id,
        name: generateFullName(rng),
        phone: generateUniquePhone(rng, usedPhones),
        addr: rng.next() < 0.88 ? generateHueAddress(rng) : null,
        note: rng.pick(CUSTOMER_NOTES),
        tierWeight,
      });
    }
  }

  // 4. Historical Dates & Natural Fluctuating Daily Order Counts
  const dates = listDatesBetween(opts.startDate, opts.endDate);
  const dailySchedule = generateDailyOrderCounts(dates, rng);

  // Material Imports & Balanced Usage per month across the simulated period
  const datesByMonth = new Map();
  for (const dStr of dates) {
    const ym = dStr.slice(0, 7);
    if (!datesByMonth.has(ym)) datesByMonth.set(ym, []);
    datesByMonth.get(ym).push(dStr);
  }

  const historicalImports = [];
  for (const [ym, mDates] of datesByMonth.entries()) {
    const ymCompact = ym.replace('-', '').slice(2); // YYMM
    const firstDate = mDates[Math.min(1, mDates.length - 1)];
    historicalImports.push({
      id: `PN${ymCompact}01`,
      time: `${firstDate} 09:${pad2(rng.int(10, 48))}:${pad2(rng.int(10, 55))}`,
      supplier: 'NCC01',
      items: [
        { vt: 'VT001', qty: rng.int(10, 15), price: 145000 },
        { vt: 'VT002', qty: rng.int(7, 11), price: 135000 },
        { vt: 'VT003', qty: rng.int(4, 6), price: 48000 },
      ],
    });

    if (mDates.length >= 10) {
      const midDate = mDates[Math.min(9, mDates.length - 1)];
      historicalImports.push({
        id: `PN${ymCompact}02`,
        time: `${midDate} 14:${pad2(rng.int(10, 50))}:${pad2(rng.int(10, 55))}`,
        supplier: 'NCC02',
        items: [
          { vt: 'VT004', qty: rng.int(10, 14), price: 52000 },
          { vt: 'VT005', qty: rng.int(4, 7), price: 95000 },
        ],
      });
    }

    if (mDates.length >= 18) {
      const lateDate1 = mDates[Math.min(17, mDates.length - 1)];
      historicalImports.push({
        id: `PN${ymCompact}03`,
        time: `${lateDate1} 10:${pad2(rng.int(10, 50))}:${pad2(rng.int(10, 55))}`,
        supplier: 'NCC01',
        items: [
          { vt: 'VT001', qty: rng.int(9, 13), price: 145000 },
          { vt: 'VT002', qty: rng.int(5, 8), price: 135000 },
          { vt: 'VT007', qty: rng.int(3, 5), price: 65000 },
        ],
      });
    }

    if (mDates.length >= 25) {
      const lateDate2 = mDates[Math.min(24, mDates.length - 1)];
      historicalImports.push({
        id: `PN${ymCompact}04`,
        time: `${lateDate2} 16:${pad2(rng.int(5, 45))}:${pad2(rng.int(10, 55))}`,
        supplier: 'NCC03',
        items: [
          { vt: 'VT006', qty: rng.int(6, 9), price: 35000 },
          { vt: 'VT004', qty: rng.int(5, 7), price: 52000 },
          { vt: 'VT005', qty: rng.int(2, 4), price: 95000 },
        ],
      });
    }
  }

  const totalImportCost = historicalImports.reduce(
    (sum, imp) => sum + imp.items.reduce((s2, it) => s2 + it.qty * it.price, 0),
    0
  );

  // Build balanced usage records matching exact imported quantities so end stock stays untouched
  const importedTotalsByVt = new Map();
  for (const imp of historicalImports) {
    for (const it of imp.items) {
      importedTotalsByVt.set(it.vt, (importedTotalsByVt.get(it.vt) || 0) + it.qty);
    }
  }

  const usageRecords = [];
  let sdIndex = 1;
  const posStaffIds = ['NV002', 'NV003', 'NV005'];
  for (const [vt, totalQty] of importedTotalsByVt.entries()) {
    let remaining = totalQty;
    while (remaining > 0) {
      const chunk = remaining <= 2 ? remaining : rng.int(1, Math.min(3, remaining));
      remaining -= chunk;
      const dStr = rng.pick(dates);
      const hr = rng.int(9, 21);
      const mn = rng.int(0, 59);
      const sc = rng.int(0, 59);
      usageRecords.push({
        id: `SD${String(sdIndex++).padStart(5, '0')}`,
        vt,
        qty: chunk,
        time: formatDateTimeSql(dStr, hr, mn, sc),
        staff: rng.pick(posStaffIds),
      });
    }
  }
  usageRecords.sort((a, b) => a.time.localeCompare(b.time));

  // Shifts for all historical dates
  const shifts = [];
  for (const { dateStr } of dailySchedule) {
    const compact = dateStr.slice(5, 7) + dateStr.slice(8, 10); // MMDD
    const shuffledStaff = rng.shuffle(posStaffIds);
    const isLastDay = dateStr === dates[dates.length - 1];
    shifts.push(
      {
        id: `CLV${compact}_S`,
        date: dateStr,
        ca: 'CA_SANG',
        staff: shuffledStaff[0],
        handover: formatDateTimeSql(dateStr, 12, rng.int(1, 14), rng.int(0, 59)),
        status: 'Đã đối soát',
      },
      {
        id: `CLV${compact}_C`,
        date: dateStr,
        ca: 'CA_CHIEU',
        staff: shuffledStaff[1],
        handover: formatDateTimeSql(dateStr, 17, rng.int(1, 14), rng.int(0, 59)),
        status: 'Đã đối soát',
      },
      {
        id: `CLV${compact}_T`,
        date: dateStr,
        ca: 'CA_TOI',
        staff: shuffledStaff[2],
        handover: formatDateTimeSql(dateStr, 22, rng.int(1, 12), rng.int(0, 59)),
        status: isLastDay ? 'Đã chốt ca' : 'Đã đối soát',
      }
    );
  }

  // Generate raw orders with natural variance, then calibrate quantities slightly to land near targetProfit
  const rawOrders = [];
  let orderSeq = 1;
  let deliverySeq = 1;

  for (const dayInfo of dailySchedule) {
    const { dateStr, count, isRainy } = dayInfo;
    const compact = dateStr.slice(5, 7) + dateStr.slice(8, 10);

    for (let k = 0; k < count; k += 1) {
      const orderId = `DG${compact}${String(orderSeq++).padStart(3, '0')}`;
      const cust = rng.weightedPick(customers, (c) => c.tierWeight);

      // Shift distribution: Morning ~26%, Afternoon ~34%, Evening ~40%
      const rShift = rng.next();
      let shiftSuffix = '_T';
      let createHour = rng.int(17, 20);
      let staffId = shifts.find((s) => s.id === `CLV${compact}_T`).staff;

      if (rShift < 0.26) {
        shiftSuffix = '_S';
        createHour = rng.int(7, 10);
        staffId = shifts.find((s) => s.id === `CLV${compact}_S`).staff;
      } else if (rShift < 0.6) {
        shiftSuffix = '_C';
        createHour = rng.int(12, 15);
        staffId = shifts.find((s) => s.id === `CLV${compact}_C`).staff;
      }

      const createMin = rng.int(0, 58);
      const createSec = rng.int(0, 59);
      const pickupHour = Math.min(21, createHour + rng.int(2, 4));
      const pickupMin = rng.int(0, 59);
      const pickupSec = rng.int(0, 59);

      // Pick 1-3 distinct services (higher blanket/dryer chance on rainy Hue days)
      const numItems = rng.next() < 0.35 ? 1 : rng.next() < 0.82 ? 2 : 3;
      const chosenServices = [];
      const usedSvcCodes = new Set();
      while (chosenServices.length < numItems) {
        const svc = rng.weightedPick(SERVICES, (s) => {
          if (isRainy && (s.group === 'Chăn ga' || s.code.includes('SAY') || s.code.includes('NHANH'))) {
            return s.weight * 1.65;
          }
          return s.weight;
        });
        if (!usedSvcCodes.has(svc.code)) {
          usedSvcCodes.add(svc.code);
          const qty =
            svc.unit === 'Kg'
              ? rng.float(1.6, 9.8, 1)
              : rng.int(1, 5);
          chosenServices.push({ svc, qty });
        }
      }

      // Keep 2 orders on last day pending pickup (Chờ trả hàng) and 1 unpaid mid-period overdue
      const isUnpaidOverdue = dateStr === dates[Math.floor(dates.length * 0.75)] && k === 0;
      const isLastDayPending = dateStr === dates[dates.length - 1] && k >= Math.max(1, count - 2);
      const isPaid = !isUnpaidOverdue && !isLastDayPending;
      const payMethod = rng.next() < 0.46 ? 'Tiền mặt' : 'Chuyển khoản';

      // Delivery (~20% of non-walk-in customers with addresses)
      const deliveries = [];
      if (cust.phone && cust.addr && rng.next() < 0.21) {
        const twoWay = rng.next() < 0.28;
        const shipper = rng.next() < 0.58 ? 'NV004' : 'NV006';
        if (twoWay) {
          deliveries.push({
            id: `YC${compact}${String(deliverySeq++).padStart(3, '0')}`,
            type: 'Lấy đồ tận nơi',
            addr: cust.addr,
            phone: cust.phone,
            time: formatDateTimeSql(dateStr, Math.max(7, createHour - 1), rng.int(10, 50), rng.int(0, 59)),
            shipper,
            status: 'Đã lấy đồ',
            note: 'Đã nhận giỏ đồ tại nhà khách',
          });
        }
        deliveries.push({
          id: `YC${compact}${String(deliverySeq++).padStart(3, '0')}`,
          type: 'Giao trả tận nơi',
          addr: cust.addr,
          phone: cust.phone,
          time: formatDateTimeSql(dateStr, pickupHour, pickupMin, rng.int(0, 59)),
          shipper,
          status: isLastDayPending ? 'Chờ giao trả' : 'Giao thành công',
          note: isLastDayPending ? 'Hẹn giao buổi tối' : 'Đã giao tận tay khách',
        });
      }

      rawOrders.push({
        id: orderId,
        dateStr,
        custId: cust.id,
        staffId,
        shiftId: isPaid ? `CLV${compact}${shiftSuffix}` : null,
        createdAt: formatDateTimeSql(dateStr, createHour, createMin, createSec),
        dueAt: formatDateTimeSql(dateStr, Math.min(22, createHour + 4), createMin, 0),
        returnedAt: isPaid ? formatDateTimeSql(dateStr, pickupHour, pickupMin, pickupSec) : null,
        status: isPaid ? 'Đã trả hàng' : 'Chờ trả hàng',
        payStatus: isPaid ? 'Đã thanh toán' : 'Chưa thanh toán',
        payMethod: isPaid ? payMethod : null,
        paidAt: isPaid ? formatDateTimeSql(dateStr, pickupHour, pickupMin, pickupSec) : null,
        note: rng.pick(ORDER_NOTES),
        items: chosenServices,
        deliveries,
      });
    }
  }

  // Calibrate item quantities proportionally so historical net profit is naturally close to targetProfit
  const incidentCompTotal = 290000; // 2 approved incidents (160k + 130k)
  const desiredGrossRevenue = opts.targetProfit + totalImportCost + incidentCompTotal;

  const computePaidRevenue = () =>
    rawOrders.reduce((sum, ord) => {
      if (ord.payStatus !== 'Đã thanh toán') return sum;
      const svcSum = ord.items.reduce((s, it) => s + calcLineTotal(it.svc, it.qty), 0);
      const shipSum = ord.deliveries.length * 20000;
      return sum + svcSum + shipSum;
    }, 0);

  const initialRevenue = computePaidRevenue();
  if (initialRevenue > 0) {
    const scale = desiredGrossRevenue / initialRevenue;
    if (scale > 0.45 && scale < 3.2) {
      for (const ord of rawOrders) {
        for (const it of ord.items) {
          if (it.svc.unit === 'Kg') {
            // Keep realistic 0.1kg precision + slight jitter
            const jitter = rng.float(0.92, 1.08, 2);
            it.qty = Math.max(1.2, Math.round(it.qty * scale * jitter * 10) / 10);
          } else {
            it.qty = Math.max(1, Math.round(it.qty * Math.min(2.2, Math.max(0.7, scale))));
          }
        }
      }
    }
  }

  // Pick 3 paid orders with enough service fee (>= 35,000đ) for realistic incidents (<= 10x cap)
  const eligibleIncidentOrders = rawOrders.filter((o) => {
    const svcFee = o.items.reduce((s, it) => s + calcLineTotal(it.svc, it.qty), 0);
    return o.payStatus === 'Đã thanh toán' && svcFee >= 40000;
  });
  const incOrd1 = eligibleIncidentOrders[Math.min(18, eligibleIncidentOrders.length - 1)];
  const incOrd2 = eligibleIncidentOrders[Math.min(Math.floor(eligibleIncidentOrders.length * 0.62), eligibleIncidentOrders.length - 1)];
  const incOrd3 = eligibleIncidentOrders[eligibleIncidentOrders.length - 2];

  // Assemble clean T-SQL output
  const lines = [];
  lines.push('-- ============================================================================');
  lines.push('-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)');
  lines.push(`-- FILE 07: DỮ LIỆU MẪU THỰC TẾ (${totalCustomers} KHÁCH HÀNG, ĐƠN BIẾN THIÊN TỰ NHIÊN)`);
  lines.push('-- Sinh tự động bởi skill: evo-realistic-seed-generator');
  lines.push('-- ============================================================================');
  lines.push('USE [EVO_Laundry];');
  lines.push('GO');
  lines.push('SET NOCOUNT ON;');
  lines.push('SET ANSI_NULLS ON;');
  lines.push('SET QUOTED_IDENTIFIER ON;');
  lines.push('GO\n');

  // 1. CA
  lines.push('-- 1. Danh mục 3 Ca tiêu chuẩn (07:00 - 22:00)');
  lines.push('INSERT INTO dbo.CA (MaCa, TenCa, GioBatDau, GioKetThuc) VALUES');
  lines.push("('CA_SANG',  N'Ca sáng',  '07:00:00', '12:00:00'),");
  lines.push("('CA_CHIEU', N'Ca chiều', '12:00:00', '17:00:00'),");
  lines.push("('CA_TOI',   N'Ca tối',   '17:00:00', '22:00:00');\n");

  // 2. NHANVIEN (mật khẩu bcrypt của '123456' - R05)
  const BCRYPT_123456 = '$2b$10$dKnysuNkae.Z/05jnojTjO9NJkEQ9AbrCVlZ8jIop1vNLVenoDSa.';
  lines.push("-- 2. Nhân sự cửa hàng (SĐT thực tế miền Trung/Huế, CCCD mã tỉnh 046, mật khẩu bcrypt của '123456' - R05)");
  lines.push('INSERT INTO dbo.NHANVIEN (MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, MatKhau, VaiTro, TrangThaiLamViec) VALUES');
  lines.push(
    staff
      .map(
        (s) =>
          `(${sqlVar(s.id)}, ${sqlStr(s.name)}, ${sqlVar(s.phone)}, ${sqlVar(s.cccd)}, ${sqlVar(s.user)}, '${BCRYPT_123456}', ${sqlStr(s.role)}, N'Đang làm việc')`
      )
      .join(',\n') + ';\n'
  );

  // 3. DICHVU (sau V006: DonViTinh thuộc bảng NHOMDICHVU, không còn cột DonViTinh trên DICHVU)
  lines.push('-- 3. Danh mục Dịch vụ chuẩn Bảng giá EVO Laundry ngày 10/07/2025 (schema V006)');
  lines.push('INSERT INTO dbo.DICHVU (MaDichVu, NhomDichVu, TenDichVu, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung) VALUES');
  lines.push("('DV_AQ_GIAT',    N'Áo quần', N'Giặt áo quần',                     7000,  25000, '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_AQ_SAY',     N'Áo quần', N'Sấy áo quần',                      12000, 30000, '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_AQ_GS',      N'Áo quần', N'Giặt và Sấy áo quần',              17000, 50000, '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_AQ_NHANH',   N'Áo quần', N'Giặt Sấy NHANH < 4H (Áo quần)',    25000, 60000, '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_CG_GIAT',    N'Chăn ga', N'Giặt chăn ga',                     10000, 30000, '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_CG_SAY',     N'Chăn ga', N'Sấy chăn ga',                      15000, 35000, '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_CG_GS_MONG', N'Chăn ga', N'Giặt và Sấy chăn ga mỏng',         20000, 50000, '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_CG_GS_DAY',  N'Chăn ga', N'Giặt và Sấy chăn ga dày/ruột bông',25000, 50000, '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_CG_NHANH',   N'Chăn ga', N'Giặt Sấy NHANH < 4H (Chăn ga)',    30000, 60000, '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_LH_SOMI',    N'Là hơi',  N'Là hơi Áo sơ mi',                  15000, 0,     '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_LH_PHONG',   N'Là hơi',  N'Là hơi Áo phông',                  15000, 0,     '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_LH_VEST',    N'Là hơi',  N'Là hơi Áo vest / Áo khoác',        30000, 0,     '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_LH_QUAN',    N'Là hơi',  N'Là hơi Quần vest / kaki / jeans',  25000, 0,     '2025-07-10', N'Đang áp dụng'),");
  lines.push("('DV_LH_SHORT',   N'Là hơi',  N'Là hơi Quần short',                20000, 0,     '2025-07-10', N'Đang áp dụng');\n");

  // 4. VATTU
  lines.push('-- 4. Danh mục 7 Vật tư tiêu hao thiết yếu');
  lines.push('INSERT INTO dbo.VATTU (MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu) VALUES');
  lines.push("('VT001', N'Nước giặt chuyên dụng',       N'Túi 3.6L',  8,  3),");
  lines.push("('VT002', N'Nước xả vải hương hoa',       N'Túi 3.5L',  3,  3),");
  lines.push("('VT003', N'Thuốc tẩy trắng quần áo',     N'Chai 1L',   5,  2),");
  lines.push("('VT004', N'Túi nilon đựng đồ sau giặt',  N'Kg',        6,  2),");
  lines.push("('VT005', N'Màng bọc PE cỡ lớn (chăn ga)',N'Cuộn',      1,  2),");
  lines.push("('VT006', N'Găng tay cao su bảo hộ',      N'Đôi',       10, 3),");
  lines.push("('VT007', N'Nước vệ sinh lồng giặt',      N'Chai 500ml',4,  2);\n");

  // 5. NHACUNGCAP & Anchor Imports
  lines.push('-- 5. Nhà cung cấp tại TP. Huế & Phiếu nhập kho');
  lines.push('INSERT INTO dbo.NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai, DiaChi, GhiChu) VALUES');
  lines.push(
    suppliers
      .map(
        (s) =>
          `(${sqlVar(s.id)}, ${sqlStr(s.name)}, ${sqlVar(s.phone)}, ${sqlStr(s.addr)}, ${sqlStr(s.note)})`
      )
      .join(',\n') + ';\n'
  );

  lines.push('INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap) VALUES');
  lines.push("('PN001', DATEADD(HOUR, -3, SYSDATETIME()), N'Chờ duyệt', 'NCC01'),");
  lines.push("('PN002', DATEADD(DAY,  -1, SYSDATETIME()), N'Chờ duyệt', 'NCC02'),");
  lines.push(
    historicalImports
      .map((imp) => `(${sqlVar(imp.id)}, ${sqlVar(imp.time)}, N'Chờ duyệt', ${sqlVar(imp.supplier)})`)
      .join(',\n') + ';\n'
  );

  lines.push('INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap) VALUES');
  const importItemRows = [
    "('VT001', 'PN001', 10, 145000)",
    "('VT002', 'PN001', 10, 135000)",
    "('VT005', 'PN002', 5,  95000)",
  ];
  for (const imp of historicalImports) {
    for (const it of imp.items) {
      importItemRows.push(`(${sqlVar(it.vt)}, ${sqlVar(imp.id)}, ${it.qty}, ${it.price})`);
    }
  }
  lines.push(importItemRows.join(',\n') + ';\n');

  lines.push("EXEC dbo.sp_DuyetPhieuNhapVatTu @MaPhieuNhap = 'PN002', @MaChuTiem = 'NV001';");
  for (const imp of historicalImports) {
    lines.push(`EXEC dbo.sp_DuyetPhieuNhapVatTu @MaPhieuNhap = ${sqlVar(imp.id)}, @MaChuTiem = 'NV001';`);
  }
  lines.push('');

  lines.push('-- Ghi nhận xuất dùng vật tư rải đều theo hoạt động thực tế');
  lines.push('INSERT INTO dbo.SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien) VALUES');
  lines.push(
    usageRecords
      .map(
        (u) =>
          `(${sqlVar(u.id)}, ${u.qty}, ${sqlVar(u.time)}, ${sqlVar(u.vt)}, ${sqlVar(u.staff)})`
      )
      .join(',\n') + ';\n'
  );

  // 6. KHACHHANG (chunked in batches of 50 for clean SQL batches)
  lines.push(`-- 6. Danh sách ${customers.length} Khách hàng tại TP. Huế (SĐT ngẫu nhiên thực tế + Khách vãng lai)`);
  for (let i = 0; i < customers.length; i += 50) {
    const chunk = customers.slice(i, i + 50);
    lines.push('INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu) VALUES');
    lines.push(
      chunk
        .map(
          (c) =>
            `(${sqlVar(c.id)}, ${sqlStr(c.name)}, ${sqlVar(c.phone)}, ${sqlStr(c.addr)}, ${sqlStr(c.note)})`
        )
        .join(',\n') + ';\n'
    );
  }

  // 7. Today's Anchor Shifts (duy nhất 1 ca đang mở: CLV_HOMNAY_C của NV002) + Historical Shifts
  lines.push('-- 7. Ca làm việc hôm nay (chỉ mở duy nhất 1 ca đang trực) & Lịch sử các ca trực');
  lines.push('INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, MaNhanVien, MaCa) VALUES');
  lines.push("('CLV_HOMNAY_S', CAST(SYSDATETIME() AS DATE), 0, 0, DATEADD(MINUTE, 725, CAST(CAST(SYSDATETIME() AS DATE) AS DATETIME2(0))), N'Đã chốt ca', 'NV003', 'CA_SANG');\n");
  lines.push('INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, TrangThaiChotCa, MaNhanVien, MaCa) VALUES');
  lines.push("('CLV_HOMNAY_C', CAST(SYSDATETIME() AS DATE), 0, N'Đang mở ca', 'NV002', 'CA_CHIEU');\n");

  for (let i = 0; i < shifts.length; i += 50) {
    const chunk = shifts.slice(i, i + 50);
    lines.push('INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, MaNhanVien, MaCa) VALUES');
    lines.push(
      chunk
        .map(
          (s) =>
            `(${sqlVar(s.id)}, ${sqlVar(s.date)}, 0, 0, ${sqlVar(s.handover)}, ${sqlStr(s.status)}, ${sqlVar(s.staff)}, ${sqlVar(s.ca)})`
        )
        .join(',\n') + ';\n'
    );
  }

  // 8. Anchor Orders & Overdue Milestones
  lines.push("-- 8. Các đơn giặt neo kiểm thử hôm nay & đủ các mốc cảnh báo đồ tồn quá hạn");
  lines.push("EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV003';\n");

  lines.push("-- R1: Khởi tạo trực tiếp DG0001 đã thanh toán tiền mặt thuộc ca sáng CLV_HOMNAY_S (NV003)");
  lines.push("DECLARE @HomNay0H_Anchor DATETIME2(0) = CAST(CAST(SYSDATETIME() AS DATE) AS DATETIME2(0));");
  lines.push("INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, MaKhachHang, MaNhanVien, MaCaLamViec)");
  lines.push("VALUES ('DG0001', DATEADD(MINUTE, 460, @HomNay0H_Anchor), DATEADD(MINUTE, 660, @HomNay0H_Anchor), DATEADD(MINUTE, 645, @HomNay0H_Anchor), N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt', DATEADD(MINUTE, 645, @HomNay0H_Anchor), 'KH0001', 'NV003', 'CLV_HOMNAY_S');");
  lines.push("INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES");
  lines.push("('DG0001', 'DV_AQ_GIAT', 2.0, 7000, 25000),");
  lines.push("('DG0001', 'DV_LH_SOMI', 2.0, 15000, 0);\n");

  lines.push("INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan, GhiChu, MaKhachHang, MaNhanVien)");
  lines.push("VALUES ('DG0002', DATEADD(MINUTE, -118, SYSDATETIME()), DATEADD(MINUTE, 240, SYSDATETIME()), N'Thực hiện dịch vụ', N'Chưa thanh toán', N'Chăn lông cừu giặt riêng túi lưới', 'KH0002', 'NV003');");
  lines.push("INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES ('DG0002', 'DV_CG_GS_DAY', 0, 25000, 50000);");
  lines.push("INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, MaDonGiat, MaNhanVien)");
  lines.push(`VALUES ('YC0001', N'Lấy đồ tận nơi', N'P502 Chung cư Aranya, Xuân Phú, TP. Huế', ${sqlVar(customers[1].phone)}, DATEADD(MINUTE, -118, SYSDATETIME()), 20000, 0, N'Đã lấy đồ', 'DG0002', 'NV004');\n`);

  // Multi-milestone Overdue Orders (15d, 38d, 98d, 192d, 400d)
  lines.push("INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, TrangThaiDon, TrangThaiThanhToan, GhiChu, MaKhachHang, MaNhanVien) VALUES");
  lines.push("('DG0003', DATEADD(DAY, -15,  SYSDATETIME()), DATEADD(DAY, -14,  SYSDATETIME()), N'Chờ trả hàng', N'Chưa thanh toán', N'Đã gọi nhắc lần 1', 'KH0004', 'NV002'),");
  lines.push("('DG0004', DATEADD(DAY, -400, SYSDATETIME()), DATEADD(DAY, -399, SYSDATETIME()), N'Chờ trả hàng', N'Chưa thanh toán', N'Quá 1 năm chờ xử lý từ thiện', 'KH0005', 'NV002'),");
  lines.push("('DG0005', DATEADD(DAY, -38,  SYSDATETIME()), DATEADD(DAY, -37,  SYSDATETIME()), N'Chờ trả hàng', N'Chưa thanh toán', N'Khách về quê chưa lên Huế nhận', 'KH0008', 'NV003'),");
  lines.push("('DG0006', DATEADD(DAY, -98,  SYSDATETIME()), DATEADD(DAY, -97,  SYSDATETIME()), N'Chờ trả hàng', N'Chưa thanh toán', N'Chăn mỏng mùa hè để quên', 'KH0012', 'NV005'),");
  lines.push("('DG0007', DATEADD(DAY, -192, SYSDATETIME()), DATEADD(DAY, -191, SYSDATETIME()), N'Chờ trả hàng', N'Chưa thanh toán', N'Đã nhắn Zalo nhắc lần cuối', 'KH0015', 'NV002');");
  lines.push("INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES");
  lines.push("('DG0003', 'DV_AQ_GS',      4.2, 17000, 50000),");
  lines.push("('DG0004', 'DV_AQ_GS',      3.1, 17000, 50000),");
  lines.push("('DG0005', 'DV_CG_GS_MONG', 3.4, 20000, 50000),");
  lines.push("('DG0006', 'DV_AQ_GIAT',    4.8, 7000,  25000),");
  lines.push("('DG0007', 'DV_CG_GS_DAY',  3.6, 25000, 50000);\n");

  // 9. Historical Fluctuating Orders, Items & Deliveries
  lines.push(`-- 9. Dữ liệu ${rawOrders.length} Đơn giặt biến thiên tự nhiên theo ngày (${opts.startDate} -> ${opts.endDate})`);
  for (let i = 0; i < rawOrders.length; i += 40) {
    const chunk = rawOrders.slice(i, i + 40);
    lines.push('INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec) VALUES');
    lines.push(
      chunk
        .map(
          (o) =>
            `(${sqlVar(o.id)}, ${sqlVar(o.createdAt)}, ${sqlVar(o.dueAt)}, ${sqlVar(o.returnedAt)}, ${sqlStr(o.status)}, ${sqlStr(o.payStatus)}, ${sqlStr(o.payMethod)}, ${sqlVar(o.paidAt)}, ${sqlStr(o.note)}, ${sqlVar(o.custId)}, ${sqlVar(o.staffId)}, ${sqlVar(o.shiftId)})`
        )
        .join(',\n') + ';\n'
    );
  }

  const allOrderItems = [];
  const allDeliveries = [];
  for (const o of rawOrders) {
    const svcTotal = o.items.reduce((s, it) => s + calcLineTotal(it.svc, it.qty), 0);
    for (const it of o.items) {
      allOrderItems.push(
        `(${sqlVar(o.id)}, ${sqlVar(it.svc.code)}, ${it.qty.toFixed(2)}, ${it.svc.price}, ${it.svc.minFee})`
      );
    }
    for (const d of o.deliveries) {
      const cod =
        o.payStatus === 'Đã thanh toán' || d.type === 'Lấy đồ tận nơi'
          ? 0
          : svcTotal + o.deliveries.length * 20000;
      allDeliveries.push(
        `(${sqlVar(d.id)}, ${sqlStr(d.type)}, ${sqlStr(d.addr)}, ${sqlVar(d.phone)}, ${sqlVar(d.time)}, 20000, ${cod}, ${sqlStr(d.status)}, ${sqlVar(d.time)}, ${sqlStr(d.note)}, ${sqlVar(o.id)}, ${sqlVar(d.shipper)})`
      );
    }
  }

  for (let i = 0; i < allOrderItems.length; i += 80) {
    const chunk = allOrderItems.slice(i, i + 80);
    lines.push('INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES');
    lines.push(chunk.join(',\n') + ';\n');
  }

  if (allDeliveries.length > 0) {
    for (let i = 0; i < allDeliveries.length; i += 50) {
      const chunk = allDeliveries.slice(i, i + 50);
      lines.push('INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien) VALUES');
      lines.push(chunk.join(',\n') + ';\n');
    }
  }

  // Reconcile historical shifts cash totals + realistic minor cash discrepancies on a few shifts
  lines.push('-- 10. Tổng hợp tự động SoTienTheoSo & đối soát tiền mặt thực nhận cho các ca lịch sử');
  lines.push("EXEC sys.sp_set_session_context @key = N'AllowSeedBackfill', @value = 1;");
  lines.push(';WITH TienMatTheoCa AS (');
  lines.push('    SELECT dg.MaCaLamViec, ISNULL(SUM(dbo.fn_TinhTongThanhToan(dg.MaDonGiat)), 0) AS TongTienMat');
  lines.push('    FROM dbo.DONGIATSAY dg');
  lines.push("    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán' AND dg.PhuongThucThanhToan = N'Tiền mặt' AND dg.MaCaLamViec NOT LIKE 'CLV_HOMNAY%'");
  lines.push('    GROUP BY dg.MaCaLamViec');
  lines.push(')');
  lines.push('UPDATE clv');
  lines.push('SET clv.SoTienTheoSo = ISNULL(tm.TongTienMat, 0),');
  lines.push('    clv.SoTienThucNhan = CASE');
  lines.push("        WHEN RIGHT(clv.MaCaLamViec, 4) IN ('07_T', '21_C') AND ISNULL(tm.TongTienMat, 0) >= 10000 THEN ISNULL(tm.TongTienMat, 0) - 10000");
  lines.push("        WHEN RIGHT(clv.MaCaLamViec, 4) IN ('14_S', '26_T') AND ISNULL(tm.TongTienMat, 0) > 0 THEN ISNULL(tm.TongTienMat, 0) + 5000");
  lines.push('        ELSE ISNULL(tm.TongTienMat, 0)');
  lines.push('    END');
  lines.push('FROM dbo.CALAMVIEC clv');
  lines.push('LEFT JOIN TienMatTheoCa tm ON clv.MaCaLamViec = tm.MaCaLamViec');
  lines.push("WHERE clv.MaCaLamViec NOT LIKE 'CLV_HOMNAY%';");
  lines.push("EXEC sys.sp_set_session_context @key = N'AllowSeedBackfill', @value = 0;\n");

  // 11. Incidents
  if (incOrd1 && incOrd2 && incOrd3) {
    lines.push('-- 11. Hồ sơ sự cố bồi thường thực tế (đều tuân thủ trần <= 10 lần phí dịch vụ)');
    lines.push('INSERT INTO dbo.SUCOBOITHUONG (MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, ThoiDiemGhiNhan, TrangThaiXuLy, MaDonGiat) VALUES');
    lines.push(`('SC1101', N'Áo sơ mi trắng bị lem màu nhẹ ở cổ tay', N'Phai màu từ khuy kim loại của quần đi kèm', 160000, ${sqlVar(incOrd1.createdAt)}, N'Đã đền bù', ${sqlVar(incOrd1.id)}),`);
    lines.push(`('SC1102', N'Vỏ chăn cotton sứt đường chỉ viền',    N'Móc vào khóa kéo áo khoác khi quay sấy',     130000, ${sqlVar(incOrd2.createdAt)}, N'Đã đền bù', ${sqlVar(incOrd2.id)}),`);
    lines.push(`('SC1103', N'Áo khoác gió xước nhẹ lớp lót trong',   N'Ma sát lồng vắt tốc độ cao, chờ thương lượng',180000, ${sqlVar(incOrd3.createdAt)}, N'Chờ duyệt', ${sqlVar(incOrd3.id)});`);
    lines.push('GO\n');
  }

  // 12. Today's 8 paid orders + today shift cash reconciliation + v2 MaTraCuu & CAUHINHLUONG backfill
  lines.push('-- 12. Bổ sung 8 đơn giặt đã thanh toán trong ngày hôm nay & đồng bộ v2 (MaTraCuu, CAUHINHLUONG)');
  lines.push('SET NOCOUNT ON;');
  lines.push('SET ANSI_NULLS ON;');
  lines.push('SET QUOTED_IDENTIFIER ON;');
  lines.push('GO');
  lines.push("EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = NULL;");
  lines.push('DECLARE @HomNay0H DATETIME2(0) = CAST(CAST(SYSDATETIME() AS DATE) AS DATETIME2(0));');
  lines.push(`
IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_TODAY_01')
BEGIN
    INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)
    VALUES ('DG_TODAY_01', DATEADD(MINUTE, 495, @HomNay0H), DATEADD(MINUTE, 690, @HomNay0H), DATEADD(MINUTE, 670, @HomNay0H), N'Đã trả hàng', N'Đã thanh toán', N'Chuyển khoản', DATEADD(MINUTE, 670, @HomNay0H), N'Khách quen đường Kim Long chuyển khoản QR', 'KH0006', 'NV002', 'CLV_HOMNAY_S');
    INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES
    ('DG_TODAY_01', 'DV_AQ_GS',   6.0, 17000, 50000),
    ('DG_TODAY_01', 'DV_LH_SOMI', 3.0, 15000, 0),
    ('DG_TODAY_01', 'DV_LH_QUAN', 2.0, 25000, 0);
END;

IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_TODAY_02')
BEGIN
    INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)
    VALUES ('DG_TODAY_02', DATEADD(MINUTE, 550, @HomNay0H), DATEADD(MINUTE, 780, @HomNay0H), DATEADD(MINUTE, 705, @HomNay0H), N'Đã trả hàng', N'Đã thanh toán', N'Chuyển khoản', DATEADD(MINUTE, 705, @HomNay0H), N'Ga giường homestay Thuận Hòa giặt riêng mùi dịu', 'KH0014', 'NV002', 'CLV_HOMNAY_S');
    INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES
    ('DG_TODAY_02', 'DV_CG_GS_MONG', 14.5, 20000, 50000),
    ('DG_TODAY_02', 'DV_CG_GS_DAY',   6.0, 25000, 50000);
END;

IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_TODAY_03')
BEGIN
    INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)
    VALUES ('DG_TODAY_03', DATEADD(MINUTE, 605, @HomNay0H), DATEADD(MINUTE, 720, @HomNay0H), DATEADD(MINUTE, 710, @HomNay0H), N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt', DATEADD(MINUTE, 710, @HomNay0H), N'Là hơi đồ vest công sở treo móc riêng', 'KH0020', 'NV002', 'CLV_HOMNAY_S');
    INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES
    ('DG_TODAY_03', 'DV_LH_VEST',  3.0, 30000, 0),
    ('DG_TODAY_03', 'DV_LH_SOMI',  4.0, 15000, 0),
    ('DG_TODAY_03', 'DV_AQ_NHANH', 3.0, 25000, 60000);
END;

IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_TODAY_04')
BEGIN
    INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)
    VALUES ('DG_TODAY_04', DATEADD(MINUTE, 680, @HomNay0H), DATEADD(MINUTE, 930, @HomNay0H), NULL, N'Chờ trả hàng', N'Đã thanh toán', N'Tiền mặt', DATEADD(MINUTE, 715, @HomNay0H), N'Khách đã thanh toán tại quầy, chiều ghé lấy', 'KH0018', 'NV002', 'CLV_HOMNAY_S');
    INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES
    ('DG_TODAY_04', 'DV_CG_NHANH', 8.0, 30000, 60000),
    ('DG_TODAY_04', 'DV_AQ_GS',    5.0, 17000, 50000);
END;

IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_TODAY_05')
BEGIN
    INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)
    VALUES ('DG_TODAY_05', DATEADD(MINUTE, 795, @HomNay0H), DATEADD(MINUTE, 990, @HomNay0H), DATEADD(MINUTE, 920, @HomNay0H), N'Đã trả hàng', N'Đã thanh toán', N'Tiền mặt', DATEADD(MINUTE, 920, @HomNay0H), N'Gấp gọn bỏ túi riêng từng bộ', 'KH0009', 'NV003', 'CLV_HOMNAY_C');
    INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES
    ('DG_TODAY_05', 'DV_AQ_GIAT',  8.0,  7000, 25000),
    ('DG_TODAY_05', 'DV_AQ_SAY',   4.0, 12000, 30000),
    ('DG_TODAY_05', 'DV_LH_PHONG', 3.0, 15000, 0);
END;

IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_TODAY_06')
BEGIN
    INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)
    VALUES ('DG_TODAY_06', DATEADD(MINUTE, 845, @HomNay0H), DATEADD(MINUTE, 1050, @HomNay0H), DATEADD(MINUTE, 975, @HomNay0H), N'Đã trả hàng', N'Đã thanh toán', N'Chuyển khoản', DATEADD(MINUTE, 975, @HomNay0H), N'Chăn dày & vỏ ga homestay Phan Bội Châu', 'KH0011', 'NV003', 'CLV_HOMNAY_C');
    INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES
    ('DG_TODAY_06', 'DV_CG_GS_DAY', 9.0, 25000, 50000),
    ('DG_TODAY_06', 'DV_CG_GIAT',   6.5, 10000, 30000);
END;

IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_TODAY_07')
BEGIN
    INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)
    VALUES ('DG_TODAY_07', DATEADD(MINUTE, 870, @HomNay0H), DATEADD(MINUTE, 1020, @HomNay0H), NULL, N'Chờ trả hàng', N'Đã thanh toán', N'Tiền mặt', DATEADD(MINUTE, 1000, @HomNay0H), N'Đồ âu là hơi xong, chờ khách tan làm ghé nhận', 'KH0016', 'NV003', 'CLV_HOMNAY_C');
    INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES
    ('DG_TODAY_07', 'DV_LH_VEST', 2.0, 30000, 0),
    ('DG_TODAY_07', 'DV_LH_QUAN', 3.0, 25000, 0),
    ('DG_TODAY_07', 'DV_AQ_GS',   4.0, 17000, 50000);
END;

IF NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = 'DG_TODAY_08')
BEGIN
    INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)
    VALUES ('DG_TODAY_08', DATEADD(MINUTE, 940, @HomNay0H), DATEADD(MINUTE, 1110, @HomNay0H), NULL, N'Chờ trả hàng', N'Đã thanh toán', N'Chuyển khoản', DATEADD(MINUTE, 1015, @HomNay0H), N'Giặt nhanh áo quần & chăn mỏng KTX Đống Đa', 'KH0019', 'NV003', 'CLV_HOMNAY_C');
    INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES
    ('DG_TODAY_08', 'DV_AQ_NHANH',   4.0, 25000, 60000),
    ('DG_TODAY_08', 'DV_CG_GS_MONG', 4.5, 20000, 50000);
END;

EXEC sys.sp_set_session_context @key = N'AllowSeedBackfill', @value = 1;
;WITH TienMatHomNay AS (
    SELECT dg.MaCaLamViec, ISNULL(SUM(dbo.fn_TinhTongThanhToan(dg.MaDonGiat)), 0) AS TongTienMat
    FROM dbo.DONGIATSAY dg
    WHERE dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND dg.PhuongThucThanhToan = N'Tiền mặt'
      AND dg.MaCaLamViec IN ('CLV_HOMNAY_S', 'CLV_HOMNAY_C')
    GROUP BY dg.MaCaLamViec
)
UPDATE clv
SET clv.SoTienTheoSo = CASE WHEN clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát') THEN ISNULL(tm.TongTienMat, 0) ELSE 0 END,
    clv.SoTienThucNhan = CASE WHEN clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát') THEN ISNULL(tm.TongTienMat, 0) ELSE clv.SoTienThucNhan END,
    clv.ThoiGianBanGiao = CASE
        WHEN clv.TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát') AND clv.ThoiGianBanGiao IS NULL
            THEN DATEADD(MINUTE, 725, CAST(clv.NgayLamViec AS DATETIME2(0)))
        ELSE clv.ThoiGianBanGiao
    END
FROM dbo.CALAMVIEC clv
LEFT JOIN TienMatHomNay tm ON clv.MaCaLamViec = tm.MaCaLamViec
WHERE clv.MaCaLamViec IN ('CLV_HOMNAY_S', 'CLV_HOMNAY_C');
EXEC sys.sp_set_session_context @key = N'AllowSeedBackfill', @value = 0;

IF COL_LENGTH(N'dbo.DONGIATSAY', N'MaTraCuu') IS NOT NULL
BEGIN
    UPDATE dbo.DONGIATSAY
    SET MaTraCuu = UPPER(LEFT(REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), 16))
    WHERE MaTraCuu IS NULL;
END;

IF OBJECT_ID(N'dbo.CAUHINHLUONG', N'U') IS NOT NULL
BEGIN
    INSERT INTO dbo.CAUHINHLUONG (MaNhanVien, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip, GhiChu)
    SELECT
        nv.MaNhanVien,
        CASE WHEN nv.VaiTro = N'Chủ tiệm' THEN 0 WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 1500000 ELSE 1000000 END,
        CASE WHEN nv.VaiTro = N'Chủ tiệm' THEN 0 WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 150000 ELSE 100000 END,
        CASE WHEN nv.VaiTro = N'Nhân viên tại quầy' THEN 1.00 ELSE 0 END,
        CASE WHEN nv.VaiTro = N'Nhân viên giao hàng' THEN 8000 ELSE 0 END,
        N'Cấu hình mặc định EVO Laundry Huế'
    FROM dbo.NHANVIEN nv
    WHERE NOT EXISTS (SELECT 1 FROM dbo.CAUHINHLUONG c WHERE c.MaNhanVien = nv.MaNhanVien);
END;
GO
`);

  lines.push("PRINT N'==> [07] Đã nạp thành công dữ liệu mẫu thực tế EVO Laundry (TP. Huế).';");
  lines.push('GO\n');

  return {
    sql: lines.join('\n'),
    summary: {
      customers: customers.length,
      walkIns: customers.filter((c) => !c.phone).length,
      days: dailySchedule.length,
      minDailyOrders: Math.min(...dailySchedule.map((d) => d.count)),
      maxDailyOrders: Math.max(...dailySchedule.map((d) => d.count)),
      totalHistoricalOrders: rawOrders.length,
      totalDeliveries: allDeliveries.length,
    },
  };
}

// ----------------------------------------------------------------------------
// Build Incremental Daily SQL (--mode daily)
// ----------------------------------------------------------------------------
function buildDailyIncrementalSql(opts, rng) {
  const dateStr = opts.date;
  const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  const orderCount =
    opts.orders ??
    (dow === 0 || dow === 6
      ? rng.int(10, 15)
      : dow === 2 || dow === 3
      ? rng.int(4, 7)
      : rng.int(6, 11));

  const tag = dateStr.replace(/-/g, '').slice(2); // YYMMDD
  const usedPhones = new Set();
  const newCustomersCount = rng.int(1, 3);
  const newCustomers = [];
  for (let i = 0; i < newCustomersCount; i += 1) {
    const suffix = `${tag}${rng.int(10, 99)}${i}`;
    newCustomers.push({
      id: `KH${suffix}`,
      name: generateFullName(rng),
      phone: generateUniquePhone(rng, usedPhones),
      addr: generateHueAddress(rng),
      note: 'Khách mới phát sinh trong ngày tại TP. Huế',
    });
  }

  const lines = [];
  lines.push(`-- ============================================================================`);
  lines.push(`-- BỔ SUNG DỮ LIỆU VẬN HÀNH HÀNG NGÀY EVO LAUNDRY — NGÀY ${dateStr}`);
  lines.push(`-- Số đơn ngẫu nhiên trong ngày: ${orderCount} đơn | Khách mới: ${newCustomersCount}`);
  lines.push(`-- ============================================================================`);
  lines.push('USE [EVO_Laundry];');
  lines.push('GO');
  lines.push('SET NOCOUNT ON;');
  lines.push('SET XACT_ABORT ON;');
  lines.push('SET ANSI_NULLS ON;');
  lines.push('SET QUOTED_IDENTIFIER ON;');
  lines.push('GO\n');
  lines.push('BEGIN TRANSACTION;\n');
  lines.push("EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV002';\n");

  // Ensure 3 shifts exist for target date (idempotent check on NgayLamViec + MaCa)
  const shiftDefs = [
    { ca: 'CA_SANG', code: `CLV${tag}_S`, staff: 'NV002', hr: 12 },
    { ca: 'CA_CHIEU', code: `CLV${tag}_C`, staff: 'NV003', hr: 17 },
    { ca: 'CA_TOI', code: `CLV${tag}_T`, staff: 'NV005', hr: 22 },
  ];

  for (const s of shiftDefs) {
    lines.push(`IF NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE NgayLamViec = '${dateStr}' AND MaCa = '${s.ca}')`);
    lines.push('BEGIN');
    lines.push(`    INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, MaNhanVien, MaCa)`);
    lines.push(`    VALUES ('${s.code}', '${dateStr}', 0, 0, '${formatDateTimeSql(dateStr, s.hr, rng.int(1, 10), rng.int(0, 59))}', N'Đã chốt ca', '${s.staff}', '${s.ca}');`);
    lines.push('END;\n');
  }

  // Insert 1-3 new customers if phone not colliding
  for (const c of newCustomers) {
    lines.push(`IF NOT EXISTS (SELECT 1 FROM dbo.KHACHHANG WHERE MaKhachHang = '${c.id}' OR SoDienThoai = '${c.phone}')`);
    lines.push(`    INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu) VALUES ('${c.id}', ${sqlStr(c.name)}, '${c.phone}', ${sqlStr(c.addr)}, ${sqlStr(c.note)});`);
  }
  lines.push('');

  lines.push('DECLARE @CaSangId VARCHAR(20)  = (SELECT MaCaLamViec FROM dbo.CALAMVIEC WHERE NgayLamViec = ' + sqlVar(dateStr) + " AND MaCa = 'CA_SANG');");
  lines.push('DECLARE @CaChieuId VARCHAR(20) = (SELECT MaCaLamViec FROM dbo.CALAMVIEC WHERE NgayLamViec = ' + sqlVar(dateStr) + " AND MaCa = 'CA_CHIEU');");
  lines.push('DECLARE @CaToiId VARCHAR(20)   = (SELECT MaCaLamViec FROM dbo.CALAMVIEC WHERE NgayLamViec = ' + sqlVar(dateStr) + " AND MaCa = 'CA_TOI');");
  lines.push('DECLARE @KhPick VARCHAR(20);\n');

  for (let k = 1; k <= orderCount; k += 1) {
    const rndTag = `${tag}${pad2(k)}${rng.int(10, 99)}`;
    const ordId = `DG${rndTag}`;
    const rShift = rng.next();
    const shiftVar = rShift < 0.28 ? '@CaSangId' : rShift < 0.62 ? '@CaChieuId' : '@CaToiId';
    const hr = rShift < 0.28 ? rng.int(7, 10) : rShift < 0.62 ? rng.int(12, 15) : rng.int(17, 20);
    const mn = rng.int(0, 58);
    const sc = rng.int(0, 59);
    const payHr = Math.min(21, hr + rng.int(2, 4));
    const payMethod = rng.next() < 0.45 ? 'Tiền mặt' : 'Chuyển khoản';
    const staffId = rShift < 0.28 ? 'NV002' : rShift < 0.62 ? 'NV003' : 'NV005';

    // Pick either one of today's new customers or a random existing customer from DB
    if (k <= newCustomers.length) {
      lines.push(`SET @KhPick = '${newCustomers[k - 1].id}';`);
    } else {
      lines.push('SELECT TOP 1 @KhPick = MaKhachHang FROM dbo.KHACHHANG ORDER BY NEWID();');
    }

    lines.push(`INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec)`);
    lines.push(`VALUES ('${ordId}', '${formatDateTimeSql(dateStr, hr, mn, sc)}', '${formatDateTimeSql(dateStr, Math.min(22, hr + 4), mn, 0)}', '${formatDateTimeSql(dateStr, payHr, rng.int(0, 59), rng.int(0, 59))}', N'Đã trả hàng', N'Đã thanh toán', ${sqlStr(payMethod)}, '${formatDateTimeSql(dateStr, payHr, rng.int(0, 59), rng.int(0, 59))}', ${sqlStr(rng.pick(ORDER_NOTES))}, @KhPick, '${staffId}', ${shiftVar});`);

    const numSvc = rng.next() < 0.45 ? 1 : 2;
    const picked = rng.shuffle(SERVICES).slice(0, numSvc);
    for (const s of picked) {
      const qty = s.unit === 'Kg' ? rng.float(1.8, 8.6, 1) : rng.int(1, 4);
      lines.push(`INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) SELECT '${ordId}', MaDichVu, ${qty.toFixed(2)}, DonGiaNiemYet, MucGiaToiThieu FROM dbo.DICHVU WHERE MaDichVu = '${s.code}';`);
    }
    lines.push('');
  }

  // Update SoTienTheoSo & SoTienThucNhan for this date's shifts
  lines.push("EXEC sys.sp_set_session_context @key = N'AllowSeedBackfill', @value = 1;");
  lines.push(';WITH TmNgay AS (');
  lines.push('    SELECT dg.MaCaLamViec, ISNULL(SUM(dbo.fn_TinhTongThanhToan(dg.MaDonGiat)), 0) AS TienMat');
  lines.push('    FROM dbo.DONGIATSAY dg');
  lines.push('    INNER JOIN dbo.CALAMVIEC clv ON dg.MaCaLamViec = clv.MaCaLamViec');
  lines.push(`    WHERE clv.NgayLamViec = '${dateStr}' AND dg.TrangThaiThanhToan = N'Đã thanh toán' AND dg.PhuongThucThanhToan = N'Tiền mặt'`);
  lines.push('    GROUP BY dg.MaCaLamViec');
  lines.push(')');
  lines.push('UPDATE clv');
  lines.push('SET clv.SoTienTheoSo = ISNULL(tm.TienMat, 0),');
  lines.push('    clv.SoTienThucNhan = ISNULL(tm.TienMat, 0)');
  lines.push('FROM dbo.CALAMVIEC clv');
  lines.push('LEFT JOIN TmNgay tm ON clv.MaCaLamViec = tm.MaCaLamViec');
  lines.push(`WHERE clv.NgayLamViec = '${dateStr}' AND clv.TrangThaiChotCa <> N'Đang mở ca';`);
  lines.push("EXEC sys.sp_set_session_context @key = N'AllowSeedBackfill', @value = 0;\n");

  lines.push('COMMIT TRANSACTION;');
  lines.push(`PRINT N'==> [Daily Seed] Đã nạp bổ sung ${orderCount} đơn giặt ngẫu nhiên cho ngày ${dateStr}.';`);
  lines.push('GO\n');

  return {
    sql: lines.join('\n'),
    summary: { date: dateStr, ordersGenerated: orderCount, newCustomers: newCustomersCount },
  };
}

// ----------------------------------------------------------------------------
// Main Entrypoint
// ----------------------------------------------------------------------------
function main() {
  const opts = parseArgs(process.argv);
  const rng = createRng(opts.seed);

  if (opts.mode === 'full') {
    const outPath = opts.out
      ? path.resolve(process.cwd(), opts.out)
      : path.join(REPO_ROOT, 'database', '07_seed_data.sql');

    const { sql, summary } = buildFullSeedSql(opts, rng);
    fs.writeFileSync(outPath, sql, 'utf8');
    console.log('[evo-realistic-seed-generator] Generated FULL seed SQL:', outPath);
    console.log('Summary:', JSON.stringify(summary, null, 2));

    if (opts.apply) {
      const setupScript = path.join(REPO_ROOT, 'database', 'setup_db.ps1');
      console.log('-> Applying full database setup via setup_db.ps1 ...');
      const res = spawnSync(
        'powershell',
        ['-ExecutionPolicy', 'Bypass', '-File', setupScript, '-ServerInstance', opts.serverInstance],
        { stdio: 'inherit' }
      );
      if (res.status !== 0) process.exit(res.status ?? 1);
    }
  } else if (opts.mode === 'daily') {
    const { sql, summary } = buildDailyIncrementalSql(opts, rng);
    const outPath = opts.out
      ? path.resolve(process.cwd(), opts.out)
      : path.join(REPO_ROOT, 'database', `daily_seed_${opts.date.replace(/-/g, '_')}.sql`);

    fs.writeFileSync(outPath, sql, 'utf8');
    console.log('[evo-realistic-seed-generator] Generated DAILY incremental SQL:', outPath);
    console.log('Summary:', JSON.stringify(summary, null, 2));

    if (opts.apply) {
      console.log(`-> Executing daily incremental SQL on ${opts.serverInstance} ...`);
      const res = spawnSync(
        'sqlcmd',
        ['-S', opts.serverInstance, '-E', '-C', '-I', '-b', '-f', '65001', '-d', 'EVO_Laundry', '-i', outPath],
        { stdio: 'inherit' }
      );
      if (res.status !== 0) process.exit(res.status ?? 1);
      // Clean temporary daily SQL file if user didn't explicitly request --out
      if (!opts.out && fs.existsSync(outPath)) {
        fs.unlinkSync(outPath);
      }
    }
  } else {
    console.error(`Unknown --mode "${opts.mode}". Expected "full" or "daily".`);
    process.exit(1);
  }
}

main();
