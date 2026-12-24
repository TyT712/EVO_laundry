import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { cleanSqlErrorMessage, getSqlHttpStatus } from '../src/middlewares/error.middleware.js';
import { generateCode } from '../src/utils/helpers.js';

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

function collectJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

test('generated IDs fit SQL VARCHAR(20) and do not collide in concurrent batches', () => {
  for (const prefix of ['SD', 'DG', 'NCC', 'TL', 'BK', 'CP', 'CLV']) {
    const codes = Array.from({ length: 5000 }, () => generateCode(prefix));
    assert.equal(new Set(codes).size, codes.length);
    assert.ok(codes.every((code) => code.startsWith(prefix) && code.length <= 20));
  }
});

test('29-table BCNF and business SQL error codes map to exact HTTP statuses and clean messages', () => {
  for (const code of [50970, 50971, 50972, 50973, 50974, 50975, 50977, 50978, 50281, 50282, 50305, 50306, 50332, 50372]) {
    assert.equal(getSqlHttpStatus(code), 409, `Expected 409 for SQL_${code}`);
    assert.notEqual(cleanSqlErrorMessage('Internal error', code), 'Internal error');
  }
  for (const code of [50133, 50160, 50171, 50280, 50362]) {
    assert.equal(getSqlHttpStatus(code), 403, `Expected 403 for SQL_${code}`);
  }
  for (const code of [50120, 50161, 50273, 50310, 50322, 50331, 50336, 50350, 50373]) {
    assert.equal(getSqlHttpStatus(code), 404, `Expected 404 for SQL_${code}`);
  }
  assert.equal(getSqlHttpStatus(50109), 400);
  assert.equal(getSqlHttpStatus(50304), 400);
});

test('backend/src contains zero references to obsolete dropped tables', () => {
  const forbidden = /\b(TAIKHOANTHANHVIEN|GIAODICHVI|GOIDICHVU|DANGKYGOIGIAT|SUDUNGGOIGIAT|APDUNGKHUYENMAI|BANGGIAB2B|THANHTOANBANGKEB2B|CAUHINHLUONG|CHAMCONGCA|BANGLUONGTHANG|DOTXULYDOTON|SANPHAMTHANHLY|DONBANTHANHLY|LICHSULIENHEQUAHAN|YEUCAULAPDON_IDEMPOTENCY)\b/;
  const jsFiles = collectJsFiles(srcDir);
  assert.ok(jsFiles.length >= 30);
  for (const file of jsFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const m = content.match(forbidden);
    assert.equal(m, null, `Found obsolete table reference "${m?.[0]}" in ${path.relative(srcDir, file)}`);
  }
});
