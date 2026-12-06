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
import StatusBanner from '../../components/StatusBanner';
import MoneyInput from '../../components/MoneyInput';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function PosInventoryPage() {
  const [materials, setMaterials] = useState([]);
  const [usageList, setUsageList] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [imports, setImports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [sectionErrors, setSectionErrors] = useState({
    materials: '',
    usage: '',
    suppliers: '',
    imports: '',
  });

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
      // R08: Tách lỗi tải theo từng phân hệ kho, giữ dữ liệu cũ & hiện nút thử lại thay vì nuốt thành mảng rỗng
      const [matsRes, usagesRes, suppsRes, impsRes] = await Promise.allSettled([
        api.get('/api/inventory/materials'),
        api.get('/api/inventory/usage'),
        api.get('/api/inventory/suppliers'),
        api.get('/api/inventory/imports'),
      ]);

      const nextErrors = { materials: '', usage: '', suppliers: '', imports: '' };

      if (matsRes.status === 'fulfilled') {
        const matList = Array.isArray(matsRes.value) ? matsRes.value : [];
        setMaterials(matList);
        if (matList.length > 0) {
          setImportItems((prev) =>
            prev.map((row) => (row.maVatTu ? row : { ...row, maVatTu: matList[0].MaVatTu }))
          );
        }
      } else {
        nextErrors.materials = matsRes.reason?.message || 'Không thể tải danh sách tồn kho vật tư.';
      }

      if (usagesRes.status === 'fulfilled') {
        setUsageList(Array.isArray(usagesRes.value) ? usagesRes.value : []);
      } else {
        nextErrors.usage = usagesRes.reason?.message || 'Không thể tải lịch sử xuất dùng vật tư.';
      }

      if (suppsRes.status === 'fulfilled') {
        const suppList = Array.isArray(suppsRes.value) ? suppsRes.value : [];
        setSuppliers(suppList);
        if (suppList.length > 0 && !maNhaCungCap) {
          setMaNhaCungCap(suppList[0].MaNhaCungCap);
        }
      } else {
        nextErrors.suppliers = suppsRes.reason?.message || 'Không thể tải danh sách nhà cung cấp.';
      }

      if (impsRes.status === 'fulfilled') {
        setImports(Array.isArray(impsRes.value) ? impsRes.value : []);
      } else {
        nextErrors.imports = impsRes.reason?.message || 'Không thể tải danh sách phiếu nhập vật tư.';
      }

      setSectionErrors(nextErrors);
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
          <h1 className="text-2xl font-extrabold text-ink">
            Vật tư Tiêu hao &amp; Đề xuất Nhập kho
          </h1>
          <p className="text-sm text-slate-600">
            Ghi nhận xuất dùng hết vật tư (tồn kho tự động trừ) và lập phiếu nhập kho chờ Chủ tiệm duyệt.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="evo-btn-secondary"
        >
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          Làm mới
        </button>
      </div>

      {lowStockCount > 0 && (
        <div role="status" aria-live="polite" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-danger-ink flex items-center gap-2">
          <AlertTriangle aria-hidden="true" className="h-5 w-5 text-danger-ink shrink-0" />
          Có {lowStockCount} loại vật tư đang chạm hoặc dưới mức tồn tối thiểu — cần lập phiếu nhập bổ sung!
        </div>
      )}

      <StatusBanner type="error" message={error} autoFocus />
      <StatusBanner type="success" message={success} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Danh mục tồn kho & xuất dùng nhanh */}
        <div className="lg:col-span-7 evo-card overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-border-subtle bg-surface-subtle">
            <div className="flex items-center gap-2">
              <Boxes aria-hidden="true" className="h-5 w-5 text-primary" />
              <h2 className="text-base font-bold text-ink">
                Tồn kho vật tư hiện tại ({materials.length})
              </h2>
            </div>
            {sectionErrors.materials && (
              <button
                type="button"
                onClick={loadData}
                className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-bold text-danger-ink hover:bg-rose-100 cursor-pointer"
              >
                Thử tải lại
              </button>
            )}
          </div>
          {sectionErrors.materials && (
            <div role="alert" className="px-5 py-2.5 text-xs font-semibold text-danger-ink bg-rose-50 border-b border-rose-200">
              {sectionErrors.materials}
            </div>
          )}

          <div className="divide-y divide-slate-100">
            {materials.map((m) => {
              const isLow = Number(m.SoLuongTon) <= Number(m.MucTonToiThieu);
              const isOut = Number(m.SoLuongTon) <= 0;
              const qtyInputId = `pos-usage-${m.MaVatTu}`;
              return (
                <div
                  key={m.MaVatTu}
                  className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                    isLow ? 'bg-rose-50/40' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-ink">
                        {m.TenVatTu}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold border ${
                          isOut
                            ? 'bg-rose-50 text-danger-ink border-rose-300'
                            : isLow
                            ? 'bg-amber-50 text-amber-ink border-amber-300'
                            : 'bg-emerald-50 text-emerald-ink border-emerald-300'
                        }`}
                      >
                        {m.TrangThaiTonKho || (isLow ? 'Sắp hết' : 'Đủ dùng')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 font-data">
                      Tồn kho:{' '}
                      <strong className={isLow ? 'text-danger-ink' : 'text-primary'}>
                        {m.SoLuongTon} {m.DonViTinh}
                      </strong>{' '}
                      • Mức tối thiểu: {m.MucTonToiThieu} {m.DonViTinh}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor={qtyInputId} className="sr-only">
                      Số lượng xuất dùng {m.TenVatTu}
                    </label>
                    <input
                      id={qtyInputId}
                      name={`usage_${m.MaVatTu}`}
                      type="number"
                      min="0.5"
                      step="0.5"
                      autoComplete="off"
                      value={usageAmounts[m.MaVatTu] ?? '1'}
                      onChange={(e) =>
                        setUsageAmounts((prev) => ({
                          ...prev,
                          [m.MaVatTu]: e.target.value,
                        }))
                      }
                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-bold text-ink"
                    />
                    <button
                      type="button"
                      disabled={submittingUsage === m.MaVatTu || isOut}
                      onClick={() => handleRecordUsage(m)}
                      className="evo-btn-secondary min-h-[32px] px-3 py-1.5 text-xs"
                    >
                      <MinusCircle aria-hidden="true" className="h-3.5 w-3.5" />
                      {submittingUsage === m.MaVatTu
                        ? 'Đang ghi…'
                        : 'Xuất dùng'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Form Lập phiếu nhập vật tư chờ Chủ tiệm duyệt */}
        <div className="lg:col-span-5 evo-card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-border-soft pb-3">
            <PackagePlus aria-hidden="true" className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold text-ink">
              Lập phiếu nhập vật tư (Chờ duyệt)
            </h2>
          </div>

          <form onSubmit={handleSubmitImport} className="space-y-3.5">
            {sectionErrors.suppliers && (
              <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-danger-ink flex items-center justify-between gap-2">
                <span>{sectionErrors.suppliers}</span>
                <button
                  type="button"
                  onClick={loadData}
                  className="rounded-md border border-rose-300 bg-white px-2 py-0.5 text-xs font-bold text-danger-ink cursor-pointer"
                >
                  Tải lại
                </button>
              </div>
            )}
            <div>
              <label htmlFor="pos-inv-supplier" className="block text-xs font-semibold text-slate-700 mb-1">
                Nhà cung cấp
              </label>
              <select
                id="pos-inv-supplier"
                name="maNhaCungCap"
                value={maNhaCungCap}
                onChange={(e) => setMaNhaCungCap(e.target.value)}
                className="evo-input font-medium"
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
                  className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold text-primary hover:bg-sky-50 hover:underline cursor-pointer"
                >
                  <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                  Thêm dòng
                </button>
              </div>

              {importItems.map((row, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-border-subtle bg-surface-subtle p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <label htmlFor={`pos-imp-vt-${idx}`} className="sr-only">
                      Chọn vật tư dòng {idx + 1}
                    </label>
                    <select
                      id={`pos-imp-vt-${idx}`}
                      name={`maVatTu_${idx}`}
                      value={row.maVatTu}
                      onChange={(e) =>
                        handleUpdateImportRow(idx, { maVatTu: e.target.value })
                      }
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink"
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
                        aria-label={`Xóa dòng vật tư ${idx + 1}`}
                        onClick={() => handleRemoveImportRow(idx)}
                        className="evo-icon-btn text-slate-500 hover:bg-rose-50 hover:text-danger-ink"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor={`pos-imp-qty-${idx}`} className="block text-[13px] font-semibold text-slate-700 mb-0.5">
                        Số lượng nhập
                      </label>
                      <input
                        id={`pos-imp-qty-${idx}`}
                        name={`soLuongNhap_${idx}`}
                        type="number"
                        min="1"
                        step="0.5"
                        autoComplete="off"
                        value={row.soLuongNhap}
                        onChange={(e) =>
                          handleUpdateImportRow(idx, { soLuongNhap: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-sm font-bold text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor={`pos-imp-price-${idx}`} className="block text-[13px] font-semibold text-slate-700 mb-0.5">
                        Đơn giá dự kiến (đ)
                      </label>
                      <MoneyInput
                        id={`pos-imp-price-${idx}`}
                        name={`donGiaNhap_${idx}`}
                        value={row.donGiaNhap}
                        onChange={(val) =>
                          handleUpdateImportRow(idx, { donGiaNhap: val })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-sm font-bold font-data text-ink"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={submittingImport}
              className="evo-btn-primary w-full py-2.5 font-bold"
            >
              {submittingImport ? 'Đang gửi phiếu…' : 'Gửi phiếu nhập chờ Chủ tiệm duyệt'}
            </button>
          </form>
        </div>
      </div>

      {/* Lịch sử phiếu nhập & xuất dùng gần đây */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="evo-card overflow-hidden">
          <div className="px-5 py-3 border-b border-border-subtle bg-surface-subtle flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">Phiếu nhập vật tư gần đây</h3>
            {sectionErrors.imports && (
              <button
                type="button"
                onClick={loadData}
                className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-bold text-danger-ink cursor-pointer"
              >
                Thử lại
              </button>
            )}
          </div>
          {sectionErrors.imports && (
            <div role="alert" className="px-4 py-2 text-xs font-semibold text-danger-ink bg-rose-50 border-b border-rose-200">
              {sectionErrors.imports}
            </div>
          )}
          <div
            tabIndex={0}
            role="region"
            aria-label="Danh sách phiếu nhập vật tư gần đây"
            className="divide-y divide-slate-100 max-h-72 overflow-y-auto overscroll-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {imports.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-600">Chưa có phiếu nhập nào.</p>
            ) : (
              imports.map((imp) => (
                <div key={imp.MaPhieuNhap} className="p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-ink">
                      {imp.MaPhieuNhap} • {imp.TenNhaCungCap || imp.MaNhaCungCap}
                    </p>
                    <p className="text-slate-600 mt-0.5 font-data">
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
                        ? 'bg-emerald-50 text-emerald-ink border-emerald-300'
                        : imp.TrangThaiDuyet === 'Đã hủy'
                        ? 'bg-rose-50 text-danger-ink border-rose-300'
                        : 'bg-amber-50 text-amber-ink border-amber-300'
                    }`}
                  >
                    {imp.TrangThaiDuyet}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="evo-card overflow-hidden">
          <div className="px-5 py-3 border-b border-border-subtle bg-surface-subtle flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">Lịch sử xuất dùng vật tư</h3>
            {sectionErrors.usage && (
              <button
                type="button"
                onClick={loadData}
                className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-bold text-danger-ink cursor-pointer"
              >
                Thử lại
              </button>
            )}
          </div>
          {sectionErrors.usage && (
            <div role="alert" className="px-4 py-2 text-xs font-semibold text-danger-ink bg-rose-50 border-b border-rose-200">
              {sectionErrors.usage}
            </div>
          )}
          <div
            tabIndex={0}
            role="region"
            aria-label="Lịch sử xuất dùng vật tư"
            className="divide-y divide-slate-100 max-h-72 overflow-y-auto overscroll-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {usageList.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-600">Chưa có lịch sử xuất dùng.</p>
            ) : (
              usageList.map((u) => (
                <div key={u.MaLanSuDung} className="p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-ink">
                      {u.TenVatTu || u.MaVatTu} (-{u.SoLuongXuatDung} {u.DonViTinh || ''})
                    </p>
                    <p className="text-slate-600 mt-0.5 font-data">
                      NV: {u.TenNhanVien || u.MaNhanVien} • {formatDateTime(u.ThoiDiemCapNhat)}
                    </p>
                  </div>
                  <span className="font-data text-slate-600">{u.MaLanSuDung}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
