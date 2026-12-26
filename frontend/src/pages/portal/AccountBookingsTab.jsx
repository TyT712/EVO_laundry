import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Clock, MapPin, Shirt, XCircle } from 'lucide-react';
import { formatDateTime } from '../../utils/format';

export const pendingBooking = 'Chờ xác nhận';
const PAGE_SIZE = 10;

const FILTER_OPTIONS = [
  ['ALL', 'Tất cả'],
  [pendingBooking, 'Chờ xác nhận'],
  ['Đã xác nhận', 'Đã xác nhận'],
  ['Đã hủy', 'Đã hủy'],
];

const statuses = {
  [pendingBooking]: [Clock, 'border-amber-200 bg-amber-50 text-amber-ink'],
  'Đã xác nhận': [CheckCircle2, 'border-emerald-200 bg-emerald-50 text-emerald-ink'],
  'Đã hủy': [XCircle, 'border-rose-200 bg-rose-50 text-danger-ink'],
};

function pickupCountdown(pickup, now) {
  const difference = pickup ? new Date(pickup).getTime() - now : NaN;
  if (!Number.isFinite(difference)) return '';
  if (difference <= 0) return 'Đã đến/qua giờ hẹn';
  const minutes = Math.ceil(difference / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  const remMinutes = minutes % 60;
  let duration;
  if (days > 0) {
    duration = remHours > 0 ? `${days} ngày ${remHours}g` : `${days} ngày`;
  } else if (hours > 0) {
    duration = remMinutes > 0 ? `${hours}g ${remMinutes}p` : `${hours}g`;
  } else {
    duration = `${remMinutes}p`;
  }
  return `Còn ${duration} đến giờ hẹn`;
}

function BookingDetail({ icon: Icon, label, tone, dir, children }) {
  return <div className="flex min-w-0 items-start gap-2.5">
    <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`}><Icon size={18} aria-hidden="true" /></span>
    <div className="min-w-0 flex-1">
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd dir={dir} className="mt-1 min-w-0 text-sm leading-relaxed wrap-break-word">{children}</dd>
    </div>
  </div>;
}

export default function AccountBookingsTab({ bookings, onCancel, trackingPath }) {
  const [now, setNow] = useState(Date.now);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const hasPending = bookings.some((item) => item.TrangThaiDatLich === pendingBooking);

  useEffect(() => {
    if (!hasPending) return;
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 30000);
    return () => window.clearInterval(timer);
  }, [hasPending]);

  if (!bookings.length) return <p className="evo-card p-5 text-sm text-muted-foreground">Chưa có lịch đặt online.</p>;

  const counts = {
    ALL: bookings.length,
    [pendingBooking]: bookings.filter((b) => b.TrangThaiDatLich === pendingBooking).length,
    'Đã xác nhận': bookings.filter((b) => b.TrangThaiDatLich === 'Đã xác nhận').length,
    'Đã hủy': bookings.filter((b) => b.TrangThaiDatLich === 'Đã hủy').length,
  };

  const filtered = statusFilter === 'ALL'
    ? bookings
    : bookings.filter((item) => item.TrangThaiDatLich === statusFilter);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  return <section aria-label="Lịch đặt online" className="space-y-3">
    <div role="group" aria-label="Lọc trạng thái lịch đặt" className="flex flex-wrap gap-1.5">
      {FILTER_OPTIONS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={statusFilter === key}
          onClick={() => {
            setStatusFilter(key);
            setPage(1);
          }}
          className={`min-h-11 cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
            statusFilter === key
              ? 'border-primary bg-primary text-white'
              : 'border-border-subtle bg-white text-muted-foreground hover:border-primary hover:bg-primary-soft hover:text-primary'
          }`}
        >
          {label} <span className="font-data">({counts[key] ?? 0})</span>
        </button>
      ))}
    </div>

    {!pageItems.length && (
      <p className="evo-card p-5 text-sm text-muted-foreground">Chưa có lịch đặt trong trạng thái này.</p>
    )}

    <div className="grid gap-3">
      {pageItems.map((item) => {
        const status = item.TrangThaiDatLich;
        const [Icon, tone] = statuses[status] ?? [CalendarClock, 'border-border-soft bg-surface-subtle text-muted-foreground'];
        const countdown = status === pendingBooking && pickupCountdown(item.ThoiGianHenLay, now);
        return <article className="evo-card min-w-0 space-y-3.5 p-4 sm:p-5" key={item.MaDatLich}>
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-data font-bold text-ink">{item.MaDatLich}</h2>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${tone}`}>
              <Icon size={15} aria-hidden="true" />{status}
            </span>
          </header>
          <dl className="grid grid-cols-1 gap-2.5 rounded-xl border border-border-soft bg-surface-subtle p-3.5 sm:grid-cols-2">
            <BookingDetail icon={CalendarClock} label="Thời gian hẹn lấy" tone="bg-sky-100 text-primary">
              <strong className="font-data text-ink">{formatDateTime(item.ThoiGianHenLay)}</strong>
            </BookingDetail>
            <BookingDetail icon={MapPin} label="Địa chỉ lấy đồ" tone="bg-cyan-100 text-cyan-ink" dir="auto">
              {item.DiaChiLayDo}
            </BookingDetail>
          </dl>
          {item.NhomDichVuDuKien && <p className="flex min-w-0 items-start gap-2 text-sm text-muted-foreground">
            <Shirt className="mt-0.5 shrink-0 text-cyan-ink" size={16} aria-hidden="true" />
            <span dir="auto" className="min-w-0 wrap-break-word">{item.NhomDichVuDuKien}</span>
          </p>}
          {status === 'Đã hủy' && item.LyDoHuy && <p dir="auto" className="min-w-0 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-danger-ink wrap-break-word">
            <strong>Lý do hủy</strong> · {item.LyDoHuy}
          </p>}
          {status === 'Đã xác nhận' && item.MaTraCuu && (
            <Link className="evo-btn-primary min-h-11" to={trackingPath(item.MaTraCuu)}>Theo dõi đơn</Link>
          )}
          {status === pendingBooking && <div className="flex flex-wrap items-center justify-between gap-3">
            {countdown && <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1.5 font-data text-xs font-semibold text-amber-ink">
              <Clock className="shrink-0" size={15} aria-hidden="true" />{countdown}
            </span>}
            <button type="button" className="evo-btn-danger min-h-11 ml-auto" onClick={() => onCancel(item)}>
              <XCircle size={16} aria-hidden="true" />Hủy lịch đặt
            </button>
          </div>}
        </article>;
      })}
    </div>

    {totalPages > 1 && (
      <nav aria-label="Phân trang lịch đặt" className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p role="status" className="text-sm text-muted-foreground">
          Trang <strong className="font-data text-ink">{safePage}/{totalPages}</strong> · Tổng <span className="font-data">{filtered.length}</span> lịch đặt
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="evo-btn-secondary min-h-11"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={16} aria-hidden="true" />Trang trước
          </button>
          <button
            type="button"
            className="evo-btn-secondary min-h-11"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Trang sau<ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </nav>
    )}
  </section>;
}
