import { useCallback, useEffect, useState } from 'react';
import { MinusCircle, PackagePlus, Plus } from 'lucide-react';
import { api } from '../../api/client';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import { PageLoader } from '../../components/PageState';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function PosInventoryPage() {
  const [tab, setTab] = useState('stock');
  const [materials, setMaterials] = useState([]);
  const [usage, setUsage] = useState([]);
  const [imports, setImports] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: 'info', message: '' });

  const [useTarget, setUseTarget] = useState(null);
  const [useQty, setUseQty] = useState('1');
  const [impOpen, setImpOpen] = useState(false);
  const [impSupplier, setImpSupplier] = useState('');
  const [impLines, setImpLines] = useState([{ maVatTu: '', soLuongNhap: '5', donGiaNhap: '' }]);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mats, usg, imps, sups] = await Promise.all([
        api.get('/inventory/materials', { forceRefresh: true }),
        api.get('/inventory/usage', { forceRefresh: true }),
        api.get('/inventory/imports?paged=1&limit=20', { forceRefresh: true }),
        api.get('/inventory/suppliers'),
      ]);
      setMaterials(mats || []);
      setUsage(usg || []);
      setImports(imps?.items || []);
      setSuppliers(sups || []);
      if (sups?.length) {
        setImpSupplier((prev) => prev || sups[0].MaNhaCungCap);
      }
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUsage = async (e) => {
    e.preventDefault();
    if (!useTarget) return;
    setBusy(true);
    try {
      await api.post('/api/inventory/usage', {
        maVatTu: useTarget.MaVatTu,
        soLuongXuatDung: Number(useQty),
      });
      setUseTarget(null);
      setUseQty('1');
      await loadData();
      setBanner({ type: 'success', message: 'Đã xuất dùng vật tư.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateImport = async (e) => {
    e.preventDefault();
    const validLines = impLines
      .filter((l) => l.maVatTu && Number(l.soLuongNhap) > 0)
      .map((l) => ({
        MaVatTu: l.maVatTu,
        SoLuongNhap: Number(l.soLuongNhap),
        DonGiaNhap: Number(l.donGiaNhap || 0),
      }));
    if (!impSupplier || validLines.length === 0) {
      setBanner({ type: 'error', message: 'Vui lòng chọn nhà cung cấp và ít nhất 1 vật tư.' });
      return;
    }
    setBusy(true);
    try {
      await api.post('/inventory/imports', {
        maNhaCungCap: impSupplier,
        items: validLines,
      });
      setImpOpen(false);
      setImpLines([{ maVatTu: '', soLuongNhap: '5', donGiaNhap: '' }]);
      await loadData();
      window.dispatchEvent(new Event('evo:owner-badges-updated'));
      setBanner({ type: 'success', message: 'Đã lập phiếu nhập chờ duyệt.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoader label="Đang tải kho vật tư…" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold tracking-tight text-ink">Vật tư</h1>
        <button type="button" onClick={() => setImpOpen(true)} className="evo-btn-primary">
          <PackagePlus className="h-4 w-4" />
          Lập phiếu nhập
        </button>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'info', message: '' })}
      />

      <div className="flex gap-1.5">
        {[
          { id: 'stock', label: 'Tồn kho' },
          { id: 'usage', label: 'Lịch sử xuất dùng' },
          { id: 'imports', label: 'Phiếu nhập' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === t.id
                ? 'border-primary bg-primary text-white'
                : 'border-border-subtle bg-white text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'stock' && (
        <div className="rounded-2xl border border-border-subtle bg-white overflow-x-auto">
          <table className="min-w-full divide-y divide-border-soft text-sm">
            <thead className="bg-surface-subtle text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 text-left">Mã</th>
                <th className="px-4 py-3 text-left">Vật tư</th>
                <th className="px-4 py-3 text-right">Tồn kho</th>
                <th className="px-4 py-3 text-right">Tối thiểu</th>
                <th className="px-4 py-3 text-left">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {materials.map((m) => (
                <tr key={m.MaVatTu} className="hover:bg-canvas/60">
                  <td className="px-4 py-3 font-mono text-xs font-bold">{m.MaVatTu}</td>
                  <td className="px-4 py-3 font-semibold text-ink">{m.TenVatTu}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">
                    {m.SoLuongTon} {m.DonViTinh}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-500 tabular-nums">
                    {m.MucTonToiThieu}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        Number(m.SoLuongTon) <= Number(m.MucTonToiThieu)
                          ? 'border-amber-300 bg-amber-50 text-amber-ink'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                      }`}
                    >
                      {m.TrangThaiTonKho}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setUseTarget(m);
                        setUseQty('1');
                      }}
                      className="evo-btn-secondary py-1.5 px-3 text-xs"
                    >
                      <MinusCircle className="h-3.5 w-3.5" />
                      Xuất dùng
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'usage' && (
        <div className="rounded-2xl border border-border-subtle bg-white overflow-x-auto">
          <table className="min-w-full divide-y divide-border-soft text-sm">
            <thead className="bg-surface-subtle text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 text-left">Thời điểm</th>
                <th className="px-4 py-3 text-left">Vật tư</th>
                <th className="px-4 py-3 text-right">Số lượng</th>
                <th className="px-4 py-3 text-left">Nhân viên</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {usage.map((u) => (
                <tr key={u.MaLanSuDung}>
                  <td className="px-4 py-3 text-xs tabular-nums">{formatDateTime(u.ThoiDiemCapNhat)}</td>
                  <td className="px-4 py-3 font-semibold">{u.TenVatTu}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {u.SoLuongXuatDung} {u.DonViTinh}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{u.TenNhanVien}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'imports' && (
        <div className="rounded-2xl border border-border-subtle bg-white overflow-x-auto">
          <table className="min-w-full divide-y divide-border-soft text-sm">
            <thead className="bg-surface-subtle text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 text-left">Mã phiếu</th>
                <th className="px-4 py-3 text-left">Nhà cung cấp</th>
                <th className="px-4 py-3 text-left">Thời điểm</th>
                <th className="px-4 py-3 text-right">Tổng tiền</th>
                <th className="px-4 py-3 text-left">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {imports.map((p) => (
                <tr key={p.MaPhieuNhap}>
                  <td className="px-4 py-3 font-mono text-xs font-bold">{p.MaPhieuNhap}</td>
                  <td className="px-4 py-3">{p.TenNhaCungCap}</td>
                  <td className="px-4 py-3 text-xs tabular-nums">{formatDateTime(p.ThoiDiemNhap)}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">
                    {formatCurrency(p.TongTienPhieuNhap)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-0.5 text-xs font-semibold">
                      {p.TrangThaiDuyet}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(useTarget)} onClose={() => setUseTarget(null)} title={`Xuất dùng: ${useTarget?.TenVatTu || ''}`} maxWidth="max-w-sm">
        <form onSubmit={handleUsage} className="space-y-4">
          <input
            type="number"
            step="0.5"
            min="0.1"
            required
            value={useQty}
            onChange={(e) => setUseQty(e.target.value)}
            className="evo-input tabular-nums"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUseTarget(null)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Xác nhận
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={impOpen} onClose={() => setImpOpen(false)} title="Lập phiếu nhập vật tư" maxWidth="max-w-lg">
        <form onSubmit={handleCreateImport} className="space-y-3">
          <select value={impSupplier} onChange={(e) => setImpSupplier(e.target.value)} className="evo-input" required>
            {suppliers.map((s) => (
              <option key={s.MaNhaCungCap} value={s.MaNhaCungCap}>
                {s.TenNhaCungCap}
              </option>
            ))}
          </select>

          {impLines.map((line, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <select
                value={line.maVatTu}
                onChange={(e) =>
                  setImpLines((prev) => prev.map((l, i) => (i === idx ? { ...l, maVatTu: e.target.value } : l)))
                }
                className="evo-input col-span-5"
                required
              >
                <option value="">Chọn vật tư</option>
                {materials.map((m) => (
                  <option key={m.MaVatTu} value={m.MaVatTu}>
                    {m.TenVatTu}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                step="0.5"
                value={line.soLuongNhap}
                onChange={(e) =>
                  setImpLines((prev) => prev.map((l, i) => (i === idx ? { ...l, soLuongNhap: e.target.value } : l)))
                }
                placeholder="SL"
                className="evo-input col-span-3 tabular-nums"
                required
              />
              <div className="col-span-4">
                <MoneyInput
                  value={line.donGiaNhap}
                  onChange={(v) =>
                    setImpLines((prev) => prev.map((l, i) => (i === idx ? { ...l, donGiaNhap: v } : l)))
                  }
                  placeholder="Đơn giá"
                />
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() => setImpLines((prev) => [...prev, { maVatTu: '', soLuongNhap: '5', donGiaNhap: '' }])}
            className="text-xs font-semibold text-primary hover:underline cursor-pointer inline-flex items-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm dòng
          </button>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setImpOpen(false)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Gửi duyệt
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
