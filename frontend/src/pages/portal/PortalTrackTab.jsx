import { useId } from 'react';
import { CalendarClock, CreditCard, Scale, Star, Truck, XCircle } from 'lucide-react';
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

const QUICK_REVIEW_TAGS = ['Thơm sạch', 'Đúng hẹn', 'Gấp gọn đẹp', 'Nhân viên thân thiện'];

function addDaysYmd(ymdStr, days) {
  const parsed = parseDateYmd(ymdStr);
  if (!parsed) return ymdStr;
  const next = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function estimateStorageExtension(tuNgay, denNgay) {
  const start = parseDateYmd(tuNgay);
  const end = parseDateYmd(denNgay);
  if (!start || !end) return null;
  const diffDays = Math.floor(
    (Date.UTC(end.year, end.month - 1, end.day) - Date.UTC(start.year, start.month - 1, start.day)) / 86400000
  );
  if (diffDays <= 0) return { valid: false, days: diffDays, weeks: 0, fee: 0 };
  const weeks = Math.ceil(diffDays / 7);
  return { valid: true, days: diffDays, weeks, fee: weeks * 5000 };
}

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

          {order.TrangThaiDon === 'Đã hủy' ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-danger-ink"
            >
              <XCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-bold">Đơn giặt này đã bị hủy</p>
                <p className="text-xs text-rose-800">
                  Tiến độ xử lý đã dừng và không phát sinh chi phí thanh toán. Bạn có thể đặt lịch mới bất cứ lúc nào.
                </p>
              </div>
            </div>
          ) : (
            <OrderStatusStepper status={order.TrangThaiDon} />
          )}

          {order.ConChoCanKg === true && order.TrangThaiDon !== 'Đã hủy' && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-ink"
            >
              <Scale aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="min-w-0 leading-relaxed font-medium">
                Đơn có dịch vụ tính theo Kg đang chờ cân sau giặt — tổng thanh toán sẽ được cập nhật chính xác ngay sau khi giặt xong.
              </p>
            </div>
          )}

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
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-amber-700">
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  {Array.from({ length: safeStars }, (_, idx) => (
                    <Star key={idx} className="h-4 w-4 fill-amber-500 text-amber-500" />
                  ))}
                </span>
                <span className="tabular-nums">({safeStars}/5)</span>
              </div>
              {trackData.review.TheNhanXet && (
                <p dir="auto" className="text-xs font-semibold text-amber-900 wrap-break-word">
                  {trackData.review.TheNhanXet}
                </p>
              )}
              {trackData.review.NhanXet && (
                <p dir="auto" className="min-w-0 wrap-break-word text-slate-700">
                  {trackData.review.NhanXet}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {isStored && (order.TrangThaiDon === 'Chờ trả hàng' || daysInStore >= 10) && !hasActiveReturn && (
              <button type="button" className="evo-btn-primary min-h-11" onClick={() => setDeliveryOpen(true)}>
                Đặt giao trả tận nơi (20.000đ)
              </button>
            )}
            {order.TrangThaiDon === 'Đã trả hàng' && !trackData.review && (
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                className="evo-btn-primary min-h-11 px-4 text-sm"
              >
                <Star aria-hidden="true" className="h-4 w-4" />
                Đánh giá đơn
              </button>
            )}
            {!order.ThoiDiemTraDo && order.TrangThaiDon !== 'Đã hủy' && (
              <button
                type="button"
                onClick={() => setExtOpen(true)}
                className="evo-btn-secondary min-h-11 px-4 text-sm"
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
  const selectedTags = String(reviewForm.theNhanXet || '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  function toggleTag(tag) {
    const next = selectedTags.includes(tag)
      ? selectedTags.filter((item) => item !== tag)
      : [...selectedTags, tag];
    setReviewForm({ ...reviewForm, theNhanXet: next.join(', ') });
  }

  const extEstimate = estimateStorageExtension(extForm.tuNgay, extForm.denNgay);
  const minDenNgay = extForm.tuNgay ? addDaysYmd(extForm.tuNgay, 1) : addDaysYmd(today, 1);

  return (
    <>
      <Modal
        open={reviewOpen}
        onClose={() => !busy && setReviewOpen(false)}
        closeDisabled={busy}
        title="Đánh giá dịch vụ"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmitReview} className="space-y-3.5">
          <StatusBanner type="error" message={error} autoScroll={false} />
          <div>
            <span id={`${modalId}-stars`} className="mb-1.5 block text-xs font-bold text-slate-700">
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
                  className={`flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-xl border text-lg font-bold transition ${
                    reviewForm.soSao >= n
                      ? 'border-amber-400 bg-amber-50 text-amber-500'
                      : 'border-border-subtle bg-white text-slate-300 hover:border-amber-300'
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>

          <div>
            <span id={`${modalId}-tags`} className="mb-1.5 block text-xs font-bold text-slate-700">
              Điểm hài lòng (chọn nhanh)
            </span>
            <div role="group" aria-labelledby={`${modalId}-tags`} className="flex flex-wrap gap-2">
              {QUICK_REVIEW_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(tag)}
                    className={`min-h-11 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-primary bg-primary text-white'
                        : 'border-border-subtle bg-white text-slate-700 hover:border-primary hover:bg-primary-soft hover:text-primary'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor={`${modalId}-comment`} className="block text-xs font-bold text-slate-700">
                Nhận xét chi tiết
              </label>
              <span className="font-data text-xs text-slate-500 tabular-nums">
                {(reviewForm.nhanXet || '').length}/500
              </span>
            </div>
            <textarea
              id={`${modalId}-comment`}
              rows={3}
              maxLength={500}
              placeholder="Chia sẻ trải nghiệm giặt sấy hoặc giao nhận của bạn..."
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
              className="evo-btn-secondary min-h-11 px-4 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary min-h-11 px-4 text-sm">
              {busy ? 'Đang gửi…' : 'Gửi đánh giá'}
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
        <form noValidate onSubmit={handleSubmitExtension} className="space-y-3.5">
          <StatusBanner type="error" message={error} autoScroll={false} />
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
                    extForm.denNgay && nextTuNgay && extForm.denNgay <= nextTuNgay
                      ? addDaysYmd(nextTuNgay, 7)
                      : extForm.denNgay;
                  setExtForm({ ...extForm, tuNgay: nextTuNgay, denNgay: nextDenNgay });
                }}
                className="evo-input font-data tabular-nums"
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
                min={minDenNgay}
                value={extForm.denNgay}
                onChange={(e) => setExtForm({ ...extForm, denNgay: e.target.value })}
                className="evo-input font-data tabular-nums"
              />
            </div>
          </div>

          {extEstimate && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-sm ${
                extEstimate.valid
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-ink'
                  : 'border-rose-200 bg-rose-50 text-danger-ink'
              }`}
            >
              {extEstimate.valid ? (
                <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                  <span>
                    Phí dự kiến (<strong className="font-data">{extEstimate.weeks} tuần</strong> · {extEstimate.days} ngày × 5.000đ/tuần)
                  </span>
                  <strong className="font-data text-base font-extrabold whitespace-nowrap">
                    {formatCurrency(extEstimate.fee)}
                  </strong>
                </div>
              ) : (
                <span className="text-xs font-semibold">Ngày kết thúc phải sau ngày bắt đầu ít nhất 1 ngày.</span>
              )}
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor={`${modalId}-ghi-chu`} className="block text-xs font-bold text-slate-700">
                Ghi chú
              </label>
              <span className="font-data text-xs text-slate-500 tabular-nums">
                {(extForm.ghiChu || '').length}/300
              </span>
            </div>
            <input
              id={`${modalId}-ghi-chu`}
              type="text"
              maxLength={300}
              placeholder="VD: Cuối tuần sau tôi ghé lấy đồ..."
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
              className="evo-btn-secondary min-h-11 px-4 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary min-h-11 px-4 text-sm">
              {busy ? 'Đang gửi…' : 'Gửi yêu cầu'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
