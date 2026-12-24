import { CalendarClock, Star } from 'lucide-react';
import StatusBanner from '../../components/StatusBanner';
import Modal from '../../components/Modal';
import { formatCurrency, formatDateTime, getHueDateString, getOrderStatusBadge, getPaymentStatusBadge } from '../../utils/format';
import { TrackingForm } from './portalShared';

export default function PortalTrackTab({
  trackCode,
  setTrackCode,
  submitTrackingCode,
  tracking,
  trackData,
  setReviewOpen,
  setExtOpen,
  setDeliveryOpen,
}) {
  const order = trackData?.order;
  const daysInStore = order?.ThoiDiemTao ? (Date.parse(getHueDateString()) - Date.parse(order.ThoiDiemTao.slice(0, 10))) / 86400000 : 0;
  const isStored = order && !order.ThoiDiemTraDo && !['Đã hủy', 'Đã trả hàng'].includes(order.TrangThaiDon);
  const hasActiveReturn = trackData?.deliveries?.some((item) => item.LoaiLuot === 'Giao trả tận nơi' && !['Đã hủy', 'Giao thất bại'].includes(item.TrangThaiGiaoNhan));
  return (
    <div className="space-y-4">
      <TrackingForm
        value={trackCode}
        onChange={setTrackCode}
        onTrack={submitTrackingCode}
        busy={tracking}
      />

      {trackData?.order && (
        <div className="evo-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-3">
            <div>
              <div className="font-mono text-sm font-extrabold text-primary">
                {trackData.order.MaDonGiat}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                Tạo: {formatDateTime(trackData.order.ThoiDiemTao)} · Hẹn trả:{' '}
                {formatDateTime(trackData.order.ThoiGianHenTra)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${getOrderStatusBadge(
                  trackData.order.TrangThaiDon
                )}`}
              >
                {trackData.order.TrangThaiDon}
              </span>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${getPaymentStatusBadge(
                  trackData.order.TrangThaiThanhToan
                )}`}
              >
                {trackData.order.TrangThaiThanhToan}
              </span>
            </div>
          </div>

          {trackData.order.TrangThaiDon !== 'Đã hủy' && <ol className="grid gap-2 text-sm sm:grid-cols-5">
            {['Tiếp nhận', 'Đang giặt', 'Đang sấy/là', 'Chờ trả hàng', 'Đã trả hàng'].map((label, index) => {
              const stage = ['Tiếp nhận', 'Đang giặt', 'Đang sấy/là', 'Chờ trả hàng', 'Đã trả hàng'].indexOf(trackData.order.TrangThaiDon);
              return <li key={label} aria-current={stage === index ? 'step' : undefined} className={stage >= index ? 'rounded-lg bg-sky-100 p-2 font-bold text-primary' : 'rounded-lg bg-canvas p-2'}>{label}</li>;
            })}
          </ol>}
          {trackData.deliveries?.map((item) => <p className="text-sm" key={item.MaYeuCauGiaoNhan || item.LoaiLuot + item.ThoiGianHen}>{item.LoaiLuot} · {item.TrangThaiGiaoNhan} · {formatDateTime(item.ThoiGianHen)}</p>)}
          {isStored && daysInStore >= 10 && <p className="rounded-lg bg-amber-50 p-3 text-amber-ink">Đã lưu tại tiệm {daysInStore} ngày. {order.PhiLuuKhoDuKien > 0 && 'Phí lưu kho dự kiến ' + formatCurrency(order.PhiLuuKhoDuKien)}</p>}
          {trackData.order.GiaHanDenNgay && <p>Hạn lưu kho {formatDateTime(trackData.order.GiaHanDenNgay)}</p>}
          {trackData.order.PhuongThucThanhToan && <p>Phương thức: {trackData.order.PhuongThucThanhToan}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Dịch vụ</th>
                  <th className="px-3 py-2 text-right">SL</th>
                  <th className="px-3 py-2 text-right">Đơn giá</th>
                  <th className="px-3 py-2 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {(trackData.items || []).map((it) => (
                  <tr key={it.MaDichVu}>
                    <td className="px-3 py-2 font-medium text-ink">{it.TenDichVu}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {Number(it.SoLuong) > 0 ? `${it.SoLuong} ${it.DonViTinh}` : 'Chờ cân'}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatCurrency(it.DonGiaApDung)}
                    </td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">
                      {formatCurrency(it.ThanhTien)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-surface-subtle p-4 space-y-1.5 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-600">Tiền dịch vụ</span>
              <span className="font-semibold">
                {formatCurrency(trackData.order.TongTienDichVu)}
              </span>
            </div>
            {trackData.order.TongPhiGiaoNhan > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-600">Phí giao nhận</span>
                <span className="font-semibold">
                  {formatCurrency(trackData.order.TongPhiGiaoNhan)}
                </span>
              </div>
            )}
            {trackData.order.SoTienGiamKhuyenMai > 0 && (
              <div className="flex justify-between text-emerald-ink">
                <span>Khuyến mãi ({trackData.order.MaCodeKhuyenMai})</span>
                <span className="font-semibold">
                  -{formatCurrency(trackData.order.SoTienGiamKhuyenMai)}
                </span>
              </div>
            )}
            {trackData.order.SoTienGiamTuDiem > 0 && (
              <div className="flex justify-between text-emerald-ink">
                <span>Đổi điểm ({trackData.order.DiemSuDung} điểm)</span>
                <span className="font-semibold">
                  -{formatCurrency(trackData.order.SoTienGiamTuDiem)}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t border-border-subtle pt-2 text-base font-extrabold text-primary">
              <span>Tổng thanh toán</span>
              <span>{formatCurrency(trackData.order.TongTienThanhToan)}</span>
            </div>
          </div>

          {trackData.review && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm">
              <div className="font-bold text-amber-700">
                {'★'.repeat(Number(trackData.review.SoSao || 0))} ({trackData.review.SoSao}/5)
              </div>
              {trackData.review.NhanXet && (
                <p className="mt-1 text-slate-700">{trackData.review.NhanXet}</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {isStored && (order.TrangThaiDon === 'Chờ trả hàng' || daysInStore >= 10) && !hasActiveReturn &&
              <button type="button" className="evo-btn-primary" onClick={() => setDeliveryOpen(true)}>Đặt giao trả tận nơi (20.000đ)</button>}
            {trackData.order.TrangThaiDon === 'Đã trả hàng' && !trackData.review && (
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                className="evo-btn-primary px-4 py-2 text-sm"
              >
                <Star aria-hidden="true" className="h-4 w-4" />
                Đánh giá đơn
              </button>
            )}
            {!trackData.order.ThoiDiemTraDo &&
              trackData.order.TrangThaiDon !== 'Đã hủy' && (
                <button
                  type="button"
                  onClick={() => setExtOpen(true)}
                  className="evo-btn-secondary px-4 py-2 text-sm"
                >
                  <CalendarClock aria-hidden="true" className="h-4 w-4" />
                  Gia hạn lưu kho
                </button>
              )}
          </div>
        </div>
      )}
    </div>
  );
}

export function PortalTrackModals({
  reviewOpen,
  setReviewOpen,
  reviewForm,
  setReviewForm,
  handleSubmitReview,
  extOpen,
  setExtOpen,
  extForm,
  setExtForm,
  handleSubmitExtension,
  error,
  busy,
}) {
  return (
    <>
      <Modal open={reviewOpen} onClose={() => !busy && setReviewOpen(false)} title="Đánh giá dịch vụ" maxWidth="max-w-md">
        <form onSubmit={handleSubmitReview} className="p-5 space-y-3.5">
          <StatusBanner type="error" message={error} />
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Số sao</label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  aria-label={n + ' sao'}
                  aria-pressed={reviewForm.soSao === n}
                  type="button"
                  onClick={() => setReviewForm({ ...reviewForm, soSao: n })}
                  className={`flex-1 rounded-xl border py-2 text-lg font-bold transition ${
                    reviewForm.soSao >= n
                      ? 'border-amber-400 bg-amber-50 text-amber-500'
                      : 'border-border-subtle bg-white text-slate-300'
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Nhận xét</label>
            <textarea
              rows={3}
              value={reviewForm.nhanXet}
              onChange={(e) => setReviewForm({ ...reviewForm, nhanXet: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReviewOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary px-4 py-2 text-sm">
              Gửi đánh giá
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={extOpen} onClose={() => !busy && setExtOpen(false)} title="Gia hạn lưu kho" maxWidth="max-w-md">
        <form onSubmit={handleSubmitExtension} className="p-5 space-y-3.5">
          <StatusBanner type="error" message={error} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Từ ngày *</label>
              <input
                type="date"
                required
                value={extForm.tuNgay}
                onChange={(e) => setExtForm({ ...extForm, tuNgay: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đến ngày *</label>
              <input
                type="date"
                required
                value={extForm.denNgay}
                onChange={(e) => setExtForm({ ...extForm, denNgay: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={extForm.ghiChu}
              onChange={(e) => setExtForm({ ...extForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExtOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary px-4 py-2 text-sm">
              Gửi yêu cầu
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
