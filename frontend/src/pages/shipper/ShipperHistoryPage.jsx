import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, History, MapPin, RefreshCw } from 'lucide-react';
import { useApiData } from '../../api/useApiData';
import DeliveryTimeline from '../../components/DeliveryTimeline';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDateTime,
  getHueDateString,
  getHueMonthString,
} from '../../utils/format';

const PAGE_SIZE = 12;

const PRESETS = [
  ['today', 'Hôm nay'],
  ['week', '7 ngày'],
  ['month', 'Tháng này'],
  ['all', 'Tất cả'],
];

function getMonthEndYmd(ym) {
  const [y, m] = String(ym || getHueMonthString()).split('-').map(Number);
  if (!y || !m) return getHueDateString();
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

function addDaysYmd(ymd, days) {
  const parsed = Date.parse(`${ymd}T00:00:00Z`);
  if (Number.isNaN(parsed)) return ymd;
  return new Date(parsed + days * 86400000).toISOString().slice(0, 10);
}

export default function ShipperHistoryPage() {
  const [preset, setPreset] = useState('today');
  const [date, setDate] = useState(getHueDateString);
  const [period, setPeriod] = useState('day');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [timelineId, setTimelineId] = useState(null);
  const [lastData, setLastData] = useState(undefined);

  const { data, error, loading } = useApiData('/deliveries?scope=mine&limit=500', revision, true);

  useEffect(() => {
    if (data !== undefined) {
      setLastData(data);
    }
  }, [data]);

  const effectiveData = data !== undefined ? data : lastData;
  const hasData = effectiveData !== undefined;

  function applyPreset(nextPreset) {
    setPreset(nextPreset);
    setPage(1);
    if (nextPreset === 'today') {
      setDate(getHueDateString());
      setPeriod('day');
    } else if (nextPreset === 'week') {
      setDate(getHueDateString(-6));
      setPeriod('week');
    } else if (nextPreset === 'month') {
      setDate(`${getHueMonthString()}-01`);
      setPeriod('month');
    } else {
      setDate('');
      setPeriod('all');
    }
  }

  function handleDateChange(nextDate) {
    setDate(nextDate);
    setPreset('');
    if (!nextDate) {
      setPeriod('all');
    } else if (period === 'all') {
      setPeriod('day');
    }
    setPage(1);
  }

  function handlePeriodChange(nextPeriod) {
    setPeriod(nextPeriod);
    setPreset('');
    if (nextPeriod === 'all') {
      setDate('');
    } else if (!date) {
      if (nextPeriod === 'week') setDate(getHueDateString(-6));
      else if (nextPeriod === 'month') setDate(`${getHueMonthString()}-01`);
      else setDate(getHueDateString());
    }
    setPage(1);
  }

  const { items, success, failed } = useMemo(() => {
    const rawList = Array.isArray(effectiveData?.data) ? effectiveData.data : [];
    const end =
      period === 'week' && date
        ? addDaysYmd(date, 6)
        : period === 'month' && date
          ? getMonthEndYmd(date.slice(0, 7))
          : date;

    const filtered = rawList.filter((item) => {
      if (!['Giao thành công', 'Giao thất bại'].includes(item.TrangThaiGiaoNhan)) {
        return false;
      }
      if (period === 'all' || !date) return true;
      const finished = String(
        item.ThoiDiemHoanThanh || item.ThoiDiemCapNhat || item.ThoiGianHen || ''
      ).slice(0, 10);
      return finished >= date && finished <= end;
    });

    let successCount = 0;
    let failedCount = 0;
    for (const item of filtered) {
      if (item.TrangThaiGiaoNhan === 'Giao thành công') successCount += 1;
      else if (item.TrangThaiGiaoNhan === 'Giao thất bại') failedCount += 1;
    }

    return { items: filtered, success: successCount, failed: failedCount };
  }, [effectiveData, date, period]);

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const pageItems = items.slice(startIndex, startIndex + PAGE_SIZE);

  const rawRate = effectiveData?.hoaHongMoiLuotShip;
  const numericRate = Number(rawRate);
  const estimatedCommission =
    rawRate !== undefined && rawRate !== null && rawRate !== '' && Number.isFinite(numericRate)
      ? formatCurrency(success * numericRate)
      : '—';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold text-ink">Lịch sử giao nhận</h1>
          <p className="text-xs text-slate-500">Hiển thị từ tối đa 500 lượt gần nhất</p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
          className="evo-btn-secondary min-h-11 shrink-0 px-3.5 text-xs font-bold"
        >
          <RefreshCw aria-hidden="true" className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {/* Quick date presets — all >= 44px */}
      <div
        role="group"
        aria-label="Chọn nhanh khoảng thời gian"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {PRESETS.map(([id, label]) => {
          const active = preset === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => applyPreset(id)}
              className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-primary to-cyan-ink text-white shadow-sm shadow-sky-900/15'
                  : 'evo-card text-slate-700 hover:bg-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Date & range controls — text-base on mobile to prevent iOS Safari zoom */}
      <div className="evo-card grid grid-cols-1 gap-3 rounded-3xl p-4 sm:grid-cols-2">
        <label className="block space-y-1 text-xs font-bold text-slate-700">
          <span>Ngày bắt đầu</span>
          <input
            type="date"
            className="evo-input min-h-11 text-base sm:text-sm tabular-nums"
            value={date}
            onChange={(e) => handleDateChange(e.target.value)}
          />
        </label>
        <label className="block space-y-1 text-xs font-bold text-slate-700">
          <span>Khoảng thời gian</span>
          <select
            className="evo-select min-h-11 text-base sm:text-sm"
            value={period}
            onChange={(e) => handlePeriodChange(e.target.value)}
          >
            <option value="day">Ngày</option>
            <option value="week">7 ngày</option>
            <option value="month">Tháng</option>
            <option value="all">Tất cả (tối đa 500 lượt)</option>
          </select>
        </label>
      </div>

      {/* Summary bar */}
      {loading && !hasData ? (
        <div
          role="status"
          aria-label="Đang tải thống kê lịch sử"
          className="evo-card flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 animate-pulse"
        >
          <div className="h-4 w-36 rounded bg-slate-200" />
          <div className="h-4 w-32 rounded bg-slate-200" />
        </div>
      ) : hasData ? (
        <div className="evo-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm">
          <div className="font-semibold text-slate-700 tabular-nums">
            Thành công <strong className="text-emerald-ink">{success}</strong>
            <span className="mx-1.5 text-slate-400">·</span>
            Thất bại <strong className="text-danger-ink">{failed}</strong>
          </div>
          <div className="text-xs font-semibold text-slate-600 tabular-nums">
            Hoa hồng ước tính:{' '}
            <strong className="text-sm font-extrabold text-emerald-ink">
              {estimatedCommission}
            </strong>
          </div>
        </div>
      ) : null}

      {/* Error + Retry */}
      {error && (
        <div className="space-y-2.5">
          <StatusBanner type="error" message={error} />
          <button
            type="button"
            disabled={loading}
            onClick={() => setRevision((value) => value + 1)}
            className="evo-btn-secondary min-h-11 w-full sm:w-auto"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            Thử lại
          </button>
        </div>
      )}

      {/* Initial loading card skeletons */}
      {loading && !hasData && (
        <div role="status" aria-label="Đang tải lịch sử giao nhận" className="space-y-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="evo-card rounded-3xl p-4 space-y-2.5 animate-pulse">
              <div className="flex items-center justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="h-4 w-28 rounded bg-slate-200" />
                  <div className="h-3.5 w-36 rounded bg-slate-200/80" />
                </div>
                <div className="h-6 w-20 rounded-full bg-slate-200" />
              </div>
              <div className="h-3.5 w-48 rounded bg-slate-200/75" />
              <div className="h-11 w-32 rounded-xl bg-slate-200/80" />
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && hasData && items.length === 0 && (
        <div className="evo-card flex flex-col items-center justify-center gap-2.5 rounded-3xl px-5 py-9 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border-subtle bg-surface-subtle text-slate-500">
            <History aria-hidden="true" className="size-6" />
          </div>
          <p className="text-sm font-extrabold text-ink">Chưa có lượt trong khoảng đã chọn</p>
          <p className="max-w-xs text-xs text-slate-600">
            Thử mở rộng khoảng thời gian hoặc xem tất cả lượt gần nhất (tối đa 500 lượt).
          </p>
          {period !== 'all' && (
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className="evo-btn-secondary min-h-11 mt-1 px-4 text-xs font-bold"
            >
              Xem tất cả lượt gần nhất
            </button>
          )}
        </div>
      )}

      {/* History list */}
      {pageItems.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 tabular-nums">
            <span>
              Hiển thị {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, items.length)} /{' '}
              {items.length} lượt
            </span>
            {totalPages > 1 && (
              <span>
                Trang {safePage} / {totalPages}
              </span>
            )}
          </div>

          <div className="space-y-3">
            {pageItems.map((item) => {
              const isSuccess = item.TrangThaiGiaoNhan === 'Giao thành công';
              return (
                <article
                  key={item.MaYeuCauGiaoNhan}
                  className="evo-card rounded-3xl p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-extrabold text-ink">{item.LoaiLuot}</h2>
                      <p className="font-mono text-xs font-semibold text-slate-500 break-all">
                        {item.MaDonGiat || item.MaYeuCauGiaoNhan}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        isSuccess
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-ink'
                          : 'border-rose-200 bg-rose-50 text-danger-ink'
                      }`}
                    >
                      {isSuccess ? 'Thành công' : 'Thất bại'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                    <span>
                      {formatDateTime(
                        item.ThoiDiemHoanThanh || item.ThoiDiemCapNhat || item.ThoiGianHen
                      )}
                    </span>
                    {item.TenKhachHang && (
                      <span
                        dir="auto"
                        className="min-w-0 font-bold text-ink break-words [overflow-wrap:anywhere]"
                      >
                        {item.TenKhachHang}
                      </span>
                    )}
                  </div>

                  {item.DiaChiLayGiao && (
                    <p className="flex min-w-0 items-start gap-1.5 text-xs text-slate-600">
                      <MapPin
                        aria-hidden="true"
                        className="mt-0.5 size-3.5 shrink-0 text-slate-500"
                      />
                      <span
                        dir="auto"
                        className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]"
                      >
                        {item.DiaChiLayGiao}
                      </span>
                    </p>
                  )}

                  {item.LyDoThatBai && (
                    <p
                      dir="auto"
                      className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-xs font-medium text-danger-ink break-words [overflow-wrap:anywhere]"
                    >
                      {item.LyDoThatBai}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => setTimelineId(item.MaYeuCauGiaoNhan)}
                    className="evo-btn-secondary min-h-11 px-3.5 text-xs font-bold"
                  >
                    <Clock aria-hidden="true" className="size-3.5" />
                    Xem diễn tiến
                  </button>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                className="evo-btn-secondary min-h-11 rounded-full px-3.5 text-xs font-bold"
                disabled={safePage <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
                Trang trước
              </button>
              <span className="text-xs font-bold text-slate-600 tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                className="evo-btn-secondary min-h-11 rounded-full px-3.5 text-xs font-bold"
                disabled={safePage >= totalPages}
                onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              >
                Trang sau
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          )}
        </>
      )}

      {timelineId && (
        <Modal
          open
          title="Lịch sử lượt giao nhận"
          onClose={() => setTimelineId(null)}
          footer={
            <button
              type="button"
              onClick={() => setTimelineId(null)}
              className="evo-btn-secondary min-h-11 w-full"
            >
              Đóng
            </button>
          }
        >
          <div className="p-4">
            <DeliveryTimeline id={timelineId} />
          </div>
        </Modal>
      )}
    </div>
  );
}
