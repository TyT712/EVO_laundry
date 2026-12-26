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
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime } from '../../utils/format';

const USAGE_PAGE_SIZE = 12;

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

  const [usage, setUsage] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [imports, setImports] = useState([]);
  const [importCounts, setImportCounts] = useState({ all: 0, pending: 0, approved: 0, cancelled: 0 });
  const [importStatus, setImportStatus] = useState('ALL');
  const pendingOnly = params.get('status') === 'pending';
  useEffect(() => setImportStatus(pendingOnly ? 'Chờ duyệt' : 'ALL'), [pendingOnly]);

  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: '', message: '' });

  // Filters for Tab 1 (Tồn kho vật tư)
  const [matFilter, setMatFilter] = useState('ALL');
  const [matSearch, setMatSearch] = useState('');

  // Filters & pagination for Tab 2 (Lịch sử xuất dùng)
  const [usageMatFilter, setUsageMatFilter] = useState('ALL');
  const [usageSearch, setUsageSearch] = useState('');
  const [usagePage, setUsagePage] = useState(1);

  const [matOpen, setMatOpen] = useState(false);
  const [matForm, setMatForm] = useState({ tenVatTu: '', donViTinh: 'Can', mucTonToiThieu: '2' });

  const [useTarget, setUseTarget] = useState(null);
  const [useMatId, setUseMatId] = useState('');
  const [useQty, setUseQty] = useState('1');

  const [supOpen, setSupOpen] = useState(false);
  const [supForm, setSupForm] = useState({ tenNhaCungCap: '', soDienThoai: '', diaChi: '', ghiChu: '' });

  const [impOpen, setImpOpen] = useState(false);
  const [impSupplier, setImpSupplier] = useState('');
  const [impItems, setImpItems] = useState([{ maVatTu: '', soLuongNhap: '5', donGiaNhap: '150000' }]);

  const loadStatic = useCallback(async () => {
    try {
      const [mRes, sRes, usageRes] = await Promise.all([
        api.get('/inventory/materials', { forceRefresh: true }),
        api.get('/inventory/suppliers', { forceRefresh: true }),
        api.get('/inventory/usage', { forceRefresh: true }),
      ]);
      setUsage(usageRes || []);
      setMaterials(mRes || []);
      setSuppliers(sRes || []);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  }, []);

  const reqSeqRef = useRef(0);

  const loadImports = useCallback(
    async (signal) => {
      const seq = ++reqSeqRef.current;
      setLoading(true);
      try {
        const iRes = await api.get('/inventory/imports', {
          params: { paged: 1, status: importStatus, limit: 30 },
          forceRefresh: true,
          signal,
        });
        if (seq !== reqSeqRef.current) return;
        setImports(iRes?.items || []);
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

  const loadData = useCallback(async () => {
    await Promise.all([loadStatic(), loadImports()]);
  }, [loadStatic, loadImports]);

  useEffect(() => {
    loadStatic();
  }, [loadStatic]);

  useEffect(() => {
    const controller = new AbortController();
    loadImports(controller.signal);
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
    setBanner({ type: '', message: '' });
    try {
      await api.post('/inventory/materials', {
        tenVatTu: matForm.tenVatTu.trim(),
        donViTinh: matForm.donViTinh.trim(),
        mucTonToiThieu: Number(matForm.mucTonToiThieu),
      });
      setMatOpen(false);
      setMatForm({ tenVatTu: '', donViTinh: 'Can', mucTonToiThieu: '2' });
      setBanner({ type: 'success', message: 'Đã thêm vật tư mới.' });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleUsage = async (e) => {
    e.preventDefault();
    if (!selectedUsageMaterial) return;
    setSaving(true);
    setBanner({ type: '', message: '' });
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
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: '', message: '' });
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
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const openCreateImport = () => {
    setImpSupplier(suppliers[0]?.MaNhaCungCap || '');
    setImpItems([{ maVatTu: materials[0]?.MaVatTu || '', soLuongNhap: '5', donGiaNhap: '150000' }]);
    setImpOpen(true);
  };

  const handleCreateImport = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: '', message: '' });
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
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleImportAction = async (maPhieuNhap, action) => {
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/inventory/imports/${maPhieuNhap}/${action}`);
      setBanner({
        type: 'success',
        message: `${action === 'approve' ? 'Đã duyệt' : 'Đã hủy'} phiếu ${maPhieuNhap}.`,
      });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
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
            <button type="button" onClick={() => setMatOpen(true)} className="evo-btn-primary px-3 py-2 text-xs">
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
            <button type="button" onClick={() => setSupOpen(true)} className="evo-btn-primary px-3 py-2 text-xs">
              <Plus aria-hidden="true" className="h-4 w-4" />
              Thêm NCC
            </button>
          )}
          <button type="button" onClick={loadData} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <WorkspaceTabs {...{ tabs, tab, select }} />

      {tab === 'materials' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setMatFilter('ALL')}
              className={`evo-card flex items-center justify-between p-4 text-left transition ${
                matFilter === 'ALL' ? 'ring-2 ring-primary/40 border-primary/40' : 'hover:border-sky-300'
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-slate-500">Tổng danh mục vật tư</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink">{materialStats.total}</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-50 text-primary">
                <Package aria-hidden="true" className="h-5 w-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMatFilter('OK')}
              className={`evo-card flex items-center justify-between p-4 text-left transition ${
                matFilter === 'OK' ? 'ring-2 ring-emerald-400/50 border-emerald-400/60' : 'hover:border-emerald-300'
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-slate-500">Đủ dùng</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-ink">{materialStats.ok}</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-ink">
                <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMatFilter('LOW')}
              className={`evo-card flex items-center justify-between p-4 text-left transition ${
                matFilter === 'LOW' ? 'ring-2 ring-rose-400/50 border-rose-400/60' : 'hover:border-rose-300'
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-slate-500">Sắp hết · Cần nhập</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-danger-ink">{materialStats.low}</p>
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
                  className="evo-input py-1.5 pl-9 text-xs"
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
                  {filteredMaterials.length === 0 && (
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
                  className="evo-input py-1.5 pl-9 text-xs"
                />
              </div>

              <select
                value={usageMatFilter}
                onChange={(e) => setUsageMatFilter(e.target.value)}
                aria-label="Lọc theo vật tư"
                className="evo-input w-auto min-w-44 py-1.5 text-xs"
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
                {pagedUsage.length === 0 && (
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
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL', label: `Tất cả (${importCounts.all})` },
              { id: 'Chờ duyệt', label: `Chờ duyệt (${importCounts.pending})` },
              { id: 'Đã duyệt', label: `Đã duyệt (${importCounts.approved})` },
              { id: 'Đã hủy', label: `Đã hủy (${importCounts.cancelled})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setImportStatus(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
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
                {imports.map((pn) => (
                  <tr key={pn.MaPhieuNhap} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5 font-mono text-xs font-bold text-primary">
                      {pn.MaPhieuNhap}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-ink">{pn.TenNhaCungCap}</td>
                    <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">
                      {formatDateTime(pn.ThoiDiemNhap)}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {(pn.items || [])
                        .map((it) => `${it.TenVatTu} × ${it.SoLuongNhap}`)
                        .join(', ')}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                      {formatCurrency(pn.TongTienPhieuNhap)}
                    </td>
                    <td className="px-3 py-2.5">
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
                    <td className="px-3 py-2.5 text-right">
                      {owner && pn.TrangThaiDuyet === 'Chờ duyệt' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleImportAction(pn.MaPhieuNhap, 'approve')}
                            className="evo-btn-primary px-2.5 py-1 text-xs"
                          >
                            <Check aria-hidden="true" className="h-3.5 w-3.5" />
                            Duyệt
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleImportAction(pn.MaPhieuNhap, 'cancel')}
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
              {suppliers.map((s) => (
                <tr key={s.MaNhaCungCap} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-600">{s.MaNhaCungCap}</td>
                  <td className="px-3 py-2.5 font-semibold text-ink">{s.TenNhaCungCap}</td>
                  <td className="px-3 py-2.5 tabular-nums">{s.SoDienThoai}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-600">{s.DiaChi || '—'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{s.GhiChu || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={matOpen} onClose={() => !saving && setMatOpen(false)} title="Thêm vật tư" maxWidth="max-w-md">
        <form onSubmit={handleCreateMaterial} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Tên vật tư *</label>
            <input
              type="text"
              required
              value={matForm.tenVatTu}
              onChange={(e) => setMatForm({ ...matForm, tenVatTu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đơn vị tính *</label>
              <input
                type="text"
                required
                value={matForm.donViTinh}
                onChange={(e) => setMatForm({ ...matForm, donViTinh: e.target.value })}
                className="evo-input text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Mức tồn tối thiểu *</label>
              <input
                type="number"
                step="0.1"
                min="0"
                required
                value={matForm.mucTonToiThieu}
                onChange={(e) => setMatForm({ ...matForm, mucTonToiThieu: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMatOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Lưu
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(useTarget)}
        onClose={() => !saving && setUseTarget(null)}
        title={selectedUsageMaterial ? `Xuất dùng — ${selectedUsageMaterial.TenVatTu}` : 'Ghi nhận xuất dùng'}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleUsage} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Vật tư *</label>
            <select
              value={useMatId}
              onChange={(e) => setUseMatId(e.target.value)}
              className="evo-input text-sm"
            >
              {materials.map((m) => (
                <option key={m.MaVatTu} value={m.MaVatTu}>
                  {m.TenVatTu} (Tồn: {formatQty(m.SoLuongTon)} {m.DonViTinh})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Số lượng ({selectedUsageMaterial?.DonViTinh}) *
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              required
              value={useQty}
              onChange={(e) => setUseQty(e.target.value)}
              className="evo-input text-sm tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUseTarget(null)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Xác nhận
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={supOpen} onClose={() => !saving && setSupOpen(false)} title="Thêm nhà cung cấp" maxWidth="max-w-md">
        <form onSubmit={handleCreateSupplier} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Tên nhà cung cấp *</label>
            <input
              type="text"
              required
              value={supForm.tenNhaCungCap}
              onChange={(e) => setSupForm({ ...supForm, tenNhaCungCap: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Số điện thoại *</label>
            <input
              type="tel"
              required
              value={supForm.soDienThoai}
              onChange={(e) => setSupForm({ ...supForm, soDienThoai: e.target.value })}
              className="evo-input text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Địa chỉ</label>
            <input
              type="text"
              value={supForm.diaChi}
              onChange={(e) => setSupForm({ ...supForm, diaChi: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSupOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Lưu
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={impOpen} onClose={() => !saving && setImpOpen(false)} title="Lập phiếu nhập vật tư" maxWidth="max-w-xl">
        <form onSubmit={handleCreateImport} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Nhà cung cấp *</label>
            <select
              required
              value={impSupplier}
              onChange={(e) => setImpSupplier(e.target.value)}
              className="evo-input text-sm"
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
              <label className="text-xs font-bold text-slate-700">Danh sách vật tư</label>
              <button
                type="button"
                onClick={() =>
                  setImpItems((prev) => [
                    ...prev,
                    { maVatTu: materials[0]?.MaVatTu || '', soLuongNhap: '5', donGiaNhap: '150000' },
                  ])
                }
                className="text-xs font-bold text-primary hover:underline"
              >
                + Thêm dòng
              </button>
            </div>
            {impItems.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 items-center gap-2">
                <select
                  value={row.maVatTu}
                  onChange={(e) =>
                    setImpItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, maVatTu: e.target.value } : x))
                    )
                  }
                  className="evo-input col-span-6 text-sm"
                >
                  {materials.map((m) => (
                    <option key={m.MaVatTu} value={m.MaVatTu}>
                      {m.TenVatTu} ({m.DonViTinh})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={row.soLuongNhap}
                  onChange={(e) =>
                    setImpItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, soLuongNhap: e.target.value } : x))
                    )
                  }
                  placeholder="SL"
                  className="evo-input col-span-2 text-sm tabular-nums"
                />
                <input
                  type="number"
                  min="0"
                  value={row.donGiaNhap}
                  onChange={(e) =>
                    setImpItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, donGiaNhap: e.target.value } : x))
                    )
                  }
                  placeholder="Đơn giá"
                  className="evo-input col-span-3 text-sm tabular-nums"
                />
                <div className="col-span-1 text-right">
                  {impItems.length > 1 && (
                    <button
                      type="button"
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
            <button type="button" onClick={() => setImpOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Tạo phiếu nhập
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
