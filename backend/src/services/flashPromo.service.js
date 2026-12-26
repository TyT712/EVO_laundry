import { sql } from '../config/db.js';
import { nowHueSqlDate } from '../utils/helpers.js';

const slots = [
  { slotKey: '00:00', title: 'Khung 00:00 Đêm', subtitle: 'Mở phát 5 mã mỗi 00:00' },
  { slotKey: '12:00', title: 'Khung 12:00 Trưa', subtitle: 'Mở phát 5 mã mỗi 12:00' },
];

// Use literal brackets and codes, including any SQL LIKE wildcard characters.
export const promoReservationsSql = `
  CROSS APPLY (
    SELECT COUNT(*) AS ReservedCount
    FROM dbo.DATLICHONLINE AS booking
    WHERE CHARINDEX(CONCAT(N'[KM:', promo.MaCode, N']'), booking.GhiChu) > 0
      AND (
        booking.TrangThaiDatLich = N'Chờ xác nhận'
        OR (
          booking.TrangThaiDatLich = N'Đã xác nhận'
          AND EXISTS (
            SELECT 1 FROM dbo.DONGIATSAY AS dg
            WHERE dg.MaDonGiat = booking.MaDonGiat
              AND dg.MaKhuyenMai IS NULL
              AND dg.TrangThaiDon <> N'Đã hủy'
          )
        )
      )
  ) AS reservations`;

async function seedToday(pool, { today, tomorrow, time }) {
  await pool.request().input('SeedDate', sql.VarChar(10), today).query(`
    SET NOCOUNT ON;
    DECLARE @Today DATE = CONVERT(DATE, @SeedDate, 23);
    DECLARE @YYMMDD CHAR(6) = CONVERT(CHAR(6), @Today, 12);

    INSERT INTO dbo.KHUYENMAI (
      MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa,
      DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc,
      GioiHanLuot, DaSuDung, TrangThai
    )
    SELECT code.MaKhuyenMai, code.MaCode, tier.TenChuongTrinh,
           CASE WHEN tier.GiamToiDa IS NULL THEN N'Số tiền cố định' ELSE N'Phần trăm' END,
           tier.GiaTriGiam, tier.GiamToiDa, tier.DonToiThieu,
           CONVERT(TIME(0), CONCAT(tier.SlotHour, ':00:00')), '23:59:59',
           @Today, @Today, 1, 0, N'Đang áp dụng'
    FROM (VALUES
      ('00', 1, N'Săn deal 00H #1 — Giảm 20%',     20, 30000,  80000),
      ('00', 2, N'Săn deal 00H #2 — Giảm 15%',     15, 25000,  60000),
      ('00', 3, N'Săn deal 00H #3 — Giảm 20K',  20000,  NULL,  80000),
      ('00', 4, N'Săn deal 00H #4 — Giảm 15K',  15000,  NULL,  60000),
      ('00', 5, N'Săn deal 00H #5 — Giảm 10K',  10000,  NULL,  40000),
      ('12', 1, N'Săn deal 12H #1 — Giảm 25%',     25, 35000, 100000),
      ('12', 2, N'Săn deal 12H #2 — Giảm 20%',     20, 30000,  80000),
      ('12', 3, N'Săn deal 12H #3 — Freeship 20K', 20000, NULL, 70000),
      ('12', 4, N'Săn deal 12H #4 — Giảm 15K',  15000,  NULL,  60000),
      ('12', 5, N'Săn deal 12H #5 — Giảm 10K',  10000,  NULL,  40000)
    ) AS tier(SlotHour, TierNumber, TenChuongTrinh, GiaTriGiam, GiamToiDa, DonToiThieu)
    CROSS APPLY (VALUES (
      CONCAT('FD', @YYMMDD, tier.SlotHour, '_', tier.TierNumber),
      CONCAT('EVO', tier.SlotHour, 'H', @YYMMDD, tier.TierNumber)
    )) AS code(MaKhuyenMai, MaCode)
    WHERE NOT EXISTS (
      SELECT 1 FROM dbo.KHUYENMAI WITH (UPDLOCK, HOLDLOCK)
      WHERE MaKhuyenMai = code.MaKhuyenMai
    ) AND NOT EXISTS (
      SELECT 1 FROM dbo.KHUYENMAI WITH (UPDLOCK, HOLDLOCK)
      WHERE MaCode = code.MaCode
    );
  `);
  return { today, tomorrow, time };
}

const pendingSeeds = new WeakMap();
const seededDays = new WeakMap();

export function clearFlashPromoSeedCache(pool) {
  seededDays.delete(pool);
}

export async function ensureTodayFlashPromos(pool) {
  const now = nowHueSqlDate();
  // The UTC fields already represent Hue wall time.
  const iso = now.toISOString();
  const today = iso.slice(0, 10);
  const time = iso.slice(11, 19);
  now.setUTCDate(now.getUTCDate() + 1);
  const tomorrow = now.toISOString().slice(0, 10);
  const clock = { today, tomorrow, time };

  if (seededDays.get(pool) === today) return clock;

  let pending = pendingSeeds.get(pool);
  if (!pending) {
    pending = seedToday(pool, clock)
      .catch((err) => {
        if (![2601, 2627, 1205].includes(err.number ?? err.originalError?.info?.number)) throw err;
        return seedToday(pool, clock);
      })
      .then((result) => {
        seededDays.set(pool, result.today);
        return result;
      })
      .finally(() => pendingSeeds.delete(pool));
    pendingSeeds.set(pool, pending);
  }
  const result = await pending;
  return result.today === today ? clock : ensureTodayFlashPromos(pool);
}

export async function getFlashPromos(pool) {
  const { today, tomorrow, time } = await ensureTodayFlashPromos(pool);
  const result = await pool.request()
    .input('Today', sql.VarChar(10), today)
    .input('IdPrefix', sql.VarChar(8), `FD${today.slice(2).replaceAll('-', '')}`)
    .query(`
      SELECT promo.MaKhuyenMai, promo.MaCode, promo.TenChuongTrinh, promo.LoaiGiam,
             promo.GiaTriGiam, promo.GiamToiDa, promo.DonToiThieu,
             CONVERT(CHAR(10), promo.NgayKetThuc, 23) AS NgayKetThuc,
             CONVERT(CHAR(8), promo.GioBatDauApDung, 108) AS GioBatDauApDung,
             CONVERT(CHAR(8), promo.GioKetThucApDung, 108) AS GioKetThucApDung,
             CAST(CASE WHEN promo.GioiHanLuot IS NOT NULL
                  AND promo.DaSuDung + reservations.ReservedCount >= promo.GioiHanLuot
                  THEN 1 ELSE 0 END AS BIT) AS isExhausted
      FROM dbo.KHUYENMAI AS promo
      ${promoReservationsSql}
      WHERE promo.NgayBatDau = @Today AND promo.NgayKetThuc = @Today
        AND (promo.MaKhuyenMai LIKE @IdPrefix + '00[_][1-5]'
          OR promo.MaKhuyenMai LIKE @IdPrefix + '12[_][1-5]')
        AND promo.TrangThai = N'Đang áp dụng'
      ORDER BY promo.MaKhuyenMai
    `);

  if (result.recordset.length < 10 && seededDays.get(pool) === today) {
    clearFlashPromoSeedCache(pool);
  }

  const beforeNoon = time < '12:00:00';
  return {
    serverNow: `${today}T${time}+07:00`,
    today,
    nextDrop: beforeNoon
      ? { slotKey: '12:00', label: 'Khung 12:00 trưa hôm nay', targetIso: `${today}T12:00:00+07:00` }
      : { slotKey: '00:00', label: 'Khung 00:00 đêm mai', targetIso: `${tomorrow}T00:00:00+07:00` },
    slots: slots.map((slot) => {
      const unlockTime = slot.slotKey;
      const isUnlocked = time >= `${unlockTime}:00`;
      const items = result.recordset
        .filter((promo) => promo.MaKhuyenMai.slice(8, 10) === unlockTime.slice(0, 2))
        .map((promo) => {
          const isAvailableNow = isUnlocked && time >= promo.GioBatDauApDung && time <= promo.GioKetThucApDung;
          return {
            ...promo,
            MaCode: isAvailableNow ? promo.MaCode : null,
            isUnlocked: isAvailableNow,
            status: !isAvailableNow ? 'locked' : promo.isExhausted ? 'exhausted' : 'available',
          };
        });
      return {
        ...slot, unlockTime, isUnlocked,
        totalCodes: items.length,
        remainingCodes: items.filter((item) => item.status === 'available').length,
        items,
      };
    }),
  };
}
