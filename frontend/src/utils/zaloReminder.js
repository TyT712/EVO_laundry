import { formatCurrency, formatDateTime } from './format';

export function normalizeZaloPhone(rawPhone) {
  let digits = String(rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('84') && digits.length === 11) {
    digits = `0${digits.slice(2)}`;
  }
  if (digits.length < 9 || digits.length > 11 || !digits.startsWith('0')) {
    return null;
  }
  return digits;
}

export function buildZaloUrl(rawPhone) {
  const phone = normalizeZaloPhone(rawPhone);
  return phone ? `https://zalo.me/${phone}` : null;
}

export function buildReminderMessage({ order, isOverdue = false, trackingOrigin = '' } = {}) {
  if (!order || typeof order !== 'object') return '';

  const maDon = String(order.MaDonGiat || order.maDonGiat || '').trim() || '(không rõ mã)';
  const tenKhach = String(order.TenKhachHang || order.tenKhachHang || '').trim();
  const soNgayLuu = Number(order.SoNgayLuuTiem ?? 0);
  const rawAmount = Number(order.TongTienThanhToan ?? 0);
  const paymentStatus = String(order.TrangThaiThanhToan || '').trim();
  const canShowAmount = Number.isFinite(rawAmount) && rawAmount > 0 && paymentStatus !== 'Đã thanh toán';

  const amountText = canShowAmount
    ? ` Tổng tiền cần thanh toán: ${formatCurrency(rawAmount)}.`
    : '';

  const maTraCuu = String(order.MaTraCuu || '').trim();
  let trackingText = '';
  if (maTraCuu) {
    const fallbackOrigin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
    const origin = String(trackingOrigin || fallbackOrigin).replace(/\/+$/, '');
    trackingText = ` Tra cứu đơn: ${origin}/track/${maTraCuu}`;
  }

  const greeting = tenKhach ? `Chào ${tenKhach}, ` : '';

  if (isOverdue) {
    const daysText = soNgayLuu > 0
      ? ` đã lưu kho ${soNgayLuu} ngày`
      : ' đã quá hạn lưu kho';
    return `${greeting}EVO Laundry TP. Huế nhắc bạn: Đơn ${maDon}${daysText}. Vui lòng sắp xếp nhận đồ sớm để tránh phát sinh thêm phí lưu kho.${amountText}${trackingText}`.trim();
  }

  const dueText = order.ThoiGianHenTra
    ? ` Hẹn trả: ${formatDateTime(order.ThoiGianHenTra)}.`
    : '';
  return `${greeting}EVO Laundry TP. Huế thông báo: Đơn ${maDon} đã sẵn sàng để nhận lại.${dueText} Vui lòng liên hệ hoặc phản hồi tin nhắn này để sắp xếp thời gian nhận đồ.${amountText}${trackingText}`.trim();
}
