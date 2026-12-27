import { useMemo, useState } from 'react';
import { Clock, Search } from 'lucide-react';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';

const PARTNER_TYPES = ['Khách sạn', 'Homestay', 'Spa', 'Nhà hàng', 'Doanh nghiệp khác'];

export default function B2BContractModal({
  contractModalOpen,
  setContractModalOpen,
  contractError = '',
  onClearContractError,
  editingContract,
  contractForm,
  setContractForm,
  customers,
  shippers,
  saving,
  handleSaveContract,
}) {
  const [customerSearch, setCustomerSearch] = useState('');

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 100);
    return customers
      .filter(
        (kh) =>
          String(kh.HoTen || '').toLowerCase().includes(q) ||
          String(kh.SoDienThoai || '').toLowerCase().includes(q) ||
          String(kh.MaKhachHang || '').toLowerCase().includes(q)
      )
      .slice(0, 100);
  }, [customers, customerSearch]);

  const selectedCustomerMissing =
    contractForm.maKhachHang &&
    !filteredCustomers.some((kh) => kh.MaKhachHang === contractForm.maKhachHang)
      ? customers.find((kh) => kh.MaKhachHang === contractForm.maKhachHang)
      : null;

  return (
    <Modal
      open={contractModalOpen}
      onClose={() => !saving && setContractModalOpen(false)}
      closeDisabled={saving}
      title={editingContract ? `Cập nhật ${editingContract.SoHopDong}` : 'Tạo hợp đồng B2B'}
      error={contractError}
      onClearError={onClearContractError}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSaveContract} className="space-y-3.5">
        {!editingContract && (
          <>
            <div className="space-y-2 rounded-xl border border-border-subtle bg-surface-subtle/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="b2b-kh-search" className="text-xs font-bold text-slate-700">
                  Khách hàng đối tác *
                </label>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {filteredCustomers.length} / {customers.length} khách
                </span>
              </div>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="b2b-kh-search"
                  type="search"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Lọc theo tên, SĐT hoặc mã KH…"
                  className="evo-input bg-white py-1.5 pl-8 text-base sm:text-xs"
                />
              </div>
              <select
                aria-label="Chọn khách hàng ký hợp đồng B2B"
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
                className="evo-input bg-white text-base sm:text-sm"
              >
                <option value="">Chọn khách hàng</option>
                {selectedCustomerMissing && (
                  <option value={selectedCustomerMissing.MaKhachHang}>
                    {selectedCustomerMissing.HoTen} ({selectedCustomerMissing.SoDienThoai || selectedCustomerMissing.MaKhachHang})
                  </option>
                )}
                {filteredCustomers.map((kh) => (
                  <option key={kh.MaKhachHang} value={kh.MaKhachHang}>
                    {kh.HoTen} ({kh.SoDienThoai || kh.MaKhachHang})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="b2b-so-hd" className="mb-1 block text-xs font-bold text-slate-700">
                  Số hợp đồng *
                </label>
                <input
                  id="b2b-so-hd"
                  type="text"
                  required
                  maxLength={50}
                  value={contractForm.soHopDong}
                  onChange={(e) => setContractForm({ ...contractForm, soHopDong: e.target.value })}
                  className="evo-input text-base sm:text-sm font-mono"
                  placeholder="HD-2026-06"
                />
              </div>
              <div>
                <label htmlFor="b2b-loai" className="mb-1 block text-xs font-bold text-slate-700">
                  Loại đối tác *
                </label>
                <select
                  id="b2b-loai"
                  value={contractForm.loaiDoiTac}
                  onChange={(e) => setContractForm({ ...contractForm, loaiDoiTac: e.target.value })}
                  className="evo-input text-base sm:text-sm"
                >
                  {PARTNER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="b2b-ten-dv" className="mb-1 block text-xs font-bold text-slate-700">
                  Tên đơn vị *
                </label>
                <input
                  id="b2b-ten-dv"
                  type="text"
                  required
                  maxLength={150}
                  value={contractForm.tenDonVi}
                  onChange={(e) => setContractForm({ ...contractForm, tenDonVi: e.target.value })}
                  className="evo-input text-base sm:text-sm"
                />
              </div>
              <div>
                <label htmlFor="b2b-dai-dien" className="mb-1 block text-xs font-bold text-slate-700">
                  Người đại diện
                </label>
                <input
                  id="b2b-dai-dien"
                  type="text"
                  maxLength={100}
                  value={contractForm.nguoiDaiDien}
                  onChange={(e) => setContractForm({ ...contractForm, nguoiDaiDien: e.target.value })}
                  className="evo-input text-base sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="b2b-sdt" className="mb-1 block text-xs font-bold text-slate-700">
                SĐT liên hệ
              </label>
              <input
                id="b2b-sdt"
                type="tel"
                maxLength={15}
                value={contractForm.soDienThoaiLienHe}
                onChange={(e) =>
                  setContractForm({ ...contractForm, soDienThoaiLienHe: e.target.value })
                }
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
          </>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="b2b-ck" className="mb-1 block text-xs font-bold text-slate-700">
              Chiết khấu (%) *
            </label>
            <input
              id="b2b-ck"
              type="number"
              step="0.5"
              min="0"
              max="50"
              required
              value={contractForm.tyLeChietKhau}
              onChange={(e) => setContractForm({ ...contractForm, tyLeChietKhau: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="b2b-limit" className="mb-1 block text-xs font-bold text-slate-700">
              Hạn mức nợ (VNĐ) *
            </label>
            <MoneyInput
              id="b2b-limit"
              required
              value={contractForm.hanMucCongNo}
              onChange={(val) => setContractForm({ ...contractForm, hanMucCongNo: val })}
              className="evo-input text-base sm:text-sm tabular-nums font-semibold"
            />
          </div>
          {editingContract ? (
            <div>
              <label htmlFor="b2b-status" className="mb-1 block text-xs font-bold text-slate-700">
                Trạng thái
              </label>
              <select
                id="b2b-status"
                value={contractForm.trangThaiHopDong || 'Đang hiệu lực'}
                onChange={(e) =>
                  setContractForm({ ...contractForm, trangThaiHopDong: e.target.value })
                }
                className="evo-input text-base sm:text-sm"
              >
                <option value="Đang hiệu lực">Đang hiệu lực</option>
                <option value="Tạm dừng">Tạm dừng</option>
                <option value="Hết hiệu lực">Hết hiệu lực</option>
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor="b2b-cutoff" className="mb-1 block text-xs font-bold text-slate-700">
                Ngày chốt sổ
              </label>
              <input
                id="b2b-cutoff"
                type="number"
                min="1"
                max="28"
                value={contractForm.ngayChotSo}
                onChange={(e) => setContractForm({ ...contractForm, ngayChotSo: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {!editingContract && (
            <div>
              <label htmlFor="b2b-start" className="mb-1 block text-xs font-bold text-slate-700">
                Ngày bắt đầu *
              </label>
              <input
                id="b2b-start"
                type="date"
                required
                value={contractForm.ngayBatDau}
                onChange={(e) => setContractForm({ ...contractForm, ngayBatDau: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
          )}
          <div>
            <label htmlFor="b2b-end" className="mb-1 block text-xs font-bold text-slate-700">
              Ngày kết thúc *
            </label>
            <input
              id="b2b-end"
              type="date"
              required
              min={!editingContract ? contractForm.ngayBatDau || undefined : undefined}
              value={contractForm.ngayKetThuc}
              onChange={(e) => setContractForm({ ...contractForm, ngayKetThuc: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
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
              <label htmlFor="b2b-pickup-time" className="mb-1 block text-xs font-bold text-slate-700">
                Giờ lấy đồ cố định
              </label>
              <input
                id="b2b-pickup-time"
                type="time"
                value={contractForm.gioLayCoDinh}
                onChange={(e) =>
                  setContractForm({ ...contractForm, gioLayCoDinh: e.target.value })
                }
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="b2b-deliver-time" className="mb-1 block text-xs font-bold text-slate-700">
                Giờ giao trả cố định
              </label>
              <input
                id="b2b-deliver-time"
                type="time"
                value={contractForm.gioGiaoCoDinh}
                onChange={(e) =>
                  setContractForm({ ...contractForm, gioGiaoCoDinh: e.target.value })
                }
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="b2b-shipper" className="mb-1 block text-xs font-bold text-slate-700">
                Shipper phụ trách mặc định
              </label>
              <select
                id="b2b-shipper"
                value={contractForm.maShipperMacDinh}
                onChange={(e) =>
                  setContractForm({ ...contractForm, maShipperMacDinh: e.target.value })
                }
                className="evo-input text-base sm:text-sm"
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
          <label htmlFor="b2b-note" className="mb-1 block text-xs font-bold text-slate-700">
            Ghi chú
          </label>
          <input
            id="b2b-note"
            type="text"
            maxLength={500}
            value={contractForm.ghiChu}
            onChange={(e) => setContractForm({ ...contractForm, ghiChu: e.target.value })}
            className="evo-input text-base sm:text-sm"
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
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
