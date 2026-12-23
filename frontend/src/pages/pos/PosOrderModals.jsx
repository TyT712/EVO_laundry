import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import ReceiptPrintModal from '../../components/ReceiptPrintModal';
import { formatCurrency } from '../../utils/format';

export default function PosOrderModals({
  detail,
  payOpen,
  setPayOpen,
  payMethod,
  setPayMethod,
  diemSuDung,
  setDiemSuDung,
  traDoNgay,
  setTraDoNgay,
  handlePay,
  delOpen,
  setDelOpen,
  delForm,
  setDelForm,
  shippers,
  handleCreateDelivery,
  incOpen,
  setIncOpen,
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
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Thu tiền đơn giặt" maxWidth="max-w-md">
        {ord && (
          <form onSubmit={handlePay} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {['Tiền mặt', 'Chuyển khoản'].map((m) => (
                <button
                  key={m}
                  type="button"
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
                  <span className="font-semibold text-slate-700">Đổi điểm (bội số 100)</span>
                  <span className="text-slate-600 tabular-nums">
                    Hiện có: <strong>{ord.DiemTichLuyHienTai}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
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
              <button type="button" onClick={() => setPayOpen(false)} className="evo-btn-secondary">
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
      <Modal open={delOpen} onClose={() => setDelOpen(false)} title="Tạo lượt giao nhận" maxWidth="max-w-md">
        <form onSubmit={handleCreateDelivery} className="space-y-3">
          <select
            value={delForm.loaiLuot}
            onChange={(e) => setDelForm((f) => ({ ...f, loaiLuot: e.target.value }))}
            className="evo-input"
          >
            <option value="Lấy đồ tận nơi">Lấy đồ tận nơi</option>
            <option value="Giao trả tận nơi">Giao trả tận nơi</option>
          </select>
          <input
            type="text"
            required
            placeholder="Địa chỉ tại TP. Huế"
            value={delForm.diaChiLayGiao}
            onChange={(e) => setDelForm((f) => ({ ...f, diaChiLayGiao: e.target.value }))}
            className="evo-input"
          />
          <input
            type="tel"
            required
            placeholder="Số điện thoại nhận"
            value={delForm.soDienThoaiNhan}
            onChange={(e) => setDelForm((f) => ({ ...f, soDienThoaiNhan: e.target.value }))}
            className="evo-input"
          />
          <select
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
            <button type="button" onClick={() => setDelOpen(false)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Tạo lượt
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Báo sự cố */}
      <Modal open={incOpen} onClose={() => setIncOpen(false)} title="Lập hồ sơ sự cố" maxWidth="max-w-md">
        <form onSubmit={handleCreateIncident} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Hạng mục hư hỏng"
            value={incForm.hangMucHuHong}
            onChange={(e) => setIncForm((f) => ({ ...f, hangMucHuHong: e.target.value }))}
            className="evo-input"
          />
          <textarea
            rows={2}
            required
            placeholder="Nguyên nhân"
            value={incForm.moTaNguyenNhan}
            onChange={(e) => setIncForm((f) => ({ ...f, moTaNguyenNhan: e.target.value }))}
            className="evo-input"
          />
          <MoneyInput
            value={incForm.mucTienBoiThuong}
            onChange={(v) => setIncForm((f) => ({ ...f, mucTienBoiThuong: v }))}
            placeholder="Mức tiền đề xuất (VNĐ)"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setIncOpen(false)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Gửi duyệt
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
