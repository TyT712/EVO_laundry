import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchDeliveries } from '../src/services/deliveryPriority.service.js';

function createMockRequest(recordset = []) {
  const inputs = {};
  const req = {
    input(name, _type, val) {
      inputs[name] = val;
      return req;
    },
    async query() {
      return { recordset };
    },
    inputs,
  };
  return req;
}

test('fetchDeliveries sums SoTienThuHo (not SoTienCanThuHo) for pendingCodAmount held by shipper', async () => {
  // Simulates dbo.vw_LichGiaoNhanShipper rows after delivery succeeds and order is marked Đã thanh toán:
  // SoTienCanThuHo becomes 0, while SoTienThuHo retains the COD cash held until MaCaThuHoiCOD IS NOT NULL.
  const viewRows = [
    {
      MaYeuCauGiaoNhan: 'YC001',
      MaDonGiat: 'DG001',
      LoaiLuot: 'Giao trả tận nơi',
      TrangThaiDon: 'Đã trả khách',
      TrangThaiThanhToan: 'Đã thanh toán',
      TrangThaiGiaoNhan: 'Giao thành công',
      MaCaThuHoiCOD: null,
      SoTienThuHo: 55000,
      SoTienCanThuHo: 0,
      MaNhanVienGiaoHang: 'NV03',
    },
    {
      MaYeuCauGiaoNhan: 'YC002',
      MaDonGiat: 'DG002',
      LoaiLuot: 'Giao trả tận nơi',
      TrangThaiDon: 'Đã trả khách',
      TrangThaiThanhToan: 'Đã thanh toán',
      TrangThaiGiaoNhan: 'Giao thành công',
      MaCaThuHoiCOD: null,
      SoTienThuHo: 126000,
      SoTienCanThuHo: 0,
      MaNhanVienGiaoHang: 'NV03',
    },
    {
      MaYeuCauGiaoNhan: 'YC003',
      MaDonGiat: 'DG003',
      LoaiLuot: 'Giao trả tận nơi',
      TrangThaiDon: 'Đã trả khách',
      TrangThaiThanhToan: 'Đã thanh toán',
      TrangThaiGiaoNhan: 'Giao thành công',
      MaCaThuHoiCOD: null,
      SoTienThuHo: 172000,
      SoTienCanThuHo: 0,
      MaNhanVienGiaoHang: 'NV03',
    },
    {
      MaYeuCauGiaoNhan: 'YC004',
      MaDonGiat: 'DG004',
      LoaiLuot: 'Giao trả tận nơi',
      TrangThaiDon: 'Đã trả khách',
      TrangThaiThanhToan: 'Đã thanh toán',
      TrangThaiGiaoNhan: 'Giao thành công',
      MaCaThuHoiCOD: 'CLV2026001',
      SoTienThuHo: 90000,
      SoTienCanThuHo: 0,
      MaNhanVienGiaoHang: 'NV03',
    },
  ];

  const executedQueries = [];
  const fakePool = {
    request: () => createMockRequest([{ HoaHongMoiLuotShip: 15000 }]),
  };

  const fakeQueryWithSessionContext = async (_pool, _maNV, sqlText, bindFn) => {
    const req = createMockRequest();
    if (bindFn) bindFn(req);
    executedQueries.push(sqlText);

    if (sqlText.includes('AS pendingCodAmount')) {
      const sumMatch = sqlText.match(
        /SUM\(CASE WHEN .*? THEN (\w+) ELSE 0 END\),\s*0\)\s+AS\s+pendingCodAmount/s
      );
      assert.ok(sumMatch, 'Expected pendingCodAmount SUM(CASE ...) expression in counts query');
      const summedColumn = sumMatch[1];

      const pendingCodRows = viewRows.filter(
        (r) =>
          r.TrangThaiGiaoNhan === 'Giao thành công' &&
          r.MaCaThuHoiCOD === null &&
          r.SoTienThuHo > 0
      );
      const pendingCodAmount = pendingCodRows.reduce(
        (acc, row) => acc + Number(row[summedColumn] ?? 0),
        0
      );
      return {
        recordset: [
          {
            totalAll: pendingCodRows.length,
            pendingCount: 0,
            doneCount: pendingCodRows.length,
            pendingCodCount: pendingCodRows.length,
            pendingCodAmount,
          },
        ],
      };
    }

    const pendingCodRows = viewRows.filter(
      (r) =>
        r.TrangThaiGiaoNhan === 'Giao thành công' &&
        r.MaCaThuHoiCOD === null &&
        r.SoTienThuHo > 0
    );
    return { recordset: pendingCodRows };
  };

  const fakeSql = {
    VarChar: () => 'VarChar',
    NVarChar: () => 'NVarChar',
    Date: 'Date',
    Int: 'Int',
  };

  const result = await fetchDeliveries(
    { scope: 'mine', codStatus: 'pending', paged: '1', limit: '25', page: '1' },
    { MaNhanVien: 'NV03', VaiTro: 'Nhân viên giao hàng' },
    {
      getPool: async () => fakePool,
      queryWithSessionContext: fakeQueryWithSessionContext,
      sql: fakeSql,
    }
  );

  const countsSql = executedQueries.find((q) => q.includes('AS pendingCodAmount'));
  assert.ok(countsSql, 'Counts SQL query should have been executed');
  assert.match(countsSql, /THEN SoTienThuHo ELSE 0 END\), 0\) AS pendingCodAmount/);
  assert.doesNotMatch(countsSql, /SoTienCanThuHo/);

  assert.equal(result.data.counts.pendingCod, 3);
  assert.equal(result.data.counts.pendingCodAmount, 353000);
  assert.equal(result.data.items.length, 3);
});
