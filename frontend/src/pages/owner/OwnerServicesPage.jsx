import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Info,
  Plus,
  Power,
  RefreshCw,
  Tags,
} from 'lucide-react';
import { api } from '../../api/client';
import ConfirmDialog from '../../components/ConfirmDialog';
import Modal from '../../components/Modal';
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
  const [confirmToggle, setConfirmToggle] = useState(null);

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
    if (!service) return;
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
      setConfirmToggle(null);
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
          <p className="text-sm text-slate-600">
            Quản lý danh mục dịch vụ Giặt sấy, Chăn ga, Là hơi, đơn giá niêm yết và giá sàn tối thiểu.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadServices}
            className="evo-btn-secondary px-3.5 py-2 text-sm"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateOpen(true);
              setError('');
            }}
            className="evo-btn-primary px-4 py-2 text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Thêm gói dịch vụ
          </button>
        </div>
      </div>

      {/* Hộp thông báo bảo toàn đơn giá lịch sử */}
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-sm text-[#075985] flex items-start gap-2.5">
        <Info className="h-5 w-5 text-[#0369A1] shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong>Bảo toàn đơn giá lịch sử:</strong> Khi điều chỉnh giá niêm yết,
          chỉ các đơn lập mới từ thời điểm này áp dụng giá mới; các đơn cũ giữ
          nguyên <code className="font-mono font-bold">DonGiaApDung</code>.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-[#BE123C]"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#047857] flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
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
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] ${
                active
                  ? 'bg-[#0369A1] text-white shadow-xs'
                  : 'border border-[#D8E4F0] bg-white text-slate-700 hover:bg-[#F7FAFE]'
              }`}
            >
              {group} ({count})
            </button>
          );
        })}
      </div>

      {/* Bảng danh sách dịch vụ */}
      <div className="evo-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7FAFE] text-xs uppercase text-slate-600 border-b border-[#D8E4F0]">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Mã DV</th>
                <th scope="col" className="px-4 py-3 font-semibold">Nhóm</th>
                <th scope="col" className="px-4 py-3 font-semibold">Tên dịch vụ</th>
                <th scope="col" className="px-4 py-3 font-semibold">ĐVT</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">Đơn giá niêm yết</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">Giá sàn tối thiểu</th>
                <th scope="col" className="px-4 py-3 font-semibold">Ngày hiệu lực</th>
                <th scope="col" className="px-4 py-3 font-semibold">Trạng thái</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EFF8]">
              {filteredServices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-600">
                    {loading ? 'Đang tải bảng giá…' : 'Không có dịch vụ nào trong nhóm này.'}
                  </td>
                </tr>
              ) : (
                filteredServices.map((s) => {
                  const isActive = s.TrangThaiApDung === 'Đang áp dụng';
                  return (
                    <tr key={s.MaDichVu} className="hover:bg-[#F7FAFE]">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                        {s.MaDichVu}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F7FAFE] border border-[#D8E4F0] px-2 py-0.5 text-xs font-semibold text-slate-700">
                          <Tags className="h-3 w-3 text-[#0369A1]" aria-hidden="true" />
                          {s.NhomDichVu}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {s.TenDichVu}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{s.DonViTinh}</td>
                      <td className="px-4 py-3 text-right font-extrabold text-[#0369A1] tabular-nums">
                        {formatCurrency(s.DonGiaNiemYet)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-700 tabular-nums">
                        {Number(s.MucGiaToiThieu) > 0
                          ? formatCurrency(s.MucGiaToiThieu)
                          : 'Không áp dụng'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                        {formatDate(s.NgayHieuLuc)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            isActive
                              ? 'bg-emerald-50 text-[#047857] border-emerald-200'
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
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-[#0369A1] hover:bg-sky-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Sửa giá
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === s.MaDichVu}
                            onClick={() => setConfirmToggle(s)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] ${
                              isActive
                                ? 'border-amber-200 bg-amber-50 text-[#B45309] hover:bg-amber-100'
                                : 'border-emerald-200 bg-emerald-50 text-[#047857] hover:bg-emerald-100'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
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
      <Modal
        open={Boolean(editingService)}
        onClose={() => setEditingService(null)}
        title="Điều chỉnh giá dịch vụ"
        subtitle={
          editingService
            ? `${editingService.MaDichVu} • ${editingService.TenDichVu} (${editingService.DonViTinh})`
            : ''
        }
        maxWidth="max-w-md"
      >
        {editingService && (
          <form onSubmit={handleSavePrice} className="space-y-4">
            <div>
              <label
                htmlFor="svc-edit-price"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Đơn giá niêm yết mới (đ / {editingService.DonViTinh})
              </label>
              <input
                id="svc-edit-price"
                name="donGiaMoi"
                type="number"
                min="1000"
                step="500"
                required
                autoComplete="off"
                value={donGiaMoi}
                onChange={(e) => setDonGiaMoi(e.target.value)}
                className="evo-input font-bold tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="svc-edit-min"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mức giá tối thiểu mới (đ)
              </label>
              <input
                id="svc-edit-min"
                name="mucGiaToiThieuMoi"
                type="number"
                min="0"
                step="1000"
                required
                autoComplete="off"
                value={mucGiaToiThieuMoi}
                onChange={(e) => setMucGiaToiThieuMoi(e.target.value)}
                className="evo-input font-bold tabular-nums"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6EFF8]">
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="evo-btn-secondary px-4 py-2 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingPrice}
                className="evo-btn-primary px-4 py-2 text-sm"
              >
                {savingPrice ? 'Đang lưu…' : 'Lưu bảng giá mới'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Thêm dịch vụ mới */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Thêm gói dịch vụ mới"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateService} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="svc-new-code"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mã dịch vụ (để trống sẽ tự sinh)
              </label>
              <input
                id="svc-new-code"
                name="maDichVu"
                type="text"
                autoComplete="off"
                value={newForm.maDichVu}
                onChange={(e) =>
                  setNewForm((p) => ({ ...p, maDichVu: e.target.value }))
                }
                placeholder="VD: DV_CHAN_CAO_CAP"
                className="evo-input"
              />
            </div>
            <div>
              <label
                htmlFor="svc-new-group"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Nhóm dịch vụ
              </label>
              <select
                id="svc-new-group"
                name="nhomDichVu"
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
                className="evo-input font-medium"
              >
                <option value="Áo quần">Áo quần</option>
                <option value="Chăn ga">Chăn ga</option>
                <option value="Là hơi">Là hơi</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="svc-new-name"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tên dịch vụ
            </label>
            <input
              id="svc-new-name"
              name="tenDichVu"
              type="text"
              required
              autoComplete="off"
              value={newForm.tenDichVu}
              onChange={(e) =>
                setNewForm((p) => ({ ...p, tenDichVu: e.target.value }))
              }
              placeholder="VD: Giặt sấy thơm cao cấp"
              className="evo-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="svc-new-unit"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Đơn vị tính
              </label>
              <select
                id="svc-new-unit"
                name="donViTinh"
                value={newForm.donViTinh}
                onChange={(e) =>
                  setNewForm((p) => ({ ...p, donViTinh: e.target.value }))
                }
                className="evo-input font-medium"
              >
                <option value="Kg">Kg</option>
                <option value="Chiếc">Chiếc</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="svc-new-price"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Đơn giá niêm yết (đ)
              </label>
              <input
                id="svc-new-price"
                name="donGiaNiemYet"
                type="number"
                min="1000"
                step="500"
                required
                autoComplete="off"
                value={newForm.donGiaNiemYet}
                onChange={(e) =>
                  setNewForm((p) => ({
                    ...p,
                    donGiaNiemYet: e.target.value,
                  }))
                }
                placeholder="20000"
                className="evo-input font-bold tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="svc-new-min"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mức tối thiểu (đ)
              </label>
              <input
                id="svc-new-min"
                name="mucGiaToiThieu"
                type="number"
                min="0"
                step="1000"
                required
                autoComplete="off"
                value={newForm.mucGiaToiThieu}
                onChange={(e) =>
                  setNewForm((p) => ({
                    ...p,
                    mucGiaToiThieu: e.target.value,
                  }))
                }
                className="evo-input font-bold tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6EFF8]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={creating}
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              {creating ? 'Đang tạo…' : 'Tạo gói dịch vụ'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        onClose={() => setConfirmToggle(null)}
        onConfirm={() => handleToggleStatus(confirmToggle)}
        title={
          confirmToggle?.TrangThaiApDung === 'Đang áp dụng'
            ? 'Ngừng áp dụng gói dịch vụ'
            : 'Kích hoạt lại gói dịch vụ'
        }
        description={
          confirmToggle?.TrangThaiApDung === 'Đang áp dụng'
            ? 'Gói dịch vụ sẽ bị ẩn khỏi màn hình nhận đơn mới tại quầy. Các đơn cũ đã lập vẫn giữ nguyên lịch sử.'
            : 'Gói dịch vụ sẽ hiển thị trở lại để nhân viên chọn khi tạo đơn mới.'
        }
        variant={
          confirmToggle?.TrangThaiApDung === 'Đang áp dụng' ? 'amber' : 'primary'
        }
        confirmLabel={
          confirmToggle?.TrangThaiApDung === 'Đang áp dụng'
            ? 'Ngừng áp dụng'
            : 'Kích hoạt lại'
        }
        loading={Boolean(confirmToggle && togglingId === confirmToggle.MaDichVu)}
        details={
          confirmToggle
            ? [
                {
                  label: 'Mã / Tên dịch vụ',
                  value: `${confirmToggle.MaDichVu} • ${confirmToggle.TenDichVu}`,
                },
                {
                  label: 'Đơn giá niêm yết',
                  value: `${formatCurrency(confirmToggle.DonGiaNiemYet)} / ${confirmToggle.DonViTinh}`,
                },
              ]
            : []
        }
      />
    </div>
  );
}
