#!/usr/bin/env node
/**
 * Assembles modular seed files:
 *   database/seed/00_master_500_customers.sql
 *   database/seed/months/2026_01.sql .. 2026_12.sql
 *   database/seed/99_anchors_and_reconcile.sql
 * into database/07_seed_data.sql (wrapped in a single atomic transaction).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_DIR = path.resolve(__dirname, '..');
const SEED_DIR = __dirname;

const parts = [
  path.join(SEED_DIR, '00_master_500_customers.sql'),
  ...Array.from({ length: 12 }, (_, i) => {
    const mm = String(i + 1).padStart(2, '0');
    return path.join(SEED_DIR, 'months', `2026_${mm}.sql`);
  }),
  path.join(SEED_DIR, '99_anchors_and_reconcile.sql'),
];

const missing = parts.filter((p) => !fs.existsSync(p));
if (missing.length) {
  console.error('Missing modular seed files:\n' + missing.join('\n'));
  process.exit(1);
}

const header = `-- ============================================================================
-- DỰ ÁN: HỆ THỐNG QUẢN LÝ CỬA HÀNG GIẶT SẤY EVO LAUNDRY (TP. HUẾ)
-- FILE 07: DỮ LIỆU MẪU THỰC TẾ 500 KHÁCH HÀNG — ĐỦ 29/29 BẢNG (2026-01-01 -> 2026-12-24)
-- Tổng hợp từ 12 tháng mô phỏng riêng biệt (database/seed/months/2026_01..12.sql)
-- ============================================================================
USE [EVO_Laundry];
GO
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
GO

BEGIN TRANSACTION;
DISABLE TRIGGER dbo.trg_DonGiatSay_NhatKyThaoTac ON dbo.DONGIATSAY;
EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = 'NV001';
GO
`;

const footer = `
ENABLE TRIGGER dbo.trg_DonGiatSay_NhatKyThaoTac ON dbo.DONGIATSAY;
COMMIT TRANSACTION;
PRINT N'==> [07] Đã nạp thành công bộ dữ liệu mẫu 500 khách hàng EVO Laundry (TP. Huế) phủ kín 29/29 bảng từ 2026-01-01 tới 2026-12-24.';
GO
`;

const body = parts.map((p) => fs.readFileSync(p, 'utf8').trim()).join('\n\n');
const outPath = path.join(DB_DIR, '07_seed_data.sql');
fs.writeFileSync(outPath, `${header}\n${body}\n${footer}`, 'utf8');

const lineCount = fs.readFileSync(outPath, 'utf8').split(/\r?\n/).length;
console.log(`Compiled ${outPath} (${lineCount.toLocaleString('en-US')} lines from ${parts.length} modules).`);
