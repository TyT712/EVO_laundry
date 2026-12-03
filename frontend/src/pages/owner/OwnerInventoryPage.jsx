import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client';
import ConfirmDialog from '../../components/ConfirmDialog';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import { formatCurrency, formatDateTime } from '../../utils/format';

const IMPORT_PAGE_LIMIT = 10;
const IMPORT_STATUS_TABS = [
  { key: 'ALL', label: 'Tất cả', countKey: 'all' },
  { key: 'Chờ duyệt', label: 'Chờ duyệt', countKey: 'pending' },
  { key: 'Đã duyệt', label: 'Đã duyệt', countKey: 'approved' },
  { key: 'Đã hủy', label: 'Đã hủy', countKey: 'cancelled' },
];

export default function OwnerInventoryPage() {
  const [activeTab, setActiveTab] = useState('imports');
  const [imports, setImports] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [importPage, setImportPage] = useState(1);
  const [totalImports, setTotalImports] = useState(0);
  const [hasMoreImports, setHasMoreImports] = useState(false);
  const [loadingMoreImports, setLoadingMoreImports] = useState(false);
  const [importCounts, setImportCounts] = useState({
    all: 0,
    pending: 0,
    approved: 0,
    cancelled: 0,
  });
  const [expandedImports, setExpandedImports] = useState(() => new Set());
  const [materials, setMaterials] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [processingId, setProcessingId] = useState('');
  const [confirmImportAction, setConfirmImportAction] = useState(null);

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

  const loadCatalogs = useCallback(async () => {
    const [mats, supps] = await Promise.all([
      api.get('/api/inventory/materials'),
      api.get('/api/inventory/suppliers'),
    ]);
    const matList = Array.isArray(mats) ? mats : [];
    const suppList = Array.isArray(supps) ? supps : [];

    setMaterials(matList);
    setSuppliers(suppList);

    if (suppList.length > 0) {
      setMaNhaCungCap((prev) => prev || suppList[0].MaNhaCungCap);
    }
    if (matList.length > 0) {
      setImportItems((prev) =>
        prev.map((row) =>
          row.maVatTu ? row : { ...row, maVatTu: matList[0].MaVatTu }
        )
      );
    }
  }, []);

  const loadImports = useCallback(
    async ({ targetPage = 1, append = false, status = statusFilter } = {}) => {
      const apiStatus = !status || status === 'Tất cả' ? 'ALL' : status;
      const url = `/api/inventory/imports?paged=1&page=${targetPage}&limit=${IMPORT_PAGE_LIMIT}&status=${encodeURIComponent(
        apiStatus
      )}`;
      const res = await api.get(url);
      const isPaged = res && !Array.isArray(res) && Array.isArray(res.items);
      const items = isPaged ? res.items : Array.isArray(res) ? res : [];

      setImports((prev) => (append ? [...prev, ...items] : items));
      setImportPage(isPaged ? Number(res.page ?? targetPage) : 1);
      setTotalImports(isPaged ? Number(res.total ?? items.length) : items.length);
      setHasMoreImports(isPaged ? Boolean(res.hasMore) : false);

      if (isPaged && res.counts) {
        setImportCounts({
          all: Number(res.counts.all ?? 0),
          pending: Number(res.counts.pending ?? 0),
          approved: Number(res.counts.approved ?? 0),
          cancelled: Number(res.counts.cancelled ?? 0),
        });
      } else if (!isPaged) {
        setImportCounts({
          all: items.length,
          pending: items.filter((i) => i.TrangThaiDuyet === 'Chờ duyệt').length,
          approved: items.filter((i) => i.TrangThaiDuyet === 'Đã duyệt').length,
          cancelled: items.filter((i) => i.TrangThaiDuyet === 'Đã hủy').length,
        });
      }
    },
    [statusFilter]
  );

  const loadData = useCallback(
    async ({ targetPage = 1, append = false, status = statusFilter } = {}) => {
      if (append) {
        setLoadingMoreImports(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        await Promise.all([
          loadImports({ targetPage, append, status }),
          append ? Promise.resolve() : loadCatalogs(),
        ]);
      } catch (err) {
        setError(err.message || 'Không thể tải dữ liệu kho vật tư & NCC.');
      } finally {
        setLoading(false);
        setLoadingMoreImports(false);
      }
    },
    [loadCatalogs, loadImports, statusFilter]
  );

  useEffect(() => {
    loadData({ targetPage: 1, append: false, status: statusFilter });
  }, [loadData, statusFilter]);

  const toggleImportExpanded = (maPhieuNhap) => {
    setExpandedImports((prev) => {
      const next = new Set(prev);
      if (next.has(maPhieuNhap)) {
        next.delete(maPhieuNhap);
      } else {
        next.add(maPhieuNhap);
      }
      return next;
    });
  };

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
      setConfirmImportAction(null);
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
      setConfirmImportAction(null);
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

  const pendingImportsCount = importCounts.pending;
  const totalImportsCount = importCounts.all || totalImports;
  const lowMaterialsCount = materials.filter(
    (m) => Number(m.SoLuongTon) <= Number(m.MucTonToiThieu)
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Duyệt Phiếu nhập Kho, Vật tư & Nhà cung cấp
          </h1>
          <p className="text-sm text-slate-600">
            Phê duyệt phiếu nhập để kích hoạt Trigger cộng tồn kho tự động, theo dõi vật tư chạm ngưỡng tối thiểu và quản lý NCC.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadData({ targetPage: 1, append: false, status: statusFilter })}
          className="evo-btn-secondary px-3.5 py-2 text-sm"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Làm mới
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-danger-ink"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-ink flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {success}
        </div>
      )}

      {/* 3 Tab rõ ràng */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={activeTab === 'imports'}
            onClick={() => setActiveTab('imports')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              activeTab === 'imports'
                ? 'bg-primary text-white shadow-xs'
                : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
            }`}
          >
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            Phiếu nhập vật tư ({totalImportsCount})
            {pendingImportsCount > 0 && (
              <span className="rounded-full bg-amber-300 px-2 py-0.5 text-xs font-extrabold text-slate-900 tabular-nums">
                {pendingImportsCount} chờ
              </span>
            )}
          </button>

          <button
            type="button"
            aria-pressed={activeTab === 'materials'}
            onClick={() => setActiveTab('materials')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              activeTab === 'materials'
                ? 'bg-primary text-white shadow-xs'
                : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
            }`}
          >
            <Boxes className="h-4 w-4" aria-hidden="true" />
            Vật tư & Cảnh báo tồn ({materials.length})
            {lowMaterialsCount > 0 && (
              <span className="rounded-full bg-danger-ink px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                {lowMaterialsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            aria-pressed={activeTab === 'suppliers'}
            onClick={() => setActiveTab('suppliers')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              activeTab === 'suppliers'
                ? 'bg-primary text-white shadow-xs'
                : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
            }`}
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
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
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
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
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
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
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Thêm nhà cung cấp
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: PHÊ DUYỆT PHIẾU NHẬP */}
      {activeTab === 'imports' && (
        <div className="space-y-4">
          {/* Bộ lọc trạng thái phiếu nhập */}
          <div className="flex flex-wrap items-center gap-2">
            {IMPORT_STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              const count = importCounts[tab.countKey] ?? 0;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(tab.key)}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? 'bg-primary text-white shadow-xs'
                      : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-surface-subtle text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {imports.length === 0 ? (
            <div className="evo-card p-10 text-center text-sm text-slate-600">
              {loading ? 'Đang tải phiếu nhập kho…' : 'Không có phiếu nhập vật tư nào.'}
            </div>
          ) : (
            <>
              {imports.map((imp) => {
                const isPending = imp.TrangThaiDuyet === 'Chờ duyệt';
                const items = Array.isArray(imp.items) ? imp.items : [];
                const isExpanded = isPending || expandedImports.has(imp.MaPhieuNhap);

                const statusBadgeClass =
                  imp.TrangThaiDuyet === 'Đã duyệt'
                    ? 'bg-emerald-50 text-emerald-ink border-emerald-200'
                    : imp.TrangThaiDuyet === 'Đã hủy'
                    ? 'bg-rose-50 text-danger-ink border-rose-200'
                    : 'bg-amber-50 text-amber-ink border-amber-200';

                return (
                  <div
                    key={imp.MaPhieuNhap}
                    className={`rounded-2xl border bg-white shadow-xs overflow-hidden ${
                      isPending ? 'border-amber-300' : 'border-border-subtle'
                    }`}
                  >
                    {isPending ? (
                      <div className="p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-soft pb-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-mono text-base font-extrabold text-primary">
                                {imp.MaPhieuNhap}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusBadgeClass}`}
                              >
                                {imp.TrangThaiDuyet}
                              </span>
                            </div>
                            <p className="mt-1 text-sm text-slate-600">
                              Nhà cung cấp:{' '}
                              <strong className="text-slate-900">
                                {imp.TenNhaCungCap || imp.MaNhaCungCap}
                              </strong>{' '}
                              • Thời điểm lập: {formatDateTime(imp.ThoiDiemNhap)} •{' '}
                              <span className="font-semibold text-slate-700 tabular-nums">
                                {items.length} mặt hàng
                              </span>
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="text-xs text-slate-600">Tổng giá trị phiếu nhập</p>
                            <p className="text-lg font-extrabold text-ink tabular-nums">
                              {formatCurrency(imp.TongTienPhieuNhap ?? 0)}
                            </p>
                          </div>
                        </div>

                        {/* Chi tiết mặt hàng nhập */}
                        <div
                          tabIndex={0}
                          role="region"
                          aria-label={`Chi tiết mặt hàng phiếu ${imp.MaPhieuNhap}`}
                          className="overflow-x-auto rounded-xl border border-border-subtle"
                        >
                          <table className="w-full min-w-[600px] text-left text-sm">
                            <thead className="bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
                              <tr>
                                <th scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">Mã VT</th>
                                <th scope="col" className="px-3 py-2 font-semibold">Tên vật tư</th>
                                <th scope="col" className="px-3 py-2 font-semibold text-right whitespace-nowrap">SL nhập</th>
                                <th scope="col" className="px-3 py-2 font-semibold text-right whitespace-nowrap">Đơn giá nhập</th>
                                <th scope="col" className="px-3 py-2 font-semibold text-right whitespace-nowrap">Thành tiền</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border-soft">
                              {items.map((it) => (
                                <tr key={`${imp.MaPhieuNhap}-${it.MaVatTu}`}>
                                  <td className="px-3 py-2 font-mono text-xs text-slate-600">
                                    {it.MaVatTu}
                                  </td>
                                  <td className="px-3 py-2 font-semibold text-slate-800">
                                    {it.TenVatTu}
                                  </td>
                                  <td className="px-3 py-2 text-right font-semibold tabular-nums">
                                    {it.SoLuongNhap} {it.DonViTinh}
                                  </td>
                                  <td className="px-3 py-2 text-right text-slate-600 tabular-nums">
                                    {formatCurrency(it.DonGiaNhap)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-bold text-ink tabular-nums">
                                    {formatCurrency(it.ThanhTien)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                          <button
                            type="button"
                            disabled={processingId === imp.MaPhieuNhap}
                            onClick={() =>
                              setConfirmImportAction({ imp, type: 'cancel' })
                            }
                            className="evo-btn-danger px-3.5 py-2 text-sm"
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            Hủy phiếu
                          </button>
                          <button
                            type="button"
                            disabled={processingId === imp.MaPhieuNhap}
                            onClick={() =>
                              setConfirmImportAction({ imp, type: 'approve' })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-ink px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-ink"
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            {processingId === imp.MaPhieuNhap
                              ? 'Đang xử lý…'
                              : 'Duyệt nhập kho (Cộng tồn tự động)'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleImportExpanded(imp.MaPhieuNhap)}
                          className="w-full min-h-[56px] p-5 text-left flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-mono text-base font-extrabold text-primary">
                                {imp.MaPhieuNhap}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusBadgeClass}`}
                              >
                                {imp.TrangThaiDuyet}
                              </span>
                              <span className="rounded-lg bg-surface-subtle border border-border-subtle px-2 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                                {items.length} mặt hàng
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

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <p className="text-xs text-slate-600">Tổng giá trị</p>
                              <p className="text-base sm:text-lg font-extrabold text-ink tabular-nums">
                                {formatCurrency(imp.TongTienPhieuNhap ?? 0)}
                              </p>
                            </div>
                            <ChevronDown
                              aria-hidden="true"
                              className={`h-5 w-5 text-slate-500 transition-transform ${
                                isExpanded ? 'rotate-180 text-primary' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="border-t border-border-soft px-5 pb-5 pt-4">
                            <div
                              tabIndex={0}
                              role="region"
                              aria-label={`Chi tiết mặt hàng phiếu ${imp.MaPhieuNhap}`}
                              className="overflow-x-auto rounded-xl border border-border-subtle"
                            >
                              <table className="w-full min-w-[600px] text-left text-sm">
                                <thead className="bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
                                  <tr>
                                    <th scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">Mã VT</th>
                                    <th scope="col" className="px-3 py-2 font-semibold">Tên vật tư</th>
                                    <th scope="col" className="px-3 py-2 font-semibold text-right whitespace-nowrap">SL nhập</th>
                                    <th scope="col" className="px-3 py-2 font-semibold text-right whitespace-nowrap">Đơn giá nhập</th>
                                    <th scope="col" className="px-3 py-2 font-semibold text-right whitespace-nowrap">Thành tiền</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border-soft">
                                  {items.map((it) => (
                                    <tr key={`${imp.MaPhieuNhap}-${it.MaVatTu}`}>
                                      <td className="px-3 py-2 font-mono text-xs text-slate-600">
                                        {it.MaVatTu}
                                      </td>
                                      <td className="px-3 py-2 font-semibold text-slate-800">
                                        {it.TenVatTu}
                                      </td>
                                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                                        {it.SoLuongNhap} {it.DonViTinh}
                                      </td>
                                      <td className="px-3 py-2 text-right text-slate-600 tabular-nums">
                                        {formatCurrency(it.DonGiaNhap)}
                                      </td>
                                      <td className="px-3 py-2 text-right font-bold text-ink tabular-nums">
                                        {formatCurrency(it.ThanhTien)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {hasMoreImports && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={loadingMoreImports}
                    onClick={() =>
                      loadData({
                        targetPage: importPage + 1,
                        append: true,
                        status: statusFilter,
                      })
                    }
                    className="evo-btn-secondary min-h-[38px] px-5 py-2 text-sm"
                  >
                    {loadingMoreImports
                      ? 'Đang tải thêm…'
                      : `Xem thêm phiếu nhập (${imports.length} / ${totalImports})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: DANH MỤC VẬT TƯ & CẢNH BÁO TỒN */}
      {activeTab === 'materials' && (
        <div className="space-y-4">
          {lowMaterialsCount > 0 && (
            <div
              role="status"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-danger-ink flex items-center gap-2"
            >
              <AlertTriangle className="h-5 w-5 text-danger-ink shrink-0" aria-hidden="true" />
              Có {lowMaterialsCount} vật tư đang hết hàng hoặc chạm mức tồn tối thiểu.
            </div>
          )}
          <div className="evo-card overflow-hidden">
            <div
              tabIndex={0}
              role="region"
              aria-label="Bảng danh mục vật tư và cảnh báo tồn kho"
              className="overflow-x-auto"
            >
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mã vật tư</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Tên vật tư</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">ĐVT</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Số lượng tồn</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Mức tồn tối thiểu</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Lượng dư an toàn</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái cảnh báo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {materials.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-600">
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
                          className={isLow ? 'bg-rose-50/50' : 'hover:bg-surface-subtle'}
                        >
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                            {m.MaVatTu}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {m.TenVatTu}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{m.DonViTinh}</td>
                          <td
                            className={`px-4 py-3 text-right text-base font-extrabold tabular-nums ${
                              isLow ? 'text-danger-ink' : 'text-primary'
                            }`}
                          >
                            {m.SoLuongTon}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-slate-700 tabular-nums">
                            {m.MucTonToiThieu}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-semibold tabular-nums ${
                              Number(m.LuongDuAnToan) <= 0
                                ? 'text-danger-ink'
                                : 'text-emerald-ink'
                            }`}
                          >
                            {m.LuongDuAnToan}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                                isOut
                                  ? 'bg-rose-50 text-danger-ink border-rose-200'
                                  : isLow
                                  ? 'bg-amber-50 text-amber-ink border-amber-200'
                                  : 'bg-emerald-50 text-emerald-ink border-emerald-200'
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
        <div className="evo-card overflow-hidden">
          <div
            tabIndex={0}
            role="region"
            aria-label="Bảng danh sách nhà cung cấp"
            className="overflow-x-auto"
          >
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mã NCC</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Tên nhà cung cấp</th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Số điện thoại</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Địa chỉ</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-600">
                      Chưa có nhà cung cấp nào.
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s) => (
                    <tr key={s.MaNhaCungCap} className="hover:bg-surface-subtle">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                        {s.MaNhaCungCap}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {s.TenNhaCungCap}
                      </td>
                      <td className="px-4 py-3 font-semibold text-primary tabular-nums">
                        {s.SoDienThoai}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{s.DiaChi || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{s.GhiChu || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL TẠO PHIẾU NHẬP MỚI */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Tạo phiếu nhập vật tư mới"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateImport} className="p-5 space-y-4">
          <div>
            <label
              htmlFor="inv-import-supplier"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Nhà cung cấp
            </label>
            <select
              id="inv-import-supplier"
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
                className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg hover:bg-sky-50 text-xs font-semibold text-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Thêm dòng
              </button>
            </div>

            {importItems.map((row, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-border-subtle bg-surface-subtle p-3 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <label htmlFor={`imp-vt-${idx}`} className="sr-only">
                    Vật tư dòng {idx + 1}
                  </label>
                  <select
                    id={`imp-vt-${idx}`}
                    name={`imp-vt-${idx}`}
                    value={row.maVatTu}
                    onChange={(e) =>
                      setImportItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, maVatTu: e.target.value } : r
                        )
                      )
                    }
                    className="evo-input flex-1 py-1.5 text-sm font-semibold"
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
                      onClick={() =>
                        setImportItems((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="inline-flex items-center justify-center min-h-[32px] min-w-[32px] p-1.5 text-slate-500 hover:text-danger-ink hover:bg-rose-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor={`imp-qty-${idx}`}
                      className="block text-xs font-medium text-slate-600 mb-0.5"
                    >
                      Số lượng nhập
                    </label>
                    <input
                      id={`imp-qty-${idx}`}
                      name={`imp-qty-${idx}`}
                      type="number"
                      min="0.5"
                      step="0.5"
                      autoComplete="off"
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
                      className="evo-input py-1.5 text-sm font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`imp-price-${idx}`}
                      className="block text-xs font-medium text-slate-600 mb-0.5"
                    >
                      Đơn giá nhập (đ)
                    </label>
                    <MoneyInput
                      id={`imp-price-${idx}`}
                      name={`imp-price-${idx}`}
                      value={row.donGiaNhap}
                      onChange={(val) =>
                        setImportItems((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, donGiaNhap: val }
                              : r
                          )
                        )
                      }
                      className="evo-input py-1.5 text-base sm:text-sm font-bold font-data tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-soft">
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submittingImport}
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              {submittingImport ? 'Đang lưu…' : 'Lập phiếu nhập (Chờ duyệt)'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL THÊM VẬT TƯ MỚI */}
      <Modal
        open={materialModalOpen}
        onClose={() => setMaterialModalOpen(false)}
        title="Thêm vật tư mới"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateMaterial} className="p-5 space-y-3.5">
          <div>
            <label
              htmlFor="inv-mat-code"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Mã vật tư (tùy chọn)
            </label>
            <input
              id="inv-mat-code"
              name="maVatTu"
              type="text"
              autoComplete="off"
              value={materialForm.maVatTu}
              onChange={(e) =>
                setMaterialForm((p) => ({ ...p, maVatTu: e.target.value }))
              }
              placeholder="Để trống để tự sinh (VD: VT…)"
              className="evo-input"
            />
          </div>
          <div>
            <label
              htmlFor="inv-mat-name"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tên vật tư
            </label>
            <input
              id="inv-mat-name"
              name="tenVatTu"
              type="text"
              required
              autoComplete="off"
              value={materialForm.tenVatTu}
              onChange={(e) =>
                setMaterialForm((p) => ({ ...p, tenVatTu: e.target.value }))
              }
              placeholder="VD: Nước xả vải Comfort 3.8L"
              className="evo-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="inv-mat-unit"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Đơn vị tính
              </label>
              <input
                id="inv-mat-unit"
                name="donViTinh"
                type="text"
                required
                autoComplete="off"
                value={materialForm.donViTinh}
                onChange={(e) =>
                  setMaterialForm((p) => ({ ...p, donViTinh: e.target.value }))
                }
                placeholder="Can / Chai / Cuộn"
                className="evo-input"
              />
            </div>
            <div>
              <label
                htmlFor="inv-mat-min"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mức tồn tối thiểu
              </label>
              <input
                id="inv-mat-min"
                name="mucTonToiThieu"
                type="number"
                min="0"
                step="0.5"
                required
                autoComplete="off"
                value={materialForm.mucTonToiThieu}
                onChange={(e) =>
                  setMaterialForm((p) => ({
                    ...p,
                    mucTonToiThieu: e.target.value,
                  }))
                }
                className="evo-input font-bold tabular-nums"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-soft">
            <button
              type="button"
              onClick={() => setMaterialModalOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submittingMaterial}
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              {submittingMaterial ? 'Đang lưu…' : 'Thêm vật tư'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL THÊM NHÀ CUNG CẤP */}
      <Modal
        open={supplierModalOpen}
        onClose={() => setSupplierModalOpen(false)}
        title="Thêm nhà cung cấp mới"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateSupplier} className="p-5 space-y-3.5">
          <div>
            <label
              htmlFor="inv-sup-code"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Mã nhà cung cấp (tùy chọn)
            </label>
            <input
              id="inv-sup-code"
              name="maNhaCungCap"
              type="text"
              autoComplete="off"
              value={supplierForm.maNhaCungCap}
              onChange={(e) =>
                setSupplierForm((p) => ({ ...p, maNhaCungCap: e.target.value }))
              }
              placeholder="Để trống để tự sinh (VD: NCC…)"
              className="evo-input"
            />
          </div>
          <div>
            <label
              htmlFor="inv-sup-name"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tên nhà cung cấp
            </label>
            <input
              id="inv-sup-name"
              name="tenNhaCungCap"
              type="text"
              required
              autoComplete="off"
              value={supplierForm.tenNhaCungCap}
              onChange={(e) =>
                setSupplierForm((p) => ({
                  ...p,
                  tenNhaCungCap: e.target.value,
                }))
              }
              placeholder="VD: Đại lý Hóa phẩm Sạch TP. Huế"
              className="evo-input"
            />
          </div>
          <div>
            <label
              htmlFor="inv-sup-phone"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Số điện thoại
            </label>
            <input
              id="inv-sup-phone"
              name="soDienThoai"
              type="tel"
              required
              autoComplete="off"
              value={supplierForm.soDienThoai}
              onChange={(e) =>
                setSupplierForm((p) => ({ ...p, soDienThoai: e.target.value }))
              }
              placeholder="0901234567"
              className="evo-input"
            />
          </div>
          <div>
            <label
              htmlFor="inv-sup-address"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Địa chỉ
            </label>
            <input
              id="inv-sup-address"
              name="diaChi"
              type="text"
              autoComplete="off"
              value={supplierForm.diaChi}
              onChange={(e) =>
                setSupplierForm((p) => ({ ...p, diaChi: e.target.value }))
              }
              placeholder="VD: 112 Hùng Vương, TP. Huế…"
              className="evo-input"
            />
          </div>
          <div>
            <label
              htmlFor="inv-sup-note"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Ghi chú
            </label>
            <input
              id="inv-sup-note"
              name="ghiChu"
              type="text"
              autoComplete="off"
              value={supplierForm.ghiChu}
              onChange={(e) =>
                setSupplierForm((p) => ({ ...p, ghiChu: e.target.value }))
              }
              placeholder="Mặt hàng cung cấp chính, điều khoản…"
              className="evo-input"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-soft">
            <button
              type="button"
              onClick={() => setSupplierModalOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submittingSupplier}
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              {submittingSupplier ? 'Đang lưu…' : 'Thêm nhà cung cấp'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmImportAction)}
        onClose={() => setConfirmImportAction(null)}
        onConfirm={() => {
          if (!confirmImportAction) return;
          if (confirmImportAction.type === 'approve') {
            handleApproveImport(confirmImportAction.imp.MaPhieuNhap);
          } else {
            handleCancelImport(confirmImportAction.imp.MaPhieuNhap);
          }
        }}
        title={
          confirmImportAction?.type === 'approve'
            ? 'Xác nhận Duyệt phiếu nhập kho'
            : 'Xác nhận Hủy phiếu nhập kho'
        }
        description={
          confirmImportAction?.type === 'approve'
            ? 'Trigger CSDL sẽ tự động cộng số lượng nhập vào tồn kho hiện tại và ghi nhận chi phí nhập hàng.'
            : 'Phiếu nhập sẽ chuyển sang trạng thái Đã hủy và không cộng vào tồn kho.'
        }
        variant={confirmImportAction?.type === 'approve' ? 'primary' : 'danger'}
        confirmLabel={
          confirmImportAction?.type === 'approve'
            ? 'Xác nhận duyệt kho'
            : 'Xác nhận hủy phiếu'
        }
        loading={Boolean(
          confirmImportAction &&
            processingId === confirmImportAction.imp.MaPhieuNhap
        )}
        details={
          confirmImportAction
            ? [
                {
                  label: 'Mã phiếu nhập',
                  value: confirmImportAction.imp.MaPhieuNhap,
                },
                {
                  label: 'Nhà cung cấp',
                  value:
                    confirmImportAction.imp.TenNhaCungCap ||
                    confirmImportAction.imp.MaNhaCungCap,
                },
                {
                  label: 'Tổng giá trị phiếu',
                  value: formatCurrency(
                    confirmImportAction.imp.TongTienPhieuNhap ?? 0
                  ),
                  tone:
                    confirmImportAction.type === 'approve'
                      ? 'emerald'
                      : 'danger',
                },
              ]
            : []
        }
      />
    </div>
  );
}
