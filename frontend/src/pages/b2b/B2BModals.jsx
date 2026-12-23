import { Printer, Trash2 } from 'lucide-react';
import Modal from '../../components/Modal';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format';

export { default as B2BContractModal } from './B2BContractModal';

export default function B2BModals({
  orderModalContract,
  setOrderModalContract,
  orderItems,
  setOrderItems,
  orderDue,
  setOrderDue,
  orderNote,
  setOrderNote,
  overrideCredit,
  setOverrideCredit,
  isOwner,
  services,
  handleCreateB2BOrder,
  closeStmtContract,
  setCloseStmtContract,
  stmtForm,
  setStmtForm,
  handleCloseStatement,
  payStmt,
  setPayStmt,
  payMethod,
  setPayMethod,
  payNote,
  setPayNote,
  handlePayStatement,
  stmtDetail,
  setStmtDetail,
  saving,
  suggestOrderDueFromFixedTime,
}) {
  return (
    <>
      {/* Modal Lập đơn B2B */}
      <Modal
        open={Boolean(orderModalContract)}
        onClose={() => !saving && setOrderModalContract(null)}
        title={orderModalContract ? `Lập đơn B2B — ${orderModalContract.TenDonVi}` : ''}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateB2BOrder} className="p-5 space-y-3.5">
          {orderModalContract && (
            <div className="flex flex-wrap gap-4 rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-xs">
              <span>
                Chiết khấu: <strong className="text-emerald-ink">{orderModalContract.TyLeChietKhau}%</strong>
              </span>
              <span>
                Hạn mức còn:{' '}
                <strong className="tabular-nums">
                  {formatCurrency(orderModalContract.HanMucConLai)}
                </strong>
              </span>
              {orderModalContract.GioGiaoCoDinh && (
                <span className="font-semibold text-amber-ink tabular-nums">
                  Giờ giao cố định: {orderModalContract.GioGiaoCoDinh}
                </span>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">Dịch vụ</label>
              <button
                type="button"
                onClick={() =>
                  setOrderItems((prev) => [
                    ...prev,
                    { maDichVu: services[0]?.MaDichVu || 'DV_AQ_GS', soLuong: '5' },
                  ])
                }
                className="text-xs font-bold text-primary hover:underline"
              >
                + Thêm dòng
              </button>
            </div>
            {orderItems.map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={row.maDichVu}
                  onChange={(e) =>
                    setOrderItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, maDichVu: e.target.value } : x))
                    )
                  }
                  className="evo-input flex-1 text-sm"
                >
                  {services.map((s) => (
                    <option key={s.MaDichVu} value={s.MaDichVu}>
                      {s.TenDichVu} ({formatCurrency(s.DonGiaNiemYet)}/{s.DonViTinh})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={row.soLuong}
                  onChange={(e) =>
                    setOrderItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, soLuong: e.target.value } : x))
                    )
                  }
                  className="evo-input w-24 text-sm tabular-nums"
                />
                {orderItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setOrderItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="evo-icon-btn text-danger-ink"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Hẹn trả *</label>
              <input
                type="datetime-local"
                required
                value={orderDue}
                onChange={(e) => setOrderDue(e.target.value)}
                className="evo-input text-sm tabular-nums"
              />
              {orderModalContract?.GioGiaoCoDinh && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-amber-ink">
                  <span className="tabular-nums">
                    Gợi ý theo giờ giao cố định {orderModalContract.GioGiaoCoDinh}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOrderDue(suggestOrderDueFromFixedTime(orderModalContract.GioGiaoCoDinh))
                    }
                    className="font-bold underline hover:no-underline"
                  >
                    Áp dụng lại
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
              <input
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                className="evo-input text-sm"
              />
            </div>
          </div>

          {isOwner && (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={overrideCredit}
                onChange={(e) => setOverrideCredit(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Duyệt vượt hạn mức công nợ
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setOrderModalContract(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang tạo...' : 'Tạo đơn B2B'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Chốt bảng kê */}
      <Modal
        open={Boolean(closeStmtContract)}
        onClose={() => !saving && setCloseStmtContract(null)}
        title={closeStmtContract ? `Chốt bảng kê — ${closeStmtContract.TenDonVi}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCloseStatement} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Từ ngày *</label>
              <input
                type="date"
                required
                value={stmtForm.tuNgay}
                onChange={(e) => setStmtForm({ ...stmtForm, tuNgay: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đến ngày *</label>
              <input
                type="date"
                required
                value={stmtForm.denNgay}
                onChange={(e) => setStmtForm({ ...stmtForm, denNgay: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Hạn thanh toán *</label>
            <input
              type="date"
              required
              value={stmtForm.hanThanhToan}
              onChange={(e) => setStmtForm({ ...stmtForm, hanThanhToan: e.target.value })}
              className="evo-input text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={stmtForm.ghiChu}
              onChange={(e) => setStmtForm({ ...stmtForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setCloseStmtContract(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang chốt...' : 'Chốt bảng kê'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Thanh toán bảng kê */}
      <Modal
        open={Boolean(payStmt)}
        onClose={() => !saving && setPayStmt(null)}
        title={payStmt ? `Tất toán ${payStmt.MaBangKe}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePayStatement} className="p-5 space-y-3.5">
          {payStmt && (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3.5 space-y-1 text-sm">
              <div className="font-bold text-ink">{payStmt.TenDonVi}</div>
              <div className="text-lg font-extrabold text-primary tabular-nums">
                {formatCurrency(payStmt.TongPhaiThu)}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Phương thức</label>
            <div className="grid grid-cols-2 gap-2">
              {['Chuyển khoản', 'Tiền mặt'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`rounded-xl border py-2.5 text-sm font-bold transition ${
                    payMethod === m
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border-subtle bg-white text-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              className="evo-input text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setPayStmt(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang thu...' : 'Xác nhận đã thu'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Chi tiết & In bảng kê A4 */}
      <Modal
        open={Boolean(stmtDetail)}
        onClose={() => setStmtDetail(null)}
        title={stmtDetail ? `Bảng kê ${stmtDetail.statement.MaBangKe}` : ''}
        maxWidth="max-w-3xl"
        headerRight={
          <button
            type="button"
            onClick={() => window.print()}
            className="evo-btn-primary px-3 py-1.5 text-xs no-print"
          >
            <Printer aria-hidden="true" className="h-4 w-4" />
            In A4
          </button>
        }
      >
        {stmtDetail && (
          <div className="print-area p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-border-subtle pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-ink">EVO LAUNDRY — TP. HUẾ</h3>
                <p className="text-xs text-slate-600">BẢNG KÊ ĐỐI SOÁT CÔNG NỢ B2B</p>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="font-mono font-bold text-primary">
                  {stmtDetail.statement.MaBangKe}
                </div>
                <div>Hợp đồng: {stmtDetail.statement.SoHopDong}</div>
                <div>
                  Kỳ: {formatDate(stmtDetail.statement.TuNgay)} –{' '}
                  {formatDate(stmtDetail.statement.DenNgay)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-subtle p-3.5 text-xs">
              <div>
                <span className="text-slate-500">Đơn vị:</span>{' '}
                <strong className="text-ink">{stmtDetail.statement.TenDonVi}</strong>
              </div>
              <div>
                <span className="text-slate-500">Hạn thanh toán:</span>{' '}
                <strong className="tabular-nums">
                  {formatDate(stmtDetail.statement.HanThanhToan)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Trạng thái:</span>{' '}
                <strong>{stmtDetail.statement.TrangThaiThanhToan}</strong>
              </div>
              <div>
                <span className="text-slate-500">Tổng phải thu:</span>{' '}
                <strong className="text-primary tabular-nums">
                  {formatCurrency(stmtDetail.statement.TongPhaiThu)}
                </strong>
              </div>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="border-b border-border-subtle bg-surface-subtle font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-2.5 py-2">Mã đơn</th>
                  <th className="px-2.5 py-2">Ngày lập</th>
                  <th className="px-2.5 py-2 text-right">Dịch vụ</th>
                  <th className="px-2.5 py-2 text-right">Giao nhận</th>
                  <th className="px-2.5 py-2 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {stmtDetail.orders.map((o) => (
                  <tr key={o.MaDonGiat}>
                    <td className="px-2.5 py-2 font-mono font-semibold">{o.MaDonGiat}</td>
                    <td className="px-2.5 py-2 tabular-nums">{formatDateTime(o.ThoiDiemTao)}</td>
                    <td className="px-2.5 py-2 text-right tabular-nums">
                      {formatCurrency(o.TongTienDichVu)}
                    </td>
                    <td className="px-2.5 py-2 text-right tabular-nums">
                      {formatCurrency(o.TongPhiGiaoNhan)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-bold tabular-nums">
                      {formatCurrency(o.TongTienThanhToan)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-300 font-extrabold">
                <tr>
                  <td colSpan={4} className="px-2.5 py-2.5 text-right">
                    TỔNG CỘNG
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-sm text-primary tabular-nums">
                    {formatCurrency(stmtDetail.statement.TongPhaiThu)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Modal>
    </>
  );
}
