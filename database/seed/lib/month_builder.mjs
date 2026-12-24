/**
 * Shared Monthly Seed Engine for EVO Laundry (29-table 100% BCNF schema)
 *
 * Each month script (`database/seed/months/2026_MM.mjs`) is crafted by DeepSeek
 * with authentic Hue City weather, holidays, B2B seasonality, reviews, bookings,
 * incidents, overdue/2hand lots, and operating expenses, then calls `emitMonthSql(config)`
 * to guarantee 100% FK/CHECK/PK/BCNF integrity and clean T-SQL output.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEED_DIR = path.resolve(__dirname, '..');

export function loadRegistry() {
  return JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'master_registry.json'), 'utf8'));
}

export function createRng(seedInput) {
  let state = (seedInput >>> 0) || 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(min, max) { return Math.floor(next() * (max - min + 1)) + min; },
    float(min, max, dec = 1) {
      const f = 10 ** dec;
      return Math.round((min + next() * (max - min)) * f) / f;
    },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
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
  };
}

const sqlStr = (v) => (v == null ? 'NULL' : `N'${String(v).replace(/'/g, "''")}'`);
const sqlAscii = (v) => (v == null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const pad2 = (n) => String(n).padStart(2, '0');

function addMinutesToTime(dateStr, hh, mm, ss, addMin) {
  const dt = new Date(`${dateStr}T${pad2(hh)}:${pad2(mm)}:${pad2(ss)}Z`);
  dt.setUTCMinutes(dt.getUTCMinutes() + addMin);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())} ${pad2(dt.getUTCHours())}:${pad2(dt.getUTCMinutes())}:${pad2(dt.getUTCSeconds())}`;
}

function makeTrackingCode(rng, usedCodes) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 200; tries += 1) {
    let code = 'EVO';
    for (let i = 0; i < 11; i += 1) code += chars[rng.int(0, chars.length - 1)];
    if (!usedCodes.has(code)) {
      usedCodes.add(code);
      return code;
    }
  }
  throw new Error('Could not generate unique tracking code');
}

function calcLineTotal(svc, qty, discountPct = 0) {
  if (qty <= 0) return { donGia: svc.DonGiaNiemYet, floor: svc.MucGiaToiThieu, total: 0 };
  const donGia = discountPct > 0
    ? Math.round((svc.DonGiaNiemYet * (100 - discountPct)) / 100)
    : svc.DonGiaNiemYet;
  const raw = Math.round(qty * donGia);
  const total = svc.DonViTinh === 'Kg' ? Math.max(raw, svc.MucGiaToiThieu) : raw;
  return { donGia, floor: svc.MucGiaToiThieu, total };
}

function emitChunks(lines, header, rows, chunkSize = 80) {
  if (!rows.length) return;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    lines.push(header);
    slice.forEach((row, idx) => {
      lines.push(row + (idx < slice.length - 1 ? ',' : ';'));
    });
  }
}

/**
 * Emits a self-contained SQL file for month `YYYY-MM` (`database/seed/months/YYYY_MM.sql`).
 *
 * @param {object} cfg
 * @param {number} cfg.year - e.g. 2026
 * @param {number} cfg.month - 1..12
 * @param {number} cfg.startDay - default 1
 * @param {number} cfg.endDay - last day of month (23 for Dec 2026, leaving Dec 24 for anchors)
 * @param {number} cfg.seed - deterministic PRNG seed
 * @param {string} cfg.theme - Hue City monthly description
 * @param {number[]} [cfg.closedDays] - e.g. Tet holiday closed days
 * @param {number[]} [cfg.rainyDays] - Hue rainy days boosting drying/blankets
 * @param {number[]} [cfg.peakDays] - Holiday/festival/back-to-school surge days
 * @param {object} [cfg.volume] - { tueWed:[min,max], midWeek:[min,max], weekend:[min,max] }
 * @param {object} [cfg.serviceBias] - multipliers per MaDichVu (e.g. { DV_AQ_SAY: 1.8, DV_CG_GS_DAY: 2.0 })
 * @param {number} [cfg.b2bMultiplier] - B2B volume multiplier (e.g. 1.3 in summer)
 * @param {boolean} [cfg.closeB2BStatements] - true for Jan..Nov, false for Dec
 * @param {string[]} cfg.reviewTemplates - month-specific authentic Hue review comments
 * @param {string[]} cfg.reviewTags - month-specific tags
 * @param {string[]} cfg.orderNotes - month-specific Hue B2C order notes
 * @param {string[]} cfg.bookingNotes - month-specific Hue online booking notes
 * @param {string[]} cfg.failReasons - realistic Hue delivery fail reasons
 * @param {Array<{hangMuc, nguyenNhan, soTien, trangThai}>} [cfg.incidents] - 0..2 incidents in month
 * @param {Array<{ngay, nhom, ten, soTien, pttt, chungTu, ghiChu}>} cfg.expenses - monthly operating expenses
 * @param {object} [cfg.inventoryImports] - { vt001..vt007 quantities across 3 monthly imports }
 * @param {Array<object>} [cfg.overdueHistoryLogs] - optional extra 2hand/overdue records for this month
 */
export function emitMonthSql(cfg) {
  const reg = loadRegistry();
  const rng = createRng(cfg.seed || (cfg.year * 10000 + cfg.month * 137 + 91));
  const MM = pad2(cfg.month);
  const YY = String(cfg.year).slice(-2);
  const monthTag = `${cfg.year}-${MM}`;
  const startDay = cfg.startDay ?? 1;
  const endDay = cfg.endDay ?? new Date(Date.UTC(cfg.year, cfg.month, 0)).getUTCDate();

  const closedSet = new Set(cfg.closedDays || []);
  const rainySet = new Set(cfg.rainyDays || []);
  const peakSet = new Set(cfg.peakDays || []);

  const svcMap = new Map(reg.services.map((s) => [s.MaDichVu, s]));
  const counterStaff = ['NV002', 'NV003', 'NV005'];
  const shippers = ['NV004', 'NV006'];

  const vipPool = reg.b2cCustomers.filter((c) => c.tier === 'VIP');
  const regPool = reg.b2cCustomers.filter((c) => c.tier === 'REGULAR');
  const occPool = reg.b2cCustomers.filter((c) => c.tier === 'OCCASIONAL');
  const walkPool = reg.b2cCustomers.filter((c) => c.tier === 'WALKIN');

  const usedTracking = new Set();
  const shiftRows = [];
  const orderRows = [];
  const b2bLinkRows = [];
  const detailRows = [];
  const deliveryRows = [];
  const deliveryHistRows = [];
  const statementRows = [];
  const statementDetailRows = [];
  const incidentRows = [];
  const importRows = [];
  const importDetailRows = [];
  const usageRows = [];
  const bookingRows = [];
  const reviewRows = [];
  const expenseRows = [];

  const volume = cfg.volume || { tueWed: [7, 11], midWeek: [10, 15], weekend: [14, 21] };
  const serviceBias = cfg.serviceBias || {};
  const b2bMult = cfg.b2bMultiplier ?? 1.0;

  // Eligible promos in this month
  const activePromos = reg.promos.filter((p) => {
    const start = p.NgayBatDau.slice(0, 7);
    const end = p.NgayKetThuc.slice(0, 7);
    return monthTag >= start && monthTag <= end;
  });

  let deliverySeq = 1;
  let bookingSeq = 1;
  let reviewSeq = 1;
  const completedB2COrders = [];
  const b2bOrdersByContract = new Map();

  // 1. Daily loop: Shifts + B2C Orders + Details + Deliveries + Timeline + Online Bookings
  for (let day = startDay; day <= endDay; day += 1) {
    if (closedSet.has(day)) continue;
    const DD = pad2(day);
    const dateStr = `${cfg.year}-${MM}-${DD}`;
    const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
    const isRainy = rainySet.has(day);
    const isPeak = peakSet.has(day);

    // Assign 3 counter shifts (guarantee 2026-12-18 CA_TOI is NOT NV005 for test_bcnf.sql!)
    const baseRot = (cfg.month * 7 + day) % 3;
    let nvSang = counterStaff[baseRot];
    let nvChieu = counterStaff[(baseRot + 1) % 3];
    let nvToi = counterStaff[(baseRot + 2) % 3];
    if (dateStr === '2026-12-18' && nvToi === 'NV005') {
      nvToi = 'NV002';
      nvSang = 'NV005';
    }

    const shiftsToday = [
      { code: 'S', maCa: 'CA_SANG', nv: nvSang, startH: 7, endH: 12 },
      { code: 'C', maCa: 'CA_CHIEU', nv: nvChieu, startH: 12, endH: 17 },
      { code: 'T', maCa: 'CA_TOI', nv: nvToi, startH: 17, endH: 22 },
    ];

    for (const sh of shiftsToday) {
      const maClv = `CLV${YY}${MM}${DD}_${sh.code}`;
      const lateMin = rng.next() < 0.14 ? rng.int(4, 18) : rng.int(-4, 2);
      const gioVao = addMinutesToTime(dateStr, sh.startH, 0, rng.int(5, 55), lateMin);
      const gioRa = addMinutesToTime(dateStr, sh.endH, 0, rng.int(5, 55), rng.int(1, 9));
      const ttCong = lateMin > 5 ? 'Đi trễ' : 'Đúng giờ';
      // ~8% slight shortage in closed shift (reconciled accurately in 99_anchors_and_reconcile.sql)
      const shortSeed = rng.next() < 0.08 ? rng.pick([5000, 10000]) : 0;
      const soTienSoPlaceholder = 100000;
      const soTienThucPlaceholder = soTienSoPlaceholder - shortSeed;
      const note = shortSeed > 0 ? `Lệch tiền lẻ ${shortSeed.toLocaleString('vi-VN')}đ cuối ca` : null;
      const ttChot = (cfg.month === 12 && day >= 21) ? 'Đã chốt ca' : 'Đã đối soát';
      shiftRows.push(
        `(${sqlAscii(maClv)}, ${sqlAscii(dateStr)}, ${sqlAscii(sh.maCa)}, ${sqlAscii(sh.nv)}, ${sqlAscii(gioVao)}, ${sqlAscii(gioRa)}, ${sqlStr(ttCong)}, ${soTienSoPlaceholder}, ${soTienThucPlaceholder}, ${sqlAscii(gioRa)}, ${sqlStr(ttChot)}, ${sqlStr(note)})`
      );
      sh.maClv = maClv;
    }

    // Shipper attendance shifts (Không giữ két) — alternate morning/afternoon/evening naturally
    const sh1Ca = dow % 2 === 0 ? { maCa: 'CA_SANG', h1: 7, h2: 12 } : { maCa: 'CA_CHIEU', h1: 12, h2: 17 };
    const sh2Ca = dow % 2 === 0 ? { maCa: 'CA_CHIEU', h1: 12, h2: 17 } : { maCa: 'CA_TOI', h1: 17, h2: 22 };
    for (const [idx, sDef] of [[0, { nv: 'NV004', ...sh1Ca }], [1, { nv: 'NV006', ...sh2Ca }]]) {
      const maClv = `CLV${YY}${MM}${DD}_SH${idx + 1}`;
      const late = rng.next() < 0.1 ? rng.int(5, 14) : rng.int(-3, 2);
      const gv = addMinutesToTime(dateStr, sDef.h1, 0, rng.int(10, 50), late);
      const gr = addMinutesToTime(dateStr, sDef.h2, 0, rng.int(5, 50), rng.int(0, 8));
      shiftRows.push(
        `(${sqlAscii(maClv)}, ${sqlAscii(dateStr)}, ${sqlAscii(sDef.maCa)}, ${sqlAscii(sDef.nv)}, ${sqlAscii(gv)}, ${sqlAscii(gr)}, ${sqlStr(late > 5 ? 'Đi trễ' : 'Đúng giờ')}, 0, NULL, NULL, N'Không giữ két', NULL)`
      );
    }

    // Determine natural daily B2C order count
    let [minO, maxO] = (dow === 0 || dow === 6)
      ? volume.weekend
      : (dow === 2 || dow === 3)
      ? volume.tueWed
      : volume.midWeek;
    let count = rng.int(minO, maxO);
    if (isRainy) count = Math.round(count * rng.float(1.22, 1.42, 2));
    if (isPeak) count = Math.round(count * rng.float(1.18, 1.35, 2));
    count = Math.max(4, Math.min(48, count));

    for (let o = 1; o <= count; o += 1) {
      // Shift weights: morning 26%, afternoon 33%, evening 41%
      const rSh = rng.next();
      const sh = rSh < 0.26 ? shiftsToday[0] : rSh < 0.59 ? shiftsToday[1] : shiftsToday[2];

      // Pareto customer pick: 52% VIP, 31% Regular, 9% Occasional, 8% Walk-in
      const rCust = rng.next();
      const cust = rCust < 0.52
        ? rng.pick(vipPool)
        : rCust < 0.83
        ? rng.pick(regPool)
        : rCust < 0.92
        ? rng.pick(occPool)
        : rng.pick(walkPool);

      const maDon = `DG${YY}${MM}${DD}${String(o).padStart(3, '0')}`;
      const createH = rng.int(sh.startH, sh.endH - 1);
      const createM = rng.int(1, 58);
      const createS = rng.int(1, 58);
      const thoiDiemTao = `${dateStr} ${pad2(createH)}:${pad2(createM)}:${pad2(createS)}`;
      const henTra = addMinutesToTime(dateStr, createH, createM, 0, rng.int(180, 360));
      const traDo = addMinutesToTime(dateStr, createH, createM, createS, rng.int(150, 340));
      // Keep payment timestamp inside shift or slightly later same day
      const payTime = traDo;
      const pttt = rng.next() < 0.45 ? 'Tiền mặt' : 'Chuyển khoản';
      const tracking = makeTrackingCode(rng, usedTracking);

      // Pick 1..3 unique services weighted by Hue seasonality
      const lineCount = rng.next() < 0.60 ? 1 : rng.next() < 0.88 ? 2 : 3;
      const chosenSvcs = [];
      const chosenIds = new Set();
      for (let li = 0; li < lineCount; li += 1) {
        const svc = rng.weightedPick(reg.services, (s) => {
          let w = s.NhomDichVu === 'Áo quần' ? 4.0 : s.NhomDichVu === 'Chăn ga' ? 2.2 : 1.4;
          if (isRainy && (s.MaDichVu.includes('SAY') || s.MaDichVu.includes('_GS') || s.MaDichVu.includes('NHANH'))) w *= 1.85;
          if (serviceBias[s.MaDichVu]) w *= serviceBias[s.MaDichVu];
          return chosenIds.has(s.MaDichVu) ? 0.001 : w;
        });
        if (!chosenIds.has(svc.MaDichVu)) {
          chosenIds.add(svc.MaDichVu);
          chosenSvcs.push(svc);
        }
      }

      let tongDichVu = 0;
      for (const svc of chosenSvcs) {
        const qty = svc.DonViTinh === 'Chiếc'
          ? rng.int(1, 4)
          : svc.NhomDichVu === 'Chăn ga'
          ? rng.float(1.6, 6.2, 1)
          : rng.float(1.4, 7.8, 1);
        const calc = calcLineTotal(svc, qty, 0);
        tongDichVu += calc.total;
        detailRows.push(
          `(${sqlAscii(maDon)}, ${sqlAscii(svc.MaDichVu)}, ${qty.toFixed(2)}, ${calc.donGia}, ${calc.floor})`
        );
      }

      // Optional promo (~11% of B2C orders matching conditions)
      let maKM = null;
      let soTienGiam = 0;
      if (activePromos.length && rng.next() < 0.11) {
        const eligible = activePromos.filter((p) => {
          if (tongDichVu < p.DonToiThieu) return false;
          if (p.GioBatDauApDung && p.GioKetThucApDung) {
            const hhmm = `${pad2(createH)}:${pad2(createM)}:00`;
            if (hhmm < p.GioBatDauApDung || hhmm > p.GioKetThucApDung) return false;
          }
          return true;
        });
        if (eligible.length) {
          const p = rng.pick(eligible);
          maKM = p.MaKhuyenMai;
          if (p.LoaiGiam === 'Phần trăm') {
            soTienGiam = Math.round((tongDichVu * p.GiaTriGiam) / 100);
            if (p.GiamToiDa) soTienGiam = Math.min(soTienGiam, p.GiamToiDa);
          } else {
            soTienGiam = Math.min(p.GiaTriGiam, tongDichVu);
          }
        }
      }

      // Optional delivery (~24% of orders for customers with phone & address)
      const hasDelivery = Boolean(cust.SoDienThoai && cust.DiaChi && rng.next() < 0.24);
      const orderNote = rng.next() < 0.22 && cfg.orderNotes?.length ? rng.pick(cfg.orderNotes) : null;
      const isCancelled = rng.next() < 0.015;

      orderRows.push(
        `(${sqlAscii(maDon)}, ${sqlAscii(thoiDiemTao)}, ${sqlAscii(henTra)}, ${isCancelled ? 'NULL' : sqlAscii(traDo)}, ${sqlStr(isCancelled ? 'Đã hủy' : 'Đã trả hàng')}, ${sqlStr(isCancelled ? 'Chưa thanh toán' : 'Đã thanh toán')}, ${isCancelled ? 'NULL' : sqlStr(pttt)}, ${isCancelled ? 'NULL' : sqlAscii(payTime)}, ${sqlStr(orderNote)}, ${sqlAscii(cust.MaKhachHang)}, ${sqlAscii(sh.nv)}, ${isCancelled ? 'NULL' : sqlAscii(sh.maClv)}, ${sqlAscii(tracking)}, NULL, ${sqlAscii(isCancelled ? null : maKM)}, ${isCancelled ? 0 : soTienGiam}, 0)`
      );

      if (!isCancelled) {
        completedB2COrders.push({ maDon, cust, traDo, tongDichVu, hasDelivery });
      }

      if (hasDelivery && !isCancelled) {
        const shipper = rng.pick(shippers);
        const gnPick = `GN${YY}${MM}${String(deliverySeq++).padStart(4, '0')}`;
        const tAccept = addMinutesToTime(dateStr, createH, createM, 0, -45);
        const tGoing = addMinutesToTime(dateStr, createH, createM, 0, -35);
        const tPicked = addMinutesToTime(dateStr, createH, createM, 0, -15);
        const bags = rng.int(1, 3);
        const bagNote = rng.next() < 0.4 ? rng.pick(['Túi buộc kín, không rách', 'Có kèm chăn dày riêng', 'Áo sơ mi để túi riêng']) : null;

        deliveryRows.push(
          `(${sqlAscii(gnPick)}, N'Lấy đồ tận nơi', ${sqlStr(cust.DiaChi)}, ${sqlAscii(cust.SoDienThoai)}, ${sqlAscii(tPicked)}, 20000, 0, N'Giao thành công', ${sqlAscii(thoiDiemTao)}, NULL, ${sqlAscii(maDon)}, ${sqlAscii(shipper)}, ${bags}, ${sqlStr(bagNote)}, NULL, NULL, ${sqlAscii(tPicked)}, ${sqlAscii(thoiDiemTao)}, NULL, NULL)`
        );
        deliveryHistRows.push(
          `(${sqlAscii(gnPick)}, N'Chờ điều phối', N'Đã nhận lượt', NULL, NULL, N'Shipper nhận lượt lấy đồ', ${sqlAscii(shipper)}, ${sqlAscii(tAccept)})`,
          `(${sqlAscii(gnPick)}, N'Đã nhận lượt', N'Đang thực hiện', NULL, NULL, N'Đang di chuyển tới địa chỉ khách', ${sqlAscii(shipper)}, ${sqlAscii(tGoing)})`,
          `(${sqlAscii(gnPick)}, N'Đang thực hiện', N'Đã lấy đồ', NULL, NULL, ${sqlStr(`Đã nhận ${bags} túi từ khách`)}, ${sqlAscii(shipper)}, ${sqlAscii(tPicked)})`,
          `(${sqlAscii(gnPick)}, N'Đã lấy đồ', N'Giao thành công', NULL, NULL, N'Đã bàn giao túi đồ về quầy', ${sqlAscii(shipper)}, ${sqlAscii(thoiDiemTao)})`
        );

        // Online booking linked to ~30% of pickup orders (max ~15 per month)
        if (bookingSeq <= 16 && rng.next() < 0.25) {
          const maDL = `DL${YY}${MM}${String(bookingSeq++).padStart(3, '0')}`;
          const bNote = cfg.bookingNotes?.length ? rng.pick(cfg.bookingNotes) : 'Đặt lịch qua Cổng Khách hàng';
          bookingRows.push(
            `(${sqlAscii(maDL)}, ${sqlStr(cust.HoTen)}, ${sqlAscii(cust.SoDienThoai)}, ${sqlStr(cust.DiaChi)}, ${sqlAscii(tPicked)}, ${sqlStr(chosenSvcs[0].NhomDichVu)}, ${sqlStr(bNote)}, N'Đã xác nhận', ${sqlAscii(maDon)}, ${sqlAscii(sh.nv)}, ${sqlAscii(tAccept)}, ${sqlAscii(tAccept)}, NULL, NULL)`
          );
        }

        // Delivery return leg (with realistic ~5% first-attempt failure recorded in timeline)
        const gnRet = `GN${YY}${MM}${String(deliverySeq++).padStart(4, '0')}`;
        const tRetStart = addMinutesToTime(dateStr, createH, createM, 0, 130);
        const hadFailAttempt = rng.next() < 0.06;
        const failReason = hadFailAttempt ? rng.pick(cfg.failReasons || ['Khách bận họp không nghe máy', 'Khách ra ngoài đột xuất, hẹn giao lại sau 30 phút']) : null;
        const failTime = hadFailAttempt ? addMinutesToTime(dateStr, createH, createM, 0, 145) : null;
        const codUsed = pttt === 'Tiền mặt' && rng.next() < 0.45;
        const codAmt = codUsed ? Math.max(0, tongDichVu + 40000 - soTienGiam) : 0;

        deliveryRows.push(
          `(${sqlAscii(gnRet)}, N'Giao trả tận nơi', ${sqlStr(cust.DiaChi)}, ${sqlAscii(cust.SoDienThoai)}, ${sqlAscii(henTra)}, 20000, ${codAmt}, N'Giao thành công', ${sqlAscii(traDo)}, ${codUsed ? "N'Thu hộ COD đã nộp quầy cuối ca'" : 'NULL'}, ${sqlAscii(maDon)}, ${sqlAscii(shipper)}, NULL, NULL, NULL, NULL, NULL, NULL, ${codUsed ? sqlAscii(sh.maClv) : 'NULL'}, ${codUsed ? sqlAscii(traDo) : 'NULL'})`
        );
        deliveryHistRows.push(
          `(${sqlAscii(gnRet)}, N'Chờ điều phối', N'Đang thực hiện', NULL, NULL, N'Bắt đầu đi giao đồ sạch', ${sqlAscii(shipper)}, ${sqlAscii(tRetStart)})`
        );
        if (hadFailAttempt) {
          deliveryHistRows.push(
            `(${sqlAscii(gnRet)}, N'Đang thực hiện', N'Giao thất bại', ${sqlStr(failReason)}, ${sqlAscii(traDo)}, N'Đã liên hệ khách hẹn giao lại', ${sqlAscii(shipper)}, ${sqlAscii(failTime)})`
          );
        }
        deliveryHistRows.push(
          `(${sqlAscii(gnRet)}, ${hadFailAttempt ? "N'Giao thất bại'" : "N'Đang thực hiện'"}, N'Giao thành công', NULL, NULL, ${codUsed ? "N'Đã giao đồ và thu đủ COD tiền mặt'" : "N'Đã giao đồ sạch tận tay khách'"}, ${sqlAscii(shipper)}, ${sqlAscii(traDo)})`
        );
      }
    }
  }

  // Add 1..2 cancelled online bookings per month (including customer self-cancel!)
  for (let cbi = 0; cbi < 2; cbi += 1) {
    const cDay = rng.int(startDay, Math.max(startDay, endDay - 1));
    if (closedSet.has(cDay)) continue;
    const cust = rng.pick(regPool);
    if (!cust.SoDienThoai || !cust.DiaChi) continue;
    const maDL = `DL${YY}${MM}${String(bookingSeq++).padStart(3, '0')}`;
    const cDate = `${cfg.year}-${MM}-${pad2(cDay)}`;
    const isSelf = cbi === 0;
    bookingRows.push(
      `(${sqlAscii(maDL)}, ${sqlStr(cust.HoTen)}, ${sqlAscii(cust.SoDienThoai)}, ${sqlStr(cust.DiaChi)}, '${cDate} 15:00:00', N'Áo quần', ${sqlStr(isSelf ? 'Đổi kế hoạch đi công tác đột xuất' : 'Khách gửi nhầm khung giờ')}, N'Đã hủy', NULL, ${isSelf ? 'NULL' : "'NV002'"}, '${cDate} 09:15:00', '${cDate} 10:05:00', ${sqlStr(isSelf ? 'Khách bận việc gia đình tự hủy qua Portal' : 'Quầy xác nhận hủy theo yêu cầu điện thoại')}, ${sqlStr(isSelf ? 'Khách hàng' : 'Nhân viên')})`
    );
  }

  // 2. B2B Periodic Orders + Monthly Statements (for active contracts in this month)
  const activeContracts = reg.b2bPartners.filter((c) => {
    const st = c.NgayBatDau.slice(0, 7);
    const en = c.NgayKetThuc.slice(0, 7);
    return monthTag >= st && monthTag <= en;
  });

  for (const hd of activeContracts) {
    const contractNum = hd.MaHopDong.replace('HD_B2B_', '');
    const baseTrips = hd.LoaiDoiTac === 'Khách sạn' ? 5 : 4;
    const trips = Math.max(3, Math.min(9, Math.round(baseTrips * b2bMult)));
    const step = Math.max(2, Math.floor((endDay - startDay) / trips));
    const ordersForStmt = [];
    const closeStmt = cfg.closeB2BStatements !== false;

    for (let t = 1; t <= trips; t += 1) {
      let day = Math.min(endDay - 1, startDay + (t - 1) * step + rng.int(1, 2));
      if (closedSet.has(day)) day = Math.min(endDay, day + 2);
      if (day > endDay) continue;
      const dateStr = `${cfg.year}-${MM}-${pad2(day)}`;
      const maDon = `B2B_${contractNum}_${MM}${pad2(t)}`;
      const nv = rng.pick(counterStaff);
      const shipper = hd.MaShipperMacDinh || rng.pick(shippers);
      const createTime = `${dateStr} ${pad2(rng.int(8, 10))}:${pad2(rng.int(5, 55))}:${pad2(rng.int(10, 55))}`;
      const dueTime = `${dateStr} 17:30:00`;
      const retTime = `${dateStr} 16:${pad2(rng.int(10, 50))}:${pad2(rng.int(10, 55))}`;
      const payMonth = cfg.month === 12 ? null : `${cfg.year}-${pad2(cfg.month + 1)}-05 10:${pad2(rng.int(10, 48))}:00`;
      const tracking = makeTrackingCode(rng, usedTracking);

      // Service mix per partner type
      const linesSpec = hd.LoaiDoiTac === 'Nhà hàng'
        ? [
            { id: 'DV_AQ_GIAT', qty: rng.float(18, 34, 1) },
            { id: 'DV_LH_SOMI', qty: rng.int(10, 24) },
          ]
        : hd.LoaiDoiTac === 'Spa'
        ? [
            { id: 'DV_AQ_GS', qty: rng.float(16, 30, 1) },
            { id: 'DV_CG_GS_MONG', qty: rng.float(12, 24, 1) },
          ]
        : [
            { id: 'DV_CG_GS_MONG', qty: rng.float(16 * b2bMult, 32 * b2bMult, 1) },
            { id: 'DV_CG_GS_DAY', qty: rng.float(14 * b2bMult, 28 * b2bMult, 1) },
          ];

      let tongDV = 0;
      for (const ls of linesSpec) {
        const svc = svcMap.get(ls.id);
        const calc = calcLineTotal(svc, ls.qty, hd.TyLeChietKhau);
        tongDV += calc.total;
        detailRows.push(
          `(${sqlAscii(maDon)}, ${sqlAscii(svc.MaDichVu)}, ${ls.qty.toFixed(2)}, ${calc.donGia}, ${calc.floor})`
        );
      }

      orderRows.push(
        `(${sqlAscii(maDon)}, ${sqlAscii(createTime)}, ${sqlAscii(dueTime)}, ${sqlAscii(retTime)}, N'Đã trả hàng', ${closeStmt ? "N'Đã thanh toán'" : "N'Chưa thanh toán'"}, ${closeStmt ? "N'Ghi nợ B2B'" : 'NULL'}, ${closeStmt ? sqlAscii(payMonth) : 'NULL'}, ${sqlStr(`Đơn lô định kỳ ${hd.TenDonVi}`)}, ${sqlAscii(hd.MaKhachHang)}, ${sqlAscii(nv)}, NULL, ${sqlAscii(tracking)}, NULL, NULL, 0, 0)`
      );
      b2bLinkRows.push(`(${sqlAscii(maDon)}, ${sqlAscii(hd.MaHopDong)})`);

      const gnId = `GN${YY}${MM}${String(deliverySeq++).padStart(4, '0')}`;
      deliveryRows.push(
        `(${sqlAscii(gnId)}, N'Giao trả tận nơi', ${sqlStr(hd.DiaChi)}, ${sqlAscii(hd.SoDienThoai)}, ${sqlAscii(dueTime)}, 20000, 0, N'Giao thành công', ${sqlAscii(retTime)}, ${sqlStr(`Giao đơn lô ${hd.TenDonVi}`)}, ${sqlAscii(maDon)}, ${sqlAscii(shipper)}, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)`
      );
      deliveryHistRows.push(
        `(${sqlAscii(gnId)}, N'Chờ điều phối', N'Giao thành công', NULL, NULL, ${sqlStr(`Hoàn tất giao đơn lô B2B ${hd.TenDonVi}`)}, ${sqlAscii(shipper)}, ${sqlAscii(retTime)})`
      );

      ordersForStmt.push({ maDon, tongDV, phiGiao: 20000 });
    }

    if (closeStmt && ordersForStmt.length) {
      const maBK = `BK${cfg.year}${MM}_${contractNum}`;
      const lastDayStr = `${cfg.year}-${MM}-${pad2(new Date(Date.UTC(cfg.year, cfg.month, 0)).getUTCDate())}`;
      const nextMonthStr = `${cfg.year}-${pad2(cfg.month + 1)}`;
      const sumDV = ordersForStmt.reduce((s, x) => s + x.tongDV, 0);
      const sumShip = ordersForStmt.reduce((s, x) => s + x.phiGiao, 0);
      statementRows.push(
        `(${sqlAscii(maBK)}, ${sqlAscii(hd.MaHopDong)}, '${cfg.year}-${MM}-01', ${sqlAscii(lastDayStr)}, ${ordersForStmt.length}, ${sumDV}, ${sumShip}, '${nextMonthStr}-10', '${lastDayStr} 18:00:00', 'NV001', N'Đã thanh toán', N'Chuyển khoản', '${nextMonthStr}-05 10:30:00', NULL, 'NV001', ${sqlStr(`CK Vietcombank đối soát ${maBK}`)})`
      );
      for (const o of ordersForStmt) {
        statementDetailRows.push(`(${sqlAscii(maBK)}, ${sqlAscii(o.maDon)})`);
      }
    }
    b2bOrdersByContract.set(hd.MaHopDong, ordersForStmt);
  }

  // 3. Monthly Customer Reviews (12..18 authentic Hue reviews per month -> ~180/year)
  const targetReviews = Math.min(completedB2COrders.length, rng.int(13, 18));
  const reviewCandidates = [...completedB2COrders];
  for (let ri = 0; ri < targetReviews && reviewCandidates.length; ri += 1) {
    const pickIdx = rng.int(0, reviewCandidates.length - 1);
    const ord = reviewCandidates.splice(pickIdx, 1)[0];
    const maDG = `DGIA${YY}${MM}${String(reviewSeq++).padStart(3, '0')}`;
    const starRoll = rng.next();
    const sao = starRoll < 0.72 ? 5 : starRoll < 0.94 ? 4 : 3;
    const tag = rng.pick(cfg.reviewTags || ['Thơm sạch, Gấp gọn đẹp', 'Giao đúng hẹn, Nhân viên thân thiện', 'Sấy khô ráo mùa mưa Huế']);
    const comment = sao === 3
      ? rng.pick(cfg.threeStarComments || ['Đồ sạch nhưng giờ cao điểm hơi chờ lâu một chút, tạm ổn.', 'Chất lượng giặt tốt nhưng chiều mưa shipper tới trễ hơn hẹn 15 phút.'])
      : rng.pick(cfg.reviewTemplates);
    reviewRows.push(
      `(${sqlAscii(maDG)}, ${sqlAscii(ord.maDon)}, ${sao}, ${sqlStr(tag)}, ${sqlStr(comment)}, ${sqlAscii(ord.traDo)})`
    );
  }

  // 4. Incidents (optional 0..2 per month, capped safely <= 10x TongTienDichVu)
  if (cfg.incidents?.length && completedB2COrders.length) {
    cfg.incidents.forEach((inc, idx) => {
      const target = completedB2COrders.find((o) => o.tongDichVu * 10 >= inc.soTien) || completedB2COrders[0];
      const safeAmt = Math.min(inc.soTien, Math.floor(target.tongDichVu * 2));
      const maSC = `SC${cfg.year}${MM}${pad2(idx + 1)}`;
      incidentRows.push(
        `(${sqlAscii(maSC)}, ${sqlStr(inc.hangMuc)}, ${sqlStr(inc.nguyenNhan)}, ${safeAmt}, ${sqlAscii(target.traDo)}, ${sqlStr(inc.trangThai || 'Đã bồi thường')}, ${sqlAscii(target.maDon)})`
      );
    });
  }

  // 5. Inventory Imports & Balanced Usage (3 imports/month, usage = import so net stock is controlled cleanly in 99_anchors_and_reconcile.sql)
  const impQ = cfg.inventoryImports || { VT001: 16, VT002: 12, VT003: 5, VT004: 15, VT005: 7, VT006: 8, VT007: 6 };
  const pn1 = `PN${YY}${MM}01`;
  const pn2 = `PN${YY}${MM}02`;
  const pn3 = `PN${YY}${MM}03`;
  const d1 = `${cfg.year}-${MM}-03 09:20:00`;
  const d2 = `${cfg.year}-${MM}-12 14:15:00`;
  const d3 = `${cfg.year}-${MM}-${pad2(Math.min(21, endDay))} 10:35:00`;

  importRows.push(
    `(${sqlAscii(pn1)}, ${sqlAscii(d1)}, N'Chờ duyệt', 'NCC01')`,
    `(${sqlAscii(pn2)}, ${sqlAscii(d2)}, N'Chờ duyệt', 'NCC02')`,
    `(${sqlAscii(pn3)}, ${sqlAscii(d3)}, N'Chờ duyệt', 'NCC03')`
  );
  const priceMap = new Map(reg.materials.map((m) => [m.MaVatTu, m.DonGiaNhap]));
  importDetailRows.push(
    `('VT001', ${sqlAscii(pn1)}, ${impQ.VT001}.00, ${priceMap.get('VT001')})`,
    `('VT002', ${sqlAscii(pn1)}, ${impQ.VT002}.00, ${priceMap.get('VT002')})`,
    `('VT003', ${sqlAscii(pn1)}, ${impQ.VT003}.00, ${priceMap.get('VT003')})`,
    `('VT004', ${sqlAscii(pn2)}, ${impQ.VT004}.00, ${priceMap.get('VT004')})`,
    `('VT005', ${sqlAscii(pn2)}, ${impQ.VT005}.00, ${priceMap.get('VT005')})`,
    `('VT006', ${sqlAscii(pn3)}, ${impQ.VT006}.00, ${priceMap.get('VT006')})`,
    `('VT007', ${sqlAscii(pn3)}, ${impQ.VT007}.00, ${priceMap.get('VT007')})`
  );

  // Usage splits (slightly less than or equal to import; net leftover kept positive so stock never goes negative!)
  let sdSeq = 1;
  for (const m of reg.materials) {
    const imported = impQ[m.MaVatTu] || 4;
    // Use (imported - 1) in month 1, and exact imported in months 2..12 -> leaves safe buffer, adjusted cleanly in 99_anchors
    let remaining = cfg.month === 1 ? Math.max(1, imported - 2) : imported;
    while (remaining > 0) {
      const take = Math.min(remaining, rng.int(1, 3));
      remaining -= take;
      const uDay = rng.int(Math.min(endDay, 4), endDay);
      const uTime = `${cfg.year}-${MM}-${pad2(uDay)} ${pad2(rng.int(8, 20))}:${pad2(rng.int(5, 55))}:${pad2(rng.int(5, 55))}`;
      usageRows.push(
        `(${sqlAscii(`SD${YY}${MM}${String(sdSeq++).padStart(3, '0')}`)}, ${take}.00, ${sqlAscii(uTime)}, ${sqlAscii(m.MaVatTu)}, ${sqlAscii(rng.pick(counterStaff))})`
      );
    }
  }

  // 6. Monthly Operating Expenses (enforce exact CK_CPVH_Nhom enum)
  const VALID_EXP_GROUPS = new Set(['Mặt bằng', 'Điện', 'Nước', 'Bảo trì máy', 'Marketing', 'Khác']);
  (cfg.expenses || []).forEach((ex, idx) => {
    const maCP = `CP${YY}${MM}${pad2(idx + 1)}`;
    const ngay = `${cfg.year}-${MM}-${pad2(Math.min(endDay, ex.ngay))}`;
    const safeNhom = VALID_EXP_GROUPS.has(ex.nhom) ? ex.nhom : 'Khác';
    const safePttt = ex.pttt === 'Tiền mặt' ? 'Tiền mặt' : 'Chuyển khoản';
    expenseRows.push(
      `(${sqlAscii(maCP)}, ${sqlStr(safeNhom)}, ${sqlStr(ex.ten)}, ${ex.soTien}, ${sqlAscii(ngay)}, ${sqlStr(safePttt)}, ${sqlAscii(ex.chungTu)}, ${sqlStr(ex.ghiChu || null)}, 'NV001', '${ngay} 16:00:00')`
    );
  });

  // Assemble SQL text
  const out = [];
  out.push('-- ============================================================================');
  out.push(`-- THÁNG ${MM}/${cfg.year}: ${cfg.theme}`);
  out.push(`-- Khoảng ngày: ${cfg.year}-${MM}-${pad2(startDay)} -> ${cfg.year}-${MM}-${pad2(endDay)} | Đơn: ${orderRows.length} | Giao nhận: ${deliveryRows.length} | Đánh giá: ${reviewRows.length}`);
  out.push('-- ============================================================================');
  out.push('');

  emitChunks(out, 'INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, MaCa, MaNhanVien, GioVao, GioRa, TrangThaiCong, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, GhiChu) VALUES', shiftRows);
  out.push('GO');

  emitChunks(out, 'INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, ThoiDiemTraDo, TrangThaiDon, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, GhiChu, MaKhachHang, MaNhanVien, MaCaLamViec, MaTraCuu, MaIdempotency, MaKhuyenMai, SoTienGiam, DiemSuDung) VALUES', orderRows);
  out.push('GO');

  emitChunks(out, 'INSERT INTO dbo.DONGIATB2B (MaDonGiat, MaHopDong) VALUES', b2bLinkRows);
  out.push('GO');

  emitChunks(out, 'INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung) VALUES', detailRows);
  out.push('GO');

  emitChunks(out, 'INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan, ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, GhiChu, MaDonGiat, MaNhanVien, SoTuiNhan, GhiChuBanGiao, LyDoThatBai, ThoiGianHenLaiDeXuat, ThoiDiemLayDo, ThoiDiemBanGiaoQuay, MaCaThuHoiCOD, ThoiDiemThuHoiCOD) VALUES', deliveryRows);
  out.push('GO');

  emitChunks(out, 'INSERT INTO dbo.LICHSUGIAONHAN (MaYeuCauGiaoNhan, TrangThaiTruoc, TrangThaiSau, LyDo, ThoiGianHenLaiDeXuat, GhiChu, MaNhanVienThucHien, ThoiDiemCapNhat) VALUES', deliveryHistRows);
  out.push('GO');

  if (statementRows.length) {
    emitChunks(out, 'INSERT INTO dbo.BANGKECONGNOB2B (MaBangKe, MaHopDong, TuNgay, DenNgay, SoDonTrongKy, TongTienDichVu, TongPhiGiaoNhan, HanThanhToan, ThoiDiemChot, MaNhanVienChot, TrangThaiThanhToan, PhuongThucThanhToan, ThoiDiemThanhToan, MaCaLamViec, MaNhanVienThu, GhiChu) VALUES', statementRows);
    out.push('GO');
    emitChunks(out, 'INSERT INTO dbo.CHITIETBANGKEB2B (MaBangKe, MaDonGiat) VALUES', statementDetailRows);
    out.push('GO');
  }

  if (incidentRows.length) {
    emitChunks(out, 'INSERT INTO dbo.SUCOBOITHUONG (MaSuCo, HangMucHuHong, MoTaNguyenNhan, MucTienBoiThuong, ThoiDiemGhiNhan, TrangThaiXuLy, MaDonGiat) VALUES', incidentRows);
    out.push('GO');
  }

  emitChunks(out, 'INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap) VALUES', importRows);
  out.push('GO');
  emitChunks(out, 'INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap) VALUES', importDetailRows);
  out.push('GO');
  out.push(`UPDATE dbo.PHIEUNHAPVATTU SET TrangThaiDuyet = N'Đã duyệt' WHERE MaPhieuNhap IN (${sqlAscii(pn1)}, ${sqlAscii(pn2)}, ${sqlAscii(pn3)});`);
  out.push('GO');

  emitChunks(out, 'INSERT INTO dbo.SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien) VALUES', usageRows);
  out.push('GO');

  emitChunks(out, 'INSERT INTO dbo.DATLICHONLINE (MaDatLich, HoTenKhach, SoDienThoai, DiaChiLayDo, ThoiGianHenLay, NhomDichVuDuKien, GhiChu, TrangThaiDatLich, MaDonGiat, MaNhanVienXuLy, ThoiDiemTao, ThoiDiemCapNhat, LyDoHuy, NguoiHuy) VALUES', bookingRows);
  out.push('GO');

  emitChunks(out, 'INSERT INTO dbo.DANHGIADICHVU (MaDanhGia, MaDonGiat, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia) VALUES', reviewRows);
  out.push('GO');

  emitChunks(out, 'INSERT INTO dbo.CHIPHIVANHANH (MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi, PhuongThucChi, SoChungTu, GhiChu, MaNhanVienGhiNhan, ThoiDiemTao) VALUES', expenseRows);
  out.push('GO');

  const outPath = path.join(SEED_DIR, 'months', `${cfg.year}_${MM}.sql`);
  fs.writeFileSync(outPath, out.join('\n') + '\n', 'utf8');

  const summary = {
    month: monthTag,
    file: path.relative(path.resolve(SEED_DIR, '..'), outPath),
    shifts: shiftRows.length,
    orders: orderRows.length,
    b2bOrders: b2bLinkRows.length,
    orderDetails: detailRows.length,
    deliveries: deliveryRows.length,
    deliveryTimeline: deliveryHistRows.length,
    b2bStatements: statementRows.length,
    bookings: bookingRows.length,
    reviews: reviewRows.length,
    incidents: incidentRows.length,
    expenses: expenseRows.length,
  };
  console.log(JSON.stringify(summary));
  return summary;
}
