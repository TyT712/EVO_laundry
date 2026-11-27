import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Building2,
  CheckCircle2,
  FileCheck2,
  Plus,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function OwnerInventoryPage() {
  const [activeTab, setActiveTab] = useState('imports');
  const [imports, setImports] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [processingId, setProcessingId] = useState('');

  // Modal tạo phiếu nhập mới
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [maNhaCungCap, setMaNhaCungCap] = useState('');
  const [importItems, setImportItems] = useState([
    { maVatTu: '', soLuongNhap: 5, donGiaNhap: 100000 },
  ]);
  const [submittingImport, setSubmittingImport] = useState(false);

  // Modal thêm vật tư mới
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [materialForm, setMaterialForm] = useState({
    maVatTu: '',
    tenVatTu: '',
    donViTinh: 'Can',
    mucTonToiThieu: '2',
  });
  const [submittingMaterial, setSubmittingMaterial] = useState(false);

  // Modal thêm nhà cung cấp mới
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [supplierForm, setSupplierForm] = useState({
    maNhaCungCap: '',
    tenNhaCungCap: '',
    soDienThoai: '',
    diaChi: '',
    ghiChu: '',
  });
  const [submittingSupplier, setSubmittingSupplier] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [imps, mats, supps] = await Promise.all([
        api.get('/api/inventory/imports'),
        api.get('/api/inventory/materials'),
        api.get('/api/inventory/suppliers'),
      ]);
      const impList = Array.isArray(imps) ? imps : [];
      const matList = Array.isArray(mats) ? mats : [];
      const suppList = Array.isArray(supps) ? supps : [];

      setImports(impList);
      setMaterials(matList);
      setSuppliers(suppList);

      if (suppList.length > 0 && !maNhaCungCap) {
        setMaNhaCungCap(suppList[0].MaNhaCungCap);
      }
      if (matList.length > 0) {
        setImportItems((prev) =>
          prev.map((row) =>
            row.maVatTu ? row : { ...row, maVatTu: matList[0].MaVatTu }
          )
        );
      }
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu kho vật tư & NCC.');
    } finally {
      setLoading(false);
    }
  }, [maNhaCungCap]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApproveImport = async (maPhieuNhap) => {
    setProcessingId(maPhieuNhap);
    setError('');
    setSuccess('');
    try {
      await api.post(
        `/api/inventory/imports/${encodeURIComponent(maPhieuNhap)}/approve`
      );
      setSuccess(
        `Đã duyệt phiếu nhập ${maPhieuNhap}. Trigger CSDL đã tự động cộng số lượng vào tồn kho!`
      );
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessingId('');
    }
  };

  const handleCancelImport = async (maPhieuNhap) => {
    setProcessingId(maPhieuNhap);
    setError('');
    setSuccess('');
    try {
      await api.post(
        `/api/inventory/imports/${encodeURIComponent(maPhieuNhap)}/cancel`
      );
      setSuccess(`Đã hủy phiếu nhập ${maPhieuNhap}.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessingId('');
    }
  };

  const handleCreateImport = async (e) => {
    e.preventDefault();
    if (
      !maNhaCungCap ||
      importItems.length === 0 ||
      importItems.some((r) => !r.maVatTu || Number(r.soLuongNhap) <= 0)
    ) {
      setError('Vui lòng chọn nhà cung cấp và nhập số lượng > 0 cho từng dòng.');
      return;
    }

    setSubmittingImport(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/inventory/imports', {
        maNhaCungCap,
        items: importItems.map((r) => ({
          maVatTu: r.maVatTu,
          soLuongNhap: Number(r.soLuongNhap),
          donGiaNhap: Number(r.donGiaNhap) || 0,
        })),
      });
      setSuccess('Đã tạo phiếu nhập vật tư mới (Trạng thái: Chờ duyệt).');
      setImportModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingImport(false);
    }
  };

  const handleCreateMaterial = async (e) => {
    e.preventDefault();
    const minStock = Number(materialForm.mucTonToiThieu);
    if (
      !materialForm.tenVatTu.trim() ||
      !materialForm.donViTinh.trim() ||
      Number.isNaN(minStock) ||
      minStock < 0
    ) {
      setError('Vui lòng nhập đầy đủ tên vật tư, đơn vị tính và mức tồn tối thiểu >= 0.');
      return;
    }

    setSubmittingMaterial(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/inventory/materials', {
        maVatTu: materialForm.maVatTu.trim() || undefined,
        tenVatTu: materialForm.tenVatTu.trim(),
        donViTinh: materialForm.donViTinh.trim(),
        mucTonToiThieu: minStock,
      });
      setSuccess(`Đã thêm vật tư mới "${materialForm.tenVatTu.trim()}".`);
      setMaterialModalOpen(false);
      setMaterialForm({
        maVatTu: '',
        tenVatTu: '',
        donViTinh: 'Can',
        mucTonToiThieu: '2',
      });
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingMaterial(false);
    }
  };

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    if (!supplierForm.tenNhaCungCap.trim() || !supplierForm.soDienThoai.trim()) {
      setError('Vui lòng nhập tên nhà cung cấp và số điện thoại.');
      return;
    }

    setSubmittingSupplier(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/inventory/suppliers', {
        maNhaCungCap: supplierForm.maNhaCungCap.trim() || undefined,
        tenNhaCungCap: supplierForm.tenNhaCungCap.trim(),
        soDienThoai: supplierForm.soDienThoai.trim(),
        diaChi: supplierForm.diaChi.trim() || undefined,
        ghiChu: supplierForm.ghiChu.trim() || undefined,
      });
      setSuccess(`Đã thêm nhà cung cấp "${supplierForm.tenNhaCungCap.trim()}".`);
      setSupplierModalOpen(false);
      setSupplierForm({
        maNhaCungCap: '',
        tenNhaCungCap: '',
        soDienThoai: '',
        diaChi: '',
        ghiChu: '',
      });
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingSupplier(false);
    }
  };

  const pendingImportsCount = imports.filter(
    (i) => i.TrangThaiDuyet === 'Chờ duyệt'
  ).length;
  const lowMaterialsCount = materials.filter(
    (m) => Number(m.SoLuongTon) <= Number(m.MucTonToiThieu)
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Duyệt Phiếu nhập Kho, Vật tư & Nhà cung cấp
          </h1>
          <p className="text-sm text-slate-500">
            Phê duyệt phiếu nhập để kích hoạt Trigger cộng tồn kho tự động, theo dõi vật tư chạm ngưỡng tối thiểu và quản lý NCC.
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

      {/* 3 Tab rõ ràng */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('imports')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
              activeTab === 'imports'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <FileCheck2 className="h-4 w-4" />
            Phiếu nhập vật tư ({imports.length})
            {pendingImportsCount > 0 && (
              <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-extrabold text-slate-900">
                {pendingImportsCount} chờ
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('materials')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
              activeTab === 'materials'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Boxes className="h-4 w-4" />
            Vật tư & Cảnh báo tồn ({materials.length})
            {lowMaterialsCount > 0 && (
              <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                {lowMaterialsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('suppliers')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
              activeTab === 'suppliers'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Building2 className="h-4 w-4" />
            Nhà cung cấp ({suppliers.length})
          </button>
        </div>

        <div>
          {activeTab === 'imports' && (
            <button
              type="button"
              onClick={() => {
                setImportModalOpen(true);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Tạo phiếu nhập mới
            </button>
          )}
          {activeTab === 'materials' && (
            <button
              type="button"
              onClick={() => {
                setMaterialModalOpen(true);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Thêm vật tư mới
            </button>
          )}
          {activeTab === 'suppliers' && (
            <button
              type="button"
              onClick={() => {
                setSupplierModalOpen(true);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Thêm nhà cung cấp
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: PHÊ DUYỆT PHIẾU NHẬP */}
      {activeTab === 'imports' && (
        <div className="space-y-4">
          {imports.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              {loading ? 'Đang tải phiếu nhập kho...' : 'Chưa có phiếu nhập vật tư nào.'}
            </div>
          ) : (
            imports.map((imp) => {
              const isPending = imp.TrangThaiDuyet === 'Chờ duyệt';
              const items = Array.isArray(imp.items) ? imp.items : [];
              return (
                <div
                  key={imp.MaPhieuNhap}
                  className={`rounded-2xl border bg-white p-5 shadow-xs space-y-4 ${
                    isPending ? 'border-amber-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-base font-extrabold text-blue-700">
                          {imp.MaPhieuNhap}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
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
                      <p className="mt-1 text-sm text-slate-600">
                        Nhà cung cấp:{' '}
                        <strong className="text-slate-900">
                          {imp.TenNhaCungCap || imp.MaNhaCungCap}
                        </strong>{' '}
                        • Thời điểm lập: {formatDateTime(imp.ThoiDiemNhap)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-slate-500">Tổng giá trị phiếu nhập</p>
                      <p className="text-lg font-extrabold text-slate-900">
                        {formatCurrency(imp.TongTienPhieuNhap ?? 0)}
                      </p>
                    </div>
                  </div>

                  {/* Chi tiết mặt hàng nhập */}
                  <div className="overflow-x-auto rounded-xl border border-slate-100">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Mã VT</th>
                          <th className="px-3 py-2 font-semibold">Tên vật tư</th>
                          <th className="px-3 py-2 font-semibold text-right">SL nhập</th>
                          <th className="px-3 py-2 font-semibold text-right">Đơn giá nhập</th>
                          <th className="px-3 py-2 font-semibold text-right">Thành tiền</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items.map((it) => (
                          <tr key={`${imp.MaPhieuNhap}-${it.MaVatTu}`}>
                            <td className="px-3 py-2 font-mono text-xs text-slate-500">
                              {it.MaVatTu}
                            </td>
                            <td className="px-3 py-2 font-semibold text-slate-800">
                              {it.TenVatTu}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">
                              {it.SoLuongNhap} {it.DonViTinh}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-600">
                              {formatCurrency(it.DonGiaNhap)}
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-slate-900">
                              {formatCurrency(it.ThanhTien)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {isPending && (
                    <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={processingId === imp.MaPhieuNhap}
                        onClick={() => handleCancelImport(imp.MaPhieuNhap)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="h-4 w-4" />
                        Hủy phiếu
                      </button>
                      <button
                        type="button"
                        disabled={processingId === imp.MaPhieuNhap}
                        onClick={() => handleApproveImport(imp.MaPhieuNhap)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {processingId === imp.MaPhieuNhap
                          ? 'Đang xử lý...'
                          : 'Duyệt nhập kho (Cộng tồn tự động)'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: DANH MỤC VẬT TƯ & CẢNH BÁO TỒN */}
      {activeTab === 'materials' && (
        <div className="space-y-4">
          {lowMaterialsCount > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
              Có {lowMaterialsCount} vật tư đang hết hàng hoặc chạm mức tồn tối thiểu.
            </div>
          )}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Mã vật tư</th>
                    <th className="px-4 py-3 font-semibold">Tên vật tư</th>
                    <th className="px-4 py-3 font-semibold">ĐVT</th>
                    <th className="px-4 py-3 font-semibold text-right">Số lượng tồn</th>
                    <th className="px-4 py-3 font-semibold text-right">Mức tồn tối thiểu</th>
                    <th className="px-4 py-3 font-semibold text-right">Lượng dư an toàn</th>
                    <th className="px-4 py-3 font-semibold">Trạng thái cảnh báo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {materials.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        Chưa có vật tư nào trong danh mục.
                      </td>
                    </tr>
                  ) : (
                    materials.map((m) => {
                      const isOut = Number(m.SoLuongTon) <= 0;
                      const isLow =
                        Number(m.SoLuongTon) <= Number(m.MucTonToiThieu);
                      return (
                        <tr
                          key={m.MaVatTu}
                          className={isLow ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}
                        >
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                            {m.MaVatTu}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {m.TenVatTu}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{m.DonViTinh}</td>
                          <td
                            className={`px-4 py-3 text-right font-extrabold ${
                              isLow ? 'text-rose-700' : 'text-blue-700'
                            }`}
                          >
                            {m.SoLuongTon}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-slate-700">
                            {m.MucTonToiThieu}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-semibold ${
                              Number(m.LuongDuAnToan) <= 0
                                ? 'text-rose-600'
                                : 'text-emerald-700'
                            }`}
                          >
                            {m.LuongDuAnToan}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                                isOut
                                  ? 'bg-rose-100 text-rose-700 border-rose-200'
                                  : isLow
                                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                                  : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {m.TrangThaiTonKho}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: NHÀ CUNG CẤP */}
      {activeTab === 'suppliers' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Mã NCC</th>
                  <th className="px-4 py-3 font-semibold">Tên nhà cung cấp</th>
                  <th className="px-4 py-3 font-semibold">Số điện thoại</th>
                  <th className="px-4 py-3 font-semibold">Địa chỉ</th>
                  <th className="px-4 py-3 font-semibold">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Chưa có nhà cung cấp nào.
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s) => (
                    <tr key={s.MaNhaCungCap} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                        {s.MaNhaCungCap}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {s.TenNhaCungCap}
                      </td>
                      <td className="px-4 py-3 font-semibold text-blue-700">
                        {s.SoDienThoai}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{s.DiaChi || '—'}</td>
                      <td className="px-4 py-3 text-slate-500">{s.GhiChu || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL TẠO PHIẾU NHẬP MỚI */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                Tạo phiếu nhập vật tư mới
              </h3>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateImport} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nhà cung cấp
                </label>
                <select
                  value={maNhaCungCap}
                  onChange={(e) => setMaNhaCungCap(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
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
                    Chi tiết vật tư nhập kho
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setImportItems((prev) => [
                        ...prev,
                        {
                          maVatTu: materials[0]?.MaVatTu || '',
                          soLuongNhap: 5,
                          donGiaNhap: 100000,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm dòng
                  </button>
                </div>

                {importItems.map((row, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <select
                        value={row.maVatTu}
                        onChange={(e) =>
                          setImportItems((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, maVatTu: e.target.value } : r
                            )
                          )
                        }
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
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
                          onClick={() =>
                            setImportItems((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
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
                          min="0.5"
                          step="0.5"
                          value={row.soLuongNhap}
                          onChange={(e) =>
                            setImportItems((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, soLuongNhap: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-0.5">
                          Đơn giá nhập (đ)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          value={row.donGiaNhap}
                          onChange={(e) =>
                            setImportItems((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, donGiaNhap: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingImport}
                  className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {submittingImport ? 'Đang lưu...' : 'Lập phiếu nhập (Chờ duyệt)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL THÊM VẬT TƯ MỚI */}
      {materialModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Thêm vật tư mới</h3>
              <button
                type="button"
                onClick={() => setMaterialModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateMaterial} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mã vật tư (tùy chọn)
                </label>
                <input
                  type="text"
                  value={materialForm.maVatTu}
                  onChange={(e) =>
                    setMaterialForm((p) => ({ ...p, maVatTu: e.target.value }))
                  }
                  placeholder="Để trống để tự sinh (VD: VT...)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên vật tư
                </label>
                <input
                  type="text"
                  required
                  value={materialForm.tenVatTu}
                  onChange={(e) =>
                    setMaterialForm((p) => ({ ...p, tenVatTu: e.target.value }))
                  }
                  placeholder="VD: Nước xả vải Comfort 3.8L"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đơn vị tính
                  </label>
                  <input
                    type="text"
                    required
                    value={materialForm.donViTinh}
                    onChange={(e) =>
                      setMaterialForm((p) => ({ ...p, donViTinh: e.target.value }))
                    }
                    placeholder="Can / Chai / Cuộn"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mức tồn tối thiểu
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    required
                    value={materialForm.mucTonToiThieu}
                    onChange={(e) =>
                      setMaterialForm((p) => ({
                        ...p,
                        mucTonToiThieu: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMaterialModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingMaterial}
                  className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
                >
                  {submittingMaterial ? 'Đang lưu...' : 'Thêm vật tư'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL THÊM NHÀ CUNG CẤP */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                Thêm nhà cung cấp mới
              </h3>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSupplier} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mã nhà cung cấp (tùy chọn)
                </label>
                <input
                  type="text"
                  value={supplierForm.maNhaCungCap}
                  onChange={(e) =>
                    setSupplierForm((p) => ({ ...p, maNhaCungCap: e.target.value }))
                  }
                  placeholder="Để trống để tự sinh (VD: NCC...)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên nhà cung cấp
                </label>
                <input
                  type="text"
                  required
                  value={supplierForm.tenNhaCungCap}
                  onChange={(e) =>
                    setSupplierForm((p) => ({
                      ...p,
                      tenNhaCungCap: e.target.value,
                    }))
                  }
                  placeholder="VD: Công ty Hóa phẩm Sạch Miền Bắc"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số điện thoại
                </label>
                <input
                  type="text"
                  required
                  value={supplierForm.soDienThoai}
                  onChange={(e) =>
                    setSupplierForm((p) => ({ ...p, soDienThoai: e.target.value }))
                  }
                  placeholder="0901234567"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Địa chỉ
                </label>
                <input
                  type="text"
                  value={supplierForm.diaChi}
                  onChange={(e) =>
                    setSupplierForm((p) => ({ ...p, diaChi: e.target.value }))
                  }
                  placeholder="Địa chỉ kho / văn phòng..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={supplierForm.ghiChu}
                  onChange={(e) =>
                    setSupplierForm((p) => ({ ...p, ghiChu: e.target.value }))
                  }
                  placeholder="Mặt hàng cung cấp chính, điều khoản..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSupplierModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingSupplier}
                  className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
                >
                  {submittingSupplier ? 'Đang lưu...' : 'Thêm nhà cung cấp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
