export function formatCurrency(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0đ';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(num))}đ`;
}

export function formatDateTime(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatTime(val) {
  if (!val) return '';
  if (typeof val === 'string') {
    const match = val.match(/(\d{2}:\d{2})/);
    if (match && val.includes('T')) {
      // Nếu SQL trả về TIME kiểu 1970-01-01T07:00:00.000Z
      const idx = val.indexOf('T');
      return val.slice(idx + 1, idx + 6);
    }
    if (/^\d{2}:\d{2}/.test(val)) {
      return val.slice(0, 5);
    }
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().slice(11, 16);
}

export function getRealtimeShift(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  const h = d.getHours();
  const m = d.getMinutes();
  const timeText = `${pad(h)}:${pad(m)}`;
  const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  if (h >= 7 && h < 12) {
    return {
      maCa: 'CA_SANG',
      tenCa: 'Ca sáng',
      khungGio: '07:00–12:00',
      isOperatingHours: true,
      timeText,
      dateStr,
    };
  }
  if (h >= 12 && h < 17) {
    return {
      maCa: 'CA_CHIEU',
      tenCa: 'Ca chiều',
      khungGio: '12:00–17:00',
      isOperatingHours: true,
      timeText,
      dateStr,
    };
  }
  if (h >= 17 && h < 22) {
    return {
      maCa: 'CA_TOI',
      tenCa: 'Ca tối',
      khungGio: '17:00–22:00',
      isOperatingHours: true,
      timeText,
      dateStr,
    };
  }
  return {
    maCa: 'CA_SANG',
    tenCa: 'Ngoài giờ',
    khungGio: '22:00–07:00',
    isOperatingHours: false,
    timeText,
    dateStr,
  };
}

export function toLocalDateTimeInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${y}-${m}-${d}T${h}:${min}`;
}

export function calcLineAmount(soLuong, donGia, mucGiaToiThieu, donViTinh) {
  const qty = Number(soLuong) || 0;
  const price = Number(donGia) || 0;
  const minCharge = Number(mucGiaToiThieu) || 0;
  if (qty <= 0) return 0;
  if (donViTinh === 'Kg') {
    return Math.max(Math.round(qty * price), minCharge);
  }
  return Math.round(qty * price);
}

export function getOverdueDays(thoiDiemTao) {
  if (!thoiDiemTao) return 0;
  const created = new Date(thoiDiemTao);
  if (Number.isNaN(created.getTime())) return 0;
  const diffMs = Date.now() - created.getTime();
  return Math.max(0, Math.floor(diffMs / 86400000));
}

export function getOrderStatusBadge(status) {
  switch (status) {
    case 'Nhận đồ':
      return 'bg-amber-50 text-amber-ink border-amber-300';
    case 'Thực hiện dịch vụ':
      return 'bg-cyan-50 text-cyan-ink border-cyan-300';
    case 'Chờ trả hàng':
      return 'bg-emerald-50 text-emerald-ink border-emerald-300';
    case 'Đã trả hàng':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    case 'Đã hủy':
      return 'bg-rose-50 text-danger-ink border-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export function getPaymentStatusBadge(status) {
  if (status === 'Đã thanh toán') {
    return 'bg-emerald-50 text-emerald-ink border-emerald-300';
  }
  return 'bg-amber-50 text-amber-ink border-amber-300';
}

export function getDeliveryStatusBadge(status) {
  switch (status) {
    case 'Chờ lấy đồ':
    case 'Chờ giao trả':
      return 'bg-amber-50 text-amber-ink border-amber-300';
    case 'Đã lấy đồ':
    case 'Đang xử lý':
    case 'Đang đi giao':
      return 'bg-cyan-50 text-cyan-ink border-cyan-300';
    case 'Giao thành công':
      return 'bg-emerald-50 text-emerald-ink border-emerald-300';
    case 'Giao thất bại/hẹn lại':
      return 'bg-rose-50 text-danger-ink border-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export function getShiftStatusBadge(status) {
  switch (status) {
    case 'Đang mở ca':
      return 'bg-emerald-50 text-emerald-ink border-emerald-300';
    case 'Đã chốt ca':
      return 'bg-sky-50 text-primary border-sky-300';
    case 'Đã đối soát':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}
