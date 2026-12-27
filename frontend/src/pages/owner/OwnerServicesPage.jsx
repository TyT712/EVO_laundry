import { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, RefreshCw, Tag } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../../api/client';
import ConfirmModal from '../../components/ConfirmModal';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDate } from '../../utils/format';

export default function OwnerServicesPage() {
  const cachedServices = peekGetCacheData('/services', { params: { all: 1 } });
  const cachedGroups = peekGetCacheData('/services/groups');

  const [services, setServices] = useState(() => (Array.isArray(cachedServices) ? cachedServices : []));
  const [groups, setGroups] = useState(() => (Array.isArray(cachedGroups) ? cachedGroups : []));
  const [loading, setLoading] = useState(() => !Array.isArray(cachedServices));
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createForm, setCreateForm] = useState({
    nhomDichVu: 'Áo quần',
    tenDichVu: '',
    donGiaNiemYet: '',
    mucGiaToiThieu: '0',
  });

  const [priceTarget, setPriceTarget] = useState(null);
  const [priceError, setPriceError] = useState('');
  const [priceForm, setPriceForm] = useState({ donGiaMoi: '', mucGiaToiThieuMoi: '0' });
  const [saving, setSaving] = useState(false);

  const [toggleTarget, setToggleTarget] = useState(null);
  const [toggleError, setToggleError] = useState('');
  const [busyId, setBusyId] = useState('');

  const loadData = useCallback(async (force = false) => {
    const warm = !force ? peekGetCacheData('/services', { params: { all: 1 } }) : undefined;
    if (Array.isArray(warm)) {
      setServices(warm);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const [sRes, gRes] = await Promise.all([
        api.get('/services', { params: { all: 1 }, forceRefresh: force }),
        api.get('/services/groups', { forceRefresh: force }),
      ]);
      setServices(Array.isArray(sRes) ? sRes : []);
      setGroups(Array.isArray(gRes) ? gRes : []);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setCreateError('');
    try {
      await api.post('/services', {
        nhomDichVu: createForm.nhomDichVu,
        tenDichVu: createForm.tenDichVu.trim(),
        donGiaNiemYet: Number(createForm.donGiaNiemYet),
        mucGiaToiThieu: Number(createForm.mucGiaToiThieu || 0),
      });
      setCreateOpen(false);
      setCreateForm({
        nhomDichVu: groups[0]?.NhomDichVu || 'Áo quần',
        tenDichVu: '',
        donGiaNiemYet: '',
        mucGiaToiThieu: '0',
      });
      setBanner({ type: 'success', message: 'Đã thêm dịch vụ mới.' });
      await loadData(true);
    } catch (err) {
      setCreateError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePrice = async (e) => {
    e.preventDefault();
    if (!priceTarget) return;
    setSaving(true);
    setPriceError('');
    try {
      await api.put(`/services/${priceTarget.MaDichVu}/price`, {
        donGiaMoi: Number(priceForm.donGiaMoi),
        mucGiaToiThieuMoi: Number(priceForm.mucGiaToiThieuMoi || 0),
      });
      const updated = priceTarget;
      setPriceTarget(null);
      setBanner({ type: 'success', message: `Đã cập nhật giá ${updated.TenDichVu}.` });
      await loadData(true);
    } catch (err) {
      setPriceError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    const nextStatus = toggleTarget.TrangThaiApDung === 'Đang áp dụng' ? 'Ngừng áp dụng' : 'Đang áp dụng';
    setBusyId(toggleTarget.MaDichVu);
    setToggleError('');
    try {
      await api.patch(`/services/${toggleTarget.MaDichVu}/status`, { trangThaiApDung: nextStatus });
      const name = toggleTarget.TenDichVu;
      setToggleTarget(null);
      setBanner({ type: 'success', message: `Đã chuyển ${name} sang ${nextStatus}.` });
      await loadData(true);
    } catch (err) {
      setToggleError(getErrorMessage(err));
    } finally {
      setBusyId('');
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
          <button type="button" disabled={loading} onClick={() => loadData(true)} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateError('');
              setCreateOpen(true);
            }}
            className="evo-btn-primary px-3.5 py-2 text-xs"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Thêm dịch vụ
          </button>
        </div>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: '', message: '' })}
      />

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
            {loading && services.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-sm text-slate-500">
                  Đang tải bảng giá dịch vụ…
                </td>
              </tr>
            )}
            {services.map((s) => (
              <tr key={s.MaDichVu} className="hover:bg-surface-subtle/60">
                <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
                  {s.MaDichVu}
                </td>
                <td className="px-3 py-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap">{s.NhomDichVu}</td>
                <td className="px-3 py-2.5 font-semibold text-ink">{s.TenDichVu}</td>
                <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap">{s.DonViTinh}</td>
                <td className="px-3 py-2.5 text-right font-bold text-primary tabular-nums whitespace-nowrap">
                  {formatCurrency(s.DonGiaNiemYet)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">
                  {Number(s.MucGiaToiThieu) > 0 ? formatCurrency(s.MucGiaToiThieu) : '—'}
                </td>
                <td className="px-3 py-2.5 text-xs tabular-nums text-slate-500 whitespace-nowrap">
                  {formatDate(s.NgayHieuLuc)}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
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
                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === s.MaDichVu}
                      onClick={() => {
                        setPriceError('');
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
                      disabled={busyId === s.MaDichVu}
                      onClick={() => {
                        setToggleError('');
                        setToggleTarget(s);
                      }}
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

      <ConfirmModal
        open={Boolean(toggleTarget)}
        title={toggleTarget?.TrangThaiApDung === 'Đang áp dụng' ? 'Ngừng áp dụng dịch vụ' : 'Mở lại dịch vụ'}
        message={
          toggleTarget
            ? toggleTarget.TrangThaiApDung === 'Đang áp dụng'
              ? `Ngừng áp dụng dịch vụ "${toggleTarget.TenDichVu}"? Dịch vụ sẽ không còn hiển thị khi lập đơn mới nhưng đơn cũ vẫn giữ nguyên.`
              : `Mở lại dịch vụ "${toggleTarget.TenDichVu}" để áp dụng trên bảng giá hiện hành?`
            : ''
        }
        confirmLabel={toggleTarget?.TrangThaiApDung === 'Đang áp dụng' ? 'Ngừng áp dụng' : 'Mở lại'}
        danger={toggleTarget?.TrangThaiApDung === 'Đang áp dụng'}
        busy={Boolean(busyId)}
        error={toggleError}
        onConfirm={handleConfirmToggle}
        onClose={() => {
          setToggleError('');
          setToggleTarget(null);
        }}
      />

      <Modal
        open={createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        closeDisabled={saving}
        title="Thêm dịch vụ"
        error={createError}
        onClearError={() => setCreateError('')}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label htmlFor="svc-create-group" className="mb-1 block text-xs font-bold text-slate-700">
              Nhóm dịch vụ *
            </label>
            <select
              id="svc-create-group"
              value={createForm.nhomDichVu}
              onChange={(e) => setCreateForm({ ...createForm, nhomDichVu: e.target.value })}
              className="evo-input text-base sm:text-sm"
            >
              {(groups.length ? groups : [{ NhomDichVu: 'Áo quần', DonViTinh: 'Kg' }]).map((g) => (
                <option key={g.NhomDichVu} value={g.NhomDichVu}>
                  {g.NhomDichVu} ({g.DonViTinh})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="svc-create-name" className="mb-1 block text-xs font-bold text-slate-700">
              Tên dịch vụ *
            </label>
            <input
              id="svc-create-name"
              type="text"
              required
              maxLength={100}
              value={createForm.tenDichVu}
              onChange={(e) => setCreateForm({ ...createForm, tenDichVu: e.target.value })}
              className="evo-input text-base sm:text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="svc-create-price" className="mb-1 block text-xs font-bold text-slate-700">
                Đơn giá ({selectedCreateGroup?.DonViTinh || 'đ'}) *
              </label>
              <MoneyInput
                id="svc-create-price"
                required
                value={createForm.donGiaNiemYet}
                onChange={(val) => setCreateForm({ ...createForm, donGiaNiemYet: val })}
                className="evo-input text-base sm:text-sm tabular-nums font-semibold"
              />
            </div>
            <div>
              <label htmlFor="svc-create-min" className="mb-1 block text-xs font-bold text-slate-700">
                Giá sàn tối thiểu (VNĐ)
              </label>
              <MoneyInput
                id="svc-create-min"
                disabled={selectedCreateGroup?.DonViTinh === 'Chiếc'}
                aria-describedby={selectedCreateGroup?.DonViTinh === 'Chiếc' ? 'svc-create-min-hint' : undefined}
                value={selectedCreateGroup?.DonViTinh === 'Chiếc' ? '0' : createForm.mucGiaToiThieu}
                onChange={(val) => setCreateForm({ ...createForm, mucGiaToiThieu: val })}
                className="evo-input text-base sm:text-sm tabular-nums font-semibold"
              />
              {selectedCreateGroup?.DonViTinh === 'Chiếc' && (
                <p id="svc-create-min-hint" className="mt-1 text-[11px] text-slate-500">
                  Chỉ áp dụng cho dịch vụ tính theo Kg.
                </p>
              )}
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
              {saving ? 'Đang lưu…' : 'Thêm'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(priceTarget)}
        onClose={() => !saving && setPriceTarget(null)}
        closeDisabled={saving}
        title={priceTarget ? `Cập nhật giá — ${priceTarget.TenDichVu}` : ''}
        error={priceError}
        onClearError={() => setPriceError('')}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdatePrice} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="svc-edit-price" className="mb-1 block text-xs font-bold text-slate-700">
                Đơn giá mới (VNĐ) *
              </label>
              <MoneyInput
                id="svc-edit-price"
                required
                value={priceForm.donGiaMoi}
                onChange={(val) => setPriceForm({ ...priceForm, donGiaMoi: val })}
                className="evo-input text-base sm:text-sm tabular-nums font-semibold"
              />
            </div>
            <div>
              <label htmlFor="svc-edit-min" className="mb-1 block text-xs font-bold text-slate-700">
                Giá sàn mới (VNĐ)
              </label>
              <MoneyInput
                id="svc-edit-min"
                disabled={priceTarget?.DonViTinh === 'Chiếc'}
                aria-describedby={priceTarget?.DonViTinh === 'Chiếc' ? 'svc-edit-min-hint' : undefined}
                value={priceTarget?.DonViTinh === 'Chiếc' ? '0' : priceForm.mucGiaToiThieuMoi}
                onChange={(val) => setPriceForm({ ...priceForm, mucGiaToiThieuMoi: val })}
                className="evo-input text-base sm:text-sm tabular-nums font-semibold"
              />
              {priceTarget?.DonViTinh === 'Chiếc' && (
                <p id="svc-edit-min-hint" className="mt-1 text-[11px] text-slate-500">
                  Chỉ áp dụng cho dịch vụ tính theo Kg.
                </p>
              )}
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
              {saving ? 'Đang lưu…' : 'Cập nhật'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
