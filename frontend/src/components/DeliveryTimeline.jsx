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
        label: type === 'DV'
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

function getTimelineTone(entry, index) {
  const status = String(entry.TrangThaiSau || '').toLocaleLowerCase('vi');
  if (status.includes('thất bại')) return 'bg-rose-500';
  if (status.includes('thành công')) return 'bg-emerald-500';
  return index === 0 ? 'bg-sky-600' : 'bg-slate-300';
}

export default function DeliveryTimeline({ id }) {
  const { data, error, loading } = useApiData('/deliveries/' + encodeURIComponent(id) + '/timeline');
  if (loading) return <p role="status">Đang tải lịch sử giao nhận…</p>;
  return <div className="space-y-3">
    <StatusBanner type="error" message={error} />
    <ol className="ml-2 space-y-5 border-l border-border-subtle pl-4">
      {data?.map((entry, index) => {
        const parsed = parseNote(entry.GhiChu);
        const details = [
          ...parsed.notes.map((text) => ({ text, tone: 'border-slate-200 bg-slate-50 text-slate-700' })),
          ...parsed.badges.map((badge) => ({
            text: badge.label,
            tone: badge.type === 'DV'
              ? 'border-sky-200 bg-sky-50 text-sky-800'
              : 'border-amber-200 bg-amber-50 text-amber-800',
          })),
        ];
        return (
          <li key={entry.MaLichSuGiaoNhan} className="relative space-y-1.5">
            <span
              aria-hidden="true"
              className={`absolute -left-[21px] top-1 size-2.5 rounded-full ring-4 ring-white ${getTimelineTone(entry, index)}`}
            />
            <p className="font-semibold text-ink">
              {entry.TrangThaiTruoc ? entry.TrangThaiTruoc + ' → ' : ''}{entry.TrangThaiSau}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 tabular-nums">
              <span>{formatDateTime(entry.ThoiDiemCapNhat)}</span>
              {entry.MaNhanVienThucHien && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-700">
                  {entry.MaNhanVienThucHien}
                </span>
              )}
            </div>
            {entry.SoTuiNhan != null && (
              <span className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800">
                {entry.SoTuiNhan} túi
              </span>
            )}
            {entry.LyDo && (
              <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
                {entry.LyDo}
              </span>
            )}
            {details.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {details.map((detail, detailIndex) => (
                  <span
                    key={`${detail.text}-${detailIndex}`}
                    className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${detail.tone}`}
                  >
                    {detail.text}
                  </span>
                ))}
              </div>
            )}
            {entry.ThoiGianHenLaiDeXuat && (
              <p className="text-xs text-slate-600">Hẹn lại {formatDateTime(entry.ThoiGianHenLaiDeXuat)}</p>
            )}
          </li>
        );
      })}
    </ol>
  </div>;
}
