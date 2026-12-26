import { useId } from 'react';
import { CalendarClock, CreditCard, Star, Truck } from 'lucide-react';
import StatusBanner from '../../components/StatusBanner';
import Modal from '../../components/Modal';
import {
  formatCurrency,
  formatDateTime,
  getHueDateString,
  getOrderStatusBadge,
  getPaymentStatusBadge,
  parseDateYmd,
} from '../../utils/format';
import { TrackingForm } from './portalShared';
import OrderStatusStepper from './OrderStatusStepper';

export default function PortalTrackTab({
  trackCode,
  setTrackCode,
  submitTrackingCode,
  tracking,
  trackData,
  showLabel = false,
  setReviewOpen,
  setExtOpen,
  setDeliveryOpen,
}) {
  const order = trackData?.order;
  const createdYmd = parseDateYmd(order?.ThoiDiemTao);
  const nowYmd = parseDateYmd(getHueDateString());
  const daysInStore =
    createdYmd && nowYmd
      ? Math.max(
          0,
          Math.floor(
            (Date.UTC(nowYmd.year, nowYmd.month - 1, nowYmd.day) -
              Date.UTC(createdYmd.year, createdYmd.month - 1, createdYmd.day)) /
              86400000
          )
        )
      : 0;
  const isStored = order && !order.ThoiDiemTraDo && !['Đã hủy', 'Đã trả hàng'].includes(order.TrangThaiDon);
  const deliveries = trackData?.deliveries || [];
  const hasActiveReturn = deliveries.some(
    (item) => item.LoaiLuot === 'Giao trả tận nơi' && !['Đã hủy', 'Giao thất bại'].includes(item.TrangThaiGiaoNhan)
  );
  const hasMetadata =
    deliveries.length > 0 || Boolean(order?.GiaHanDenNgay) || Boolean(order?.PhuongThucThanhToan);
  const items = trackData?.items || [];
  const safeStars = trackData?.review
    ? Math.max(0, Math.min(5, Math.round(Number(trackData.review.SoSao) || 0)))
    : 0;

  return (
    <div className="space-y-4">
      <TrackingForm
        value={trackCode}
        onChange={setTrackCode}
        onTrack={submitTrackingCode}
        busy={tracking}
        showLabel={showLabel}
      />

      {order && (
        <div className="evo-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-3">
            <div className="min-w-0">
              <div className="font-mono text-sm font-extrabold text-primary wrap-break-word">
                {order.MaDonGiat}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                Tạo: {formatDateTime(order.ThoiDiemTao)} · Hẹn trả:{' '}
                {formatDateTime(order.ThoiGianHenTra)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${order.TrangThaiDon === 'Đã trả hàng'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                  : getOrderStatusBadge(order.TrangThaiDon)}`}
              >
                {order.TrangThaiDon}
              </span>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${getPaymentStatusBadge(
                  order.TrangThaiThanhToan
                )}`}
              >
                {order.TrangThaiThanhToan}
              </span>
            </div>
          </div>

          <OrderStatusStepper status={order.TrangThaiDon} />

          {isStored && daysInStore >= 10 && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-ink tabular-nums">
              Đã lưu tại tiệm {daysInStore} ngày.
              {Number(order.PhiLuuKhoDuKien) > 0 && ` Phí lưu kho dự kiến ${formatCurrency(order.PhiLuuKhoDuKien)}.`}
            </p>
          )}

          {hasMetadata && (
            <dl className="grid gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle/70 p-3.5 text-sm">
              {deliveries.length > 0 && (
                <div className="flex items-start gap-2.5 min-w-0">
                  <Truck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Giao nhận
                    </dt>
                    {deliveries.map((item, idx) => (
                      <dd
                        key={item.MaYeuCauGiaoNhan || `${item.LoaiLuot}-${item.ThoiGianHen}-${idx}`}
                        className="min-w-0 wrap-break-word text-ink tabular-nums"
                      >
                        <span className="font-semibold">{item.LoaiLuot}</span>
                        {' · '}
                        <span className="font-medium text-primary">{item.TrangThaiGiaoNhan}</span>
                        {item.ThoiGianHen ? ` · ${formatDateTime(item.ThoiGianHen)}` : ''}
                      </dd>
                    ))}
                  </div>
                </div>
              )}
              {order.GiaHanDenNgay && (
                <div className="flex items-start gap-2.5 min-w-0">
                  <CalendarClock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Hạn lưu kho
                    </dt>
                    <dd className="min-w-0 wrap-break-word font-medium text-ink tabular-nums">
                      {formatDateTime(order.GiaHanDenNgay)}
                    </dd>
                  </div>
                </div>
              )}
              {order.PhuongThucThanhToan && (
                <div className="flex items-start gap-2.5 min-w-0">
                  <CreditCard aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Phương thức thanh toán
                    </dt>
                    <dd className="min-w-0 wrap-break-word font-medium text-ink">
                      {order.PhuongThucThanhToan}
                    </dd>
                  </div>
                </div>
              )}
            </dl>
          )}

          {/* Mobile stacked service rows (< sm): zero horizontal overflow at 320px-375px */}
          <ul
            aria-label="Danh sách dịch vụ trong đơn"
            className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-white sm:hidden"
          >
            {items.length === 0 ? (
              <li className="px-3.5 py-3 text-center text-xs text-slate-500">
                Chưa có dịch vụ trong đơn.
              </li>
            ) : (
              items.map((it, idx) => {
                const hasQty = Number(it.SoLuong) > 0;
                return (
                  <li
                    key={it.MaChiTiet || it.MaDichVu || idx}
                    className="flex items-start justify-between gap-3 px-3.5 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink wrap-break-word">{it.TenDichVu}</p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {hasQty
                          ? `${it.SoLuong} ${it.DonViTinh} × ${formatCurrency(it.DonGiaApDung)}`
                          : `Chờ cân · ${formatCurrency(it.DonGiaApDung)}`}
                      </p>
                    </div>
                    <span className="shrink-0 font-data font-bold text-primary whitespace-nowrap">
                      {formatCurrency(it.ThanhTien)}
                    </span>
                  </li>
                );
              })
            )}
          </ul>

          {/* Desktop 4-column table (sm+) */}
          <div className="hidden sm:block overflow-x-auto">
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
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-3 text-center text-xs text-slate-500">
                      Chưa có dịch vụ trong đơn.
                    </td>
                  </tr>
                ) : (
                  items.map((it, idx) => (
                    <tr key={it.MaChiTiet || it.MaDichVu || idx}>
                      <td className="px-3 py-2 font-medium text-ink wrap-break-word">{it.TenDichVu}</td>
                      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                        {Number(it.SoLuong) > 0 ? `${it.SoLuong} ${it.DonViTinh}` : 'Chờ cân'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                        {formatCurrency(it.DonGiaApDung)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums whitespace-nowrap">
                        {formatCurrency(it.ThanhTien)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-surface-subtle p-4 space-y-1.5 text-sm tabular-nums">
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 wrap-break-word text-slate-600">Tiền dịch vụ</span>
              <span className="shrink-0 font-semibold whitespace-nowrap">
                {formatCurrency(order.TongTienDichVu)}
              </span>
            </div>
            {order.TongPhiGiaoNhan > 0 && (
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 wrap-break-word text-slate-600">Phí giao nhận</span>
                <span className="shrink-0 font-semibold whitespace-nowrap">
                  {formatCurrency(order.TongPhiGiaoNhan)}
                </span>
              </div>
            )}
            {order.SoTienGiamKhuyenMai > 0 && (
              <div className="flex items-baseline justify-between gap-2 text-emerald-ink">
                <span className="min-w-0 wrap-break-word">
                  Khuyến mãi ({order.MaCodeKhuyenMai})
                </span>
                <span className="shrink-0 font-semibold whitespace-nowrap">
                  -{formatCurrency(order.SoTienGiamKhuyenMai)}
                </span>
              </div>
            )}
            {order.SoTienGiamTuDiem > 0 && (
              <div className="flex items-baseline justify-between gap-2 text-emerald-ink">
                <span className="min-w-0 wrap-break-word">
                  Đổi điểm ({order.DiemSuDung} điểm)
                </span>
                <span className="shrink-0 font-semibold whitespace-nowrap">
                  -{formatCurrency(order.SoTienGiamTuDiem)}
                </span>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-2 border-t border-border-subtle pt-2 text-base font-extrabold text-primary">
              <span className="min-w-0 wrap-break-word">Tổng thanh toán</span>
              <span className="shrink-0 whitespace-nowrap">
                {formatCurrency(order.TongTienThanhToan)}
              </span>
            </div>
          </div>

          {trackData.review && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm">
              <div className="flex items-center gap-1.5 font-bold text-amber-700">
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  {Array.from({ length: safeStars }, (_, idx) => (
                    <Star key={idx} className="h-4 w-4 fill-amber-500 text-amber-500" />
                  ))}
                </span>
                <span className="tabular-nums">({safeStars}/5)</span>
              </div>
              {trackData.review.NhanXet && (
                <p dir="auto" className="mt-1 min-w-0 wrap-break-word text-slate-700">
                  {trackData.review.NhanXet}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {isStored && (order.TrangThaiDon === 'Chờ trả hàng' || daysInStore >= 10) && !hasActiveReturn && (
              <button type="button" className="evo-btn-primary" onClick={() => setDeliveryOpen(true)}>
                Đặt giao trả tận nơi (20.000đ)
              </button>
            )}
            {order.TrangThaiDon === 'Đã trả hàng' && !trackData.review && (
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                className="evo-btn-primary px-4 py-2 text-sm"
              >
                <Star aria-hidden="true" className="h-4 w-4" />
                Đánh giá đơn
              </button>
            )}
            {!order.ThoiDiemTraDo && order.TrangThaiDon !== 'Đã hủy' && (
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
  const modalId = useId();
  const today = getHueDateString();

  return (
    <>
      <Modal
        open={reviewOpen}
        onClose={() => !busy && setReviewOpen(false)}
        closeDisabled={busy}
        title="Đánh giá dịch vụ"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmitReview} className="p-5 space-y-3.5">
          <StatusBanner type="error" message={error} />
          <div>
            <span id={`${modalId}-stars`} className="mb-1 block text-xs font-bold text-slate-700">
              Số sao
            </span>
            <div role="group" aria-labelledby={`${modalId}-stars`} className="flex gap-2">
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
            <label htmlFor={`${modalId}-comment`} className="mb-1 block text-xs font-bold text-slate-700">
              Nhận xét
            </label>
            <textarea
              id={`${modalId}-comment`}
              rows={3}
              value={reviewForm.nhanXet}
              onChange={(e) => setReviewForm({ ...reviewForm, nhanXet: e.target.value })}
              className="evo-input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setReviewOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary px-4 py-2 text-sm">
              Gửi đánh giá
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={extOpen}
        onClose={() => !busy && setExtOpen(false)}
        closeDisabled={busy}
        title="Gia hạn lưu kho"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmitExtension} className="p-5 space-y-3.5">
          <StatusBanner type="error" message={error} />
          <p className="rounded-xl border border-sky-200 bg-primary-soft/60 px-3.5 py-2.5 text-xs font-medium text-primary">
            Phí lưu kho: 5.000đ/tuần sau 30 ngày kể từ ngày nhận đồ.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${modalId}-tu-ngay`} className="mb-1 block text-xs font-bold text-slate-700">
                Từ ngày *
              </label>
              <input
                id={`${modalId}-tu-ngay`}
                type="date"
                required
                min={today}
                value={extForm.tuNgay}
                onChange={(e) => {
                  const nextTuNgay = e.target.value;
                  const nextDenNgay =
                    extForm.denNgay && nextTuNgay && extForm.denNgay < nextTuNgay
                      ? nextTuNgay
                      : extForm.denNgay;
                  setExtForm({ ...extForm, tuNgay: nextTuNgay, denNgay: nextDenNgay });
                }}
                className="evo-input tabular-nums"
              />
            </div>
            <div>
              <label htmlFor={`${modalId}-den-ngay`} className="mb-1 block text-xs font-bold text-slate-700">
                Đến ngày *
              </label>
              <input
                id={`${modalId}-den-ngay`}
                type="date"
                required
                min={extForm.tuNgay || today}
                value={extForm.denNgay}
                onChange={(e) => setExtForm({ ...extForm, denNgay: e.target.value })}
                className="evo-input tabular-nums"
              />
            </div>
          </div>
          <div>
            <label htmlFor={`${modalId}-ghi-chu`} className="mb-1 block text-xs font-bold text-slate-700">
              Ghi chú
            </label>
            <input
              id={`${modalId}-ghi-chu`}
              type="text"
              value={extForm.ghiChu}
              onChange={(e) => setExtForm({ ...extForm, ghiChu: e.target.value })}
              className="evo-input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setExtOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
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
