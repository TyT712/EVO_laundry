import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  MinusCircle,
  PackagePlus,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api } from '../../api/client';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function PosInventoryPage() {
  const [materials, setMaterials] = useState([]);
  const [usageList, setUsageList] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [imports, setImports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Modal/inline ghi nhận xuất dùng vật tư
  const [usageAmounts, setUsageAmounts] = useState({});
  const [submittingUsage, setSubmittingUsage] = useState('');

  // Form lập phiếu nhập chờ Chủ tiệm duyệt
  const [maNhaCungCap, setMaNhaCungCap] = useState('');
  const [importItems, setImportItems] = useState([
    { maVatTu: '', soLuongNhap: 5, donGiaNhap: 100000 },
  ]);
  const [submittingImport, setSubmittingImport] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [mats, usages, supps, imps] = await Promise.all([
        api.get('/api/inventory/materials'),
        api.get('/api/inventory/usage').catch(() => []),
        api.get('/api/inventory/suppliers').catch(() => []),
        api.get('/api/inventory/imports').catch(() => []),
      ]);
      const matList = Array.isArray(mats) ? mats : [];
      const suppList = Array.isArray(supps) ? supps : [];
      setMaterials(matList);
      setUsageList(Array.isArray(usages) ? usages : []);
      setSuppliers(suppList);
      setImports(Array.isArray(imps) ? imps : []);

      if (suppList.length > 0 && !maNhaCungCap) {
        setMaNhaCungCap(suppList[0].MaNhaCungCap);
      }
      if (matList.length > 0) {
        setImportItems((prev) =>
          prev.map((row) => (row.maVatTu ? row : { ...row, maVatTu: matList[0].MaVatTu }))
        );
      }
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu kho vật tư.');
    } finally {
      setLoading(false);
    }
  }, [maNhaCungCap]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRecordUsage = async (material) => {
    const qty = Number(usageAmounts[material.MaVatTu] ?? 1);
    if (!qty || qty <= 0) {
      setError('Số lượng xuất dùng phải lớn hơn 0.');
      return;
    }

    setSubmittingUsage(material.MaVatTu);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/inventory/usage', {
        maVatTu: material.MaVatTu,
        soLuongXuatDung: qty,
      });
      setSuccess(
        `Đã ghi nhận xuất dùng ${qty} ${material.DonViTinh} "${material.TenVatTu}".`
      );
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingUsage('');
    }
  };

  const handleAddImportRow = () => {
    setImportItems((prev) => [
      ...prev,
      {
        maVatTu: materials[0]?.MaVatTu || '',
        soLuongNhap: 5,
        donGiaNhap: 100000,
      },
    ]);
  };

  const handleUpdateImportRow = (idx, patch) => {
    setImportItems((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveImportRow = (idx) => {
    setImportItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmitImport = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!maNhaCungCap) {
      setError('Vui lòng chọn Nhà cung cấp.');
      return;
    }
    if (importItems.length === 0 || importItems.some((r) => !r.maVatTu || r.soLuongNhap <= 0)) {
      setError('Vui lòng chọn vật tư và nhập số lượng > 0.');
      return;
    }

    setSubmittingImport(true);
    try {
      await api.post('/api/inventory/imports', {
        maNhaCungCap,
        items: importItems.map((r) => ({
          maVatTu: r.maVatTu,
          soLuongNhap: Number(r.soLuongNhap),
          donGiaNhap: Number(r.donGiaNhap) || 0,
        })),
      });
      setSuccess('Đã lập phiếu nhập vật tư thành công (Trạng thái: Chờ Chủ tiệm duyệt).');
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingImport(false);
    }
  };

  const lowStockCount = materials.filter(
    (m) => Number(m.SoLuongTon) <= Number(m.MucTonToiThieu)
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Vật tư Tiêu hao & Đề xuất Nhập kho
          </h1>
          <p className="text-sm text-slate-500">
            Ghi nhận xuất dùng hết vật tư (tồn kho tự động trừ) và lập phiếu nhập kho chờ Chủ tiệm duyệt.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {lowStockCount > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
          Có {lowStockCount} loại vật tư đang chạm hoặc dưới mức tồn tối thiểu — cần lập phiếu nhập bổ sung!
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Danh mục tồn kho & xuất dùng nhanh */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <Boxes className="h-5 w-5 text-sky-600" />
            <h2 className="text-base font-bold text-slate-900">
              Tồn kho vật tư hiện tại ({materials.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {materials.map((m) => {
              const isLow = Number(m.SoLuongTon) <= Number(m.MucTonToiThieu);
              const isOut = Number(m.SoLuongTon) <= 0;
              return (
                <div
                  key={m.MaVatTu}
                  className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                    isLow ? 'bg-rose-50/40' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {m.TenVatTu}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold border ${
                          isOut
                            ? 'bg-rose-100 text-rose-700 border-rose-200'
                            : isLow
                            ? 'bg-amber-100 text-amber-800 border-amber-200'
                            : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {m.TrangThaiTonKho || (isLow ? 'Sắp hết' : 'Đủ dùng')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Tồn kho:{' '}
                      <strong className={isLow ? 'text-rose-700' : 'text-blue-700'}>
                        {m.SoLuongTon} {m.DonViTinh}
                      </strong>{' '}
                      • Mức tối thiểu: {m.MucTonToiThieu} {m.DonViTinh}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={usageAmounts[m.MaVatTu] ?? '1'}
                      onChange={(e) =>
                        setUsageAmounts((prev) => ({
                          ...prev,
                          [m.MaVatTu]: e.target.value,
                        }))
                      }
                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-bold"
                    />
                    <button
                      type="button"
                      disabled={submittingUsage === m.MaVatTu || isOut}
                      onClick={() => handleRecordUsage(m)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                    >
                      <MinusCircle className="h-3.5 w-3.5" />
                      {submittingUsage === m.MaVatTu
                        ? 'Đang ghi...'
                        : 'Ghi nhận dùng hết vật tư'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Form Lập phiếu nhập vật tư chờ Chủ tiệm duyệt */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <PackagePlus className="h-5 w-5 text-sky-600" />
            <h2 className="text-base font-bold text-slate-900">
              Lập phiếu nhập vật tư (Chờ duyệt)
            </h2>
          </div>

          <form onSubmit={handleSubmitImport} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nhà cung cấp
              </label>
              <select
                value={maNhaCungCap}
                onChange={(e) => setMaNhaCungCap(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium"
              >
                {suppliers.map((s) => (
                  <option key={s.MaNhaCungCap} value={s.MaNhaCungCap}>
                    {s.TenNhaCungCap}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Danh sách vật tư cần nhập
                </span>
                <button
                  type="button"
                  onClick={handleAddImportRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm dòng
                </button>
              </div>

              {importItems.map((row, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <select
                      value={row.maVatTu}
                      onChange={(e) =>
                        handleUpdateImportRow(idx, { maVatTu: e.target.value })
                      }
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {materials.map((m) => (
                        <option key={m.MaVatTu} value={m.MaVatTu}>
                          {m.TenVatTu} ({m.DonViTinh})
                        </option>
                      ))}
                    </select>
                    {importItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveImportRow(idx)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">
                        Số lượng nhập
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="0.5"
                        value={row.soLuongNhap}
                        onChange={(e) =>
                          handleUpdateImportRow(idx, { soLuongNhap: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">
                        Đơn giá dự kiến (đ)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={row.donGiaNhap}
                        onChange={(e) =>
                          handleUpdateImportRow(idx, { donGiaNhap: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={submittingImport}
              className="w-full rounded-xl bg-blue-700 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {submittingImport ? 'Đang gửi phiếu...' : 'Gửi phiếu nhập chờ Chủ tiệm duyệt'}
            </button>
          </form>
        </div>
      </div>

      {/* Lịch sử phiếu nhập & xuất dùng gần đây */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
            <h3 className="text-sm font-bold text-slate-900">Phiếu nhập vật tư gần đây</h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {imports.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Chưa có phiếu nhập nào.</p>
            ) : (
              imports.map((imp) => (
                <div key={imp.MaPhieuNhap} className="p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900">
                      {imp.MaPhieuNhap} • {imp.TenNhaCungCap || imp.MaNhaCungCap}
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      {formatDateTime(imp.ThoiDiemNhap)}
                      {(imp.TongTienPhieuNhap ?? imp.TongTienNhap) !== undefined &&
                        ` • Tổng: ${formatCurrency(
                          imp.TongTienPhieuNhap ?? imp.TongTienNhap
                        )}`}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                      imp.TrangThaiDuyet === 'Đã duyệt'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : imp.TrangThaiDuyet === 'Đã hủy'
                        ? 'bg-rose-100 text-rose-700 border-rose-200'
                        : 'bg-amber-100 text-amber-800 border-amber-200'
                    }`}
                  >
                    {imp.TrangThaiDuyet}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
            <h3 className="text-sm font-bold text-slate-900">Lịch sử xuất dùng vật tư</h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {usageList.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Chưa có lịch sử xuất dùng.</p>
            ) : (
              usageList.map((u) => (
                <div key={u.MaLanSuDung} className="p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900">
                      {u.TenVatTu || u.MaVatTu} (-{u.SoLuongXuatDung} {u.DonViTinh || ''})
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      NV: {u.TenNhanVien || u.MaNhanVien} • {formatDateTime(u.ThoiDiemCapNhat)}
                    </p>
                  </div>
                  <span className="font-mono text-slate-400">{u.MaLanSuDung}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
