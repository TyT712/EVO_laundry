import { useState } from 'react';
import { CalendarClock, Clock, Package, RefreshCw, User } from 'lucide-react';
import { useApiData } from '../api/useApiData';
import StatusBanner from './StatusBanner';
import { formatDateTime } from '../utils/format';

function parseNote(value) {
  const badges = [];
  const note = String(value || '')
    .replace(/\[(DV|KM):([^\]]+)\]/g, (_, type, code) => {
      const parts = code.split(':').map((part) => part.trim()).filter(Boolean);
      badges.push({
        type,
        label:
          type === 'DV'
            ? `Dịch vụ · ${parts[0]?.replace(/_/g, ' ')}${parts.length > 1 ? ` · ${parts.slice(1).join(' · ')}` : ''}`
            : `Ưu đãi · ${parts.join(' · ')}`,
      });
      return ' ';
    })
    .replace(/Lượt chưa gán shipper để demo tự nhận/gi, ' ')
    .replace(/\s*[·|,]\s*(?=[·|,]|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    badges,
    notes: note.split('·').map((part) => part.trim()).filter(Boolean),
  };
}

function getDotTone(status) {
  switch (status) {
    case 'Giao thành công':
      return 'border-emerald-500 bg-emerald-500 ring-emerald-100';
    case 'Giao thất bại':
    case 'Đã hủy':
      return 'border-danger-ink bg-danger-ink ring-rose-100';
    case 'Đang thực hiện':
    case 'Đã lấy đồ':
      return 'border-cyan-ink bg-cyan-ink ring-cyan-100';
    case 'Đã nhận lượt':
      return 'border-primary bg-primary ring-sky-100';
    default:
      return 'border-slate-400 bg-slate-400 ring-slate-100';
  }
}

function formatActorLabel(entry) {
  const fullName = entry?.TenNhanVienThucHien || entry?.TenNhanVien || entry?.HoTenNhanVien;
  const code = entry?.MaNhanVienThucHien;
  if (fullName && code) return `${fullName} (${code})`;
  if (fullName) return fullName;
  if (code) return `Mã NV: ${code}`;
  return 'Hệ thống';
}

export default function DeliveryTimeline({ id }) {
  const [revision, setRevision] = useState(0);
  const { data, error, loading } = useApiData(
    id ? '/deliveries/' + encodeURIComponent(id) + '/timeline' : null,
    revision
  );

  if (loading && !data) {
    return (
      <div
        role="status"
        aria-label="Đang tải lịch sử giao nhận"
        className="space-y-4 py-1"
      >
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="relative flex gap-3 pl-5">
            <span
              aria-hidden="true"
              className="absolute top-1.5 left-0 h-3 w-3 rounded-full bg-slate-200 animate-pulse"
            />
            <div className="min-w-0 flex-1 space-y-2 rounded-2xl border border-border-subtle bg-surface-subtle p-3 animate-pulse">
              <div className="h-4 w-44 rounded bg-slate-200" />
              <div className="h-3 w-32 rounded bg-slate-200/80" />
              <div className="h-3 w-full max-w-xs rounded bg-slate-200/70" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="space-y-2.5">
          <StatusBanner type="error" message={error} autoScroll={false} />
          <button
            type="button"
            onClick={() => setRevision((value) => value + 1)}
            className="evo-btn-secondary min-h-11 w-full"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && Array.isArray(data) && data.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-8 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-white text-slate-500">
            <Clock aria-hidden="true" className="size-5" />
          </div>
          <p className="text-sm font-bold text-ink">Chưa có diễn tiến giao nhận</p>
          <p className="text-xs text-slate-600">
            Lịch sử cập nhật trạng thái của lượt này sẽ hiển thị tại đây.
          </p>
        </div>
      )}

      {Array.isArray(data) && data.length > 0 && (
        <ol className="relative ml-2 space-y-4 border-l-2 border-sky-200/90 pl-5">
          {data.map((entry, idx) => {
            const parsed = parseNote(entry.GhiChu);
            const details = [
              ...parsed.notes.map((text) => ({
                text,
                tone: 'border-slate-200 bg-white text-slate-700',
              })),
              ...parsed.badges.map((badge) => ({
                text: badge.label,
                tone:
                  badge.type === 'DV'
                    ? 'border-sky-200 bg-sky-50 text-sky-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800',
              })),
            ];

            return (
              <li key={entry.MaLichSuGiaoNhan ?? idx} className="relative">
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 -left-[27px] h-3.5 w-3.5 rounded-full border-2 ring-4 ${getDotTone(
                    entry.TrangThaiSau
                  )}`}
                />
                <div className="min-w-0 space-y-2 rounded-2xl border border-border-subtle bg-surface-subtle/80 p-3">
                  <p
                    dir="auto"
                    className="text-sm font-extrabold text-ink break-words [overflow-wrap:anywhere]"
                  >
                    {entry.TrangThaiTruoc ? (
                      <>
                        <span className="font-semibold text-slate-600">{entry.TrangThaiTruoc}</span>
                        <span aria-hidden="true" className="mx-1.5 text-slate-400">→</span>
                      </>
                    ) : null}
                    <span>{entry.TrangThaiSau}</span>
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock aria-hidden="true" className="size-3.5 shrink-0 text-slate-500" />
                      {formatDateTime(entry.ThoiDiemCapNhat)}
                    </span>
                    <span className="inline-flex min-w-0 items-center gap-1 font-medium text-slate-700">
                      <User aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
                      <span dir="auto" className="break-words [overflow-wrap:anywhere]">
                        {formatActorLabel(entry)}
                      </span>
                    </span>
                  </div>

                  {(entry.SoTuiNhan != null || entry.LyDo) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {entry.SoTuiNhan != null && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-primary tabular-nums">
                          <Package aria-hidden="true" className="size-3.5" />
                          {entry.SoTuiNhan} túi
                        </span>
                      )}
                      {entry.LyDo && (
                        <span
                          dir="auto"
                          className="inline-flex max-w-full items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-danger-ink break-words [overflow-wrap:anywhere]"
                        >
                          {entry.LyDo}
                        </span>
                      )}
                    </div>
                  )}

                  {details.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {details.map((detail, detailIndex) => (
                        <span
                          key={`${detail.text}-${detailIndex}`}
                          dir="auto"
                          className={`inline-flex max-w-full rounded-xl border px-2.5 py-1 text-xs font-medium break-words [overflow-wrap:anywhere] ${detail.tone}`}
                        >
                          {detail.text}
                        </span>
                      ))}
                    </div>
                  )}

                  {entry.ThoiGianHenLaiDeXuat && (
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-ink tabular-nums">
                      <CalendarClock aria-hidden="true" className="size-3.5 shrink-0" />
                      Hẹn lại: {formatDateTime(entry.ThoiGianHenLaiDeXuat)}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
