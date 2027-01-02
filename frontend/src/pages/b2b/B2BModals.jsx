import { useEffect, useState } from 'react';
import { Eye, Loader2, Printer, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import VnDateTimeInput from '../../components/VnDateTimeInput';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format';

export { default as B2BContractModal } from './B2BContractModal';

export default function B2BModals({
  orderModalContract,
  setOrderModalContract,
  orderError = '',
  onClearOrderError,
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
  stmtError = '',
  onClearStmtError,
  stmtForm,
  setStmtForm,
  handleCloseStatement,
  payStmt,
  setPayStmt,
  payError = '',
  onClearPayError,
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
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [previewData, setPreviewData] = useState(null);

  useEffect(() => {
    setPreviewLoading(false);
    setPreviewError('');
    setPreviewData(null);
  }, [closeStmtContract?.MaHopDong, stmtForm?.tuNgay, stmtForm?.denNgay]);

  const handlePreviewStatement = async () => {
    const maHopDong = closeStmtContract?.MaHopDong;
    if (!maHopDong) return;
    if (!stmtForm?.tuNgay || !stmtForm?.denNgay) {
      setPreviewError('Vui lòng chọn đủ Từ ngày và Đến ngày.');
      return;
    }
    if (stmtForm.denNgay < stmtForm.tuNgay) {
      setPreviewError('Đến ngày phải sau hoặc bằng Từ ngày.');
      return;
    }
    setPreviewLoading(true);
    setPreviewError('');
    try {
      const data = await api.get(
        `/b2b/contracts/${encodeURIComponent(maHopDong)}/statements/preview`,
        {
          params: { tuNgay: stmtForm.tuNgay, denNgay: stmtForm.denNgay },
          forceRefresh: true,
        }
      );
      setPreviewData(data || null);
    } catch (err) {
      setPreviewData(null);
      setPreviewError(getErrorMessage(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  const previewSummary = previewData?.summary || {};
  const previewEligible = Array.isArray(previewData?.eligible) ? previewData.eligible : [];
  const previewExcluded = Array.isArray(previewData?.excluded) ? previewData.excluded : [];

  return (
    <>
      {/* Modal Lập đơn B2B */}
      <Modal
        open={Boolean(orderModalContract)}
        onClose={() => !saving && setOrderModalContract(null)}
        closeDisabled={saving}
        title={orderModalContract ? `Lập đơn B2B — ${orderModalContract.TenDonVi}` : ''}
        error={orderError}
        onClearError={onClearOrderError}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateB2BOrder} className="space-y-3.5">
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
              <span className="text-xs font-bold text-slate-700">Dịch vụ</span>
              <button
                type="button"
                onClick={() =>
                  setOrderItems((prev) => [
                    ...prev,
                    { maDichVu: services[0]?.MaDichVu || 'DV_AQ_GS', soLuong: '5' },
                  ])
                }
                className="text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                + Thêm dòng
              </button>
            </div>
            {orderItems.map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  aria-label={`Dịch vụ B2B dòng ${idx + 1}`}
                  value={row.maDichVu}
                  onChange={(e) =>
                    setOrderItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, maDichVu: e.target.value } : x))
                    )
                  }
                  className="evo-input flex-1 text-base sm:text-sm"
                >
                  {services.map((s) => (
                    <option key={s.MaDichVu} value={s.MaDichVu}>
                      {s.TenDichVu} ({formatCurrency(s.DonGiaNiemYet)}/{s.DonViTinh})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  aria-label={`Số lượng B2B dòng ${idx + 1}`}
                  step="0.1"
                  min="0"
                  value={row.soLuong}
                  onChange={(e) =>
                    setOrderItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, soLuong: e.target.value } : x))
                    )
                  }
                  className="evo-input w-24 text-base sm:text-sm tabular-nums"
                />
                {orderItems.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Xóa dòng dịch vụ ${idx + 1}`}
                    onClick={() => setOrderItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="evo-icon-btn text-danger-ink"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="b2b-order-due" className="mb-1 block text-xs font-bold text-slate-700">
                Hẹn trả *
              </label>
              <VnDateTimeInput
                id="b2b-order-due"
                value={orderDue}
                onChange={setOrderDue}
                required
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
                    className="font-bold underline hover:no-underline cursor-pointer"
                  >
                    Áp dụng lại
                  </button>
                </div>
              )}
            </div>
            <div>
              <label htmlFor="b2b-order-note" className="mb-1 block text-xs font-bold text-slate-700">
                Ghi chú
              </label>
              <input
                id="b2b-order-note"
                type="text"
                maxLength={500}
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                className="evo-input text-base sm:text-sm"
              />
            </div>
          </div>

          {isOwner && (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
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
              {saving ? 'Đang tạo…' : 'Tạo đơn B2B'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Chốt bảng kê */}
      <Modal
        open={Boolean(closeStmtContract)}
        onClose={() => !saving && setCloseStmtContract(null)}
        closeDisabled={saving}
        title={closeStmtContract ? `Chốt bảng kê — ${closeStmtContract.TenDonVi}` : ''}
        error={stmtError}
        onClearError={onClearStmtError}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCloseStatement} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="b2b-stmt-from" className="mb-1 block text-xs font-bold text-slate-700">
                Từ ngày *
              </label>
              <input
                id="b2b-stmt-from"
                type="date"
                required
                value={stmtForm.tuNgay}
                onChange={(e) => setStmtForm({ ...stmtForm, tuNgay: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="b2b-stmt-to" className="mb-1 block text-xs font-bold text-slate-700">
                Đến ngày *
              </label>
              <input
                id="b2b-stmt-to"
                type="date"
                required
                min={stmtForm.tuNgay || undefined}
                value={stmtForm.denNgay}
                onChange={(e) => setStmtForm({ ...stmtForm, denNgay: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={previewLoading || saving}
              onClick={handlePreviewStatement}
              className="evo-btn-secondary px-3 py-2 text-xs"
            >
              {previewLoading ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : (
                <Eye aria-hidden="true" className="h-4 w-4" />
              )}
              {previewLoading ? 'Đang xem trước…' : 'Xem trước đơn (Dry-run)'}
            </button>

            {previewError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-danger-ink">
                {previewError}
              </p>
            )}

            {previewData && (
              <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-subtle p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-border-subtle bg-white px-3 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">Hợp lệ</p>
                    <p className="text-sm font-extrabold text-emerald-ink tabular-nums">
                      {previewSummary.eligibleCount ?? previewEligible.length} đơn
                    </p>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-white px-3 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">Bị loại</p>
                    <p className="text-sm font-extrabold text-amber-ink tabular-nums">
                      {previewSummary.excludedCount ?? previewExcluded.length} đơn
                    </p>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-white px-3 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Tổng dự kiến sau chiết khấu
                    </p>
                    <p className="text-sm font-extrabold text-primary tabular-nums">
                      {formatCurrency(previewSummary.tongPhaiThuDuKien ?? 0)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
                  <span>
                    Trước chiết khấu:{' '}
                    <strong className="tabular-nums text-ink">
                      {formatCurrency(previewSummary.tongTruocChietKhau ?? 0)}
                    </strong>
                  </span>
                  <span>
                    Chiết khấu:{' '}
                    <strong className="tabular-nums text-ink">
                      {formatCurrency(previewSummary.soTienChietKhau ?? 0)}
                    </strong>
                  </span>
                </div>

                <div>
                  <p className="mb-1 text-xs font-bold text-ink">
                    Đơn hợp lệ ({previewEligible.length})
                  </p>
                  <div className="max-h-56 overflow-auto rounded-lg border border-border-subtle bg-white">
                    <table className="w-full text-left text-[11px]">
                      <thead className="sticky top-0 border-b border-border-subtle bg-surface-subtle font-bold uppercase text-slate-500">
                        <tr>
                          <th className="px-2 py-1.5 whitespace-nowrap">Mã đơn</th>
                          <th className="px-2 py-1.5 whitespace-nowrap">Thời điểm</th>
                          <th className="px-2 py-1.5 text-right whitespace-nowrap">Tổng TT</th>
                          <th className="px-2 py-1.5 text-right whitespace-nowrap">Chiết khấu</th>
                          <th className="px-2 py-1.5 text-right whitespace-nowrap">Sau CK</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle">
                        {previewEligible.map((order) => (
                          <tr key={order.MaDonGiat}>
                            <td className="px-2 py-1.5 font-mono font-semibold whitespace-nowrap">
                              {order.MaDonGiat}
                            </td>
                            <td className="px-2 py-1.5 tabular-nums whitespace-nowrap">
                              {formatDateTime(order.ThoiDiemTao)}
                            </td>
                            <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                              {formatCurrency(order.TongTienThanhToan)}
                            </td>
                            <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                              {formatCurrency(order.ChietKhauDuKien)}
                            </td>
                            <td className="px-2 py-1.5 text-right font-bold tabular-nums whitespace-nowrap">
                              {formatCurrency(order.ThanhTienSauChietKhau)}
                            </td>
                          </tr>
                        ))}
                        {previewEligible.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-2 py-4 text-center text-slate-500">
                              Không có đơn hợp lệ trong kỳ này.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {previewExcluded.length > 0 && (
                  <div>
                    <p className="mb-1 text-xs font-bold text-amber-ink">
                      Đơn bị loại ({previewExcluded.length})
                    </p>
                    <ul className="max-h-44 space-y-1.5 overflow-auto rounded-lg border border-amber-200 bg-amber-50/80 p-2">
                      {previewExcluded.map((order, idx) => (
                        <li
                          key={`${order.MaDonGiat}-${idx}`}
                          className="rounded-lg border border-amber-200 bg-white/80 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-ink">{order.MaDonGiat}</span>
                            <span className="text-slate-600">
                              {order.TrangThaiDon}
                              {order.TrangThaiThanhToan ? ` · ${order.TrangThaiThanhToan}` : ''}
                            </span>
                            {order.MaBangKeDaThuoc && (
                              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                {order.MaBangKeDaThuoc}
                              </span>
                            )}
                            <span className="ml-auto font-bold tabular-nums text-ink">
                              {formatCurrency(order.TongTienThanhToan)}
                            </span>
                          </div>
                          <p className="mt-0.5 font-semibold text-amber-ink">
                            Lý do loại: {order.LyDoLoai}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
          <div>
            <label htmlFor="b2b-stmt-due" className="mb-1 block text-xs font-bold text-slate-700">
              Hạn thanh toán *
            </label>
            <input
              id="b2b-stmt-due"
              type="date"
              required
              value={stmtForm.hanThanhToan}
              onChange={(e) => setStmtForm({ ...stmtForm, hanThanhToan: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="b2b-stmt-note" className="mb-1 block text-xs font-bold text-slate-700">
              Ghi chú
            </label>
            <input
              id="b2b-stmt-note"
              type="text"
              maxLength={255}
              value={stmtForm.ghiChu}
              onChange={(e) => setStmtForm({ ...stmtForm, ghiChu: e.target.value })}
              className="evo-input text-base sm:text-sm"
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
              {saving ? 'Đang chốt…' : 'Chốt bảng kê'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Thanh toán bảng kê */}
      <Modal
        open={Boolean(payStmt)}
        onClose={() => !saving && setPayStmt(null)}
        closeDisabled={saving}
        title={payStmt ? `Tất toán ${payStmt.MaBangKe}` : ''}
        error={payError}
        onClearError={onClearPayError}
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePayStatement} className="space-y-3.5">
          {payStmt && (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3.5 space-y-1 text-sm">
              <div className="font-bold text-ink">{payStmt.TenDonVi}</div>
              <div className="text-lg font-extrabold text-primary tabular-nums">
                {formatCurrency(payStmt.TongPhaiThu)}
              </div>
            </div>
          )}

          <div>
            <span className="mb-1 block text-xs font-bold text-slate-700">Phương thức</span>
            <div role="group" aria-label="Phương thức thanh toán bảng kê" className="grid grid-cols-2 gap-2">
              {['Chuyển khoản', 'Tiền mặt'].map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={payMethod === m}
                  onClick={() => setPayMethod(m)}
                  className={`rounded-xl border py-2.5 text-sm font-bold transition cursor-pointer ${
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
            <label htmlFor="b2b-pay-note" className="mb-1 block text-xs font-bold text-slate-700">
              Ghi chú
            </label>
            <input
              id="b2b-pay-note"
              type="text"
              maxLength={255}
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              className="evo-input text-base sm:text-sm"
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
              {saving ? 'Đang thu…' : 'Xác nhận đã thu'}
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
        bodyClassName=""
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
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border-subtle pb-4">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-surface-subtle p-3.5 text-xs">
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

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-subtle font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-2.5 py-2 whitespace-nowrap">Mã đơn</th>
                    <th className="px-2.5 py-2 whitespace-nowrap">Ngày lập</th>
                    <th className="px-2.5 py-2 text-right whitespace-nowrap">Dịch vụ</th>
                    <th className="px-2.5 py-2 text-right whitespace-nowrap">Giao nhận</th>
                    <th className="px-2.5 py-2 text-right whitespace-nowrap">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {stmtDetail.orders.map((o) => (
                    <tr key={o.MaDonGiat}>
                      <td className="px-2.5 py-2 font-mono font-semibold whitespace-nowrap">{o.MaDonGiat}</td>
                      <td className="px-2.5 py-2 tabular-nums whitespace-nowrap">{formatDateTime(o.ThoiDiemTao)}</td>
                      <td className="px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                        {formatCurrency(o.TongTienDichVu)}
                      </td>
                      <td className="px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                        {formatCurrency(o.TongPhiGiaoNhan)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-bold tabular-nums whitespace-nowrap">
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
                    <td className="px-2.5 py-2.5 text-right text-sm text-primary tabular-nums whitespace-nowrap">
                      {formatCurrency(stmtDetail.statement.TongPhaiThu)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
