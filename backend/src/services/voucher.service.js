import { sql } from '../config/db.js';

export async function applyBookingVoucher(pool, maDonGiat, maCode, maNhanVien) {
  const result = await pool.request()
    .input('MaDonGiat', sql.VarChar(20), maDonGiat)
    .input('MaCode', sql.VarChar(30), maCode)
    .input('MaNhanVienThucHien', sql.VarChar(20), maNhanVien)
    .input('ChiApKhiChuaCoMa', sql.Bit, 1)
    .execute('dbo.sp_ApDungKhuyenMaiChoDon');
  return result.recordset?.[0] ?? null;
}
