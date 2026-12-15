/**
 * Chuyển đổi an toàn mật khẩu plaintext cũ trong dbo.NHANVIEN sang bcrypt (>= 10 rounds).
 * Chạy khi nâng cấp CSDL v1 cũ chưa băm mật khẩu:
 *   node backend/scripts/migrate_passwords.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { getPool, sql } = await import('../src/config/db.js');

const BCRYPT_REGEX = /^\$2[aby]\$\d{2}\$/;

async function main() {
  const pool = await getPool();
  const { recordset } = await pool
    .request()
    .query('SELECT MaNhanVien, TenDangNhap, MatKhau FROM dbo.NHANVIEN');

  let migrated = 0;
  for (const row of recordset ?? []) {
    const current = String(row.MatKhau ?? '');
    if (BCRYPT_REGEX.test(current)) continue;
    const hashed = await bcrypt.hash(current, 10);
    await pool
      .request()
      .input('MaNhanVien', sql.VarChar(20), row.MaNhanVien)
      .input('MatKhau', sql.VarChar(255), hashed)
      .query('UPDATE dbo.NHANVIEN SET MatKhau = @MatKhau WHERE MaNhanVien = @MaNhanVien');
    migrated += 1;
    console.log(`[OK] Đã băm bcrypt cho tài khoản ${row.TenDangNhap} (${row.MaNhanVien}).`);
  }

  console.log(`Hoàn tất: đã chuyển đổi ${migrated}/${recordset?.length ?? 0} tài khoản.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('[ERR] Lỗi chuyển đổi mật khẩu:', err);
  process.exit(1);
});
