import { useCallback, useState } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useApiData } from '../../api/useApiData';
import FlashPromoSection from './FlashPromoSection';
import { TrackingForm } from './portalShared';

export default function CustomerHomePage() {
  const [code, setCode] = useState('');
  const [flashRefreshKey, setFlashRefreshKey] = useState(0);
  const refreshFlashPromos = useCallback(() => setFlashRefreshKey((key) => key + 1), []);
  const navigate = useNavigate();
  const reviews = useApiData('/portal/reviews');
  const flashPromos = useApiData('/portal/flash-promos', flashRefreshKey);
  const fiveStarReviews = (reviews.data?.items || []).filter((review) => Number(review.SoSao) === 5).slice(0, 3);
  return <>
    <section className="grid items-center gap-6 rounded-3xl border border-sky-200/60 bg-[#dff1fe]/68 px-5 py-10 backdrop-blur-sm sm:grid-cols-2 sm:p-12">
      <div className="space-y-4"><h1 className="text-3xl font-extrabold sm:text-5xl">Giặt sấy và giao nhận tận nơi tại Huế</h1>
        <p>Đặt lịch lấy đồ hoặc ghé EVO Laundry tại 42 Lê Lợi.</p>
        <Link className="evo-btn-primary" to="/book">Đặt lịch lấy đồ</Link></div>
      <div className="evo-card space-y-3 p-4"><h2 className="font-bold">Tra cứu nhanh</h2>
        <TrackingForm value={code} onChange={setCode} onTrack={(value) => navigate('/track/' + encodeURIComponent(value))} /></div>
    </section>
    <FlashPromoSection flashPromos={flashPromos} onDrop={refreshFlashPromos} />
    <section className="space-y-3"><h2 className="text-xl font-bold">Quy trình giặt sấy</h2>
      <ol className="grid gap-3 sm:grid-cols-4">{['Nhận đồ', 'Giặt và sấy', 'Cân và xác nhận chi phí', 'Trả đồ'].map((step, index) => <li className="evo-card p-4" key={step}>{index + 1}. {step}</li>)}</ol></section>
    <div className="grid gap-3 sm:grid-cols-2">
      <Link className="evo-card flex cursor-pointer items-center gap-2 p-5 font-bold text-primary transition-colors duration-200 hover:bg-primary-soft motion-reduce:transition-none" to="/prices">
        Xem bảng giá dịch vụ <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
      </Link>
      <Link className="evo-card flex cursor-pointer items-center gap-2 p-5 font-bold text-primary transition-colors duration-200 hover:bg-primary-soft motion-reduce:transition-none" to="/2hand">
        Khám phá Góc thanh lý 2hand <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
      </Link>
    </div>
    {fiveStarReviews.length > 0 && (
      <section className="space-y-3">
        <h2 className="text-xl font-bold">Đánh giá của khách tại Huế</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {fiveStarReviews.map((review) => (
            <figure key={review.MaDanhGia || review.ThoiDiemDanhGia} className="evo-card flex flex-col gap-3 p-5">
              <div className="flex items-center gap-0.5" role="img" aria-label="Đánh giá 5 sao">
                {Array.from({ length: 5 }, (_, index) => (
                  <Star key={index} aria-hidden="true" className="h-4 w-4 fill-amber-400 text-amber-400" />
                ))}
              </div>
              {review.NhanXet && <blockquote className="wrap-break-word text-sm leading-relaxed text-ink">{review.NhanXet}</blockquote>}
              {review.TheNhanXet && <span className="w-fit rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">{review.TheNhanXet}</span>}
              <figcaption className="mt-auto pt-1 text-sm font-semibold text-muted-foreground">{review.TenKhachHangAnDanh}</figcaption>
            </figure>
          ))}
        </div>
      </section>
    )}
  </>;
}
