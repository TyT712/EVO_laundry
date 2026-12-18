import { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, RefreshCw, Tag } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDate } from '../../utils/format';

export default function OwnerServicesPage() {
  const [services, setServices] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    nhomDichVu: 'Áo quần',
    tenDichVu: '',
    donGiaNiemYet: '',
    mucGiaToiThieu: '0',
  });

  const [priceTarget, setPriceTarget] = useState(null);
  const [priceForm, setPriceForm] = useState({ donGiaMoi: '', mucGiaToiThieuMoi: '0' });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, gRes] = await Promise.all([
        api.get('/services', { params: { all: 1 }, forceRefresh: true }),
        api.get('/services/groups', { forceRefresh: true }),
      ]);
      setServices(sRes || []);
      setGroups(gRes || []);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post('/services', {
        nhomDichVu: createForm.nhomDichVu,
        tenDichVu: createForm.tenDichVu.trim(),
        donGiaNiemYet: Number(createForm.donGiaNiemYet),
        mucGiaToiThieu: Number(createForm.mucGiaToiThieu || 0),
      });
      setCreateOpen(false);
      setCreateForm({ nhomDichVu: groups[0]?.NhomDichVu || 'Áo quần', tenDichVu: '', donGiaNiemYet: '', mucGiaToiThieu: '0' });
      setBanner({ type: 'success', message: 'Đã thêm dịch vụ mới.' });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePrice = async (e) => {
    e.preventDefault();
    if (!priceTarget) return;
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      await api.put(`/services/${priceTarget.MaDichVu}/price`, {
        donGiaMoi: Number(priceForm.donGiaMoi),
        mucGiaToiThieuMoi: Number(priceForm.mucGiaToiThieuMoi || 0),
      });
      setPriceTarget(null);
      setBanner({ type: 'success', message: `Đã cập nhật giá ${priceTarget.TenDichVu}.` });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (svc) => {
    const nextStatus = svc.TrangThaiApDung === 'Đang áp dụng' ? 'Ngừng áp dụng' : 'Đang áp dụng';
    try {
      await api.patch(`/services/${svc.MaDichVu}/status`, { trangThaiApDung: nextStatus });
      setBanner({ type: 'success', message: `Đã chuyển ${svc.TenDichVu} sang ${nextStatus}.` });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  };

  const selectedCreateGroup = groups.find((g) => g.NhomDichVu === createForm.nhomDichVu);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Tag aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Bảng giá dịch vụ</h1>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={loadData} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="evo-btn-primary px-3.5 py-2 text-xs"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Thêm dịch vụ
          </button>
        </div>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="evo-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Mã</th>
              <th className="px-3 py-2.5">Nhóm</th>
              <th className="px-3 py-2.5">Tên dịch vụ</th>
              <th className="px-3 py-2.5">ĐVT</th>
              <th className="px-3 py-2.5 text-right">Đơn giá</th>
              <th className="px-3 py-2.5 text-right">Giá sàn tối thiểu</th>
              <th className="px-3 py-2.5">Hiệu lực</th>
              <th className="px-3 py-2.5">Trạng thái</th>
              <th className="px-3 py-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {services.map((s) => (
              <tr key={s.MaDichVu} className="hover:bg-surface-subtle/60">
                <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-600">
                  {s.MaDichVu}
                </td>
                <td className="px-3 py-2.5 text-xs font-semibold text-slate-700">{s.NhomDichVu}</td>
                <td className="px-3 py-2.5 font-semibold text-ink">{s.TenDichVu}</td>
                <td className="px-3 py-2.5 text-xs text-slate-600">{s.DonViTinh}</td>
                <td className="px-3 py-2.5 text-right font-bold text-primary tabular-nums">
                  {formatCurrency(s.DonGiaNiemYet)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                  {Number(s.MucGiaToiThieu) > 0 ? formatCurrency(s.MucGiaToiThieu) : '—'}
                </td>
                <td className="px-3 py-2.5 text-xs tabular-nums text-slate-500">
                  {formatDate(s.NgayHieuLuc)}
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                      s.TrangThaiApDung === 'Đang áp dụng'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                        : 'border-slate-300 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {s.TrangThaiApDung}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPriceTarget(s);
                        setPriceForm({
                          donGiaMoi: String(s.DonGiaNiemYet),
                          mucGiaToiThieuMoi: String(s.MucGiaToiThieu || 0),
                        });
                      }}
                      className="evo-btn-secondary px-2.5 py-1 text-xs"
                    >
                      <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
                      Sửa giá
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(s)}
                      className="evo-btn-secondary px-2.5 py-1 text-xs"
                    >
                      {s.TrangThaiApDung === 'Đang áp dụng' ? 'Ngừng' : 'Mở lại'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && services.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-sm text-slate-500">
                  Chưa có dịch vụ.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        title="Thêm dịch vụ"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Nhóm dịch vụ *</label>
            <select
              value={createForm.nhomDichVu}
              onChange={(e) => setCreateForm({ ...createForm, nhomDichVu: e.target.value })}
              className="evo-input text-sm"
            >
              {(groups.length ? groups : [{ NhomDichVu: 'Áo quần', DonViTinh: 'Kg' }]).map((g) => (
                <option key={g.NhomDichVu} value={g.NhomDichVu}>
                  {g.NhomDichVu} ({g.DonViTinh})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Tên dịch vụ *</label>
            <input
              type="text"
              required
              value={createForm.tenDichVu}
              onChange={(e) => setCreateForm({ ...createForm, tenDichVu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Đơn giá ({selectedCreateGroup?.DonViTinh || 'đ'}) *
              </label>
              <input
                type="number"
                min="1000"
                required
                value={createForm.donGiaNiemYet}
                onChange={(e) => setCreateForm({ ...createForm, donGiaNiemYet: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giá sàn tối thiểu</label>
              <input
                type="number"
                min="0"
                disabled={selectedCreateGroup?.DonViTinh === 'Chiếc'}
                value={selectedCreateGroup?.DonViTinh === 'Chiếc' ? '0' : createForm.mucGiaToiThieu}
                onChange={(e) => setCreateForm({ ...createForm, mucGiaToiThieu: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setCreateOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu...' : 'Thêm'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(priceTarget)}
        onClose={() => !saving && setPriceTarget(null)}
        title={priceTarget ? `Cập nhật giá — ${priceTarget.TenDichVu}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdatePrice} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đơn giá mới *</label>
              <input
                type="number"
                min="1000"
                required
                value={priceForm.donGiaMoi}
                onChange={(e) => setPriceForm({ ...priceForm, donGiaMoi: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Giá sàn mới</label>
              <input
                type="number"
                min="0"
                disabled={priceTarget?.DonViTinh === 'Chiếc'}
                value={priceTarget?.DonViTinh === 'Chiếc' ? '0' : priceForm.mucGiaToiThieuMoi}
                onChange={(e) => setPriceForm({ ...priceForm, mucGiaToiThieuMoi: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setPriceTarget(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu...' : 'Cập nhật'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
