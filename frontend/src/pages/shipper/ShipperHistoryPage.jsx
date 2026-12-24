import { useState } from 'react';
import { useApiData } from '../../api/useApiData';
import DeliveryTimeline from '../../components/DeliveryTimeline';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime, getHueDateString } from '../../utils/format';

export default function ShipperHistoryPage() {
  const [date, setDate] = useState(getHueDateString);
  const [period, setPeriod] = useState('day');
  const [id, setId] = useState(null);
  const { data, error, loading } = useApiData('/deliveries?scope=mine&limit=500', 0, true);
  const end = period === 'week' && date ? new Date(Date.parse(date) + 6 * 86400000).toISOString().slice(0, 10) : date;
  const items = data?.data?.filter((item) => {
    const finished = (item.ThoiDiemHoanThanh || item.ThoiDiemCapNhat || item.ThoiGianHen || '').slice(0, 10);
    return ['Giao thành công', 'Giao thất bại'].includes(item.TrangThaiGiaoNhan) && (!date || (finished >= date && finished <= end));
  });
  const success = items?.filter((item) => item.TrangThaiGiaoNhan === 'Giao thành công').length || 0;
  return <div className="space-y-4">
    <h1 className="text-xl font-extrabold">Lịch sử giao nhận</h1>
    <div className="flex flex-wrap gap-2"><label>Ngày bắt đầu<input type="date" className="evo-input" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label>Khoảng thời gian<select className="evo-select" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="day">Ngày</option><option value="week">7 ngày</option></select></label></div>
    {data && <div className="evo-card p-4">Thành công <strong>{success}</strong> · Hoa hồng ước tính <strong>{formatCurrency(success * data.hoaHongMoiLuotShip)}</strong></div>}
    <StatusBanner type="error" message={error} />
    {loading && <p role="status">Đang tải lịch sử…</p>}
    {items?.length === 0 && <p>Chưa có lượt trong khoảng đã chọn.</p>}
    {items?.map((item) => <article className="evo-card space-y-2 p-4" key={item.MaYeuCauGiaoNhan}>
      <h2 className="font-bold">{item.LoaiLuot} · {item.TrangThaiGiaoNhan}</h2>
      <p>{formatDateTime(item.ThoiDiemHoanThanh || item.ThoiDiemCapNhat || item.ThoiGianHen)}</p>
      {item.LyDoThatBai && <p>{item.LyDoThatBai}</p>}
      <button className="evo-btn-secondary" onClick={() => setId(item.MaYeuCauGiaoNhan)}>Xem diễn tiến</button>
    </article>)}
    {id && <Modal open title="Lịch sử lượt giao nhận" onClose={() => setId(null)}><DeliveryTimeline id={id} /></Modal>}
  </div>;
}
