import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import ReceiptPrintModal from '../../components/ReceiptPrintModal';
import { formatCurrency } from '../../utils/format';

export default function PosOrderModals({
  detail,
  payOpen,
  setPayOpen,
  payError = '',
  onClearPayError,
  payMethod,
  setPayMethod,
  diemSuDung,
  setDiemSuDung,
  traDoNgay,
  setTraDoNgay,
  handlePay,
  delOpen,
  setDelOpen,
  delError = '',
  onClearDelError,
  delForm,
  setDelForm,
  shippers,
  handleCreateDelivery,
  incOpen,
  setIncOpen,
  incError = '',
  onClearIncError,
  incForm,
  setIncForm,
  handleCreateIncident,
  printOpen,
  setPrintOpen,
  busy,
}) {
  const ord = detail?.order;
  const canRedeemPoints =
    ord && !ord.LaKhachVangLai && ord.LoaiKhachHang === 'Cá nhân' && Number(ord.DiemTichLuyHienTai) >= 100;
  const maxRedeemPoints = canRedeemPoints
    ? Math.floor(
        Math.min(
          Number(ord.DiemTichLuyHienTai),
          Math.floor(Number(ord.TongTienThanhToan) / 10)
        ) / 100
      ) * 100
    : 0;
  const payPreview = ord
    ? Math.max(0, Number(ord.TongTienThanhToan) - (Number(diemSuDung) || 0) * 10)
    : 0;

  return (
    <>
      {/* Modal Thanh toán */}
      <Modal
        open={payOpen}
        onClose={() => !busy && setPayOpen(false)}
        closeDisabled={busy}
        title="Thu tiền đơn giặt"
        error={payError}
        onClearError={onClearPayError}
        maxWidth="max-w-md"
      >
        {ord && (
          <form onSubmit={handlePay} className="space-y-4">
            <div role="group" aria-label="Phương thức thanh toán" className="grid grid-cols-2 gap-2">
              {['Tiền mặt', 'Chuyển khoản'].map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={payMethod === m}
                  onClick={() => setPayMethod(m)}
                  className={`rounded-xl border py-2.5 text-sm font-semibold cursor-pointer ${
                    payMethod === m
                      ? 'border-primary bg-sky-50 text-primary'
                      : 'border-border-subtle bg-white text-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {canRedeemPoints && (
              <div className="rounded-xl border border-border-subtle p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="pos-pay-points" className="font-semibold text-slate-700">
                    Đổi điểm (bội số 100)
                  </label>
                  <span className="text-slate-600 tabular-nums">
                    Hiện có: <strong>{Number(ord.DiemTichLuyHienTai || 0).toLocaleString('vi-VN')} điểm</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="pos-pay-points"
                    type="number"
                    min="0"
                    max={maxRedeemPoints}
                    step="100"
                    value={diemSuDung}
                    onChange={(e) => setDiemSuDung(Math.max(0, Number(e.target.value) || 0))}
                    className="evo-input tabular-nums"
                  />
                  <span className="text-xs font-bold text-emerald-ink tabular-nums whitespace-nowrap">
                    -{formatCurrency((Number(diemSuDung) || 0) * 10)}
                  </span>
                </div>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={traDoNgay}
                onChange={(e) => setTraDoNgay(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary"
              />
              <span>Trả đồ ngay</span>
            </label>

            <div className="flex items-center justify-between rounded-xl bg-surface-subtle px-4 py-3">
              <span className="text-sm font-semibold text-slate-700">Thực thu</span>
              <span className="text-lg font-extrabold text-primary tabular-nums">
                {formatCurrency(payPreview)}
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setPayOpen(false)} className="evo-btn-secondary">
                Đóng
              </button>
              <button type="submit" disabled={busy} className="evo-btn-gradient">
                {busy ? 'Đang xử lý…' : 'Xác nhận thu tiền'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Tạo giao nhận */}
      <Modal
        open={delOpen}
        onClose={() => !busy && setDelOpen(false)}
        closeDisabled={busy}
        title="Tạo lượt giao nhận"
        error={delError}
        onClearError={onClearDelError}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateDelivery} className="space-y-3">
          <div>
            <label htmlFor="pos-del-type" className="mb-1 block text-xs font-bold text-slate-700">
              Loại lượt *
            </label>
            <select
              id="pos-del-type"
              value={delForm.loaiLuot}
              onChange={(e) => setDelForm((f) => ({ ...f, loaiLuot: e.target.value }))}
              className="evo-input"
            >
              <option value="Lấy đồ tận nơi">Lấy đồ tận nơi</option>
              <option value="Giao trả tận nơi">Giao trả tận nơi</option>
            </select>
          </div>
          <div>
            <label htmlFor="pos-del-addr" className="mb-1 block text-xs font-bold text-slate-700">
              Địa chỉ tại TP. Huế *
            </label>
            <input
              id="pos-del-addr"
              type="text"
              required
              maxLength={255}
              placeholder="VD: 42 Lê Lợi, TP. Huế"
              value={delForm.diaChiLayGiao}
              onChange={(e) => setDelForm((f) => ({ ...f, diaChiLayGiao: e.target.value }))}
              className="evo-input"
            />
          </div>
          <div>
            <label htmlFor="pos-del-phone" className="mb-1 block text-xs font-bold text-slate-700">
              Số điện thoại nhận *
            </label>
            <input
              id="pos-del-phone"
              type="tel"
              required
              maxLength={15}
              placeholder="0905xxxxxx"
              value={delForm.soDienThoaiNhan}
              onChange={(e) => setDelForm((f) => ({ ...f, soDienThoaiNhan: e.target.value }))}
              className="evo-input tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="pos-del-shipper" className="mb-1 block text-xs font-bold text-slate-700">
              Shipper phụ trách
            </label>
            <select
              id="pos-del-shipper"
              value={delForm.maNhanVienShipper}
              onChange={(e) => setDelForm((f) => ({ ...f, maNhanVienShipper: e.target.value }))}
              className="evo-input"
            >
              <option value="">Chờ điều phối</option>
              {shippers.map((s) => (
                <option key={s.MaNhanVien} value={s.MaNhanVien}>
                  {s.HoTen}
                </option>
              ))}
            </select>
          </div>
          {delForm.loaiLuot === 'Giao trả tận nơi' && (
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={delForm.thuHoTienDon}
                onChange={(e) => setDelForm((f) => ({ ...f, thuHoTienDon: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-primary"
              />
              <span>Thu hộ COD</span>
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setDelOpen(false)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              {busy ? 'Đang tạo…' : 'Tạo lượt'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Báo sự cố */}
      <Modal
        open={incOpen}
        onClose={() => !busy && setIncOpen(false)}
        closeDisabled={busy}
        title="Lập hồ sơ sự cố"
        error={incError}
        onClearError={onClearIncError}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateIncident} className="space-y-3">
          <div>
            <label htmlFor="pos-inc-item" className="mb-1 block text-xs font-bold text-slate-700">
              Hạng mục hư hỏng *
            </label>
            <input
              id="pos-inc-item"
              type="text"
              required
              maxLength={100}
              placeholder="VD: Áo sơ mi trắng bị lem màu"
              value={incForm.hangMucHuHong}
              onChange={(e) => setIncForm((f) => ({ ...f, hangMucHuHong: e.target.value }))}
              className="evo-input"
            />
          </div>
          <div>
            <label htmlFor="pos-inc-reason" className="mb-1 block text-xs font-bold text-slate-700">
              Nguyên nhân *
            </label>
            <textarea
              id="pos-inc-reason"
              rows={2}
              required
              maxLength={500}
              placeholder="Mô tả chi tiết nguyên nhân sự cố"
              value={incForm.moTaNguyenNhan}
              onChange={(e) => setIncForm((f) => ({ ...f, moTaNguyenNhan: e.target.value }))}
              className="evo-input"
            />
          </div>
          <div>
            <label htmlFor="pos-inc-amount" className="mb-1 block text-xs font-bold text-slate-700">
              Mức tiền đề xuất (VNĐ)
            </label>
            <MoneyInput
              id="pos-inc-amount"
              aria-describedby="pos-inc-amount-hint"
              value={incForm.mucTienBoiThuong}
              onChange={(v) => setIncForm((f) => ({ ...f, mucTienBoiThuong: v }))}
              placeholder="0"
            />
            <p id="pos-inc-amount-hint" className="mt-1 text-[11px] text-slate-500">
              Mức bồi thường tích lũy tối đa bằng 10 lần tổng tiền dịch vụ của đơn
              {ord ? ` (${formatCurrency(Number(ord.TongTienDichVu || 0) * 10)})` : ''}.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setIncOpen(false)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              {busy ? 'Đang gửi…' : 'Gửi duyệt'}
            </button>
          </div>
        </form>
      </Modal>

      <ReceiptPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        order={ord}
        items={detail?.items || []}
        deliveries={detail?.deliveries || []}
      />
    </>
  );
}
