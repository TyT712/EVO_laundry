import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dailyPlan, SHIFTS } from './hue-data.mjs';

const ROOT = dirname(process.argv[1]);
const FIRST_DATE = '2026-12-19';
const MAX_END_DATE = '2027-01-04';
const MAX_END_SLOT = SHIFTS.length;
const OPEN_DELAY_MINUTES = 2;
const CREW = ['NV002', 'NV003', 'NV005'];
const SCHEDULE = [
  ['HD_B2B_01', '09:00', '16:00', 'NV004'],
  ['HD_B2B_02', '08:30', '15:30', 'NV006'],
  ['HD_B2B_03', '10:00', '17:00', 'NV004'],
  ['HD_B2B_04', '14:00', '20:00', 'NV006'],
];
const PROMOS = "('KM001', 'KM002', 'KM003', 'KM004')";

function addDays(date, days) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
}

function parseArgs(args) {
  const options = { server: '.\\SQLEXPRESS', db: 'EVO_Laundry' };
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (seen.has(flag)) throw new Error(`Cờ bị lặp ` + flag);
    seen.add(flag);
    if (['--include-today', '--dry-run', '--open-current'].includes(flag)) {
      options[flag.slice(2)] = true;
      continue;
    }
    if (!['--date', '--until', '--shift', '--server', '--db'].includes(flag) || !args[i + 1]
      || args[i + 1].startsWith('--')) throw new Error(`Cờ hoặc giá trị không hợp lệ ` + flag);
    options[flag.slice(2)] = args[++i];
  }
  if (options.date && options.until) throw new Error('Chọn một trong hai cờ --date và --until.');
  if (options['open-current'] && (options.date || options.until || options['include-today'])) {
    throw new Error('--open-current chỉ dùng khi chạy đồng bộ hiện tại (không đi kèm --date, --until hay --include-today).');
  }
  if (options.shift && (!SHIFTS.some(shift => shift.code === options.shift) || !(options.date || options.until))) {
    throw new Error('--shift cần mã CA_SANG, CA_CHIEU hoặc CA_TOI và đi kèm --date hoặc --until.');
  }
  for (const date of [options.date, options.until].filter(Boolean)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < FIRST_DATE || (options.date && date > MAX_END_DATE)
      || !Number.isFinite(Date.parse(date)) || addDays(date, 0) !== date) {
      throw new Error(`Ngày phải hợp lệ, từ ${FIRST_DATE}. --date không được sau ${MAX_END_DATE}.`);
    }
  }
  if (options.db.length > 128 || /[\r\n\u0000]/.test(options.db)) {
    throw new Error('Tên CSDL không hợp lệ.');
  }
  return options;
}

function sqlLiteral(value) {
  if (value === null) return 'NULL';
  if (typeof value === 'number') return String(value);
  return "N'" + value.replaceAll("'", "''") + "'";
}

function values(rows) {
  return rows.map(row => '(' + row.map(sqlLiteral).join(', ') + ')').join(',\n    ');
}

function header(db) {
  return `USE [${db.replaceAll(']', ']]')}];
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
`;
}

function sqlcmd(options, file) {
  const result = spawnSync('sqlcmd', [
    '-S', options.server, '-E', '-C', '-d', options.db, '-f', '65001', '-b',
    '-l', '10', '-r1', '-x', '-y', '0', '-w', '65535', '-i', file,
  ], { encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error((result.stderr || result.stdout).trim() || `sqlcmd thoát với mã ${result.status}.`);
  return result.stdout.trim();
}

function readJson(options, projection) {
  const file = join(ROOT, 'sql', `read_${process.pid}.sql`);
  writeFileSync(file, header(options.db) + `
DECLARE @BotJson NVARCHAR(MAX) = (SELECT ${projection} FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
SELECT N'BOT_JSON:' + @BotJson;
GO
`, 'utf8');
  try {
    const output = sqlcmd(options, file);
    const json = output.split(/\r?\n/).find(line => line.startsWith('BOT_JSON:'));
    if (!json) throw new Error('sqlcmd không trả về dữ liệu trạng thái của bot.');
    return JSON.parse(json.slice('BOT_JSON:'.length));
  } finally {
    unlinkSync(file);
  }
}

function cashSources(before) {
  return `
    SELECT SoTienThucNhan AS SoDu, ThoiGianBanGiao AS Moc, CAST(0 AS BIGINT) AS ThuTu
    FROM dbo.CALAMVIEC
    WHERE TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
      AND SoTienThucNhan IS NOT NULL AND ThoiGianBanGiao <= ${before}
    UNION ALL
    SELECT parsed.SoDu, nk.ThoiDiemThaoTac, nk.MaNhatKy
    FROM dbo.NHATKYTHAOTAC nk
    CROSS APPLY (SELECT TRY_CONVERT(DECIMAL(14,0), JSON_VALUE(
        CASE WHEN ISJSON(nk.ChiTietThayDoi) = 1 THEN nk.ChiTietThayDoi END, '$.soDuSau')) AS SoDu) parsed
    WHERE nk.DoiTuongTacDong = N'KET_TIEN_MAT' AND nk.HanhDong = N'Cập nhật két tiền mặt'
      AND nk.ThoiDiemThaoTac <= ${before} AND parsed.SoDu >= 0`;
}

function olderShift(alias) {
  return `(${alias}.NgayLamViec < @Day OR (${alias}.NgayLamViec = @Day AND ${alias}.MaCa IN (
    SELECT MaCa FROM dbo.CA WHERE GioBatDau < CAST(@OpenAt AS TIME(0)))))`;
}

function carryFilter() {
  return `
    dg.ThoiDiemTao >= DATEADD(DAY, -5, @Day)
    AND dg.ThoiDiemTao < @OpenAt
    AND (dg.ThoiDiemTao < @Day OR dg.MaIdempotency LIKE 'daily-bot:%')
    AND dg.TrangThaiDon IN (N'Tiếp nhận', N'Đang giặt', N'Đang sấy/là', N'Chờ trả hàng')
    AND dg.ThoiDiemTraDo IS NULL
    AND dg.TrangThaiThanhToan IN (N'Chưa thanh toán', N'Đã thanh toán')
    AND NOT EXISTS (SELECT 1 FROM dbo.DONGIATB2B b WHERE b.MaDonGiat = dg.MaDonGiat)
    AND NOT EXISTS (SELECT 1 FROM dbo.THANHLYDOTON tl WHERE tl.MaDonGiat = dg.MaDonGiat)
    AND EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDonGiat = dg.MaDonGiat)`;
}

function customerSql(customers, tag) {
  return customers.map(({ name, phones, address }, index) => `
INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu)
SELECT TOP (1) 'DBKH${tag}${index}', ${sqlLiteral(name)}, p.Phone, ${sqlLiteral(address)}, N'Khách mới tại Huế'
FROM (VALUES ${values(phones.map((phone, candidate) => [candidate, phone]))}) p(Preference, Phone)
WHERE NOT EXISTS (SELECT 1 FROM dbo.KHACHHANG WITH (UPDLOCK, HOLDLOCK) WHERE SoDienThoai = p.Phone)
  AND NOT EXISTS (SELECT 1 FROM dbo.KHACHHANG WHERE MaKhachHang = 'DBKH${tag}${index}')
ORDER BY p.Preference;`).join('\n');
}

function oldShiftSql() {
  return `
-- Bàn giao ca cũ trước khi xác định số dư đầu ca đang nạp.
UPDATE clv
SET GioRa = closing.AtTime, ThoiGianBanGiao = closing.AtTime, SoTienTheoSo = amounts.Expected,
    SoTienThucNhan = amounts.Expected, TrangThaiChotCa = N'Đã đối soát',
    GhiChu = LEFT(CONCAT(N'[KET_DAU_CA:', opening.Amount, N'|KY_VONG:', opening.Amount,
        N'|LECH:0] Bàn giao két tự động ', ISNULL(clv.GhiChu, N'')), 300)
OUTPUT inserted.ThoiGianBanGiao, N'Đối soát ca làm việc', CONCAT(N'CALAMVIEC:', inserted.MaCaLamViec),
    CONCAT(N'Chốt ca quá ngày. Tiền thực nhận: ', inserted.SoTienThucNhan), 'NV001'
INTO @OldShiftAudit
FROM dbo.CALAMVIEC clv
JOIN dbo.vw_DoiSoatCaLamViec v ON v.MaCaLamViec = clv.MaCaLamViec
CROSS APPLY (SELECT CHARINDEX(N'[KET_DAU_CA:', clv.GhiChu) AS StartAt) tag
CROSS APPLY (SELECT CHARINDEX(N'|', clv.GhiChu, tag.StartAt + 12) AS EndAt) delimiter
CROSS APPLY (SELECT COALESCE(TRY_CONVERT(DECIMAL(14,0), SUBSTRING(clv.GhiChu, tag.StartAt + 12,
    CASE WHEN tag.StartAt > 0 AND delimiter.EndAt > tag.StartAt + 12
      THEN delimiter.EndAt - tag.StartAt - 12 ELSE 0 END)), 0) AS Amount) opening
CROSS APPLY (SELECT opening.Amount + v.DoanhThuTienMatTinhToan AS Expected) amounts
CROSS APPLY (SELECT DATEADD(SECOND, DATEDIFF(SECOND, CAST('00:00' AS TIME), v.GioKetThuc),
    CAST(clv.NgayLamViec AS DATETIME2(0))) AS ShiftEnd) scheduled
CROSS APPLY (SELECT CASE WHEN clv.GioVao > scheduled.ShiftEnd THEN clv.GioVao
    ELSE scheduled.ShiftEnd END AS AtTime) closing
WHERE ${olderShift('clv')} AND clv.TrangThaiChotCa = N'Đang mở';

INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
SELECT AtTime, ActionName, TargetName, Detail, Staff FROM @OldShiftAudit;

DECLARE @Drawer DECIMAL(14,0) = COALESCE((
    SELECT TOP (1) SoDu FROM (${cashSources('@OpenAt')}
        UNION ALL SELECT clv.SoTienThucNhan, clv.ThoiGianBanGiao, 0
        FROM dbo.CALAMVIEC clv JOIN @OldShiftAudit a ON a.TargetName = CONCAT(N'CALAMVIEC:', clv.MaCaLamViec)
    ) m ORDER BY Moc DESC, ThuTu DESC
), 0);
`;
}


function preferredCounterStaff(date, slot) {
  const rotation = Math.round((Date.parse(date) - Date.parse(FIRST_DATE)) / 86400000) % CREW.length;
  return CREW[(rotation + slot - 1) % CREW.length];
}

function shiftPlanSql(date, tag, shift, difference) {
  const preferred = preferredCounterStaff(date, shift.slot);
  return `
DECLARE @ShiftId VARCHAR(20) = 'CLV${tag}_${shift.suffix}', @ExistingId VARCHAR(20),
    @Staff VARCHAR(20), @OldStatus NVARCHAR(30), @ExistingNotes NVARCHAR(300),
    @NoteStart INT, @NoteEnd INT, @Difference INT = ${difference};
SELECT TOP (1) @ExistingId = MaCaLamViec, @Staff = MaNhanVien,
    @OldStatus = TrangThaiChotCa, @ExistingNotes = GhiChu
FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
WHERE NgayLamViec = @Day AND MaCa = @ShiftCode AND TrangThaiChotCa <> N'Không giữ két'
ORDER BY CASE WHEN TrangThaiChotCa = N'Đang mở' THEN 1 ELSE 0 END, MaCaLamViec;

IF @OldStatus IN (N'Đã chốt ca', N'Đã đối soát')
BEGIN
    COMMIT TRANSACTION;
    SELECT N'BOT_SKIP: ${date} ${shift.code} đã bàn giao.';
    RETURN;
END;

IF @ExistingId IS NOT NULL SET @ShiftId = @ExistingId;
ELSE
    SELECT TOP (1) @Staff = nv.MaNhanVien FROM dbo.NHANVIEN nv
    WHERE nv.MaNhanVien IN ('NV002', 'NV003', 'NV005') AND nv.TrangThaiLamViec = N'Đang làm việc'
      AND nv.VaiTro = N'Nhân viên tại quầy'
      AND NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC clv WITH (UPDLOCK, HOLDLOCK)
          WHERE clv.NgayLamViec = @Day AND clv.MaCa = @ShiftCode AND clv.MaNhanVien = nv.MaNhanVien)
    ORDER BY CASE WHEN nv.MaNhanVien = '${preferred}' THEN 0 ELSE 1 END, nv.MaNhanVien;

IF @Staff IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.CA WHERE MaCa = @ShiftCode)
    THROW 51002, N'Thiếu ca hoặc nhân viên quầy phù hợp để nạp dữ liệu.', 1;
`;
}

function openShiftSql(tag) {
  return `
-- Ca lịch sử có thể được ghi thẳng dưới trạng thái đã chốt nếu ca mới hơn đang mở.
-- Cả bản ghi tạm và số tiền bàn giao cuối cùng nằm trong cùng giao dịch.
IF @OldStatus IS NULL
    INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, MaCa, MaNhanVien, GioVao,
        TrangThaiCong, TrangThaiChotCa, GhiChu)
    SELECT @ShiftId, @Day, @ShiftCode, @Staff, DATEADD(SECOND, -(25 + (@Salt + @Slot * 113) % 200), @OpenAt),
        N'Đúng giờ', IIF(EXISTS (SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
            WHERE TrangThaiChotCa = N'Đang mở'), N'Đã chốt ca', N'Đang mở'),
        CONCAT(N'[KET_DAU_CA:', @Drawer, N'|KY_VONG:', @Drawer, N'|LECH:0]');
ELSE
BEGIN
    SET @NoteStart = CHARINDEX(N'[KET_DAU_CA:', @ExistingNotes) + LEN(N'[KET_DAU_CA:');
    SET @NoteEnd = CHARINDEX(N'|', @ExistingNotes, @NoteStart);
    IF @NoteStart > LEN(N'[KET_DAU_CA:') AND @NoteEnd > @NoteStart
        SET @Drawer = COALESCE(TRY_CONVERT(DECIMAL(14,0),
            SUBSTRING(@ExistingNotes, @NoteStart, @NoteEnd - @NoteStart)), @Drawer);
    SET @Difference = 0;
END;

INSERT INTO dbo.CALAMVIEC (MaCaLamViec, NgayLamViec, MaCa, MaNhanVien, GioVao, GioRa,
    TrangThaiCong, TrangThaiChotCa, SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao)
SELECT p.Id, @Day, @ShiftCode, p.Staff, DATEADD(SECOND, p.Late, @OpenAt),
    DATEADD(SECOND, p.Extra, @CloseAt), IIF(p.Late > 0, N'Đi trễ', N'Đúng giờ'),
    N'Không giữ két', 0, NULL, NULL
FROM (VALUES ('CLV${tag}_SH1', 'NV004', 1, ${Number(tag) % 151 - 90}, 61),
             ('CLV${tag}_SH2', 'NV006', 2, ${Number(tag) % 171 - 85}, 103)) p(Id, Staff, Slot, Late, Extra)
WHERE p.Slot = @Slot AND NOT EXISTS (SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
    WHERE MaNhanVien = p.Staff AND MaCa = @ShiftCode AND NgayLamViec = @Day);

EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @Staff;
`;
}

function b2cSql(plan, tag) {
  return `
-- Lập đơn và dòng dịch vụ theo bảng giá tại thời điểm nạp.
DECLARE @Orders TABLE (
  No INT PRIMARY KEY, Id VARCHAR(20), Status NVARCHAR(30), Delivery INT, CreatedAt DATETIME2(0),
  DesiredReturn DATETIME2(0), Lines INT, Seed INT, Payment NVARCHAR(30), Promo BIT, Redeem INT, Booking BIT
);
INSERT INTO @Orders
SELECT p.No, p.Id, p.Status, p.Delivery, a.CreatedAt,
    DATEADD(SECOND, p.Delay, a.CreatedAt), p.Lines, p.Seed, p.Payment, p.Promo, p.Redeem, p.Booking
FROM (VALUES ${values(plan.orders.map(order => [
    order.no, `DBDG${tag}${String(order.no).padStart(2, '0')}`, order.status, order.delivery, order.timing,
    order.returnDelay, order.serviceCount, order.seed, order.payment, +order.promo, order.redeem, +order.booking,
  ]))}) p(No, Id, Status, Delivery, TimeOfDay, Delay, Lines, Seed, Payment, Promo, Redeem, Booking)
CROSS APPLY (SELECT DATEADD(SECOND, p.TimeOfDay, @Midnight) AS CreatedAt) a
WHERE NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY dg WITH (UPDLOCK, HOLDLOCK)
    WHERE dg.MaDonGiat = p.Id OR dg.MaIdempotency = CONCAT('daily-bot:', p.Id));

INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, MaKhachHang, MaNhanVien, MaTraCuu, MaIdempotency, GhiChu)
SELECT o.Id, o.CreatedAt, IIF(o.Status = N'Đã trả hàng', o.DesiredReturn, DATEADD(HOUR, 15, o.CreatedAt)),
    kh.MaKhachHang, @Staff, REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''), CONCAT('daily-bot:', o.Id),
    N'Đơn lẻ vận hành tại Huế'
FROM @Orders o
CROSS APPLY (
    SELECT TOP (1) k.MaKhachHang
    FROM dbo.KHACHHANG k
    WHERE k.LoaiKhachHang = N'Cá nhân'
      AND ((o.Delivery = 0 AND o.Booking = 0)
        OR (NULLIF(k.SoDienThoai, '') IS NOT NULL AND NULLIF(k.DiaChi, N'') IS NOT NULL))
    ORDER BY CASE WHEN o.Seed % 100 < 45 AND k.MaKhachHang LIKE 'KH00[0-2]%' THEN 0 ELSE 1 END,
        CHECKSUM(o.Seed, k.MaKhachHang), k.MaKhachHang
) kh
WHERE o.CreatedAt >= @OpenAt AND o.CreatedAt < @CloseAt;
IF @@ROWCOUNT <> (SELECT COUNT(*) FROM @Orders)
    THROW 51004, N'Thiếu hồ sơ khách hàng hoặc ca nhận cho đơn lẻ.', 1;

INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung)
SELECT o.Id, d.MaDichVu,
    CASE WHEN d.DonViTinh = N'Kg' AND o.Status IN (N'Tiếp nhận', N'Đang giặt') THEN 0
         WHEN d.DonViTinh = N'Kg' THEN (18 + (d.Draw % 45)) / 10.0
         ELSE 1 + d.Draw % 5 END,
    d.DonGiaNiemYet, d.MucGiaToiThieu
FROM @Orders o
CROSS APPLY (
    SELECT TOP (o.Lines) dv.*, (CHECKSUM(o.Seed, dv.MaDichVu, 'SL') & 2147483647) AS Draw
    FROM dbo.vw_DichVu dv
    WHERE dv.TrangThaiApDung = N'Đang áp dụng' AND dv.NgayHieuLuc <= @Day
    ORDER BY CASE WHEN dv.DonViTinh = N'Kg' AND o.Status IN (N'Tiếp nhận', N'Đang giặt') THEN 0 ELSE 1 END,
        CHECKSUM(o.Seed, dv.MaDichVu, 'DV'), dv.MaDichVu
) d;
IF EXISTS (SELECT 1 FROM @Orders o
    WHERE (SELECT COUNT(*) FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDonGiat = o.Id) <> o.Lines
      OR (o.Status IN (N'Tiếp nhận', N'Đang giặt') AND NOT EXISTS (
          SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDonGiat = o.Id AND ct.SoLuong = 0
      )))
    THROW 51005, N'Bảng giá hiện tại thiếu dịch vụ phù hợp cho kế hoạch ngày.', 1;

DECLARE @Work TABLE (
    Id VARCHAR(20) PRIMARY KEY, Slot INT, ReturnAt DATETIME2(0), Payment NVARCHAR(30),
    Promo BIT NOT NULL, Redeem INT NOT NULL, NewOrder BIT NOT NULL
);
INSERT INTO @Work
SELECT o.Id, @Slot,
    CASE WHEN o.DesiredReturn >= @CloseAt THEN DATEADD(SECOND, -1 - o.Seed % 300, @CloseAt)
        ELSE o.DesiredReturn END, o.Payment, o.Promo, o.Redeem, 1
FROM @Orders o
WHERE o.Status = N'Đã trả hàng';

INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
    ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, MaDonGiat, MaNhanVien)
SELECT CONCAT(o.Id, p.Suffix), p.Kind, kh.DiaChi, kh.SoDienThoai, p.AtTime, 20000, 0,
    N'Giao thành công', p.AtTime, o.Id, IIF((o.Seed + p.Leg) % 2 = 0, 'NV004', 'NV006')
FROM @Orders o JOIN @Work w ON w.Id = o.Id
JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = o.Id
JOIN dbo.KHACHHANG kh ON kh.MaKhachHang = dg.MaKhachHang
CROSS APPLY (VALUES (1, 'L', N'Lấy đồ tận nơi', o.CreatedAt),
                    (2, 'G', N'Giao trả tận nơi', w.ReturnAt)) p(Leg, Suffix, Kind, AtTime)
WHERE o.Delivery = 2 OR (o.Delivery = 1 AND p.Leg = 1) OR (o.Delivery = 3 AND p.Leg = 2);

UPDATE dg SET TrangThaiDon = o.Status
FROM dbo.DONGIATSAY dg JOIN @Orders o ON o.Id = dg.MaDonGiat
WHERE o.Status IN (N'Đang giặt', N'Đang sấy/là', N'Chờ trả hàng');

-- Chia đơn cuốn chiếu của các ngày trước giữa ca sáng và ca chiều.
DECLARE @Carry TABLE (Id VARCHAR(20) PRIMARY KEY, Draw INT, CanReturn BIT);
INSERT INTO @Carry
SELECT dg.MaDonGiat, CHECKSUM(dg.MaDonGiat, @Day, 'carry') & 2147483647,
    CASE WHEN EXISTS (
        SELECT 1 FROM dbo.YEUCAUGIAONHAN yc WITH (UPDLOCK, HOLDLOCK)
        WHERE yc.MaDonGiat = dg.MaDonGiat AND yc.TrangThaiGiaoNhan <> N'Đã hủy'
          AND (yc.TrangThaiGiaoNhan <> N'Giao thành công'
            OR (yc.SoTienThuHo > 0 AND dg.TrangThaiThanhToan = N'Chưa thanh toán'))
    ) THEN 0 ELSE 1 END
FROM dbo.DONGIATSAY dg WITH (UPDLOCK, HOLDLOCK)
WHERE ${carryFilter()}
  AND ((dg.ThoiDiemTao < @Day AND @Slot = 1 + (CHECKSUM(dg.MaDonGiat, @Day, 'carry') & 2147483647) % 2)
    OR (dg.ThoiDiemTao >= @Day AND @Slot = 2))
  AND NOT EXISTS (SELECT 1 FROM dbo.YEUCAUGIAONHAN yc WHERE yc.MaDonGiat = dg.MaDonGiat
      AND yc.LoaiLuot = N'Lấy đồ tận nơi' AND yc.TrangThaiGiaoNhan NOT IN (N'Đã hủy', N'Giao thành công'));

UPDATE ct SET SoLuong = (18 + ((CHECKSUM(c.Draw, ct.MaDichVu) & 2147483647) % 45)) / 10.0
FROM dbo.CHITIETDONGIAT ct JOIN @Carry c ON c.Id = ct.MaDonGiat
JOIN dbo.vw_DichVu dv ON dv.MaDichVu = ct.MaDichVu
WHERE dv.DonViTinh = N'Kg' AND ct.SoLuong = 0;

UPDATE dg SET TrangThaiDon = N'Chờ trả hàng'
FROM dbo.DONGIATSAY dg JOIN @Carry c ON c.Id = dg.MaDonGiat
WHERE dg.TrangThaiDon <> N'Chờ trả hàng'
  AND NOT EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDonGiat = c.Id AND ct.SoLuong <= 0);

;WITH Candidates AS (
    SELECT c.*, ROW_NUMBER() OVER (ORDER BY c.Draw, c.Id) AS Position, COUNT(*) OVER () AS Total
    FROM @Carry c JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = c.Id
    WHERE c.CanReturn = 1 AND dg.TrangThaiDon = N'Chờ trả hàng'
      AND NOT EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT ct WHERE ct.MaDonGiat = c.Id AND ct.SoLuong <= 0)
)
INSERT INTO @Work
SELECT c.Id, @Slot, DATEADD(SECOND, 900 + c.Draw % 16200, @OpenAt),
    IIF((c.Draw / 10) % 100 < 45, N'Tiền mặt', N'Chuyển khoản'), 0, 0, 0
FROM Candidates c
WHERE c.Position <= ROUND(c.Total * 0.8, 0);
`;
}


function settlementSql() {
  return `
-- Thu tiền của ca đang nạp trước khi tổng hợp số tiền bàn giao.
DECLARE @ProcessedCarry INT = 0, @Order VARCHAR(20), @ReturnAt DATETIME2(0),
    @Payment NVARCHAR(30), @Promo BIT, @Redeem INT, @IsNew BIT, @Customer VARCHAR(20),
    @Code VARCHAR(20), @Discount DECIMAL(12,0), @ServiceTotal DECIMAL(14,0), @Total DECIMAL(14,0),
    @OrderTime DATETIME2(0), @COD VARCHAR(20);
    WHILE EXISTS (SELECT 1 FROM @Work WHERE Slot = @Slot)
    BEGIN
        SELECT TOP (1) @Order = Id, @ReturnAt = ReturnAt, @Payment = Payment, @Promo = Promo,
            @Redeem = Redeem, @IsNew = NewOrder
        FROM @Work WHERE Slot = @Slot ORDER BY ReturnAt, Id;

        IF EXISTS (SELECT 1 FROM dbo.DONGIATSAY WHERE MaDonGiat = @Order AND TrangThaiThanhToan = N'Đã thanh toán')
            UPDATE dbo.DONGIATSAY SET TrangThaiDon = N'Đã trả hàng', ThoiDiemTraDo = @ReturnAt
            WHERE MaDonGiat = @Order;
        ELSE
        BEGIN
            SELECT @Customer = MaKhachHang, @OrderTime = ThoiDiemTao FROM dbo.DONGIATSAY WHERE MaDonGiat = @Order;
            SET @Code = NULL;
            SET @COD = NULL;
            IF @Promo = 1
            BEGIN
                SET @ServiceTotal = dbo.fn_TinhTongTienDichVu(@Order);
                SELECT TOP (1) @Code = km.MaKhuyenMai,
                    @Discount = CASE WHEN raw.Amount > @ServiceTotal THEN @ServiceTotal
                        WHEN km.LoaiGiam = N'Phần trăm' AND raw.Amount > km.GiamToiDa THEN km.GiamToiDa
                        ELSE raw.Amount END
                FROM dbo.KHUYENMAI km WITH (UPDLOCK, HOLDLOCK)
                CROSS APPLY (SELECT CASE WHEN km.LoaiGiam = N'Phần trăm'
                    THEN ROUND(@ServiceTotal * km.GiaTriGiam / 100.0, 0) ELSE km.GiaTriGiam END AS Amount) raw
                WHERE km.MaKhuyenMai IN ${PROMOS} AND km.TrangThai = N'Đang áp dụng'
                  AND @Day BETWEEN km.NgayBatDau AND km.NgayKetThuc
                  AND (km.GioBatDauApDung IS NULL OR CAST(@OrderTime AS TIME) BETWEEN km.GioBatDauApDung AND km.GioKetThucApDung)
                  AND @ServiceTotal >= km.DonToiThieu AND (km.GioiHanLuot IS NULL OR km.DaSuDung < km.GioiHanLuot)
                ORDER BY CHECKSUM(@Order, km.MaKhuyenMai), km.MaKhuyenMai;

                IF @Code IS NOT NULL
                BEGIN
                    UPDATE dbo.KHUYENMAI SET DaSuDung += 1 WHERE MaKhuyenMai = @Code;
                    UPDATE dbo.DONGIATSAY SET MaKhuyenMai = @Code, SoTienGiam = @Discount WHERE MaDonGiat = @Order;
                END;
            END;

            SET @Total = dbo.fn_TinhTongThanhToan(@Order);
            IF @Redeem > 0
                SELECT @Redeem = CASE WHEN SoDienThoai IS NOT NULL AND DiemTichLuy >= 200
                    AND @Total >= @Redeem * 10
                    THEN IIF(DiemTichLuy >= @Redeem, @Redeem, DiemTichLuy / 100 * 100) ELSE 0 END
                FROM dbo.KHACHHANG WITH (UPDLOCK, HOLDLOCK) WHERE MaKhachHang = @Customer;
            SET @Total -= @Redeem * 10;

            IF @IsNew = 1 AND @Payment = N'Tiền mặt' AND @Total > 0
                SELECT @COD = MaYeuCauGiaoNhan FROM dbo.YEUCAUGIAONHAN
                WHERE MaDonGiat = @Order AND LoaiLuot = N'Giao trả tận nơi'
                  AND TrangThaiGiaoNhan = N'Giao thành công';

            UPDATE dbo.KHACHHANG
            SET DiemTichLuy = DiemTichLuy - @Redeem + CAST(FLOOR(@Total / 10000.0) AS INT)
            WHERE MaKhachHang = @Customer AND LoaiKhachHang = N'Cá nhân' AND SoDienThoai IS NOT NULL;

            UPDATE dbo.DONGIATSAY SET TrangThaiDon = N'Đã trả hàng', ThoiDiemTraDo = @ReturnAt,
                TrangThaiThanhToan = N'Đã thanh toán', PhuongThucThanhToan = @Payment, ThoiDiemThanhToan = @ReturnAt,
                MaCaLamViec = @ShiftId, DiemSuDung = @Redeem WHERE MaDonGiat = @Order;

            IF @COD IS NOT NULL
            BEGIN
                UPDATE dbo.YEUCAUGIAONHAN SET SoTienThuHo = @Total WHERE MaYeuCauGiaoNhan = @COD;
                INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
                VALUES (@ReturnAt, N'Quy tiền thu hộ COD vào ca', CONCAT(N'YEUCAUGIAONHAN:', @COD),
                    CONCAT(N'Quy COD đơn ', @Order, N' vào ca ', @ShiftId, N', số tiền: ', @Total, N'đ'), @Staff);
            END;
        END;

        DELETE FROM @Work WHERE Id = @Order;
        SET @ProcessedCarry += IIF(@IsNew = 0, 1, 0);
    END;

`;
}

function closeShiftSql() {
  return `
DECLARE @Expected DECIMAL(14,0), @Actual DECIMAL(14,0), @HandoverAt DATETIME2(0);
SELECT @HandoverAt = CASE WHEN GioVao > @CloseAt THEN GioVao ELSE @CloseAt END
FROM dbo.CALAMVIEC WHERE MaCaLamViec = @ShiftId;

SELECT @Expected = @Drawer + DoanhThuTienMatTinhToan
FROM dbo.vw_DoiSoatCaLamViec WHERE MaCaLamViec = @ShiftId;
SET @Actual = IIF(@Expected + @Difference < 0, @Expected, @Expected + @Difference);

UPDATE dbo.CALAMVIEC
SET SoTienTheoSo = @Expected, SoTienThucNhan = @Actual, GioRa = @HandoverAt, ThoiGianBanGiao = @HandoverAt,
    TrangThaiChotCa = IIF(@FinalShift = 1, N'Đã chốt ca', N'Đã đối soát'),
    GhiChu = LEFT(CONCAT(N'[KET_DAU_CA:', @Drawer, N'|KY_VONG:', @Drawer, N'|LECH:0]',
        N' Bàn giao két tự động', IIF(@Actual = @Expected, N'', N' - lệch tiền lẻ khi kiểm két'),
        CASE WHEN @ExistingNotes IS NULL THEN N''
             WHEN @NoteEnd > 0 AND CHARINDEX(N']', @ExistingNotes, @NoteEnd) > 0
                THEN SUBSTRING(@ExistingNotes, CHARINDEX(N']', @ExistingNotes, @NoteEnd) + 1, 300)
             ELSE CONCAT(N' ', @ExistingNotes) END), 300)
WHERE MaCaLamViec = @ShiftId;

-- Chỉ chuyển trạng thái ca trước đã được bot bàn giao sau ngày dữ liệu neo.
UPDATE clv SET TrangThaiChotCa = N'Đã đối soát'
FROM dbo.CALAMVIEC clv
WHERE ${olderShift('clv')} AND clv.NgayLamViec > '${FIRST_DATE}'
  AND clv.TrangThaiChotCa = N'Đã chốt ca' AND clv.GhiChu LIKE N'%Bàn giao két tự động%';

IF @Slot = 3 AND @Actual > 600000
BEGIN
    DECLARE @Withdrawal NVARCHAR(1000) = (
        SELECT N'Rút két' AS loai, @Actual - 500000 AS soTien, @Actual AS soDuTruoc, 500000 AS soDuSau,
            N'Rút tiền mặt cuối ngày về quỹ chính, để lại tiền lẻ đầu ngày' AS lyDo
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
    );
    INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
    SELECT DATEADD(SECOND, 1, @CloseAt), N'Cập nhật két tiền mặt', N'KET_TIEN_MAT', @Withdrawal, 'NV001'
    WHERE NOT EXISTS (SELECT 1 FROM dbo.NHATKYTHAOTAC
        WHERE ThoiDiemThaoTac = DATEADD(SECOND, 1, @CloseAt)
          AND DoiTuongTacDong = N'KET_TIEN_MAT' AND HanhDong = N'Cập nhật két tiền mặt');
END;
`;
}

function b2bSql(tag, plan) {
  return `
DECLARE @Schedules TABLE (Contract VARCHAR(20) PRIMARY KEY, Pickup VARCHAR(5), Delivery VARCHAR(5), Shipper VARCHAR(20));
INSERT INTO @Schedules VALUES ${values(SCHEDULE)};
UPDATE hd
SET GhiChu = CONCAT(N'[LICH_B2B:LAY=', s.Pickup, N'|GIAO=', s.Delivery, N'|SHIPPER=', s.Shipper, N'] ',
    LEFT(ISNULL(hd.GhiChu, N''), 400 - LEN(CONCAT(N'[LICH_B2B:LAY=', s.Pickup,
        N'|GIAO=', s.Delivery, N'|SHIPPER=', s.Shipper, N'] ')) - 1))
FROM dbo.HOPDONGB2B hd WITH (UPDLOCK, HOLDLOCK) JOIN @Schedules s ON s.Contract = hd.MaHopDong
WHERE CHARINDEX(N'[LICH_B2B:', ISNULL(hd.GhiChu, N'')) = 0;

DECLARE @B2B TABLE (
    Id VARCHAR(20) PRIMARY KEY, Contract VARCHAR(20), Customer VARCHAR(20), Discount DECIMAL(5,2),
    Pickup DATETIME2(0), Delivery DATETIME2(0), Shipper VARCHAR(20), Phone VARCHAR(15), Address NVARCHAR(255)
);
;WITH Selected AS (
SELECT TOP (${plan.b2bCount}) CONCAT('DBB${tag}', RIGHT(hd.MaHopDong, 2)) AS Id, hd.MaHopDong AS Contract,
    hd.MaKhachHang AS Customer, hd.TyLeChietKhau AS Discount,
    DATEADD(SECOND, DATEDIFF(SECOND, CAST('00:00' AS TIME), COALESCE(config.Pickup, CAST(s.Pickup AS TIME))), @Midnight) AS Pickup,
    DATEADD(SECOND, DATEDIFF(SECOND, CAST('00:00' AS TIME), COALESCE(config.Delivery, CAST(s.Delivery AS TIME))), @Midnight) AS Delivery,
    COALESCE(ship.MaNhanVien, s.Shipper) AS Shipper, COALESCE(hd.SoDienThoaiLienHe, kh.SoDienThoai) AS Phone,
    COALESCE(NULLIF(kh.DiaChi, N''), N'Đường Lê Lợi, TP. Huế') AS Address
FROM dbo.HOPDONGB2B hd WITH (UPDLOCK, HOLDLOCK)
JOIN @Schedules s ON s.Contract = hd.MaHopDong
JOIN dbo.KHACHHANG kh ON kh.MaKhachHang = hd.MaKhachHang
CROSS APPLY (SELECT CHARINDEX(N'[LICH_B2B:', hd.GhiChu) + 10 AS StartAt) a
CROSS APPLY (SELECT CHARINDEX(N']', hd.GhiChu, a.StartAt) AS EndAt) z
OUTER APPLY (
    SELECT MAX(CASE WHEN value LIKE N'LAY=%' THEN TRY_CONVERT(TIME(0), SUBSTRING(value, 5, 8)) END) AS Pickup,
        MAX(CASE WHEN value LIKE N'GIAO=%' THEN TRY_CONVERT(TIME(0), SUBSTRING(value, 6, 8)) END) AS Delivery,
        MAX(CASE WHEN value LIKE N'SHIPPER=%' THEN SUBSTRING(value, 9, 20) END) AS Shipper
    FROM STRING_SPLIT(SUBSTRING(hd.GhiChu, a.StartAt, IIF(z.EndAt > a.StartAt, z.EndAt - a.StartAt, 0)), N'|')
) config
LEFT JOIN dbo.NHANVIEN ship ON ship.MaNhanVien = config.Shipper
    AND ship.VaiTro = N'Nhân viên giao hàng' AND ship.TrangThaiLamViec = N'Đang làm việc'
WHERE hd.TrangThaiHopDong = N'Đang hiệu lực' AND @Day BETWEEN hd.NgayBatDau AND hd.NgayKetThuc
  AND COALESCE(hd.SoDienThoaiLienHe, kh.SoDienThoai) IS NOT NULL
ORDER BY CHECKSUM(${plan.b2bSeed}, hd.MaHopDong), hd.MaHopDong
)
INSERT INTO @B2B
SELECT Id, Contract, Customer, Discount, Pickup, Delivery, Shipper, Phone, Address
FROM Selected b
WHERE b.Pickup >= @OpenAt AND b.Pickup < @CloseAt
  AND NOT EXISTS (SELECT 1 FROM dbo.DONGIATSAY dg WITH (UPDLOCK, HOLDLOCK)
    WHERE dg.MaDonGiat = b.Id OR dg.MaIdempotency = CONCAT('daily-bot:', b.Id));

IF EXISTS (SELECT 1 FROM @B2B WHERE Delivery <= Pickup OR Delivery > DATEADD(HOUR, 22, @Midnight)
    OR Pickup < DATEADD(HOUR, 7, @Midnight))
    THROW 51006, N'Lịch lấy/giao B2B nằm ngoài giờ hoạt động hoặc có thứ tự sai.', 1;

-- Trigger 50971 yêu cầu liên kết tồn tại trước khi bật trạng thái ghi nợ.
INSERT INTO dbo.DONGIATSAY (MaDonGiat, ThoiDiemTao, ThoiGianHenTra, MaKhachHang, MaNhanVien, MaTraCuu, MaIdempotency, GhiChu)
SELECT b.Id, b.Pickup, b.Delivery, b.Customer, @Staff, REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', ''),
    CONCAT('daily-bot:', b.Id), N'Giặt theo lịch hợp đồng tại Huế'
FROM @B2B b;
INSERT INTO dbo.DONGIATB2B (MaDonGiat, MaHopDong) SELECT Id, Contract FROM @B2B;
UPDATE dg SET TrangThaiThanhToan = N'Ghi nợ B2B', PhuongThucThanhToan = N'Ghi nợ B2B'
FROM dbo.DONGIATSAY dg JOIN @B2B b ON b.Id = dg.MaDonGiat;

INSERT INTO dbo.CHITIETDONGIAT (MaDonGiat, MaDichVu, SoLuong, DonGiaApDung, MucGiaToiThieuApDung)
SELECT b.Id, dv.MaDichVu, (80 + (CHECKSUM(b.Id, dv.MaDichVu) & 2147483647) % 171) / 10.0,
    ROUND(dv.DonGiaNiemYet * (100.0 - b.Discount) / 100.0, 0), dv.MucGiaToiThieu
FROM @B2B b
CROSS APPLY (
    SELECT TOP (2) MaDichVu, DonGiaNiemYet, MucGiaToiThieu
    FROM dbo.vw_DichVu WHERE DonViTinh = N'Kg' AND TrangThaiApDung = N'Đang áp dụng' AND NgayHieuLuc <= @Day
    ORDER BY CHECKSUM(b.Id, MaDichVu, 'B2B'), MaDichVu
) dv;
IF EXISTS (SELECT 1 FROM @B2B b WHERE NOT EXISTS (SELECT 1 FROM dbo.CHITIETDONGIAT WHERE MaDonGiat = b.Id))
    THROW 51007, N'Thiếu dịch vụ tính theo Kg cho hợp đồng B2B.', 1;

INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
    ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, MaDonGiat, MaNhanVien)
SELECT CONCAT(b.Id, 'L'), N'Lấy đồ tận nơi', b.Address, b.Phone, b.Pickup, 20000, 0,
    N'Giao thành công', b.Pickup, b.Id, b.Shipper
FROM @B2B b;

DECLARE @DeliveredB2B TABLE (Id VARCHAR(20) PRIMARY KEY, Delivery DATETIME2(0));
INSERT INTO @DeliveredB2B
SELECT dg.MaDonGiat, dg.ThoiGianHenTra
FROM dbo.DONGIATSAY dg WITH (UPDLOCK, HOLDLOCK)
JOIN dbo.DONGIATB2B b ON b.MaDonGiat = dg.MaDonGiat
WHERE dg.MaIdempotency = CONCAT('daily-bot:', dg.MaDonGiat)
  AND dg.MaDonGiat LIKE 'DBB${tag}%'
  AND dg.TrangThaiDon NOT IN (N'Đã hủy', N'Đã trả hàng')
  AND dg.ThoiGianHenTra > @OpenAt AND dg.ThoiGianHenTra <= @CloseAt;

INSERT INTO dbo.YEUCAUGIAONHAN (MaYeuCauGiaoNhan, LoaiLuot, DiaChiLayGiao, SoDienThoaiNhan,
    ThoiGianHen, PhiGiaoNhan, SoTienThuHo, TrangThaiGiaoNhan, ThoiDiemCapNhat, MaDonGiat, MaNhanVien)
SELECT CONCAT(b.Id, 'G'), N'Giao trả tận nơi', pickup.DiaChiLayGiao, pickup.SoDienThoaiNhan,
    b.Delivery, 20000, 0, N'Giao thành công', b.Delivery, b.Id, pickup.MaNhanVien
FROM @DeliveredB2B b JOIN dbo.YEUCAUGIAONHAN pickup ON pickup.MaYeuCauGiaoNhan = CONCAT(b.Id, 'L')
WHERE NOT EXISTS (SELECT 1 FROM dbo.YEUCAUGIAONHAN yc WHERE yc.MaDonGiat = b.Id
    AND yc.LoaiLuot = N'Giao trả tận nơi');

-- Chủ tiệm phê duyệt ngoại lệ hạn mức và ghi nhật ký khi áp dụng.
INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
SELECT b.Pickup, N'Duyệt vượt hạn mức công nợ B2B', b.Contract,
    CONCAT(N'Đơn ', b.Id, N' | Công nợ ', v.TongCongNoHienTai, N' | Hạn mức ', v.HanMucCongNo), 'NV001'
FROM @B2B b JOIN dbo.vw_HopDongB2B_CongNo v ON v.MaHopDong = b.Contract
WHERE v.HanMucCongNo > 0 AND v.TongCongNoHienTai > v.HanMucCongNo;

UPDATE dg SET TrangThaiDon = N'Đã trả hàng', ThoiDiemTraDo = b.Delivery
FROM dbo.DONGIATSAY dg JOIN @DeliveredB2B b ON b.Id = dg.MaDonGiat;
`;
}


function serviceOpsSql(plan, tag, shift) {
  return `
-- Đặt lịch Portal, đánh giá sau trả đồ và tồn kho vật tư.
INSERT INTO dbo.DATLICHONLINE (MaDatLich, HoTenKhach, SoDienThoai, DiaChiLayDo, ThoiGianHenLay,
    NhomDichVuDuKien, GhiChu, TrangThaiDatLich, MaDonGiat, MaNhanVienXuLy, ThoiDiemTao, ThoiDiemCapNhat)
SELECT CONCAT('DBDL${tag}', o.No), kh.HoTen, kh.SoDienThoai, kh.DiaChi,
    appointment.AtTime,
    requested.ServiceGroups,
    CONCAT(N'[DV:', requested.Services, N']',
        IIF(COALESCE(km.MaCode, offer.MaCode) IS NULL, N'', CONCAT(N'[KM:', COALESCE(km.MaCode, offer.MaCode), N']')),
        N' Nhờ gọi trước khi tới lấy đồ'),
    IIF(@PendingBooking = 1, N'Chờ xác nhận', N'Đã xác nhận'), IIF(@PendingBooking = 1, NULL, o.Id),
    IIF(@PendingBooking = 1, NULL, dg.MaNhanVien),
    booking.AtTime,
    IIF(@PendingBooking = 1, booking.AtTime, o.CreatedAt)
FROM @Orders o JOIN dbo.DONGIATSAY dg ON dg.MaDonGiat = o.Id
JOIN dbo.KHACHHANG kh ON kh.MaKhachHang = dg.MaKhachHang
LEFT JOIN dbo.KHUYENMAI km ON km.MaKhuyenMai = dg.MaKhuyenMai AND @PendingBooking = 0
CROSS APPLY (SELECT CASE WHEN DATEADD(MINUTE, -40, o.CreatedAt) < @OpenAt THEN @OpenAt
    ELSE DATEADD(MINUTE, -40, o.CreatedAt) END AS AtTime) booking
CROSS APPLY (SELECT IIF(@PendingBooking = 1, DATEADD(SECOND, 28800 + o.Seed % 12600,
    DATEADD(DAY, 1, @Midnight)), o.CreatedAt) AS AtTime) appointment
CROSS APPLY (
    SELECT STRING_AGG(CONCAT(ct.MaDichVu, ':', CONVERT(VARCHAR(20), ct.SoLuong)), ',')
        WITHIN GROUP (ORDER BY ct.MaDichVu) AS Services,
        STRING_AGG(dv.NhomDichVu, N' + ') WITHIN GROUP (ORDER BY ct.MaDichVu) AS ServiceGroups,
        SUM(dbo.fn_TinhThanhTienDong(ct.SoLuong, ct.DonGiaApDung, ct.MucGiaToiThieuApDung, dv.DonViTinh)) AS Total
    FROM dbo.CHITIETDONGIAT ct JOIN dbo.vw_DichVu dv ON dv.MaDichVu = ct.MaDichVu
    WHERE ct.MaDonGiat = o.Id
) requested
OUTER APPLY (
    SELECT TOP (1) k.MaCode FROM dbo.KHUYENMAI k
    WHERE @PendingBooking = 1 AND k.MaKhuyenMai IN ${PROMOS} AND k.TrangThai = N'Đang áp dụng'
      AND CAST(appointment.AtTime AS DATE) BETWEEN k.NgayBatDau AND k.NgayKetThuc
      AND (k.GioBatDauApDung IS NULL OR CAST(appointment.AtTime AS TIME) BETWEEN k.GioBatDauApDung AND k.GioKetThucApDung)
      AND (k.GioiHanLuot IS NULL OR k.DaSuDung < k.GioiHanLuot) AND requested.Total >= k.DonToiThieu
    ORDER BY CHECKSUM(o.Seed, k.MaKhuyenMai, 'Portal'), k.MaKhuyenMai
) offer
WHERE o.Booking = 1 AND NOT EXISTS (SELECT 1 FROM dbo.DATLICHONLINE dl
    WHERE dl.MaDatLich = CONCAT('DBDL${tag}', o.No) OR dl.MaDonGiat = o.Id);

;WITH Reviewed AS (
    SELECT TOP (${plan.reviews}) dg.MaDonGiat, dg.ThoiDiemTraDo,
        ROW_NUMBER() OVER (ORDER BY CHECKSUM(dg.MaDonGiat, @Salt, 'review'), dg.MaDonGiat) AS Position
    FROM dbo.DONGIATSAY dg
    WHERE dg.ThoiDiemTraDo >= @OpenAt AND dg.ThoiDiemTraDo < @CloseAt
      AND dg.TrangThaiDon = N'Đã trả hàng' AND dg.TrangThaiThanhToan = N'Đã thanh toán'
      AND NOT EXISTS (SELECT 1 FROM dbo.DANHGIADICHVU r WITH (UPDLOCK, HOLDLOCK) WHERE r.MaDonGiat = dg.MaDonGiat)
    ORDER BY Position
)
INSERT INTO dbo.DANHGIADICHVU (MaDanhGia, MaDonGiat, SoSao, TheNhanXet, NhanXet, ThoiDiemDanhGia)
SELECT CONCAT('DBDGIA${tag}${shift.suffix}', Position), MaDonGiat, 4 + ((@Salt + Position) % 2),
    IIF((@Salt + Position) % 2 = 0, N'Đúng hẹn', N'Thơm sạch, Gấp gọn đẹp'),
    IIF((@Salt + Position) % 2 = 0, N'Đồ sạch, nhận đúng hẹn.', N'Đồ gấp gọn và khô ráo trong ngày mưa.'),
    CASE WHEN DATEADD(SECOND, 41 + (@Salt + Position) % 180, ThoiDiemTraDo) >= @CloseAt
         THEN DATEADD(SECOND, -1, @CloseAt)
         ELSE DATEADD(SECOND, 41 + (@Salt + Position) % 180, ThoiDiemTraDo) END
FROM Reviewed r
WHERE NOT EXISTS (SELECT 1 FROM dbo.DANHGIADICHVU d
    WHERE d.MaDanhGia = CONCAT('DBDGIA${tag}${shift.suffix}', r.Position));

DECLARE @Stock TABLE (Id VARCHAR(20) PRIMARY KEY, Used DECIMAL(10,2), Price DECIMAL(12,0), Refill DECIMAL(10,2));
INSERT INTO @Stock VALUES ${values(plan.supplies.map(([id, used, price, refill]) =>
    [id, Math.max(0.01, Math.round(used * [0.30, 0.32, 0.38][shift.slot - 1] * 100) / 100), price, refill]))};
IF (SELECT COUNT(*) FROM dbo.VATTU vt WITH (UPDLOCK, HOLDLOCK) JOIN @Stock s ON s.Id = vt.MaVatTu) <> 4
    THROW 51008, N'Thiếu vật tư trong danh mục xuất dùng.', 1;
IF @Slot < 3 AND EXISTS (SELECT 1 FROM dbo.VATTU vt JOIN @Stock s ON s.Id = vt.MaVatTu
    WHERE vt.SoLuongTon <= vt.MucTonToiThieu + 2 OR vt.SoLuongTon - s.Used < 1)
BEGIN
    INSERT INTO dbo.PHIEUNHAPVATTU (MaPhieuNhap, ThoiDiemNhap, TrangThaiDuyet, MaNhaCungCap)
    SELECT TOP (1) 'DBPN${tag}${shift.suffix}', DATEADD(MINUTE, 35, @OpenAt), N'Chờ duyệt', MaNhaCungCap
    FROM dbo.NHACUNGCAP ORDER BY MaNhaCungCap;
    IF @@ROWCOUNT = 0 THROW 51009, N'Kho cần nhập bổ sung nhưng chưa có nhà cung cấp.', 1;

    INSERT INTO dbo.CHITIETPHIEUNHAP (MaVatTu, MaPhieuNhap, SoLuongNhap, DonGiaNhap)
    SELECT s.Id, 'DBPN${tag}${shift.suffix}', s.Refill, s.Price
    FROM @Stock s JOIN dbo.VATTU vt ON vt.MaVatTu = s.Id
    WHERE vt.SoLuongTon <= vt.MucTonToiThieu + 2 OR vt.SoLuongTon - s.Used < 1;

    UPDATE dbo.PHIEUNHAPVATTU SET TrangThaiDuyet = N'Đã duyệt' WHERE MaPhieuNhap = 'DBPN${tag}${shift.suffix}';
END;

INSERT INTO dbo.SUDUNGVATTU (MaLanSuDung, SoLuongXuatDung, ThoiDiemCapNhat, MaVatTu, MaNhanVien)
SELECT CONCAT('DBSD${tag}${shift.suffix}', s.Id), amount.Used,
    DATEADD(SECOND, 7200 + (CHECKSUM(s.Id, @Salt) & 2147483647) % 4500, @OpenAt), s.Id, @Staff
FROM @Stock s JOIN dbo.VATTU vt WITH (UPDLOCK, HOLDLOCK) ON vt.MaVatTu = s.Id
CROSS APPLY (SELECT CASE WHEN vt.SoLuongTon < s.Used THEN vt.SoLuongTon ELSE s.Used END AS Used) amount
WHERE amount.Used > 0 AND NOT EXISTS (SELECT 1 FROM dbo.SUDUNGVATTU sd
    WHERE sd.MaLanSuDung = CONCAT('DBSD${tag}${shift.suffix}', s.Id));
`;
}

function monthEndSql(date) {
  if (date !== '2026-12-28' && date !== '2026-12-31') return '';
  const costs = `
INSERT INTO dbo.CHIPHIVANHANH (MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi, PhuongThucChi,
    SoChungTu, MaNhanVienGhiNhan, ThoiDiemTao)
SELECT CONCAT('DBCP2612', p.Code), p.Category, CONCAT(p.Description, N' tháng 12/2026'),
    p.Amount, @Day, N'Chuyển khoản', CONCAT('DB-', p.Code, '-202612'), 'NV001', DATEADD(HOUR, 21, @Midnight)
FROM (VALUES ('MB', N'Mặt bằng', N'Thuê mặt bằng tại TP. Huế', 8500000),
             ('DIEN', N'Điện', N'Điện vận hành máy giặt sấy', 4700000),
             ('NUOC', N'Nước', N'Hóa đơn nước HueWACO', 1400000),
             ('BT', N'Bảo trì máy', N'Vệ sinh lồng giặt và kiểm tra máy sấy', 1300000),
             ('MKT', N'Marketing', N'Quảng cáo cửa hàng khu vực TP. Huế', 1500000))
    p(Code, Category, Description, Amount)
WHERE NOT EXISTS (SELECT 1 FROM dbo.CHIPHIVANHANH WITH (UPDLOCK, HOLDLOCK)
    WHERE NhomChiPhi = p.Category AND NgayChi >= '20261201' AND NgayChi < '20270101');
`;
  if (date === '2026-12-28') return costs;
  return costs + `
;WITH Pay AS (
    SELECT MaNhanVien, TongThucLinh, ROW_NUMBER() OVER (ORDER BY MaNhanVien) AS Position
    FROM dbo.vw_BangLuongThang WHERE ThangNam = '2026-12'
)
INSERT INTO dbo.CHIPHIVANHANH (MaChiPhi, NhomChiPhi, TenKhoanChi, SoTien, NgayChi, PhuongThucChi,
    SoChungTu, MaNhanVienGhiNhan, ThoiDiemTao)
SELECT CONCAT('DBL2612', p.Position), N'Lương nhân viên', CONCAT(N'Lương tháng 12/2026 - ', p.MaNhanVien),
    p.TongThucLinh, @Day, N'Chuyển khoản', CONCAT('LUONG-202612-', p.MaNhanVien), 'NV001', DATEADD(HOUR, 22, @Midnight)
FROM Pay p
WHERE p.TongThucLinh > 0 AND NOT EXISTS (SELECT 1 FROM dbo.CHIPHIVANHANH WITH (UPDLOCK, HOLDLOCK)
    WHERE SoChungTu = CONCAT('LUONG-202612-', p.MaNhanVien));

DECLARE @StatementOrders TABLE (
    Id VARCHAR(20) PRIMARY KEY, Contract VARCHAR(20), Services DECIMAL(14,0), Delivery DECIMAL(14,0)
);
INSERT INTO @StatementOrders
SELECT dg.MaDonGiat, dg.MaHopDong, dg.TongTienDichVu, dg.TongPhiGiaoNhan
FROM dbo.vw_DonGiatSay_Nguon dg JOIN @Schedules s ON s.Contract = dg.MaHopDong
WHERE dg.ThoiDiemTao >= '20261201' AND dg.ThoiDiemTao < '20270101'
  AND dg.TrangThaiThanhToan = N'Ghi nợ B2B' AND dg.TrangThaiDon <> N'Đã hủy'
  AND dg.ConChoCanKg = 0 AND dg.MaBangKe IS NULL;

INSERT INTO dbo.BANGKECONGNOB2B (MaBangKe, MaHopDong, TuNgay, DenNgay, SoDonTrongKy,
    TongTienDichVu, TongPhiGiaoNhan, HanThanhToan, ThoiDiemChot, MaNhanVienChot, GhiChu)
SELECT CONCAT('DBBK2612', RIGHT(Contract, 2)), Contract, '20261201', '20261231',
    COUNT(*), SUM(Services), SUM(Delivery), '20270110', DATEADD(HOUR, 22, @Midnight), 'NV001',
    N'Chốt bảng kê công nợ tháng 12/2026'
FROM @StatementOrders GROUP BY Contract;

INSERT INTO dbo.CHITIETBANGKEB2B (MaDonGiat, MaBangKe)
SELECT Id, CONCAT('DBBK2612', RIGHT(Contract, 2)) FROM @StatementOrders;

UPDATE bk
SET TrangThaiThanhToan = N'Đã thanh toán', PhuongThucThanhToan = N'Chuyển khoản',
    ThoiDiemThanhToan = DATEADD(SECOND, 132, DATEADD(HOUR, 22, @Midnight)), MaNhanVienThu = 'NV001'
FROM dbo.BANGKECONGNOB2B bk
WHERE bk.MaBangKe IN ('DBBK261201', 'DBBK261202') AND EXISTS (
    SELECT 1 FROM @StatementOrders o WHERE o.Contract = bk.MaHopDong
);

UPDATE hd SET NgayKetThuc = '20271231',
    TrangThaiHopDong = IIF(TrangThaiHopDong = N'Hết hạn', N'Đang hiệu lực', TrangThaiHopDong)
FROM dbo.HOPDONGB2B hd JOIN @Schedules s ON s.Contract = hd.MaHopDong
WHERE hd.NgayKetThuc < '20271231' AND hd.NgayBatDau <= '20271231';

UPDATE dbo.KHUYENMAI SET NgayKetThuc = IIF(NgayKetThuc < '20270331', CONVERT(DATE, '20270331'), NgayKetThuc),
    GioiHanLuot = IIF(GioiHanLuot - DaSuDung < 100, DaSuDung + 100, GioiHanLuot),
    TrangThai = IIF(TrangThai = N'Đã kết thúc' AND NgayBatDau <= @Day, N'Đang áp dụng', TrangThai)
WHERE MaKhuyenMai IN ${PROMOS};
`;
}


function renderSql(options, date, shift, finalShift, plan) {
  const tag = date.slice(2).replaceAll('-', '');
  return header(options.db) + `
-- EVO Laundry | Dữ liệu vận hành TP. Huế | ${date} ${shift.code}
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
BEGIN TRANSACTION;
DECLARE @Day DATE = CONVERT(DATE, '${date}', 23), @Salt INT = ${Number(tag)},
    @Slot INT = ${shift.slot}, @ShiftCode VARCHAR(10) = '${shift.code}', @FinalShift BIT = ${+finalShift},
    @PendingBooking BIT = ${+(finalShift && shift.slot === MAX_END_SLOT)}, @LockResult INT;
DECLARE @Midnight DATETIME2(0) = @Day;
DECLARE @OpenAt DATETIME2(0) = DATEADD(HOUR, ${shift.start}, @Midnight),
    @CloseAt DATETIME2(0) = DATEADD(HOUR, ${shift.end}, @Midnight);

EXEC @LockResult = sys.sp_getapplock @Resource = N'EVO_Laundry:daily-ops-bot',
    @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 15000;
IF @LockResult < 0 THROW 51001, N'Không lấy được khóa nạp dữ liệu vận hành.', 1;
${shiftPlanSql(date, tag, shift, plan.differences[shift.slot - 1])}

EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV001';
DECLARE @OldShiftAudit TABLE (
    AtTime DATETIME2(0), ActionName NVARCHAR(100), TargetName NVARCHAR(100), Detail NVARCHAR(1000), Staff VARCHAR(20)
);
${oldShiftSql()}
${openShiftSql(tag)}
${customerSql(plan.customers, tag)}
${b2cSql(plan, tag)}
${settlementSql()}
EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV001';
${b2bSql(tag, plan)}
${serviceOpsSql(plan, tag, shift)}
${closeShiftSql()}
${shift.slot === MAX_END_SLOT ? monthEndSql(date) : ''}
EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = NULL;
COMMIT TRANSACTION;
SELECT CONCAT(N'BOT_OK: ${date} ${shift.code} | B2C hoàn tất ', ${plan.orderCount}, N' | B2C đang xử lý ',
    ${plan.orders.length - plan.orderCount}, N' | cuốn chiếu trả đồ ', @ProcessedCarry,
    N' | B2B lấy ', (SELECT COUNT(*) FROM @B2B), N' | B2B giao ', (SELECT COUNT(*) FROM @DeliveredB2B),
    N' | đặt lịch ', ${plan.bookingCount});
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = NULL;
    THROW;
END CATCH;
GO
`;
}

function log(message, dryRun = false) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(line);
  if (!dryRun) appendFileSync(join(ROOT, 'logs', 'bot.log'), line + '\n', 'utf8');
}

function saveState(state) {
  const file = join(ROOT, 'state.json');
  const temporary = join(ROOT, `state.${process.pid}.tmp`);
  writeFileSync(temporary, JSON.stringify(state, null, 2) + '\n', 'utf8');
  renameSync(temporary, file);
}

function cutoffFor(options, today, hour) {
  const requestedSlot = SHIFTS.find(shift => shift.code === options.shift)?.slot ?? MAX_END_SLOT;
  if (options.date) return { date: options.date, slot: requestedSlot };
  let date = today;
  let slot = SHIFTS.findLast(shift => hour >= shift.end)?.slot ?? 0;
  if (slot === 0) {
    date = addDays(today, -1);
    slot = MAX_END_SLOT;
  }
  if (options.until) {
    date = options.until;
    slot = requestedSlot;
  }
  if (options['include-today'] && date <= today) {
    date = today;
    slot = MAX_END_SLOT;
  }
  return date > MAX_END_DATE ? { date: MAX_END_DATE, slot: MAX_END_SLOT } : { date, slot };
}

function currentOpenTarget(options, today, hour, minute) {
  if (options.date || options.until || options['include-today']) return null;
  const minutesOfDay = hour * 60 + minute;
  const active = SHIFTS.find(shift => minutesOfDay >= shift.start * 60 && minutesOfDay < shift.end * 60);
  if (active) {
    if (today < FIRST_DATE || today > MAX_END_DATE) return null;
    if (minutesOfDay < active.start * 60 + OPEN_DELAY_MINUTES && !options['open-current']) {
      return { waitHandover: true, shift: active };
    }
    return { date: today, shift: active, forced: Boolean(options['open-current'] && minutesOfDay < active.start * 60 + OPEN_DELAY_MINUTES) };
  }
  if (!options['open-current']) return null;
  const date = hour >= SHIFTS.at(-1).end ? addDays(today, 1) : today;
  if (date < FIRST_DATE || date > MAX_END_DATE) return null;
  return { date, shift: SHIFTS[0], forced: true };
}

function renderOpenCurrentShiftSql(options, date, shift) {
  const tag = date.slice(2).replaceAll('-', '');
  const preferred = preferredCounterStaff(date, shift.slot);
  return header(options.db) + `
-- EVO Laundry | Mở sẵn ca làm việc hiện tại | ${date} ${shift.code}
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
BEGIN TRANSACTION;
DECLARE @Day DATE = CONVERT(DATE, '${date}', 23), @Salt INT = ${Number(tag)},
    @Slot INT = ${shift.slot}, @ShiftCode VARCHAR(10) = '${shift.code}', @LockResult INT;
DECLARE @Midnight DATETIME2(0) = @Day;
DECLARE @OpenAt DATETIME2(0) = DATEADD(HOUR, ${shift.start}, @Midnight);
DECLARE @Now DATETIME2(0) = SYSDATETIME();

EXEC @LockResult = sys.sp_getapplock @Resource = N'EVO_Laundry:daily-ops-bot',
    @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 15000;
IF @LockResult < 0 THROW 51001, N'Không lấy được khóa mở ca làm việc hiện tại.', 1;

DECLARE @OpenExistingId VARCHAR(20), @OpenExistingDate DATE, @OpenExistingCode VARCHAR(10), @OpenExistingStaff VARCHAR(20);
SELECT TOP (1)
    @OpenExistingId = MaCaLamViec,
    @OpenExistingDate = NgayLamViec,
    @OpenExistingCode = MaCa,
    @OpenExistingStaff = MaNhanVien
FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
WHERE TrangThaiChotCa = N'Đang mở';

IF @OpenExistingId IS NOT NULL
BEGIN
    COMMIT TRANSACTION;
    SELECT CONCAT(N'BOT_OPEN_SKIP: Đã có ca đang mở ', @OpenExistingId, N' (',
        CONVERT(CHAR(10), @OpenExistingDate, 23), N' ', @OpenExistingCode, N' - ', @OpenExistingStaff, N').');
    RETURN;
END;

IF EXISTS (
    SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK)
    WHERE NgayLamViec = @Day AND MaCa = @ShiftCode
      AND TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
)
BEGIN
    COMMIT TRANSACTION;
    SELECT N'BOT_OPEN_SKIP: ${date} ${shift.code} đã được chốt trước đó, không mở lại.';
    RETURN;
END;

DECLARE @Staff VARCHAR(20);
SELECT TOP (1) @Staff = nv.MaNhanVien
FROM dbo.NHANVIEN nv
WHERE nv.MaNhanVien IN ('NV002', 'NV003', 'NV005')
  AND nv.TrangThaiLamViec = N'Đang làm việc'
  AND nv.VaiTro = N'Nhân viên tại quầy'
  AND NOT EXISTS (
      SELECT 1 FROM dbo.CALAMVIEC clv WITH (UPDLOCK, HOLDLOCK)
      WHERE clv.NgayLamViec = @Day AND clv.MaCa = @ShiftCode AND clv.MaNhanVien = nv.MaNhanVien
  )
ORDER BY CASE WHEN nv.MaNhanVien = '${preferred}' THEN 0 ELSE 1 END, nv.MaNhanVien;

IF @Staff IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.CA WHERE MaCa = @ShiftCode)
    THROW 51002, N'Thiếu ca hoặc nhân viên quầy phù hợp để mở ca hiện tại.', 1;

DECLARE @Drawer DECIMAL(14,0) = COALESCE((
    SELECT TOP (1) SoDu FROM (${cashSources('@Now')}) m
    ORDER BY Moc DESC, ThuTu DESC
), 0);

DECLARE @ShiftId VARCHAR(20) = 'CLV${tag}_${shift.suffix}';
IF EXISTS (SELECT 1 FROM dbo.CALAMVIEC WITH (UPDLOCK, HOLDLOCK) WHERE MaCaLamViec = @ShiftId)
    SET @ShiftId = CONCAT('CLV', RIGHT(CONVERT(VARCHAR(20), ABS(DATEDIFF(SECOND, '2026-01-01', @Now))), 10), '_${shift.suffix}');

DECLARE @PlannedOpen DATETIME2(0) = DATEADD(SECOND, 90 + (@Salt + @Slot * 37) % 60, @OpenAt);
DECLARE @GioVao DATETIME2(0) = IIF(@PlannedOpen > @Now, @Now, @PlannedOpen);

EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @Staff;
INSERT INTO dbo.CALAMVIEC (
    MaCaLamViec, NgayLamViec, MaCa, MaNhanVien,
    GioVao, GioRa, TrangThaiCong,
    SoTienTheoSo, SoTienThucNhan, ThoiGianBanGiao, TrangThaiChotCa, GhiChu
)
VALUES (
    @ShiftId, @Day, @ShiftCode, @Staff,
    @GioVao, NULL, N'Đúng giờ',
    0, NULL, NULL, N'Đang mở',
    CONCAT(N'[KET_DAU_CA:', @Drawer, N'|KY_VONG:', @Drawer, N'|LECH:0]')
);

INSERT INTO dbo.NHATKYTHAOTAC (ThoiDiemThaoTac, HanhDong, DoiTuongTacDong, ChiTietThayDoi, MaNhanVien)
VALUES (
    @GioVao,
    N'Mở ca làm việc',
    CONCAT(N'CALAMVIEC:', @ShiftId),
    CONCAT(
        N'Mở ca két [', @ShiftCode, N'] ngày ', CONVERT(CHAR(10), @Day, 120),
        N', trạng thái công: Đúng giờ',
        N' | Tiền mặt đầu ca: ', FORMAT(@Drawer, 'N0'), N'đ',
        N' | Kỳ vọng két: ', FORMAT(@Drawer, 'N0'), N'đ',
        N' | Chênh lệch đầu ca: 0đ'
    ),
    @Staff
);

EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = NULL;
COMMIT TRANSACTION;
SELECT CONCAT(N'BOT_OPEN_OK: Đã mở sẵn ${date} ${shift.code} (', @ShiftId, N', ', @Staff,
    N') | Két đầu ca: ', FORMAT(@Drawer, 'N0'), N'đ');
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = NULL;
    THROW;
END CATCH;
GO
`;
}

function ensureCurrentShiftOpen(options, today, hour, minute, dryRun, state) {
  const target = currentOpenTarget(options, today, hour, minute);
  if (!target) {
    if (!options.date && !options.until && !options['include-today']) {
      log('Ngoài giờ mở cửa (07:00–22:00), không mở ca đêm (dùng --open-current nếu cần mở ca sáng để test).', dryRun);
    }
    return;
  }
  if (target.waitHandover) {
    const openAtText = `${String(target.shift.start).padStart(2, '0')}:${String(OPEN_DELAY_MINUTES).padStart(2, '0')}`;
    log(`Đang trong khoảng bàn giao ${OPEN_DELAY_MINUTES} phút đầu ca ${target.shift.code}, sẽ tự mở lúc ${openAtText}.`, dryRun);
    return;
  }
  const { date, shift, forced } = target;
  const label = `${date} ${shift.code}`;
  if (dryRun) {
    const snapshot = readJson(options, `
      (SELECT TOP (1) CONCAT(MaCaLamViec, N' (', CONVERT(CHAR(10), NgayLamViec, 23), N' ', MaCa, N' - ', MaNhanVien, N')')
        FROM dbo.CALAMVIEC WHERE TrangThaiChotCa = N'Đang mở') AS openShift,
      CAST(IIF(EXISTS (SELECT 1 FROM dbo.CALAMVIEC WHERE NgayLamViec = CONVERT(DATE, '${date}', 23)
        AND MaCa = '${shift.code}' AND TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')), 1, 0) AS BIT) AS targetClosed,
      COALESCE((SELECT TOP (1) SoDu FROM (${cashSources('SYSDATETIME()')}) m ORDER BY Moc DESC, ThuTu DESC), 0) AS drawer`);
    if (snapshot.openShift) {
      log(`DRY-RUN MỞ CA: Đã có ca đang mở ${snapshot.openShift}, bỏ qua.`, true);
    } else if (snapshot.targetClosed) {
      log(`DRY-RUN MỞ CA: ${label} đã được chốt trước đó, không mở lại.`, true);
    } else {
      const preferred = preferredCounterStaff(date, shift.slot);
      const modeText = forced ? ' (--open-current ngoài giờ)' : '';
      log(`DRY-RUN MỞ CA: Sẽ mở sẵn ${label}${modeText} | NV ưu tiên ${preferred} | Két đầu ca ${Number(snapshot.drawer).toLocaleString('en-US')}đ`, true);
    }
    return;
  }
  const temporary = join(ROOT, 'sql', `open_${date.replaceAll('-', '_')}_${shift.code}.${process.pid}.sql`);
  writeFileSync(temporary, renderOpenCurrentShiftSql(options, date, shift), 'utf8');
  try {
    const output = sqlcmd(options, temporary);
    const summary = output.split(/\r?\n/).find(line => /^BOT_OPEN_(OK|SKIP):/.test(line));
    if (!summary) throw new Error(`Không nhận được trạng thái mở ca từ sqlcmd cho ${label}.`);
    log(summary);
    if (summary.startsWith('BOT_OPEN_OK:')) state.openedCurrentShift = label;
  } finally {
    unlinkSync(temporary);
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const nowInHue = new Date(Date.now() + 7 * 3600000).toISOString();
  const today = nowInHue.slice(0, 10);
  const hour = Number(nowInHue.slice(11, 13));
  const minute = Number(nowInHue.slice(14, 16));
  const cutoff = cutoffFor(options, today, hour);
  const dryRun = Boolean(options['dry-run']);
  const start = options.date ?? FIRST_DATE;
  const status = readJson(options, `
    JSON_QUERY((SELECT CONVERT(CHAR(10), NgayLamViec, 23) AS day, MaCa AS code,
        MaCaLamViec AS id, MaNhanVien AS staff,
        CAST(IIF(TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát'), 1, 0) AS BIT) AS closed
      FROM dbo.CALAMVIEC WHERE NgayLamViec BETWEEN '${start}' AND '${cutoff.date}'
        AND TrangThaiChotCa <> N'Không giữ két'
      ORDER BY CASE WHEN TrangThaiChotCa = N'Đang mở' THEN 0 ELSE 1 END, MaCaLamViec DESC
      FOR JSON PATH)) AS shifts`);
  const known = new Map((status.shifts ?? []).map(row => [`${row.day} ${row.code}`, row]));
  const pending = [];
  const state = {
    server: options.server, database: options.db, mode: 'apply',
    targetEndDate: cutoff.date, targetEndShift: SHIFTS[cutoff.slot - 1].code,
    generated: [], applied: [], skipped: [], openedCurrentShift: null,
  };
  for (let date = start; date <= cutoff.date; date = addDays(date, 1)) {
    for (const shift of SHIFTS) {
      if (date === cutoff.date && shift.slot > cutoff.slot) break;
      if (options.date && options.shift && shift.slot !== cutoff.slot) continue;
      const label = `${date} ${shift.code}`;
      const existing = known.get(label);
      if (existing?.closed) {
        log(`${label} đã bàn giao, bỏ qua.`, dryRun);
        state.skipped.push(label);
      } else {
        pending.push({ date, shift, label, existing });
      }
    }
  }
  if (!pending.length) log(`Đã đồng bộ tới ${cutoff.date} ${state.targetEndShift}, không có ca cần nạp.`, dryRun);
  for (const item of pending) {
    const { date, shift, label, existing } = item;
    const finalShift = item === pending.at(-1);
    const day = dailyPlan(date);
    const completed = day.orders.filter(order => order.slot === shift.slot);
    const slotPlan = day.slots[shift.slot - 1];
    const active = finalShift ? slotPlan.active : [];
    const plan = {
      ...day, ...slotPlan, orders: [...completed, ...active], orderCount: completed.length,
      customers: shift.slot === 1 ? day.customers : [],
    };
    const file = join(ROOT, 'sql', `shift_${date.replaceAll('-', '_')}_${shift.code}.sql`);
    const temporary = `${file}.${process.pid}.sql`;
    writeFileSync(temporary, renderSql(options, date, shift, finalShift, plan), 'utf8');
    const reuse = existing ? ` | dùng ca đang mở ${existing.id} (${existing.staff})` : '';
    log(`${dryRun ? 'DRY-RUN' : 'KẾ HOẠCH'} ${label} | B2C ${plan.orderCount} hoàn tất + ${active.length} đang xử lý | ${plan.bookingCount} đặt lịch | ${plan.customers.length} khách mới dự kiến${reuse} | ${file}`, dryRun);
    try {
      if (!dryRun) {
        const output = sqlcmd(options, temporary);
        const summary = output.split(/\r?\n/).find(line => /^BOT_(OK|SKIP):/.test(line));
        if (!summary) throw new Error(`Không nhận được trạng thái cuối từ sqlcmd cho ca ${label}.`);
        log(summary);
        (summary.startsWith('BOT_SKIP:') ? state.skipped : state.applied).push(label);
      }
    } finally {
      renameSync(temporary, file);
      state.generated.push(label);
      if (!dryRun) saveState(state);
    }
  }
  ensureCurrentShiftOpen(options, today, hour, minute, dryRun, state);
  state.finishedAt = new Date().toISOString();
  if (!dryRun) saveState(state);
}

try {
  mkdirSync(join(ROOT, 'logs'), { recursive: true });
  mkdirSync(join(ROOT, 'sql'), { recursive: true });
  main();
} catch (error) {
  const message = `Lỗi bot vận hành. ${error.message}`;
  log(message, process.argv.includes('--dry-run'));
  process.exitCode = 1;
}

