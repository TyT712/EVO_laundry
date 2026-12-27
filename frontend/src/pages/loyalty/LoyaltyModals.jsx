import { Plus, Tag, Trash2 } from 'lucide-react';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import VnDateTimeInput from '../../components/VnDateTimeInput';
import { formatCurrency } from '../../utils/format';

export function CreateVoucherModal({
  voucherModalOpen,
  setVoucherModalOpen,
  voucherError = '',
  onClearVoucherError,
  voucherForm,
  setVoucherForm,
  saving,
  handleCreateVoucher,
}) {
  return (
    <Modal
      open={voucherModalOpen}
      onClose={() => !saving && setVoucherModalOpen(false)}
      closeDisabled={saving}
      title="Tạo mã giảm giá"
      error={voucherError}
      onClearError={onClearVoucherError}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleCreateVoucher} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="vch-code" className="mb-1 block text-xs font-bold text-slate-700">
              Mã code *
            </label>
            <input
              id="vch-code"
              type="text"
              required
              maxLength={30}
              value={voucherForm.maCode}
              onChange={(e) => setVoucherForm({ ...voucherForm, maCode: e.target.value })}
              className="evo-input text-base sm:text-sm font-mono uppercase"
              placeholder="EVO2026"
            />
          </div>
          <div>
            <label htmlFor="vch-type" className="mb-1 block text-xs font-bold text-slate-700">
              Loại giảm *
            </label>
            <select
              id="vch-type"
              value={voucherForm.loaiGiam}
              onChange={(e) => setVoucherForm({ ...voucherForm, loaiGiam: e.target.value })}
              className="evo-input text-base sm:text-sm"
            >
              <option value="Phần trăm">Phần trăm (%)</option>
              <option value="Tiền mặt">Tiền mặt (đ)</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="vch-name" className="mb-1 block text-xs font-bold text-slate-700">
            Tên chương trình *
          </label>
          <input
            id="vch-name"
            type="text"
            required
            maxLength={150}
            value={voucherForm.tenChuongTrinh}
            onChange={(e) => setVoucherForm({ ...voucherForm, tenChuongTrinh: e.target.value })}
            className="evo-input text-base sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="vch-val" className="mb-1 block text-xs font-bold text-slate-700">
              {voucherForm.loaiGiam === 'Phần trăm' ? 'Mức giảm (%) *' : 'Mức giảm (VNĐ) *'}
            </label>
            {voucherForm.loaiGiam === 'Tiền mặt' ? (
              <MoneyInput
                id="vch-val"
                required
                value={voucherForm.giaTriGiam}
                onChange={(val) => setVoucherForm({ ...voucherForm, giaTriGiam: val })}
                className="evo-input text-base sm:text-sm tabular-nums font-semibold"
              />
            ) : (
              <input
                id="vch-val"
                type="number"
                min="1"
                max="100"
                required
                value={voucherForm.giaTriGiam}
                onChange={(e) => setVoucherForm({ ...voucherForm, giaTriGiam: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            )}
          </div>
          <div>
            <label htmlFor="vch-max" className="mb-1 block text-xs font-bold text-slate-700">
              Giảm tối đa (VNĐ)
            </label>
            <MoneyInput
              id="vch-max"
              value={voucherForm.giamToiDa}
              onChange={(val) => setVoucherForm({ ...voucherForm, giamToiDa: val })}
              className="evo-input text-base sm:text-sm tabular-nums font-semibold"
            />
          </div>
          <div>
            <label htmlFor="vch-min" className="mb-1 block text-xs font-bold text-slate-700">
              Đơn tối thiểu (VNĐ)
            </label>
            <MoneyInput
              id="vch-min"
              value={voucherForm.donToiThieu}
              onChange={(val) => setVoucherForm({ ...voucherForm, donToiThieu: val })}
              className="evo-input text-base sm:text-sm tabular-nums font-semibold"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="vch-start" className="mb-1 block text-xs font-bold text-slate-700">
              Từ ngày *
            </label>
            <input
              id="vch-start"
              type="date"
              required
              value={voucherForm.ngayBatDau}
              onChange={(e) => setVoucherForm({ ...voucherForm, ngayBatDau: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="vch-end" className="mb-1 block text-xs font-bold text-slate-700">
              Đến ngày *
            </label>
            <input
              id="vch-end"
              type="date"
              required
              min={voucherForm.ngayBatDau || undefined}
              value={voucherForm.ngayKetThuc}
              onChange={(e) => setVoucherForm({ ...voucherForm, ngayKetThuc: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="vch-time-start" className="mb-1 block text-xs font-bold text-slate-700">
              Giờ bắt đầu
            </label>
            <input
              id="vch-time-start"
              type="time"
              value={voucherForm.gioBatDauApDung}
              onChange={(e) => setVoucherForm({ ...voucherForm, gioBatDauApDung: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="vch-time-end" className="mb-1 block text-xs font-bold text-slate-700">
              Giờ kết thúc
            </label>
            <input
              id="vch-time-end"
              type="time"
              value={voucherForm.gioKetThucApDung}
              onChange={(e) => setVoucherForm({ ...voucherForm, gioKetThucApDung: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="vch-limit" className="mb-1 block text-xs font-bold text-slate-700">
              Giới hạn lượt
            </label>
            <input
              id="vch-limit"
              type="number"
              min="1"
              value={voucherForm.gioiHanLuot}
              onChange={(e) => setVoucherForm({ ...voucherForm, gioiHanLuot: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setVoucherModalOpen(false)}
            className="evo-btn-secondary px-4 py-2 text-sm"
          >
            Hủy
          </button>
          <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
            {saving ? 'Đang lưu…' : 'Tạo mã'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ConfirmBookingModal({
  confirmBooking,
  setConfirmBooking,
  bookingError = '',
  onClearBookingError,
  bookingForm,
  setBookingForm,
  saving,
  services,
  shippers,
  updateBookingItem,
  addBookingItem,
  removeBookingItem,
  handleConfirmBooking,
}) {
  return (
    <Modal
      open={Boolean(confirmBooking)}
      onClose={() => !saving && setConfirmBooking(null)}
      closeDisabled={saving}
      title={confirmBooking ? `Xác nhận đặt lịch ${confirmBooking.MaDatLich}` : ''}
      error={bookingError}
      onClearError={onClearBookingError}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleConfirmBooking} className="space-y-3.5">
        {confirmBooking && (
          <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3 text-xs space-y-1.5">
            <div className="font-bold text-ink">
              {confirmBooking.HoTenKhach} — {confirmBooking.SoDienThoai}
            </div>
            <div className="text-slate-600">
              {confirmBooking.NhomDichVuDuKien} · {confirmBooking.DiaChiLayDo}
            </div>
            {Array.isArray(confirmBooking.DichVuKhachChon) &&
              confirmBooking.DichVuKhachChon.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {confirmBooking.DichVuKhachChon.map((it) => {
                    const svc = services.find((s) => s.MaDichVu === it.MaDichVu);
                    return (
                      <span
                        key={it.MaDichVu}
                        className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-primary"
                      >
                        {svc?.TenDichVu || it.MaDichVu}
                        {svc?.DonViTinh === 'Chiếc'
                          ? ` × ${Math.max(1, Number(it.SoLuong) || 1)}`
                          : ' · Kg'}
                      </span>
                    );
                  })}
                </div>
              )}
            {confirmBooking.MaCodeKhuyenMai && (
              <div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-ink">
                  <Tag aria-hidden="true" className="h-3 w-3" />
                  {confirmBooking.MaCodeKhuyenMai}
                </span>
              </div>
            )}
            {(confirmBooking.GhiChuSach ?? confirmBooking.GhiChu) && (
              <div className="text-slate-600">
                Ghi chú: {confirmBooking.GhiChuSach ?? confirmBooking.GhiChu}
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">Dịch vụ tạo đơn *</span>
            <button
              type="button"
              onClick={addBookingItem}
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              <Plus aria-hidden="true" className="h-3.5 w-3.5" />
              Thêm dịch vụ
            </button>
          </div>
          {bookingForm.items.map((row, idx) => {
            const svc = services.find((s) => s.MaDichVu === row.maDichVu);
            const isPiece = svc?.DonViTinh === 'Chiếc';
            return (
              <div key={idx} className="space-y-1">
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Dịch vụ dòng ${idx + 1}`}
                    value={row.maDichVu}
                    onChange={(e) => updateBookingItem(idx, { maDichVu: e.target.value })}
                    className="evo-input min-w-0 flex-1 text-base sm:text-sm"
                  >
                    {services.map((s) => (
                      <option key={s.MaDichVu} value={s.MaDichVu}>
                        {s.TenDichVu} ({formatCurrency(s.DonGiaNiemYet)}/{s.DonViTinh})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    aria-label={`Số lượng dòng ${idx + 1}`}
                    step={isPiece ? '1' : '0.1'}
                    min={isPiece ? '1' : '0'}
                    value={row.soLuong}
                    onChange={(e) => updateBookingItem(idx, { soLuong: e.target.value })}
                    className="evo-input w-20 text-base sm:text-sm tabular-nums"
                  />
                  <span className="w-10 shrink-0 text-[11px] font-semibold text-slate-500">
                    {isPiece ? 'chiếc' : 'kg'}
                  </span>
                  {bookingForm.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeBookingItem(idx)}
                      aria-label={`Xóa dòng dịch vụ ${idx + 1}`}
                      className="evo-icon-btn h-8 w-8 min-h-0 min-w-0 p-0 text-danger-ink"
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {svc && !isPiece && Number(row.soLuong) <= 0 && (
                  <p className="text-[11px] text-slate-500">
                    Kg = 0: chờ cân chính xác sau khi giặt (mã giảm giá sẽ tự áp dụng sau khi cân).
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div>
          <label htmlFor="bk-voucher" className="mb-1 block text-xs font-bold text-slate-700">
            Mã giảm giá khách chọn
          </label>
          <div className="flex gap-2">
            <input
              id="bk-voucher"
              type="text"
              maxLength={30}
              value={bookingForm.maCodeKhuyenMai}
              onChange={(e) =>
                setBookingForm({
                  ...bookingForm,
                  maCodeKhuyenMai: e.target.value.toUpperCase(),
                })
              }
              placeholder="Không áp dụng mã"
              className="evo-input min-w-0 flex-1 font-mono text-base sm:text-sm uppercase"
            />
            {bookingForm.maCodeKhuyenMai && (
              <button
                type="button"
                onClick={() => setBookingForm({ ...bookingForm, maCodeKhuyenMai: '' })}
                className="evo-btn-secondary shrink-0 px-3 py-2 text-xs"
              >
                Bỏ mã
              </button>
            )}
          </div>
          {confirmBooking?.MaCodeKhuyenMai &&
            bookingForm.maCodeKhuyenMai === confirmBooking.MaCodeKhuyenMai && (
              <p className="mt-1 text-[11px] text-slate-500">
                Mã khách đã chọn khi đặt lịch — giữ nguyên hoặc xóa nếu không áp dụng.
              </p>
            )}
        </div>

        <div>
          <label htmlFor="bk-due" className="mb-1 block text-xs font-bold text-slate-700">
            Hẹn trả *
          </label>
          <VnDateTimeInput
            id="bk-due"
            value={bookingForm.thoiGianHenTra}
            onChange={(val) => setBookingForm({ ...bookingForm, thoiGianHenTra: val })}
            required
          />
        </div>

        <div>
          <label htmlFor="bk-shipper" className="mb-1 block text-xs font-bold text-slate-700">
            Shipper lấy đồ
          </label>
            <select
            id="bk-shipper"
            value={bookingForm.maShipperLayDo}
            onChange={(e) => setBookingForm({ ...bookingForm, maShipperLayDo: e.target.value })}
            className="evo-input text-base sm:text-sm"
          >
            <option value="">Chưa phân công</option>
            {shippers.map((sh) => (
              <option key={sh.MaNhanVien} value={sh.MaNhanVien}>
                {sh.HoTen} ({sh.MaNhanVien})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="bk-note" className="mb-1 block text-xs font-bold text-slate-700">
            Ghi chú
          </label>
          <input
            id="bk-note"
            type="text"
            maxLength={500}
            value={bookingForm.ghiChu}
            onChange={(e) => setBookingForm({ ...bookingForm, ghiChu: e.target.value })}
            className="evo-input text-base sm:text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmBooking(null)}
            className="evo-btn-secondary px-4 py-2 text-sm"
          >
            Hủy
          </button>
          <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
            {saving ? 'Đang xử lý…' : 'Xác nhận & Tạo đơn'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
