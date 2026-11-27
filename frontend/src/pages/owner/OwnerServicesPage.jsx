import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Info,
  Plus,
  Power,
  RefreshCw,
  Tags,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';

const GROUPS = ['Tất cả', 'Áo quần', 'Chăn ga', 'Là hơi'];

export default function OwnerServicesPage() {
  const [services, setServices] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState('Tất cả');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Modal sửa giá
  const [editingService, setEditingService] = useState(null);
  const [donGiaMoi, setDonGiaMoi] = useState('');
  const [mucGiaToiThieuMoi, setMucGiaToiThieuMoi] = useState('');
  const [savingPrice, setSavingPrice] = useState(false);

  // Modal thêm dịch vụ mới
  const [createOpen, setCreateOpen] = useState(false);
  const [newForm, setNewForm] = useState({
    maDichVu: '',
    nhomDichVu: 'Áo quần',
    tenDichVu: '',
    donViTinh: 'Kg',
    donGiaNiemYet: '',
    mucGiaToiThieu: '25000',
  });
  const [creating, setCreating] = useState(false);
  const [togglingId, setTogglingId] = useState('');

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.get('/api/services?all=1');
      setServices(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách dịch vụ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const filteredServices = useMemo(() => {
    if (selectedGroup === 'Tất cả') return services;
    return services.filter((s) => s.NhomDichVu === selectedGroup);
  }, [services, selectedGroup]);

  const openEditPriceModal = (service) => {
    setEditingService(service);
    setDonGiaMoi(String(service.DonGiaNiemYet ?? ''));
    setMucGiaToiThieuMoi(String(service.MucGiaToiThieu ?? 0));
    setError('');
    setSuccess('');
  };

  const handleSavePrice = async (e) => {
    e.preventDefault();
    if (!editingService) return;
    const priceNum = Number(donGiaMoi);
    const minNum = Number(mucGiaToiThieuMoi || 0);
    if (!priceNum || priceNum <= 0 || Number.isNaN(minNum) || minNum < 0) {
      setError('Đơn giá mới phải > 0 và mức giá tối thiểu phải >= 0.');
      return;
    }

    setSavingPrice(true);
    setError('');
    setSuccess('');
    try {
      await api.put(
        `/api/services/${encodeURIComponent(editingService.MaDichVu)}/price`,
        {
          donGiaMoi: priceNum,
          mucGiaToiThieuMoi: minNum,
        }
      );
      setSuccess(
        `Đã cập nhật giá niêm yết mới cho "${editingService.TenDichVu}". Các đơn cũ vẫn giữ nguyên DonGiaApDung.`
      );
      setEditingService(null);
      await loadServices();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPrice(false);
    }
  };

  const handleToggleStatus = async (service) => {
    const nextStatus =
      service.TrangThaiApDung === 'Đang áp dụng'
        ? 'Ngừng áp dụng'
        : 'Đang áp dụng';

    setTogglingId(service.MaDichVu);
    setError('');
    setSuccess('');
    try {
      await api.patch(
        `/api/services/${encodeURIComponent(service.MaDichVu)}/status`,
        { trangThaiApDung: nextStatus }
      );
      setSuccess(
        `Đã chuyển "${service.TenDichVu}" sang trạng thái "${nextStatus}".`
      );
      await loadServices();
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingId('');
    }
  };

  const handleCreateService = async (e) => {
    e.preventDefault();
    const priceNum = Number(newForm.donGiaNiemYet);
    const minNum = Number(newForm.mucGiaToiThieu || 0);
    if (!newForm.tenDichVu.trim() || !priceNum || priceNum <= 0 || minNum < 0) {
      setError('Vui lòng nhập tên dịch vụ, đơn giá > 0 và mức tối thiểu >= 0.');
      return;
    }

    setCreating(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/services', {
        maDichVu: newForm.maDichVu.trim() || undefined,
        nhomDichVu: newForm.nhomDichVu,
        tenDichVu: newForm.tenDichVu.trim(),
        donViTinh: newForm.donViTinh,
        donGiaNiemYet: priceNum,
        mucGiaToiThieu: minNum,
      });
      setSuccess(`Đã thêm gói dịch vụ mới "${newForm.tenDichVu.trim()}".`);
      setCreateOpen(false);
      setNewForm({
        maDichVu: '',
        nhomDichVu: 'Áo quần',
        tenDichVu: '',
        donViTinh: 'Kg',
        donGiaNiemYet: '',
        mucGiaToiThieu: '25000',
      });
      await loadServices();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Quản lý Bảng giá Dịch vụ
          </h1>
          <p className="text-sm text-slate-500">
            Quản lý danh mục dịch vụ Giặt sấy, Chăn ga, Là hơi, đơn giá niêm yết và giá sàn tối thiểu.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadServices}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateOpen(true);
              setError('');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Thêm gói dịch vụ
          </button>
        </div>
      </div>

      {/* Hộp thông báo bảo toàn đơn giá lịch sử */}
      <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 flex items-start gap-2.5">
        <Info className="h-5 w-5 text-sky-600 shrink-0 mt-0.5" />
        <p>
          <strong>Bảo toàn đơn giá lịch sử:</strong> Khi điều chỉnh giá niêm yết,
          chỉ các đơn lập mới từ thời điểm này áp dụng giá mới; các đơn cũ giữ
          nguyên <code className="font-mono font-bold">DonGiaApDung</code>.
        </p>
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

      {/* Bộ lọc theo nhóm dịch vụ */}
      <div className="flex flex-wrap items-center gap-2">
        {GROUPS.map((group) => {
          const active = selectedGroup === group;
          const count =
            group === 'Tất cả'
              ? services.length
              : services.filter((s) => s.NhomDichVu === group).length;
          return (
            <button
              key={group}
              type="button"
              onClick={() => setSelectedGroup(group)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {group} ({count})
            </button>
          );
        })}
      </div>

      {/* Bảng danh sách dịch vụ */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã DV</th>
                <th className="px-4 py-3 font-semibold">Nhóm</th>
                <th className="px-4 py-3 font-semibold">Tên dịch vụ</th>
                <th className="px-4 py-3 font-semibold">ĐVT</th>
                <th className="px-4 py-3 font-semibold text-right">Đơn giá niêm yết</th>
                <th className="px-4 py-3 font-semibold text-right">Giá sàn tối thiểu</th>
                <th className="px-4 py-3 font-semibold">Ngày hiệu lực</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredServices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    {loading ? 'Đang tải bảng giá...' : 'Không có dịch vụ nào trong nhóm này.'}
                  </td>
                </tr>
              ) : (
                filteredServices.map((s) => {
                  const isActive = s.TrangThaiApDung === 'Đang áp dụng';
                  return (
                    <tr key={s.MaDichVu} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                        {s.MaDichVu}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          <Tags className="h-3 w-3 text-sky-600" />
                          {s.NhomDichVu}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {s.TenDichVu}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{s.DonViTinh}</td>
                      <td className="px-4 py-3 text-right font-extrabold text-blue-700">
                        {formatCurrency(s.DonGiaNiemYet)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-700">
                        {Number(s.MucGiaToiThieu) > 0
                          ? formatCurrency(s.MucGiaToiThieu)
                          : 'Không áp dụng'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDate(s.NgayHieuLuc)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {s.TrangThaiApDung}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditPriceModal(s)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Sửa giá
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === s.MaDichVu}
                            onClick={() => handleToggleStatus(s)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                              isActive
                                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            {isActive ? 'Ngừng' : 'Kích hoạt'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Sửa giá */}
      {editingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Điều chỉnh giá dịch vụ
                </h3>
                <p className="text-xs text-slate-500">
                  {editingService.MaDichVu} • {editingService.TenDichVu} (
                  {editingService.DonViTinh})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePrice} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Đơn giá niêm yết mới (đ / {editingService.DonViTinh})
                </label>
                <input
                  type="number"
                  min="1000"
                  step="500"
                  required
                  value={donGiaMoi}
                  onChange={(e) => setDonGiaMoi(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mức giá tối thiểu mới (đ)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  required
                  value={mucGiaToiThieuMoi}
                  onChange={(e) => setMucGiaToiThieuMoi(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingService(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingPrice}
                  className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingPrice ? 'Đang lưu...' : 'Lưu bảng giá mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Thêm dịch vụ mới */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                Thêm gói dịch vụ mới
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateService} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mã dịch vụ (để trống sẽ tự sinh)
                  </label>
                  <input
                    type="text"
                    value={newForm.maDichVu}
                    onChange={(e) =>
                      setNewForm((p) => ({ ...p, maDichVu: e.target.value }))
                    }
                    placeholder="VD: DV_CHAN_CAO_CAP"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nhóm dịch vụ
                  </label>
                  <select
                    value={newForm.nhomDichVu}
                    onChange={(e) => {
                      const nhom = e.target.value;
                      setNewForm((p) => ({
                        ...p,
                        nhomDichVu: nhom,
                        donViTinh: nhom === 'Là hơi' ? 'Chiếc' : 'Kg',
                        mucGiaToiThieu:
                          nhom === 'Là hơi'
                            ? '0'
                            : nhom === 'Chăn ga'
                            ? '50000'
                            : '25000',
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                  >
                    <option value="Áo quần">Áo quần</option>
                    <option value="Chăn ga">Chăn ga</option>
                    <option value="Là hơi">Là hơi</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên dịch vụ
                </label>
                <input
                  type="text"
                  required
                  value={newForm.tenDichVu}
                  onChange={(e) =>
                    setNewForm((p) => ({ ...p, tenDichVu: e.target.value }))
                  }
                  placeholder="VD: Giặt sấy thơm cao cấp"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đơn vị tính
                  </label>
                  <select
                    value={newForm.donViTinh}
                    onChange={(e) =>
                      setNewForm((p) => ({ ...p, donViTinh: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                  >
                    <option value="Kg">Kg</option>
                    <option value="Chiếc">Chiếc</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đơn giá niêm yết (đ)
                  </label>
                  <input
                    type="number"
                    min="1000"
                    step="500"
                    required
                    value={newForm.donGiaNiemYet}
                    onChange={(e) =>
                      setNewForm((p) => ({
                        ...p,
                        donGiaNiemYet: e.target.value,
                      }))
                    }
                    placeholder="20000"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mức tối thiểu (đ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    required
                    value={newForm.mucGiaToiThieu}
                    onChange={(e) =>
                      setNewForm((p) => ({
                        ...p,
                        mucGiaToiThieu: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
                >
                  {creating ? 'Đang tạo...' : 'Tạo gói dịch vụ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
