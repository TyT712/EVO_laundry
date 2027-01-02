import { formatSqlWallClockIso } from './helpers.js';

function csvCell(value) {
  if (value == null) return '';
  if (typeof value === 'number') return String(value);
  const text = String(value);
  const safe = /^[=+@-]/.test(text) ? "'" + text : text;
  return /[,"\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}

export function sendCsv(res, filename, columns, rows, dateOnly = []) {
  const lines = rows.map((row) => columns.map((column) => {
    const value = row[column];
    if (!(value instanceof Date)) return csvCell(value);
    const timestamp = formatSqlWallClockIso(value);
    return dateOnly.includes(column) ? timestamp.slice(0, 10) : timestamp + '+07:00';
  }).join(','));

  return res.set('Cache-Control', 'no-store')
    .attachment(filename)
    .type('text/csv; charset=utf-8')
    .send('\uFEFF' + [columns.join(','), ...lines].join('\r\n') + '\r\n');
}

const statementColumns = [
  'MaBangKe', 'SoHopDong', 'TenDonVi', 'TuNgay', 'DenNgay', 'TyLeChietKhau',
  'MaDonGiat', 'ThoiDiemTao', 'TrangThaiDon', 'TongTienDichVu', 'TongPhiGiaoNhan',
  'TongTienThanhToan', 'GhiChu',
];

export function sendB2BStatementCsv(res, rows) {
  return sendCsv(res, 'BangKeB2B.csv', statementColumns, rows, ['TuNgay', 'DenNgay']);
}
