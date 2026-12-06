import { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import MoneyInput from '../../components/MoneyInput';
import StatusBanner from '../../components/StatusBanner';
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
      const updated = await api.put(
        `/api/services/${encodeURIComponent(editingService.MaDichVu)}/price`,
        {
          donGiaMoi: priceNum,
          mucGiaToiThieuMoi: editingService.DonViTinh === 'Chiếc' ? 0 : minNum,
        }
      );
      if (updated?.DaTaoPhienBanMoi) {
        setSuccess(
          `Đã lưu trữ phiên bản cũ [${editingService.MaDichVu}] (Ngừng áp dụng) và tạo phiên bản mới [${updated.MaDichVu}] cho "${editingService.TenDichVu}". Toàn bộ đơn lịch sử & doanh thu cũ được bảo toàn 100%.`
        );
      } else {
        setSuccess(
          `Đã cập nhật đơn giá niêm yết mới cho "${editingService.TenDichVu}". Các đơn cũ vẫn giữ nguyên DonGiaApDung.`
        );
      }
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
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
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

      {/* Hộp thông báo bảo toàn đơn giá & giá sàn lịch sử (R01) */}
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-sm text-primary-hover flex items-start gap-2.5">
        <Info className="h-5 w-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong>Bảo toàn đơn giá &amp; giá sàn lịch sử:</strong> Khi chỉ đổi đơn giá, các đơn cũ giữ nguyên{' '}
          <code className="font-mono font-bold">DonGiaApDung</code>. Khi đổi{' '}
          <strong>giá sàn tối thiểu</strong> của dịch vụ đã từng dùng trong đơn, hệ thống tự động{' '}
          <strong>lưu trữ bản cũ</strong> (Ngừng áp dụng) và tạo{' '}
          <strong>phiên bản mã mới</strong> (VD: <code className="font-mono font-bold">_V2</code>) để không làm sai lệch tiền đơn cũ, phiếu in lại và sổ quỹ ca đã chốt.
        </p>
      </div>

      <StatusBanner type="error" message={error} autoFocus />
      <StatusBanner type="success" message={success} />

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
              aria-pressed={active}
              onClick={() => setSelectedGroup(group)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                active
                  ? 'bg-primary text-white shadow-xs'
                  : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
              }`}
            >
              {group} ({count})
            </button>
          );
        })}
      </div>

      {/* Bảng danh sách dịch vụ */}
      <div className="evo-card overflow-hidden">
        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng danh sách giá dịch vụ"
          className="evo-table-scroll"
        >
          <table className="w-full min-w-[900px] text-left text-sm">
            <caption className="sr-only">Danh sách giá dịch vụ EVO Laundry</caption>
            <thead className="sticky top-0 z-10 bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mã DV</th>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Nhóm</th>
                <th scope="col" className="px-4 py-3 font-semibold">Tên dịch vụ</th>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">ĐVT</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Đơn giá niêm yết</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Giá sàn tối thiểu</th>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Ngày hiệu lực</th>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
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
                    <tr key={s.MaDichVu} className="hover:bg-surface-subtle">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                        {s.MaDichVu}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle border border-border-subtle px-2 py-0.5 text-xs font-semibold text-slate-700">
                          <Tags className="h-3 w-3 text-primary" aria-hidden="true" />
                          {s.NhomDichVu}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {s.TenDichVu}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{s.DonViTinh}</td>
                      <td className="px-4 py-3 text-right text-base font-extrabold text-primary tabular-nums">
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
                              ? 'bg-emerald-50 text-emerald-ink border-emerald-200'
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
                            className="evo-btn-sky min-h-[36px] rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Sửa giá
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === s.MaDichVu}
                            onClick={() => setConfirmToggle(s)}
                            className={`inline-flex items-center gap-1 min-h-[36px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                              isActive
                                ? 'border-amber-200 bg-amber-50 text-amber-ink hover:bg-amber-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-ink hover:bg-emerald-100'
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
          <form onSubmit={handleSavePrice} className="p-5 space-y-4">
            <div>
              <label
                htmlFor="svc-edit-price"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Đơn giá niêm yết mới (đ / {editingService.DonViTinh})
              </label>
              <MoneyInput
                id="svc-edit-price"
                name="donGiaMoi"
                required
                value={donGiaMoi}
                onChange={setDonGiaMoi}
                className="evo-input font-bold font-data tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="svc-edit-min"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mức giá tối thiểu mới (đ)
              </label>
              <MoneyInput
                id="svc-edit-min"
                name="mucGiaToiThieuMoi"
                required
                disabled={editingService.DonViTinh === 'Chiếc'}
                value={editingService.DonViTinh === 'Chiếc' ? '0' : mucGiaToiThieuMoi}
                onChange={setMucGiaToiThieuMoi}
                className="evo-input font-bold font-data tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
              />
              {editingService.DonViTinh === 'Chiếc' ? (
                <p className="mt-1 text-xs text-slate-600">
                  Dịch vụ Là hơi (tính theo Chiếc) không áp dụng giá sàn tối thiểu (luôn bằng 0đ).
                </p>
              ) : Number(mucGiaToiThieuMoi || 0) !== Number(editingService.MucGiaToiThieu || 0) ? (
                <p className="mt-1 text-xs font-medium text-amber-ink">
                  Thay đổi giá sàn sẽ tự động lưu trữ mã {editingService.MaDichVu} và tạo phiên bản mới để bảo toàn hóa đơn lịch sử.
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-soft">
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
        <form onSubmit={handleCreateService} className="p-5 space-y-3.5">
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
                disabled
                value={newForm.donViTinh}
                className="evo-input font-medium disabled:bg-slate-100 disabled:text-slate-600"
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
              <MoneyInput
                id="svc-new-price"
                name="donGiaNiemYet"
                required
                value={newForm.donGiaNiemYet}
                onChange={(val) =>
                  setNewForm((p) => ({
                    ...p,
                    donGiaNiemYet: val,
                  }))
                }
                placeholder="20.000"
                className="evo-input font-bold font-data tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="svc-new-min"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mức tối thiểu (đ)
              </label>
              <MoneyInput
                id="svc-new-min"
                name="mucGiaToiThieu"
                required
                disabled={newForm.donViTinh === 'Chiếc'}
                value={newForm.donViTinh === 'Chiếc' ? '0' : newForm.mucGiaToiThieu}
                onChange={(val) =>
                  setNewForm((p) => ({
                    ...p,
                    mucGiaToiThieu: val,
                  }))
                }
                className="evo-input font-bold font-data tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-soft">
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
