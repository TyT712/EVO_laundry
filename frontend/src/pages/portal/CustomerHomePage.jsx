import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApiData } from '../../api/useApiData';
import { TrackingForm } from './portalShared';

export default function CustomerHomePage() {
  const [code, setCode] = useState('');
  const navigate = useNavigate();
  const reviews = useApiData('/portal/reviews');
  return <>
    <section className="grid items-center gap-6 rounded-3xl border border-sky-200/60 bg-[#dff1fe]/68 px-5 py-10 backdrop-blur-sm sm:grid-cols-2 sm:p-12">
      <div className="space-y-4"><h1 className="text-3xl font-extrabold sm:text-5xl">Giặt sấy và giao nhận tận nơi tại Huế</h1>
        <p>Đặt lịch lấy đồ hoặc ghé EVO Laundry tại 42 Lê Lợi.</p>
        <Link className="evo-btn-primary" to="/book">Đặt lịch lấy đồ</Link></div>
      <div className="evo-card space-y-3 p-4"><h2 className="font-bold">Tra cứu nhanh</h2>
        <TrackingForm value={code} onChange={setCode} onTrack={(value) => navigate('/track/' + encodeURIComponent(value))} /></div>
    </section>
    <section className="space-y-3"><h2 className="text-xl font-bold">Quy trình giặt sấy</h2>
      <ol className="grid gap-3 sm:grid-cols-4">{['Nhận đồ', 'Giặt và sấy', 'Cân và xác nhận chi phí', 'Trả đồ'].map((step, index) => <li className="evo-card p-4" key={step}>{index + 1}. {step}</li>)}</ol></section>
    <div className="grid gap-3 sm:grid-cols-2">
      <Link className="evo-card p-5 font-bold text-primary" to="/prices">Bảng giá và ưu đãi đang mở →</Link>
      <Link className="evo-card p-5 font-bold text-primary" to="/2hand">Khám phá Góc thanh lý 2hand →</Link>
    </div>
    {reviews.data?.items?.length > 0 && <section className="space-y-3"><h2 className="text-xl font-bold">Đánh giá của khách tại Huế</h2><div className="grid gap-3 sm:grid-cols-3">
      {reviews.data.items.slice(0, 3).map((review) => <blockquote key={review.MaDanhGia || review.ThoiDiemDanhGia} className="evo-card p-4">
        <p className="font-bold text-amber-ink">{review.SoSao}/5 sao</p><p>{review.NhanXet || review.TheNhanXet}</p><cite className="text-sm text-slate-600">{review.TenKhachHangAnDanh}</cite>
      </blockquote>)}</div></section>}
  </>;
}
