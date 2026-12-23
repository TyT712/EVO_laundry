import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  FilePlus2,
  MinusCircle,
  Package,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function OwnerInventoryPage() {
  const [tab, setTab] = useState('materials');
  const [materials, setMaterials] = useState([]);
  const [imports, setImports] = useState([]);
  const [importCounts, setImportCounts] = useState({ all: 0, pending: 0, approved: 0, cancelled: 0 });
  const [importStatus, setImportStatus] = useState('ALL');
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [matOpen, setMatOpen] = useState(false);
  const [matForm, setMatForm] = useState({ tenVatTu: '', donViTinh: 'Can', mucTonToiThieu: '2' });

  const [useTarget, setUseTarget] = useState(null);
  const [useQty, setUseQty] = useState('1');

  const [supOpen, setSupOpen] = useState(false);
  const [supForm, setSupForm] = useState({ tenNhaCungCap: '', soDienThoai: '', diaChi: '', ghiChu: '' });

  const [impOpen, setImpOpen] = useState(false);
  const [impSupplier, setImpSupplier] = useState('');
  const [impItems, setImpItems] = useState([{ maVatTu: '', soLuongNhap: '5', donGiaNhap: '150000' }]);

  const loadStatic = useCallback(async () => {
    try {
      const [mRes, sRes] = await Promise.all([
        api.get('/inventory/materials', { forceRefresh: true }),
        api.get('/inventory/suppliers', { forceRefresh: true }),
      ]);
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
    if (!useTarget) return;
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post('/inventory/usage', {
        maVatTu: useTarget.MaVatTu,
        soLuongXuatDung: Number(useQty),
      });
      setUseTarget(null);
      setBanner({ type: 'success', message: `Đã xuất dùng ${useQty} ${useTarget.DonViTinh} ${useTarget.TenVatTu}.` });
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
      window.dispatchEvent(new Event('evo:owner-badges-updated'));
      setImpOpen(false);
      setTab('imports');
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
      window.dispatchEvent(new Event('evo:owner-badges-updated'));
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
          {tab === 'materials' && (
            <button type="button" onClick={() => setMatOpen(true)} className="evo-btn-primary px-3 py-2 text-xs">
              <Plus aria-hidden="true" className="h-4 w-4" />
              Thêm vật tư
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

      <div className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2">
        <button
          type="button"
          onClick={() => setTab('materials')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            tab === 'materials' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Package aria-hidden="true" className="h-4 w-4" />
          Tồn kho ({materials.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('imports')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            tab === 'imports' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <FilePlus2 aria-hidden="true" className="h-4 w-4" />
          Phiếu nhập ({importCounts.pending} chờ duyệt)
        </button>
        <button
          type="button"
          onClick={() => setTab('suppliers')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            tab === 'suppliers' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Building2 aria-hidden="true" className="h-4 w-4" />
          Nhà cung cấp ({suppliers.length})
        </button>
      </div>

      {tab === 'materials' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã</th>
                <th className="px-3 py-2.5">Tên vật tư</th>
                <th className="px-3 py-2.5">ĐVT</th>
                <th className="px-3 py-2.5 text-right">Tồn kho</th>
                <th className="px-3 py-2.5 text-right">Tối thiểu</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {materials.map((m) => (
                <tr key={m.MaVatTu} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-600">{m.MaVatTu}</td>
                  <td className="px-3 py-2.5 font-semibold text-ink">{m.TenVatTu}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-600">{m.DonViTinh}</td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums">{m.SoLuongTon}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {m.MucTonToiThieu}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        m.TrangThaiTonKho === 'Đủ dùng'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                          : 'border-rose-300 bg-rose-50 text-danger-ink'
                      }`}
                    >
                      {m.TrangThaiTonKho}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setUseTarget(m);
                        setUseQty('1');
                      }}
                      className="evo-btn-secondary px-2.5 py-1 text-xs"
                    >
                      <MinusCircle aria-hidden="true" className="h-3.5 w-3.5" />
                      Xuất dùng
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
                      {pn.TrangThaiDuyet === 'Chờ duyệt' ? (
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
                <tr key={s.MaNhaCungCap}>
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

      <Modal open={Boolean(useTarget)} onClose={() => !saving && setUseTarget(null)} title={useTarget ? `Xuất dùng — ${useTarget.TenVatTu}` : ''} maxWidth="max-w-sm">
        <form onSubmit={handleUsage} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Số lượng ({useTarget?.DonViTinh}) *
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
