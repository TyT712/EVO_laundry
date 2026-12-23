import { toNullableString } from '../utils/helpers.js';

const SHIFT_NOTE_MAX_LENGTH = 300;
// Tag đầu ca chuẩn đặt ở đầu CALAMVIEC.GhiChu:
// [KET_DAU_CA:<soTienDauCa>|KY_VONG:<kyVong>|LECH:<chenhLech>] <ghi chú thêm>
const OPENING_META_PATTERN =
  /^\s*\[KET_DAU_CA:\s*(-?\d+(?:\.\d+)?)\s*\|\s*KY_VONG:\s*(-?\d+(?:\.\d+)?)\s*\|\s*LECH:\s*(-?\d+(?:\.\d+)?)\s*\]/;

function toAmount(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

/**
 * Bóc metadata két tiền mặt đầu ca khỏi CALAMVIEC.GhiChu.
 * Ca lịch sử chưa có tag sẽ trả về toàn bộ giá trị null và giữ nguyên ghi chú.
 */
function parseShiftOpeningMeta(ghiChu) {
  const raw = typeof ghiChu === 'string' ? ghiChu : ghiChu == null ? '' : String(ghiChu);
  const match = raw.match(OPENING_META_PATTERN);

  if (!match) {
    return {
      tienDauCa: null,
      tienKetKyVongDauCa: null,
      chenhLechDauCa: null,
      coLechDauCa: false,
      ghiChuSach: raw,
    };
  }

  const tienDauCa = Number(match[1]);
  const tienKetKyVongDauCa = Number(match[2]);
  const chenhLechDauCa = Number(match[3]);
  const hopLe =
    Number.isFinite(tienDauCa) &&
    Number.isFinite(tienKetKyVongDauCa) &&
    Number.isFinite(chenhLechDauCa);

  return {
    tienDauCa: Number.isFinite(tienDauCa) ? tienDauCa : null,
    tienKetKyVongDauCa: Number.isFinite(tienKetKyVongDauCa) ? tienKetKyVongDauCa : null,
    chenhLechDauCa: Number.isFinite(chenhLechDauCa) ? chenhLechDauCa : null,
    coLechDauCa: hopLe && chenhLechDauCa !== 0,
    ghiChuSach: raw.slice(match[0].length).trim(),
  };
}

/**
 * Ghép tag đầu ca + ghi chú người dùng, cắt tối đa 300 ký tự (NVARCHAR(300)).
 * Tag luôn nằm ở đầu nên không bị cắt mất khi ghi chú quá dài.
 */
export function formatShiftNoteWithOpening({ tienDauCa, kyVong, chenhLech, userNote }) {
  const tag = `[KET_DAU_CA:${toAmount(tienDauCa)}|KY_VONG:${toAmount(kyVong)}|LECH:${toAmount(chenhLech)}]`;
  const note = toNullableString(userNote);
  const combined = note ? `${tag} ${note}` : tag;
  return combined.slice(0, SHIFT_NOTE_MAX_LENGTH);
}

/**
 * Trạng thái két tiền mặt hiện tại = mốc mới nhất giữa lần điều chỉnh két (NHATKYTHAOTAC)
 * và ca đã chốt/bàn giao gần nhất (CALAMVIEC.SoTienThucNhan).
 */
export async function getCashDrawerState(pool) {
  const [logRes, closedRes, openRes] = await Promise.all([
    pool.request().query(
      `SELECT TOP 20
          nk.MaNhatKy,
          nk.ThoiDiemThaoTac,
          nk.ChiTietThayDoi,
          nk.MaNhanVien,
          nv.HoTen AS TenChuTiem
       FROM dbo.NHATKYTHAOTAC nk
       INNER JOIN dbo.NHANVIEN nv ON nk.MaNhanVien = nv.MaNhanVien
       WHERE nk.HanhDong = N'Cập nhật két tiền mặt'
         AND nk.DoiTuongTacDong = N'KET_TIEN_MAT'
       ORDER BY nk.ThoiDiemThaoTac DESC, nk.MaNhatKy DESC`
    ),
    pool.request().query(
      `SELECT TOP 1
          MaCaLamViec,
          NgayLamViec,
          SoTienThucNhan,
          ThoiGianBanGiao,
          TrangThaiChotCa
       FROM dbo.CALAMVIEC
       WHERE TrangThaiChotCa IN (N'Đã chốt ca', N'Đã đối soát')
         AND SoTienThucNhan IS NOT NULL
       ORDER BY ThoiGianBanGiao DESC, MaCaLamViec DESC`
    ),
    pool.request().query(
      `SELECT TOP 1 v.*
       FROM dbo.vw_DoiSoatCaLamViec v
       WHERE v.TrangThaiChotCa = N'Đang mở'
       ORDER BY v.NgayLamViec DESC, v.GioBatDau DESC`
    ),
  ]);

  const lichSuKet = (logRes.recordset ?? []).map((row) => {
    let detail = null;
    if (row.ChiTietThayDoi) {
      try {
        detail = JSON.parse(row.ChiTietThayDoi);
      } catch {
        detail = null;
      }
    }
    const info = detail && typeof detail === 'object' ? detail : {};
    return {
      MaNhatKy: row.MaNhatKy,
      ThoiDiemThaoTac: row.ThoiDiemThaoTac,
      MaNhanVien: row.MaNhanVien,
      TenChuTiem: row.TenChuTiem,
      loai: info.loai ?? null,
      soTien: Number(info.soTien ?? 0),
      soDuTruoc: Number(info.soDuTruoc ?? 0),
      soDuSau: Number(info.soDuSau ?? 0),
      lyDo: info.lyDo ?? null,
      ChiTietThayDoi: row.ChiTietThayDoi,
    };
  });

  const caChotGanNhat = closedRes.recordset?.[0] ?? null;
  const caDangMo = openRes.recordset?.[0] ?? null;
  const lanCapNhatGanNhat = lichSuKet[0] ?? null;

  const mocCapNhat = lanCapNhatGanNhat
    ? new Date(lanCapNhatGanNhat.ThoiDiemThaoTac).getTime()
    : Number.NaN;
  const mocChotCa = caChotGanNhat
    ? new Date(caChotGanNhat.ThoiGianBanGiao).getTime()
    : Number.NaN;
  const coMocCapNhat = Number.isFinite(mocCapNhat);
  const coMocChotCa = Number.isFinite(mocChotCa);

  let soDuKetHienTai = 0;
  let nguonMoc = null;
  let thoiDiemMoc = null;

  if (coMocCapNhat && (!coMocChotCa || mocCapNhat >= mocChotCa)) {
    soDuKetHienTai = toAmount(lanCapNhatGanNhat.soDuSau);
    nguonMoc = 'Cập nhật két tiền mặt';
    thoiDiemMoc = lanCapNhatGanNhat.ThoiDiemThaoTac;
  } else if (coMocChotCa) {
    soDuKetHienTai = toAmount(caChotGanNhat.SoTienThucNhan);
    nguonMoc = 'Chốt ca bàn giao';
    thoiDiemMoc = caChotGanNhat.ThoiGianBanGiao;
  }

  const doanhThuTmCaDangMo = Number(caDangMo?.DoanhThuTienMatTinhToan || 0);
  let soDuKetUocTinhHienTai = soDuKetHienTai;
  if (caDangMo) {
    const metaCaDangMo = parseShiftOpeningMeta(caDangMo.GhiChu);
    const tienDauCaMo = metaCaDangMo.tienDauCa ?? soDuKetHienTai;
    soDuKetUocTinhHienTai = tienDauCaMo + doanhThuTmCaDangMo;
  }

  return {
    soDuKetHienTai,
    nguonMoc,
    thoiDiemMoc,
    caDangMo,
    doanhThuTmCaDangMo,
    soDuKetUocTinhHienTai,
    lichSuKet,
  };
}

/**
 * Che số liệu sổ sách/chuyển khoản với Nhân viên tại quầy (xóa hẳn khỏi payload,
 * không chỉ ẩn ở UI) để không lộ qua DevTools.
 */
export function sanitizeShiftForRole(row, isOwner) {
  if (!row) return row;

  const meta = parseShiftOpeningMeta(row.GhiChu);
  const enriched = {
    ...row,
    TienDauCa: meta.tienDauCa,
    TienKetKyVongDauCa: meta.tienKetKyVongDauCa,
    ChenhLechDauCa: meta.chenhLechDauCa,
    CoLechDauCa: meta.coLechDauCa,
    GhiChuSach: meta.ghiChuSach,
  };

  if (isOwner) return enriched;

  const {
    DoanhThuTienMatTinhToan,
    DoanhThuChuyenKhoan,
    SoTienTheoSo,
    ChenhLechKet,
    TienKetKyVongDauCa,
    ChenhLechDauCa,
    CoLechDauCa,
    ...rest
  } = enriched;

  return {
    ...rest,
    GhiChu: meta.ghiChuSach,
  };
}

export function buildShiftClosingNote(curNote, rawReason) {
  const meta = parseShiftOpeningMeta(curNote);
  const tienDauCa = meta.tienDauCa ?? 0;

  let ghiChu = null;
  const openingTagMatch =
    typeof curNote === 'string' ? curNote.match(OPENING_META_PATTERN) : null;

  if (openingTagMatch) {
    // Giữ nguyên tag đầu ca ở đầu GhiChu, nối thêm ghi chú đóng ca (nếu có).
    const noteParts = [meta.ghiChuSach, rawReason].filter((part) => Boolean(part));
    const tail = noteParts.length > 0 ? ` ${noteParts.join(' | ')}` : '';
    ghiChu = `${openingTagMatch[0]}${tail}`.slice(0, SHIFT_NOTE_MAX_LENGTH);
  } else if (rawReason) {
    ghiChu = rawReason.slice(0, SHIFT_NOTE_MAX_LENGTH);
  }
  return { ghiChu, tienDauCa };
}

export function calculateCashDrawerBalance(loaiThaoTac, soDuTruoc, soTien) {
  let soDuSau;
  if (loaiThaoTac === 'Nạp két') {
    soDuSau = soDuTruoc + soTien;
  } else if (loaiThaoTac === 'Rút két') {
    soDuSau = soDuTruoc - soTien;
  } else {
    soDuSau = soTien;
  }
  return soDuSau;
}
