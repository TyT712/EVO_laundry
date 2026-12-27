import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { WorkspaceTabs, useWorkspaceTab } from '../../components/WorkspaceNav';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FilePlus2,
  History,
  MinusCircle,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../../api/client';
import ConfirmModal from '../../components/ConfirmModal';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime } from '../../utils/format';

const USAGE_PAGE_SIZE = 12;
const IMPORTS_PAGE_SIZE = 30;

function formatQty(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
}

export default function InventoryPage() {
  const { user } = useAuth();
  const owner = user.VaiTro === 'Chủ tiệm';
  const [params] = useSearchParams();
  const tabs = [
    ['materials', 'Tồn kho vật tư'],
    ['usage', 'Lịch sử xuất dùng'],
    ['imports', 'Phiếu nhập kho'],
  ];
  if (owner) tabs.push(['suppliers', 'Nhà cung cấp']);
  const [tab, select] = useWorkspaceTab(tabs);

  const pendingOnly = params.get('status') === 'pending';
  const initialImportStatus = pendingOnly ? 'Chờ duyệt' : 'ALL';

  const cachedMaterials = peekGetCacheData('/inventory/materials');
  const cachedSuppliers = peekGetCacheData('/inventory/suppliers');
  const cachedUsage = peekGetCacheData('/inventory/usage');
  const cachedImports = peekGetCacheData('/inventory/imports', {
    params: { paged: 1, page: 1, status: initialImportStatus, limit: IMPORTS_PAGE_SIZE },
  });

  const [usage, setUsage] = useState(() => (Array.isArray(cachedUsage) ? cachedUsage : []));
  const [materials, setMaterials] = useState(() => (Array.isArray(cachedMaterials) ? cachedMaterials : []));
  const [materialsLoaded, setMaterialsLoaded] = useState(() => Array.isArray(cachedMaterials));
  const [imports, setImports] = useState(() => (Array.isArray(cachedImports?.items) ? cachedImports.items : []));
  const [importCounts, setImportCounts] = useState(() =>
    cachedImports?.counts && typeof cachedImports.counts === 'object'
      ? cachedImports.counts
      : { all: 0, pending: 0, approved: 0, cancelled: 0 }
  );
  const [importPage, setImportPage] = useState(1);
  const [importTotal, setImportTotal] = useState(() => Number(cachedImports?.total || 0));
  const [importHasMore, setImportHasMore] = useState(() => Boolean(cachedImports?.hasMore));
  const [importStatus, setImportStatus] = useState(initialImportStatus);
  useEffect(() => setImportStatus(pendingOnly ? 'Chờ duyệt' : 'ALL'), [pendingOnly]);

  const [suppliers, setSuppliers] = useState(() => (Array.isArray(cachedSuppliers) ? cachedSuppliers : []));
  const [loading, setLoading] = useState(() => !Array.isArray(cachedImports?.items));
  const [saving, setSaving] = useState(false);
  const [busyImportId, setBusyImportId] = useState('');
  const [banner, setBanner] = useState({ type: '', message: '' });

  // Filters for Tab 1 (Tồn kho vật tư)
  const [matFilter, setMatFilter] = useState('ALL');
  const [matSearch, setMatSearch] = useState('');

  // Filters & pagination for Tab 2 (Lịch sử xuất dùng)
  const [usageMatFilter, setUsageMatFilter] = useState('ALL');
  const [usageSearch, setUsageSearch] = useState('');
  const [usagePage, setUsagePage] = useState(1);

  const [matOpen, setMatOpen] = useState(false);
  const [matError, setMatError] = useState('');
  const [matForm, setMatForm] = useState({ tenVatTu: '', donViTinh: 'Can', mucTonToiThieu: '2' });

  const [useTarget, setUseTarget] = useState(null);
  const [useError, setUseError] = useState('');
  const [useMatId, setUseMatId] = useState('');
  const [useQty, setUseQty] = useState('1');

  const [supOpen, setSupOpen] = useState(false);
  const [supError, setSupError] = useState('');
  const [supForm, setSupForm] = useState({ tenNhaCungCap: '', soDienThoai: '', diaChi: '', ghiChu: '' });

  const [impOpen, setImpOpen] = useState(false);
  const [impError, setImpError] = useState('');
  const [impSupplier, setImpSupplier] = useState('');
  const [impItems, setImpItems] = useState([{ maVatTu: '', soLuongNhap: '5', donGiaNhap: '150000' }]);

  const [confirmImport, setConfirmImport] = useState(null); // { pn, action: 'approve' | 'cancel' }
  const [confirmImportError, setConfirmImportError] = useState('');

  const loadStatic = useCallback(async (force = false) => {
    try {
      const [mRes, sRes, usageRes] = await Promise.all([
        api.get('/inventory/materials', { forceRefresh: force }),
        api.get('/inventory/suppliers', { forceRefresh: force }),
        api.get('/inventory/usage', { forceRefresh: force }),
      ]);
      setUsage(Array.isArray(usageRes) ? usageRes : []);
      setMaterials(Array.isArray(mRes) ? mRes : []);
      setMaterialsLoaded(true);
      setSuppliers(Array.isArray(sRes) ? sRes : []);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  }, []);

  const reqSeqRef = useRef(0);

  const loadImports = useCallback(
    async (targetPage = 1, append = false, force = false, signal = undefined) => {
      const seq = ++reqSeqRef.current;
      const reqParams = { paged: 1, page: targetPage, status: importStatus, limit: IMPORTS_PAGE_SIZE };
      const cached = !append && !force ? peekGetCacheData('/inventory/imports', { params: reqParams }) : undefined;
      if (cached && Array.isArray(cached.items)) {
        setImports(cached.items);
        setImportPage(Number(cached.page || targetPage));
        setImportTotal(Number(cached.total || cached.items.length));
        setImportHasMore(Boolean(cached.hasMore));
        if (cached.counts) setImportCounts(cached.counts);
        setLoading(false);
      } else {
        setLoading(true);
      }
      try {
        const iRes = await api.get('/inventory/imports', {
          params: reqParams,
          forceRefresh: force,
          signal,
        });
        if (seq !== reqSeqRef.current) return;
        const nextItems = Array.isArray(iRes?.items) ? iRes.items : [];
        setImports((prev) => (append ? [...prev, ...nextItems] : nextItems));
        setImportPage(Number(iRes?.page || targetPage));
        setImportTotal(Number(iRes?.total || nextItems.length));
        setImportHasMore(Boolean(iRes?.hasMore));
        if (iRes?.counts) setImportCounts(iRes.counts);
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== reqSeqRef.current) return;
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [importStatus]
  );

  const loadData = useCallback(
    async (force = false) => {
      await Promise.all([loadStatic(force), loadImports(1, false, force)]);
    },
    [loadStatic, loadImports]
  );

  useEffect(() => {
    loadStatic(false);
  }, [loadStatic]);

  useEffect(() => {
    const controller = new AbortController();
    loadImports(1, false, false, controller.signal);
    return () => controller.abort();
  }, [loadImports]);

  // Derived stats & filters for Materials tab
  const materialStats = useMemo(() => {
    const total = materials.length;
    const low = materials.filter((m) => m.TrangThaiTonKho !== 'Đủ dùng').length;
    return { total, low, ok: total - low };
  }, [materials]);

  const filteredMaterials = useMemo(() => {
    const q = matSearch.trim().toLowerCase();
    return materials.filter((m) => {
      if (matFilter === 'OK' && m.TrangThaiTonKho !== 'Đủ dùng') return false;
      if (matFilter === 'LOW' && m.TrangThaiTonKho === 'Đủ dùng') return false;
      if (!q) return true;
      return (
        String(m.TenVatTu || '').toLowerCase().includes(q) ||
        String(m.MaVatTu || '').toLowerCase().includes(q)
      );
    });
  }, [materials, matFilter, matSearch]);

  // Derived filters & pagination for Usage tab
  const filteredUsage = useMemo(() => {
    const q = usageSearch.trim().toLowerCase();
    return usage.filter((item) => {
      if (usageMatFilter !== 'ALL' && item.MaVatTu !== usageMatFilter) return false;
      if (!q) return true;
      return (
        String(item.MaLanSuDung || '').toLowerCase().includes(q) ||
        String(item.TenVatTu || '').toLowerCase().includes(q) ||
        String(item.MaVatTu || '').toLowerCase().includes(q) ||
        String(item.TenNhanVien || '').toLowerCase().includes(q) ||
        String(item.MaNhanVien || '').toLowerCase().includes(q)
      );
    });
  }, [usage, usageMatFilter, usageSearch]);

  const usageTotalPages = Math.max(1, Math.ceil(filteredUsage.length / USAGE_PAGE_SIZE));
  const safeUsagePage = Math.min(usagePage, usageTotalPages);
  const pagedUsage = useMemo(() => {
    const start = (safeUsagePage - 1) * USAGE_PAGE_SIZE;
    return filteredUsage.slice(start, start + USAGE_PAGE_SIZE);
  }, [filteredUsage, safeUsagePage]);

  useEffect(() => {
    setUsagePage(1);
  }, [usageMatFilter, usageSearch]);

  const openUsageModal = (material = null) => {
    const picked = material || materials[0] || null;
    if (!picked) {
      setBanner({ type: 'error', message: 'Chưa có vật tư nào trong kho để xuất dùng.' });
      return;
    }
    setUseError('');
    setUseTarget(picked);
    setUseMatId(picked.MaVatTu);
    setUseQty('1');
  };

  const selectedUsageMaterial = useMemo(
    () => materials.find((m) => m.MaVatTu === useMatId) || useTarget,
    [materials, useMatId, useTarget]
  );

  const handleCreateMaterial = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMatError('');
    try {
      await api.post('/inventory/materials', {
        tenVatTu: matForm.tenVatTu.trim(),
        donViTinh: matForm.donViTinh.trim(),
        mucTonToiThieu: Number(matForm.mucTonToiThieu),
      });
      setMatOpen(false);
      setMatForm({ tenVatTu: '', donViTinh: 'Can', mucTonToiThieu: '2' });
      setBanner({ type: 'success', message: 'Đã thêm vật tư mới.' });
      await loadData(true);
    } catch (err) {
      setMatError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUsage = async (e) => {
    e.preventDefault();
    if (!selectedUsageMaterial) return;
    setSaving(true);
    setUseError('');
    try {
      await api.post('/inventory/usage', {
        maVatTu: selectedUsageMaterial.MaVatTu,
        soLuongXuatDung: Number(useQty),
      });
      setUseTarget(null);
      setBanner({
        type: 'success',
        message: `Đã xuất dùng ${useQty} ${selectedUsageMaterial.DonViTinh} ${selectedUsageMaterial.TenVatTu}.`,
      });
      await loadData(true);
    } catch (err) {
      setUseError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSupError('');
    try {
      await api.post('/inventory/suppliers', {
        tenNhaCungCap: supForm.tenNhaCungCap.trim(),
        soDienThoai: supForm.soDienThoai.trim(),
        diaChi: supForm.diaChi.trim() || null,
        ghiChu: supForm.ghiChu.trim() || null,
      });
      setSupOpen(false);
      setSupForm({ tenNhaCungCap: '', soDienThoai: '', diaChi: '', ghiChu: '' });
      setBanner({ type: 'success', message: 'Đã thêm nhà cung cấp.' });
      await loadData(true);
    } catch (err) {
      setSupError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openCreateImport = () => {
    setImpError('');
    setImpSupplier(suppliers[0]?.MaNhaCungCap || '');
    setImpItems([{ maVatTu: materials[0]?.MaVatTu || '', soLuongNhap: '5', donGiaNhap: '150000' }]);
    setImpOpen(true);
  };

  const handleCreateImport = async (e) => {
    e.preventDefault();
    setSaving(true);
    setImpError('');
    try {
      await api.post('/inventory/imports', {
        maNhaCungCap: impSupplier,
        items: impItems.map((it) => ({
          MaVatTu: it.maVatTu,
          SoLuongNhap: Number(it.soLuongNhap),
          DonGiaNhap: Number(it.donGiaNhap),
        })),
      });
      setImpOpen(false);
      select('imports');
      setBanner({ type: 'success', message: 'Đã lập phiếu nhập vật tư (Chờ duyệt).' });
      await loadData(true);
    } catch (err) {
      setImpError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmImportAction = async () => {
    if (!confirmImport) return;
    const { pn, action } = confirmImport;
    setBusyImportId(pn.MaPhieuNhap);
    setConfirmImportError('');
    try {
      await api.post(`/inventory/imports/${pn.MaPhieuNhap}/${action}`);
      setConfirmImport(null);
      setBanner({
        type: 'success',
        message: `${action === 'approve' ? 'Đã duyệt' : 'Đã hủy'} phiếu ${pn.MaPhieuNhap}.`,
      });
      await loadData(true);
      window.dispatchEvent(new Event('evo:owner-badges-updated'));
    } catch (err) {
      setConfirmImportError(getErrorMessage(err));
    } finally {
      setBusyImportId('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Package aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Kho vật tư</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {owner && tab === 'materials' && (
            <button
              type="button"
              onClick={() => {
                setMatError('');
                setMatOpen(true);
              }}
              className="evo-btn-primary px-3 py-2 text-xs"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Thêm vật tư
            </button>
          )}
          {tab === 'usage' && (
            <button type="button" onClick={() => openUsageModal()} className="evo-btn-primary px-3 py-2 text-xs">
              <MinusCircle aria-hidden="true" className="h-4 w-4" />
              Ghi nhận xuất dùng
            </button>
          )}
          {tab === 'imports' && (
            <button type="button" onClick={openCreateImport} className="evo-btn-primary px-3 py-2 text-xs">
              <FilePlus2 aria-hidden="true" className="h-4 w-4" />
              Lập phiếu nhập
            </button>
          )}
          {tab === 'suppliers' && (
            <button
              type="button"
              onClick={() => {
                setSupError('');
                setSupOpen(true);
              }}
              className="evo-btn-primary px-3 py-2 text-xs"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Thêm NCC
            </button>
          )}
          <button type="button" disabled={loading} onClick={() => loadData(true)} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: '', message: '' })}
      />

      <WorkspaceTabs {...{ tabs, tab, select }} />

      {tab === 'materials' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              aria-pressed={matFilter === 'ALL'}
              onClick={() => setMatFilter('ALL')}
              className={`evo-card flex items-center justify-between p-4 text-left transition cursor-pointer ${
                matFilter === 'ALL' ? 'ring-2 ring-primary/40 border-primary/40' : 'hover:border-sky-300'
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-slate-500">Tổng danh mục vật tư</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink">
                  {materialsLoaded ? materialStats.total : '—'}
                </p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-50 text-primary">
                <Package aria-hidden="true" className="h-5 w-5" />
              </span>
            </button>

            <button
              type="button"
              aria-pressed={matFilter === 'OK'}
              onClick={() => setMatFilter('OK')}
              className={`evo-card flex items-center justify-between p-4 text-left transition cursor-pointer ${
                matFilter === 'OK' ? 'ring-2 ring-emerald-400/50 border-emerald-400/60' : 'hover:border-emerald-300'
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-slate-500">Đủ dùng</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-ink">
                  {materialsLoaded ? materialStats.ok : '—'}
                </p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-ink">
                <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
              </span>
            </button>

            <button
              type="button"
              aria-pressed={matFilter === 'LOW'}
              onClick={() => setMatFilter('LOW')}
              className={`evo-card flex items-center justify-between p-4 text-left transition cursor-pointer ${
                matFilter === 'LOW' ? 'ring-2 ring-rose-400/50 border-rose-400/60' : 'hover:border-rose-300'
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-slate-500">Sắp hết · Cần nhập</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-danger-ink">
                  {materialsLoaded ? materialStats.low : '—'}
                </p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-rose-50 text-danger-ink">
                <AlertTriangle aria-hidden="true" className="h-5 w-5" />
              </span>
            </button>
          </div>

          <div className="evo-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
              <div className="relative w-full max-w-xs">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={matSearch}
                  onChange={(e) => setMatSearch(e.target.value)}
                  placeholder="Tìm mã hoặc tên vật tư..."
                  aria-label="Tìm vật tư"
                  className="evo-input py-1.5 pl-9 text-base sm:text-xs"
                />
              </div>
              <p className="text-xs font-medium text-slate-500">
                Hiển thị <span className="font-bold text-ink">{filteredMaterials.length}</span> / {materials.length} vật tư
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Mã</th>
                    <th className="px-4 py-2.5">Tên vật tư</th>
                    <th className="px-4 py-2.5">ĐVT</th>
                    <th className="px-4 py-2.5 text-right">Tồn kho</th>
                    <th className="px-4 py-2.5 text-right">Tối thiểu</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-4 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {!materialsLoaded && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                        Đang tải danh mục vật tư…
                      </td>
                    </tr>
                  )}
                  {filteredMaterials.map((m) => {
                    const isOk = m.TrangThaiTonKho === 'Đủ dùng';
                    const stock = Number(m.SoLuongTon || 0);
                    const min = Math.max(Number(m.MucTonToiThieu || 0), 0.01);
                    const pct = Math.min(100, Math.max(6, Math.round((stock / (min * 2)) * 100)));
                    return (
                      <tr key={m.MaVatTu} className="hover:bg-surface-subtle/60">
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">{m.MaVatTu}</td>
                        <td className="px-4 py-3 font-semibold text-ink">{m.TenVatTu}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{m.DonViTinh}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex flex-col items-end gap-1">
                            <span className="font-bold tabular-nums text-ink">{formatQty(stock)}</span>
                            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                              <span
                                className={`block h-full rounded-full ${isOk ? 'bg-emerald-500' : 'bg-rose-500'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-600 whitespace-nowrap">
                          {formatQty(m.MucTonToiThieu)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              isOk
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                                : 'border-rose-300 bg-rose-50 text-danger-ink'
                            }`}
                          >
                            {m.TrangThaiTonKho}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openUsageModal(m)}
                            className="evo-btn-secondary px-2.5 py-1 text-xs"
                          >
                            <MinusCircle aria-hidden="true" className="h-3.5 w-3.5" />
                            Xuất dùng
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {materialsLoaded && filteredMaterials.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                        Không có vật tư phù hợp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'usage' && (
        <div className="evo-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={usageSearch}
                  onChange={(e) => setUsageSearch(e.target.value)}
                  placeholder="Tìm mã lượt, vật tư, nhân viên..."
                  aria-label="Tìm lịch sử xuất dùng"
                  className="evo-input py-1.5 pl-9 text-base sm:text-xs"
                />
              </div>

              <select
                value={usageMatFilter}
                onChange={(e) => setUsageMatFilter(e.target.value)}
                aria-label="Lọc theo vật tư"
                className="evo-input w-auto min-w-44 py-1.5 text-base sm:text-xs"
              >
                <option value="ALL">Tất cả vật tư ({usage.length})</option>
                {materials.map((m) => (
                  <option key={m.MaVatTu} value={m.MaVatTu}>
                    {m.TenVatTu}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <History aria-hidden="true" className="h-4 w-4 text-primary" />
              <span>
                <strong className="font-bold text-ink">{filteredUsage.length}</strong> lượt xuất dùng gần nhất
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Mã lượt</th>
                  <th className="px-4 py-2.5">Thời điểm</th>
                  <th className="px-4 py-2.5">Vật tư</th>
                  <th className="px-4 py-2.5 text-right">Số lượng xuất</th>
                  <th className="px-4 py-2.5">Nhân viên thực hiện</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {!materialsLoaded && pagedUsage.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                      Đang tải lịch sử xuất dùng…
                    </td>
                  </tr>
                )}
                {pagedUsage.map((item) => (
                  <tr key={item.MaLanSuDung} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
                      {item.MaLanSuDung}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
                        {formatDateTime(item.ThoiDiemCapNhat)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">{item.TenVatTu || item.MaVatTu}</div>
                      <div className="font-mono text-[11px] text-slate-500">{item.MaVatTu}</div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-amber-ink">
                        -{formatQty(item.SoLuongXuatDung)} {item.DonViTinh}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        <UserRound aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
                        <span>{item.TenNhanVien || item.MaNhanVien}</span>
                        {item.MaNhanVien && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                            {item.MaNhanVien}
                          </span>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
                {materialsLoaded && pagedUsage.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                      Chưa có lượt xuất dùng nào phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {filteredUsage.length > USAGE_PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface-subtle/50 px-4 py-2.5 text-xs text-slate-600">
              <span>
                Trang <strong className="text-ink">{safeUsagePage}</strong> / {usageTotalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeUsagePage <= 1}
                  onClick={() => setUsagePage((p) => Math.max(1, p - 1))}
                  className="evo-btn-secondary px-2.5 py-1 text-xs disabled:opacity-45"
                >
                  <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
                  Trước
                </button>
                <button
                  type="button"
                  disabled={safeUsagePage >= usageTotalPages}
                  onClick={() => setUsagePage((p) => Math.min(usageTotalPages, p + 1))}
                  className="evo-btn-secondary px-2.5 py-1 text-xs disabled:opacity-45"
                >
                  Sau
                  <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'imports' && (
        <div className="space-y-3">
          <div role="group" aria-label="Lọc trạng thái phiếu nhập" className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL', label: `Tất cả (${importCounts.all})` },
              { id: 'Chờ duyệt', label: `Chờ duyệt (${importCounts.pending})` },
              { id: 'Đã duyệt', label: `Đã duyệt (${importCounts.approved})` },
              { id: 'Đã hủy', label: `Đã hủy (${importCounts.cancelled})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={importStatus === f.id}
                onClick={() => setImportStatus(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  importStatus === f.id
                    ? 'bg-primary text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="evo-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Mã phiếu</th>
                  <th className="px-3 py-2.5">Nhà cung cấp</th>
                  <th className="px-3 py-2.5">Thời điểm</th>
                  <th className="px-3 py-2.5">Chi tiết</th>
                  <th className="px-3 py-2.5 text-right">Tổng tiền</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {loading && imports.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                      Đang tải danh sách phiếu nhập…
                    </td>
                  </tr>
                )}
                {imports.map((pn) => (
                  <tr key={pn.MaPhieuNhap} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5 font-mono text-xs font-bold text-primary whitespace-nowrap">
                      {pn.MaPhieuNhap}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-ink">{pn.TenNhaCungCap}</td>
                    <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateTime(pn.ThoiDiemNhap)}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {(pn.items || [])
                        .map((it) => `${it.TenVatTu} × ${it.SoLuongNhap}`)
                        .join(', ')}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                      {formatCurrency(pn.TongTienPhieuNhap)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                          pn.TrangThaiDuyet === 'Đã duyệt'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                            : pn.TrangThaiDuyet === 'Chờ duyệt'
                            ? 'border-amber-300 bg-amber-50 text-amber-ink'
                            : 'border-rose-300 bg-rose-50 text-danger-ink'
                        }`}
                      >
                        {pn.TrangThaiDuyet}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {owner && pn.TrangThaiDuyet === 'Chờ duyệt' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyImportId === pn.MaPhieuNhap}
                            onClick={() => {
                              setConfirmImportError('');
                              setConfirmImport({ pn, action: 'approve' });
                            }}
                            className="evo-btn-primary px-2.5 py-1 text-xs"
                          >
                            <Check aria-hidden="true" className="h-3.5 w-3.5" />
                            Duyệt
                          </button>
                          <button
                            type="button"
                            disabled={busyImportId === pn.MaPhieuNhap}
                            aria-label={`Hủy phiếu nhập ${pn.MaPhieuNhap}`}
                            title="Hủy phiếu nhập"
                            onClick={() => {
                              setConfirmImportError('');
                              setConfirmImport({ pn, action: 'cancel' });
                            }}
                            className="evo-btn-secondary px-2 py-1 text-xs text-danger-ink"
                          >
                            <X aria-hidden="true" className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
                {!loading && imports.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                      Không có phiếu nhập.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="tabular-nums">
              Hiển thị {imports.length} / {importTotal} phiếu nhập
            </span>
            {importHasMore && (
              <button
                type="button"
                disabled={loading}
                onClick={() => loadImports(importPage + 1, true, false)}
                className="evo-btn-secondary px-3 py-1.5 text-xs"
              >
                Tải thêm
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã NCC</th>
                <th className="px-3 py-2.5">Tên nhà cung cấp</th>
                <th className="px-3 py-2.5">Số điện thoại</th>
                <th className="px-3 py-2.5">Địa chỉ</th>
                <th className="px-3 py-2.5">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {!materialsLoaded && suppliers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-500">
                    Đang tải nhà cung cấp…
                  </td>
                </tr>
              )}
              {suppliers.map((s) => (
                <tr key={s.MaNhaCungCap} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap">{s.MaNhaCungCap}</td>
                  <td className="px-3 py-2.5 font-semibold text-ink">{s.TenNhaCungCap}</td>
                  <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{s.SoDienThoai}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-600">{s.DiaChi || '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{s.GhiChu || '—'}</td>
                </tr>
              ))}
              {materialsLoaded && suppliers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có nhà cung cấp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmImport)}
        title={confirmImport?.action === 'approve' ? 'Xác nhận duyệt phiếu nhập' : 'Xác nhận hủy phiếu nhập'}
        message={
          confirmImport
            ? confirmImport.action === 'approve'
              ? `Duyệt phiếu nhập ${confirmImport.pn.MaPhieuNhap} (${confirmImport.pn.TenNhaCungCap}, ${formatCurrency(confirmImport.pn.TongTienPhieuNhap)}) và cộng tồn kho ngay?`
              : `Hủy phiếu nhập ${confirmImport.pn.MaPhieuNhap} (${confirmImport.pn.TenNhaCungCap})? Thao tác này không thể hoàn tác.`
            : ''
        }
        confirmLabel={confirmImport?.action === 'approve' ? 'Duyệt phiếu nhập' : 'Hủy phiếu nhập'}
        danger={confirmImport?.action === 'cancel'}
        busy={Boolean(busyImportId)}
        error={confirmImportError}
        onConfirm={handleConfirmImportAction}
        onClose={() => {
          setConfirmImportError('');
          setConfirmImport(null);
        }}
      />

      <Modal
        open={matOpen}
        onClose={() => !saving && setMatOpen(false)}
        closeDisabled={saving}
        title="Thêm vật tư"
        error={matError}
        onClearError={() => setMatError('')}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateMaterial} className="space-y-3.5">
          <div>
            <label htmlFor="inv-mat-name" className="mb-1 block text-xs font-bold text-slate-700">
              Tên vật tư *
            </label>
            <input
              id="inv-mat-name"
              type="text"
              required
              maxLength={100}
              value={matForm.tenVatTu}
              onChange={(e) => setMatForm({ ...matForm, tenVatTu: e.target.value })}
              className="evo-input text-base sm:text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="inv-mat-unit" className="mb-1 block text-xs font-bold text-slate-700">
                Đơn vị tính *
              </label>
              <input
                id="inv-mat-unit"
                type="text"
                required
                maxLength={30}
                value={matForm.donViTinh}
                onChange={(e) => setMatForm({ ...matForm, donViTinh: e.target.value })}
                className="evo-input text-base sm:text-sm"
              />
            </div>
            <div>
              <label htmlFor="inv-mat-min" className="mb-1 block text-xs font-bold text-slate-700">
                Mức tồn tối thiểu *
              </label>
              <input
                id="inv-mat-min"
                type="number"
                step="0.1"
                min="0"
                required
                value={matForm.mucTonToiThieu}
                onChange={(e) => setMatForm({ ...matForm, mucTonToiThieu: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={saving} onClick={() => setMatOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu…' : 'Lưu'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(useTarget)}
        onClose={() => !saving && setUseTarget(null)}
        closeDisabled={saving}
        title={selectedUsageMaterial ? `Xuất dùng — ${selectedUsageMaterial.TenVatTu}` : 'Ghi nhận xuất dùng'}
        error={useError}
        onClearError={() => setUseError('')}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleUsage} className="space-y-3.5">
          <div>
            <label htmlFor="inv-use-mat" className="mb-1 block text-xs font-bold text-slate-700">
              Vật tư *
            </label>
            <select
              id="inv-use-mat"
              value={useMatId}
              onChange={(e) => setUseMatId(e.target.value)}
              className="evo-input text-base sm:text-sm"
            >
              {materials.map((m) => (
                <option key={m.MaVatTu} value={m.MaVatTu}>
                  {m.TenVatTu} (Tồn: {formatQty(m.SoLuongTon)} {m.DonViTinh})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inv-use-qty" className="mb-1 block text-xs font-bold text-slate-700">
              Số lượng ({selectedUsageMaterial?.DonViTinh}) *
            </label>
            <input
              id="inv-use-qty"
              type="number"
              step="0.1"
              min="0.1"
              required
              value={useQty}
              onChange={(e) => setUseQty(e.target.value)}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={saving} onClick={() => setUseTarget(null)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu…' : 'Xác nhận'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={supOpen}
        onClose={() => !saving && setSupOpen(false)}
        closeDisabled={saving}
        title="Thêm nhà cung cấp"
        error={supError}
        onClearError={() => setSupError('')}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateSupplier} className="space-y-3.5">
          <div>
            <label htmlFor="inv-sup-name" className="mb-1 block text-xs font-bold text-slate-700">
              Tên nhà cung cấp *
            </label>
            <input
              id="inv-sup-name"
              type="text"
              required
              maxLength={120}
              value={supForm.tenNhaCungCap}
              onChange={(e) => setSupForm({ ...supForm, tenNhaCungCap: e.target.value })}
              className="evo-input text-base sm:text-sm"
            />
          </div>
          <div>
            <label htmlFor="inv-sup-phone" className="mb-1 block text-xs font-bold text-slate-700">
              Số điện thoại *
            </label>
            <input
              id="inv-sup-phone"
              type="tel"
              required
              maxLength={15}
              value={supForm.soDienThoai}
              onChange={(e) => setSupForm({ ...supForm, soDienThoai: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="inv-sup-addr" className="mb-1 block text-xs font-bold text-slate-700">
              Địa chỉ
            </label>
            <input
              id="inv-sup-addr"
              type="text"
              maxLength={255}
              value={supForm.diaChi}
              onChange={(e) => setSupForm({ ...supForm, diaChi: e.target.value })}
              className="evo-input text-base sm:text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={saving} onClick={() => setSupOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu…' : 'Lưu'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={impOpen}
        onClose={() => !saving && setImpOpen(false)}
        closeDisabled={saving}
        title="Lập phiếu nhập vật tư"
        error={impError}
        onClearError={() => setImpError('')}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateImport} className="space-y-3.5">
          <div>
            <label htmlFor="inv-imp-sup" className="mb-1 block text-xs font-bold text-slate-700">
              Nhà cung cấp *
            </label>
            <select
              id="inv-imp-sup"
              required
              value={impSupplier}
              onChange={(e) => setImpSupplier(e.target.value)}
              className="evo-input text-base sm:text-sm"
            >
              {suppliers.map((s) => (
                <option key={s.MaNhaCungCap} value={s.MaNhaCungCap}>
                  {s.TenNhaCungCap}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Danh sách vật tư</span>
              <button
                type="button"
                onClick={() =>
                  setImpItems((prev) => [
                    ...prev,
                    { maVatTu: materials[0]?.MaVatTu || '', soLuongNhap: '5', donGiaNhap: '150000' },
                  ])
                }
                className="text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                + Thêm dòng
              </button>
            </div>
            {impItems.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 rounded-xl border border-border-soft bg-surface-subtle/50 p-2.5 sm:border-0 sm:bg-transparent sm:p-0"
              >
                <select
                  aria-label={`Vật tư dòng ${idx + 1}`}
                  value={row.maVatTu}
                  onChange={(e) =>
                    setImpItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, maVatTu: e.target.value } : x))
                    )
                  }
                  className="evo-input sm:col-span-6 text-base sm:text-sm"
                >
                  {materials.map((m) => (
                    <option key={m.MaVatTu} value={m.MaVatTu}>
                      {m.TenVatTu} ({m.DonViTinh})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  aria-label={`Số lượng nhập dòng ${idx + 1}`}
                  step="0.1"
                  min="0.1"
                  required
                  value={row.soLuongNhap}
                  onChange={(e) =>
                    setImpItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, soLuongNhap: e.target.value } : x))
                    )
                  }
                  placeholder="SL"
                  className="evo-input sm:col-span-2 text-base sm:text-sm tabular-nums"
                />
                <div className="sm:col-span-3">
                  <MoneyInput
                    aria-label={`Đơn giá nhập dòng ${idx + 1}`}
                    value={row.donGiaNhap}
                    onChange={(val) =>
                      setImpItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, donGiaNhap: val } : x))
                      )
                    }
                    placeholder="Đơn giá"
                    className="evo-input text-base sm:text-sm tabular-nums font-semibold"
                    required
                  />
                </div>
                <div className="flex justify-end sm:col-span-1">
                  {impItems.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Xóa dòng vật tư ${idx + 1}`}
                      onClick={() => setImpItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="evo-icon-btn text-danger-ink"
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={saving} onClick={() => setImpOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang tạo…' : 'Tạo phiếu nhập'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
