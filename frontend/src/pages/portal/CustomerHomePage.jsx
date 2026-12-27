import { useCallback, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Gift,
  PackageCheck,
  Scale,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Truck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useApiData } from '../../api/useApiData';
import FlashPromoSection from './FlashPromoSection';
import { TrackingForm } from './portalShared';

const laundrySteps = [
  { icon: ShoppingBag, title: 'Nhận đồ', description: 'Gửi tại quầy hoặc đặt shipper lấy tận nhà' },
  { icon: Sparkles, title: 'Giặt và sấy', description: 'Giặt riêng từng đơn, sấy khô thơm sạch' },
  { icon: Scale, title: 'Cân và xác nhận giá', description: 'Cân chính xác sau giặt, minh bạch giá sàn' },
  { icon: PackageCheck, title: 'Trả đồ', description: 'Nhận tại tiệm hoặc giao trả tận nơi 20.000đ' },
];

const quickLinks = [
  {
    to: '/prices',
    icon: Tag,
    tint: 'bg-primary-soft text-primary',
    title: 'Bảng giá dịch vụ',
    description: 'Minh bạch giá niêm yết & giá sàn cho Áo quần, Chăn ga, Là hơi.',
    cta: 'Xem bảng giá',
  },
  {
    to: '/2hand',
    icon: ShoppingBag,
    tint: 'bg-cyan-50 text-cyan-ink',
    title: 'Góc thanh lý 2hand',
    description: 'Đồ sạch thơm chọn lọc tại tiệm · ẩn hoàn toàn thông tin chủ cũ.',
    cta: 'Khám phá ngay',
  },
  {
    to: '/account',
    icon: Gift,
    tint: 'bg-emerald-50 text-emerald-ink',
    title: 'Tài khoản & Tích điểm',
    description: 'Lưu sổ địa chỉ Huế, xem lịch sử đơn, đổi điểm & bảng kê B2B.',
    cta: 'Mở tài khoản',
  },
];

export default function CustomerHomePage() {
  const [code, setCode] = useState('');
  const [flashRefreshKey, setFlashRefreshKey] = useState(0);
  const refreshFlashPromos = useCallback(() => setFlashRefreshKey((key) => key + 1), []);
  const navigate = useNavigate();
  const reviews = useApiData('/portal/reviews');
  const flashPromos = useApiData('/portal/flash-promos', flashRefreshKey);
  const reviewSummary = reviews.data?.summary;
  const totalReviews = Number(reviewSummary?.totalReviews || 0);
  const averageRating = Number(reviewSummary?.averageRating || 0);
  const fiveStarReviews = (reviews.data?.items || []).filter((review) => Number(review.SoSao) === 5).slice(0, 3);

  return <>
    <section className="grid items-center gap-6 rounded-3xl border border-sky-200/60 bg-[#dff1fe]/68 px-5 py-9 backdrop-blur-sm sm:grid-cols-2 sm:p-11">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700">
          {totalReviews > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white/90 px-3 py-1 text-ink shadow-2xs">
              <Star aria-hidden="true" className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span className="font-data font-bold tabular-nums">{averageRating.toFixed(1)}</span>
              <span className="text-slate-500">·</span>
              <span className="font-data tabular-nums">{totalReviews}</span>
              <span>đánh giá</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white/90 px-3 py-1 text-ink shadow-2xs">
            <Clock aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
            <span className="font-data">07:00–22:00</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white/90 px-3 py-1 text-ink shadow-2xs">
            <Truck aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
            <span>Giao nhận TP. Huế <strong className="font-data text-primary">20.000đ</strong>/lượt</span>
          </span>
        </div>

        <h1 className="text-3xl font-extrabold leading-[1.18] sm:text-5xl">Giặt sấy và giao nhận tận nơi tại Huế</h1>
        <p className="text-sm leading-relaxed text-slate-700 sm:text-base">
          Giặt riêng từng đơn, cân chính xác sau khi giặt. Đặt lịch lấy đồ tận nhà hoặc ghé EVO Laundry tại 42 Lê Lợi.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link className="evo-btn-primary min-h-11 px-5" to="/book">Đặt lịch lấy đồ</Link>
          <Link className="evo-btn-secondary min-h-11 px-4" to="/prices">Xem bảng giá</Link>
        </div>
      </div>

      <div className="evo-card space-y-3 p-4 sm:p-5">
        <div className="space-y-1">
          <h2 className="font-bold text-ink">Tra cứu nhanh đơn giặt</h2>
          <p className="text-xs text-muted-foreground">Nhập mã đơn (DG...) hoặc mã QR in trên phiếu biên nhận.</p>
        </div>
        <TrackingForm embedded value={code} onChange={setCode} onTrack={(value) => navigate('/track/' + encodeURIComponent(value))} />
      </div>
    </section>

    <FlashPromoSection flashPromos={flashPromos} onDrop={refreshFlashPromos} />

    <section className="space-y-3">
      <h2 className="text-xl font-bold">Quy trình giặt sấy</h2>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {laundrySteps.map(({ icon: Icon, title, description }, index) => (
          <li key={title} className="evo-card space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <Icon aria-hidden="true" className="h-10 w-10 rounded-xl bg-primary-soft p-2 text-primary" />
              <span className="rounded-full bg-primary-soft px-2.5 py-1 font-data text-xs font-bold text-primary">{index + 1}</span>
            </div>
            <h3 className="font-bold text-ink">{title}</h3>
            <p className="text-sm text-muted-foreground">{description}</p>
          </li>
        ))}
      </ol>
    </section>

    <section aria-label="Tiện ích nhanh" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {quickLinks.map(({ to, icon: Icon, tint, title, description, cta }) => (
        <Link
          key={to}
          to={to}
          className="evo-card group flex min-w-0 cursor-pointer flex-col gap-3 p-5 transition-colors duration-200 hover:border-primary/40 hover:bg-primary-soft/50 motion-reduce:transition-none"
        >
          <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${tint}`}>
            <Icon aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="space-y-1">
            <h2 className="font-bold text-ink">{title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
          </div>
          <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm font-bold text-primary">
            {cta} <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </span>
        </Link>
      ))}
    </section>

    {fiveStarReviews.length > 0 && (
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold">Đánh giá 5 sao của khách tại Huế</h2>
          {totalReviews > 0 && (
            <p className="text-sm font-semibold text-muted-foreground">
              Trung bình <span className="font-data text-ink">{averageRating.toFixed(1)}/5</span> từ <span className="font-data text-ink">{totalReviews}</span> lượt đánh giá
            </p>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {fiveStarReviews.map((review, index) => (
            <figure key={review.MaDanhGia || `${review.ThoiDiemDanhGia}-${index}`} className="evo-card flex min-w-0 flex-col gap-3 p-5">
              <div className="flex items-center gap-0.5" role="img" aria-label="Đánh giá 5 sao">
                {Array.from({ length: 5 }, (_, starIdx) => (
                  <Star key={starIdx} aria-hidden="true" className="h-4 w-4 fill-amber-400 text-amber-400" />
                ))}
              </div>
              {review.NhanXet && <blockquote dir="auto" className="min-w-0 wrap-break-word text-sm leading-relaxed text-ink">{review.NhanXet}</blockquote>}
              {review.TheNhanXet && <span dir="auto" className="min-w-0 max-w-full self-start wrap-break-word rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">{review.TheNhanXet}</span>}
              <figcaption dir="auto" className="mt-auto min-w-0 wrap-break-word pt-1 text-sm font-semibold text-muted-foreground">{review.TenKhachHangAnDanh}</figcaption>
            </figure>
          ))}
        </div>
      </section>
    )}
  </>;
}
