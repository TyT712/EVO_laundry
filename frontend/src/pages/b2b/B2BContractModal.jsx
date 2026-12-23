import { Clock } from 'lucide-react';
import Modal from '../../components/Modal';

const PARTNER_TYPES = ['Khách sạn', 'Homestay', 'Spa', 'Nhà hàng', 'Doanh nghiệp khác'];

export default function B2BContractModal({
  contractModalOpen,
  setContractModalOpen,
  editingContract,
  contractForm,
  setContractForm,
  customers,
  shippers,
  saving,
  handleSaveContract,
}) {
  return (
    <Modal
      open={contractModalOpen}
      onClose={() => !saving && setContractModalOpen(false)}
      title={editingContract ? `Cập nhật ${editingContract.SoHopDong}` : 'Tạo hợp đồng B2B'}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSaveContract} className="p-5 space-y-3.5">
        {!editingContract && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Khách hàng *</label>
                <select
                  required
                  value={contractForm.maKhachHang}
                  onChange={(e) => {
                    const kh = customers.find((x) => x.MaKhachHang === e.target.value);
                    setContractForm({
                      ...contractForm,
                      maKhachHang: e.target.value,
                      tenDonVi: contractForm.tenDonVi || kh?.HoTen || '',
                      soDienThoaiLienHe: contractForm.soDienThoaiLienHe || kh?.SoDienThoai || '',
                    });
                  }}
                  className="evo-input text-sm"
                >
                  <option value="">Chọn khách hàng</option>
                  {customers.map((kh) => (
                    <option key={kh.MaKhachHang} value={kh.MaKhachHang}>
                      {kh.HoTen} ({kh.SoDienThoai || kh.MaKhachHang})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Số hợp đồng *</label>
                <input
                  type="text"
                  required
                  value={contractForm.soHopDong}
                  onChange={(e) => setContractForm({ ...contractForm, soHopDong: e.target.value })}
                  className="evo-input text-sm font-mono"
                  placeholder="HD-2026-06"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Tên đơn vị *</label>
                <input
                  type="text"
                  required
                  value={contractForm.tenDonVi}
                  onChange={(e) => setContractForm({ ...contractForm, tenDonVi: e.target.value })}
                  className="evo-input text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Loại đối tác *</label>
                <select
                  value={contractForm.loaiDoiTac}
                  onChange={(e) => setContractForm({ ...contractForm, loaiDoiTac: e.target.value })}
                  className="evo-input text-sm"
                >
                  {PARTNER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Người đại diện</label>
                <input
                  type="text"
                  value={contractForm.nguoiDaiDien}
                  onChange={(e) => setContractForm({ ...contractForm, nguoiDaiDien: e.target.value })}
                  className="evo-input text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">SĐT liên hệ</label>
                <input
                  type="tel"
                  value={contractForm.soDienThoaiLienHe}
                  onChange={(e) =>
                    setContractForm({ ...contractForm, soDienThoaiLienHe: e.target.value })
                  }
                  className="evo-input text-sm tabular-nums"
                />
              </div>
            </div>
          </>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Chiết khấu (%) *</label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="50"
              required
              value={contractForm.tyLeChietKhau}
              onChange={(e) => setContractForm({ ...contractForm, tyLeChietKhau: e.target.value })}
              className="evo-input text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Hạn mức nợ (đ) *</label>
            <input
              type="number"
              min="0"
              required
              value={contractForm.hanMucCongNo}
              onChange={(e) => setContractForm({ ...contractForm, hanMucCongNo: e.target.value })}
              className="evo-input text-sm tabular-nums"
            />
          </div>
          {editingContract ? (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Trạng thái</label>
              <select
                value={contractForm.trangThaiHopDong || 'Đang hiệu lực'}
                onChange={(e) =>
                  setContractForm({ ...contractForm, trangThaiHopDong: e.target.value })
                }
                className="evo-input text-sm"
              >
                <option value="Đang hiệu lực">Đang hiệu lực</option>
                <option value="Tạm dừng">Tạm dừng</option>
                <option value="Hết hiệu lực">Hết hiệu lực</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ngày chốt sổ</label>
              <input
                type="number"
                min="1"
                max="28"
                value={contractForm.ngayChotSo}
                onChange={(e) => setContractForm({ ...contractForm, ngayChotSo: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {!editingContract && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ngày bắt đầu *</label>
              <input
                type="date"
                required
                value={contractForm.ngayBatDau}
                onChange={(e) => setContractForm({ ...contractForm, ngayBatDau: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ngày kết thúc *</label>
            <input
              type="date"
              required
              value={contractForm.ngayKetThuc}
              onChange={(e) => setContractForm({ ...contractForm, ngayKetThuc: e.target.value })}
              className="evo-input text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-subtle p-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Clock aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
            Lịch giao nhận cố định (ưu tiên Shipper)
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Giờ lấy đồ cố định
              </label>
              <input
                type="time"
                value={contractForm.gioLayCoDinh}
                onChange={(e) =>
                  setContractForm({ ...contractForm, gioLayCoDinh: e.target.value })
                }
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Giờ giao trả cố định
              </label>
              <input
                type="time"
                value={contractForm.gioGiaoCoDinh}
                onChange={(e) =>
                  setContractForm({ ...contractForm, gioGiaoCoDinh: e.target.value })
                }
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Shipper phụ trách mặc định
              </label>
              <select
                value={contractForm.maShipperMacDinh}
                onChange={(e) =>
                  setContractForm({ ...contractForm, maShipperMacDinh: e.target.value })
                }
                className="evo-input text-sm"
              >
                <option value="">Chưa phân công</option>
                {contractForm.maShipperMacDinh &&
                  !shippers.some((sh) => sh.MaNhanVien === contractForm.maShipperMacDinh) && (
                    <option value={contractForm.maShipperMacDinh}>
                      {contractForm.maShipperMacDinh} (hiện tại)
                    </option>
                  )}
                {shippers.map((sh) => (
                  <option key={sh.MaNhanVien} value={sh.MaNhanVien}>
                    {sh.HoTen} ({sh.MaNhanVien})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Tùy chọn. Khung giờ cố định giúp ưu tiên lượt giao nhận B2B trên màn hình Shipper
            trong khoảng ±60 phút quanh giờ hẹn.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
          <input
            type="text"
            value={contractForm.ghiChu}
            onChange={(e) => setContractForm({ ...contractForm, ghiChu: e.target.value })}
            className="evo-input text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setContractModalOpen(false)}
            className="evo-btn-secondary px-4 py-2 text-sm"
          >
            Hủy
          </button>
          <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
