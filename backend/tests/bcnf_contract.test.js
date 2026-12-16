import assert from 'node:assert/strict';
import test from 'node:test';
import { generateCode } from '../src/utils/helpers.js';
import { cleanSqlErrorMessage, getSqlHttpStatus } from '../src/middlewares/error.middleware.js';

test('generated IDs fit SQL VARCHAR(20) and do not collide in concurrent batches', () => {
  for (const prefix of ['SD', 'DG', 'NCC']) {
    const codes = Array.from({ length: 10000 }, () => generateCode(prefix));
    assert.equal(new Set(codes).size, codes.length);
    assert.ok(codes.every((code) => code.startsWith(prefix) && code.length === 20));
  }
});

test('V006 integrity conflicts return 409 with user-facing messages', () => {
  for (const code of [50970, 50971, 50972, 50973, 50974, 50975, 50976, 50977, 50978]) {
    assert.equal(getSqlHttpStatus(code), 409);
    assert.notEqual(cleanSqlErrorMessage('Internal database constraint name', code), 'Internal database constraint name');
  }
});
