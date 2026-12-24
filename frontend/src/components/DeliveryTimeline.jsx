import { useApiData } from '../api/useApiData';
import StatusBanner from './StatusBanner';
import { formatDateTime } from '../utils/format';

export default function DeliveryTimeline({ id }) {
  const { data, error, loading } = useApiData('/deliveries/' + encodeURIComponent(id) + '/timeline');
  if (loading) return <p role="status">Đang tải lịch sử giao nhận…</p>;
  return <div className="space-y-3">
    <StatusBanner type="error" message={error} />
    <ol className="ml-2 space-y-4 border-l border-border-subtle pl-4">
      {data?.map((entry) => <li key={entry.MaLichSuGiaoNhan}>
        <p className="font-semibold">{entry.TrangThaiTruoc ? entry.TrangThaiTruoc + ' → ' : ''}{entry.TrangThaiSau}</p>
        <p className="text-sm text-slate-600">{formatDateTime(entry.ThoiDiemCapNhat)} {entry.MaNhanVienThucHien}</p>
        {entry.SoTuiNhan != null && <p>Số túi nhận: {entry.SoTuiNhan}</p>}
        {[entry.LyDo, entry.GhiChu].filter(Boolean).join(' · ')}
        {entry.ThoiGianHenLaiDeXuat && <p>Hẹn lại {formatDateTime(entry.ThoiGianHenLaiDeXuat)}</p>}
      </li>)}
    </ol>
  </div>;
}
