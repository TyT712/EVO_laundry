import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowRight, CalendarClock, Clock3, MapPin, PackageCheck,
  QrCode, Sparkles, Star, Truck, WashingMachine,
} from 'lucide-react';
import { api } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import CustomerPortalPage from './CustomerPortalPage';
import {
  formatPromoDiscount, groupServices, TrackingForm, usePortalTrackingRoute,
} from './portalShared';

const PORTAL_ID = 'cong-khach-hang';
const DELIVERY_FEE = '20.000đ/lượt';
const HOURS = '07:00–22:00';
const EMPTY_LIST = [];
const NAV_LINKS = [
  ['quy-trinh', 'Quy trình'],
  ['bang-gia', 'Bảng giá'],
  ['danh-gia', 'Đánh giá'],
  [PORTAL_ID, 'Tra cứu & Đặt lịch'],
];
const STEPS = [
  [CalendarClock, 'Gửi đồ', 'Đặt lịch lấy đồ online hoặc mang đồ đến quầy tại TP. Huế.'],
  [WashingMachine, 'Giặt sấy & cân', 'Đồ được giặt sấy riêng. Dịch vụ tính theo Kg được cân sau khi giặt sấy.'],
  [PackageCheck, 'Là hơi & đóng gói', 'Là hơi theo dịch vụ đã chọn, gấp gọn và đóng gói đồ sạch.'],
  [QrCode, 'Tra cứu & nhận đồ', `Quét mã QR trên phiếu để xem tiến độ. Nhận tại quầy hoặc giao tận nơi ${DELIVERY_FEE}.`],
];
const SECTION = 'mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8';
const SECTION_HEADING = 'text-2xl font-extrabold tracking-tight sm:text-3xl';

function scrollToSection(id, smooth = true) {
  const section = document.getElementById(id);
  section?.focus({ preventScroll: true });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  section?.scrollIntoView({ behavior: smooth && !reduceMotion ? 'smooth' : 'instant' });
}

function SectionLink({ section, children, ...props }) {
  return (
    <a
      {...props}
      href={`#${section}`}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        scrollToSection(section);
      }}
    >
      {children}
    </a>
  );
}

function CatalogMessage({ result, loading, unavailable, empty }) {
  const message = !result ? loading : result.status === 'rejected' ? unavailable : empty;
  return <p role="status" className="rounded-xl border border-border-subtle bg-surface p-4 text-sm text-slate-600">{message}</p>;
}

function RatingStars({ rating }) {
  return (
    <span role="img" aria-label={`${rating}/5 sao`} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden="true"
          className={star <= rating ? 'size-4 fill-current text-amber-ink' : 'size-4 text-slate-400'}
        />
      ))}
    </span>
  );
}

export default function CustomerLandingPage() {
  const { routeTrackCode, updateTrackingRoute } = usePortalTrackingRoute();
  const [heroCode, setHeroCode] = useState('');
  const [trackRefreshKey, setTrackRefreshKey] = useState(0);
  const [portalTab, setPortalTab] = useState('track');
  const [bookingPromo, setBookingPromo] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const scrollOnTrackChange = useRef('instant');

  useEffect(() => {
    const controller = new AbortController();
    // Strict Mode can clean up its first effect before any request needs to start.
    queueMicrotask(async () => {
      const { signal } = controller;
      if (signal.aborted) return;
      const [services, promos, reviews] = await Promise.allSettled([
        api.get('/portal/services', { signal }),
        api.get('/portal/promos', { signal }),
        api.get('/portal/reviews', { signal }),
      ]);
      if (!signal.aborted) setCatalog({ services, promos, reviews });
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!routeTrackCode) return;
    const frame = requestAnimationFrame(() => {
      scrollToSection(PORTAL_ID, scrollOnTrackChange.current === 'smooth');
      scrollOnTrackChange.current = 'instant';
    });
    return () => cancelAnimationFrame(frame);
  }, [routeTrackCode]);

  const services = catalog?.services.value ?? EMPTY_LIST;
  const promos = catalog?.promos.value ?? EMPTY_LIST;
  const reviewsData = catalog?.reviews.value;
  const serviceGroups = useMemo(() => groupServices(services), [services]);
  const totalReviews = Number(reviewsData?.summary?.totalReviews ?? 0);
  const averageRating = Number(reviewsData?.summary?.averageRating ?? 0);
  const ratingText = totalReviews > 0
    ? `${averageRating.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}/5 từ ${totalReviews.toLocaleString('vi-VN')} đánh giá thực tế`
    : '';
  const reviewItems = reviewsData?.items?.slice(0, 6) ?? EMPTY_LIST;

  function openPortal(tab) {
    setPortalTab(tab);
    scrollToSection(PORTAL_ID);
  }

  function trackFromHero(code) {
    if (code === routeTrackCode) {
      setTrackRefreshKey((key) => key + 1);
      openPortal('track');
      return;
    }
    scrollOnTrackChange.current = 'smooth';
    setPortalTab('track');
    updateTrackingRoute(code);
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
          <SectionLink section="main-content" className="flex min-h-11 items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-white">
              <Sparkles aria-hidden="true" className="size-5" />
            </span>
            <span>
              <span className="block font-extrabold leading-tight">EVO Laundry</span>
              <span className="block text-xs font-semibold text-cyan-ink">Giặt Sấy TP. Huế</span>
            </span>
          </SectionLink>

          <nav aria-label="Điều hướng chính" className="hidden items-center gap-4 lg:flex xl:gap-6">
            {NAV_LINKS.map(([id, label]) => (
              <SectionLink key={id} section={id} className="py-2 text-sm font-bold hover:text-primary">
                {label}
              </SectionLink>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            <button type="button" onClick={() => openPortal('book')} className="evo-btn-primary min-h-11">
              Đặt lịch lấy đồ
            </button>
            <button type="button" onClick={() => openPortal('account')} className="evo-btn-secondary min-h-11">
              Tài khoản OTP
            </button>
            {import.meta.env.VITE_APP_TARGET === 'all' && (
              <Link to="/login" className="px-1 py-2 text-xs font-bold text-primary hover:underline">
                Nhân viên
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className="border-b border-border-subtle bg-linear-to-br from-surface via-surface-subtle to-primary-soft" aria-labelledby="hero-title">
          <div className={`${SECTION} grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:py-20`}>
            <div>
              <p className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-cyan-ink">
                <MapPin aria-hidden="true" className="size-4" /> Giặt sấy tại TP. Huế
              </p>
              <h1 id="hero-title" className="max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl xl:text-6xl">
                Giặt sấy sạch thơm, <span className="text-primary">giao nhận tận nơi</span>
              </h1>
              <p className="mt-5 max-w-xl leading-relaxed text-slate-700 sm:text-lg">
                EVO Laundry phục vụ 3 ca mỗi ngày từ {HOURS}. Đồ tính theo Kg được cân sau giặt sấy.
                Phí lấy hoặc giao trả tận nơi {DELIVERY_FEE}.
              </p>
              {ratingText && (
                <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface px-3 py-1.5 text-sm font-semibold">
                  <Star aria-hidden="true" className="size-4 fill-current text-amber-ink" /> {ratingText}
                </p>
              )}
              <div className="mt-6 flex flex-wrap gap-2">
                <button type="button" onClick={() => openPortal('book')} className="evo-btn-gradient min-h-11">
                  Đặt lịch lấy đồ tận nơi <ArrowRight aria-hidden="true" className="size-4" />
                </button>
                <SectionLink section="bang-gia" className="evo-btn-secondary min-h-11">
                  Xem bảng giá niêm yết <ArrowDown aria-hidden="true" className="size-4" />
                </SectionLink>
              </div>
            </div>

            <div className="rounded-3xl bg-linear-to-br from-primary-hover to-cyan-ink p-5 text-white shadow-lg sm:p-8">
              <QrCode aria-hidden="true" className="mb-4 size-9" />
              <h2 className="text-2xl font-extrabold">Tra cứu đơn giặt</h2>
              <p className="mb-5 mt-2 text-sm leading-relaxed text-white">
                Nhập mã trên phiếu giặt hoặc quét mã QR để xem tiến độ và thời gian hẹn trả.
              </p>
              <div className="text-ink">
                <TrackingForm value={heroCode} onChange={setHeroCode} onTrack={trackFromHero} showLabel />
              </div>
            </div>
          </div>
        </section>

        <section id="quy-trinh" tabIndex={-1} aria-labelledby="process-title" className={SECTION}>
          <h2 id="process-title" className={SECTION_HEADING}>Quy trình giặt sấy 4 bước</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([Icon, title, description], index) => (
              <li key={title} className="evo-card p-5">
                <div className="mb-4 flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span aria-hidden="true" className="text-sm font-bold text-cyan-ink">Bước {index + 1}</span>
                </div>
                <h3 className="font-extrabold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="bang-gia" tabIndex={-1} aria-labelledby="pricing-title" className="border-y border-border-subtle bg-surface-subtle">
          <div className={SECTION}>
            <h2 id="pricing-title" className={SECTION_HEADING}>Bảng giá niêm yết</h2>
            <p className="mb-6 mt-2 text-sm text-slate-600">
              Giá sàn là mức tính tối thiểu cho từng dịch vụ theo Kg sau khi cân.
            </p>
            {serviceGroups.length > 0 ? (
              <div className="grid items-start gap-4 lg:grid-cols-3">
                {serviceGroups.map(({ nhom, items }) => (
                  <div key={nhom} className="evo-card overflow-hidden">
                    <h3 className="bg-primary-soft px-5 py-3 font-extrabold text-primary-hover">{nhom}</h3>
                    <ul className="divide-y divide-border-soft px-5">
                      {items.map((service) => (
                        <li key={service.MaDichVu} className="py-3">
                          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
                            <span className="font-bold">{service.TenDichVu}</span>
                            <span className="font-extrabold tabular-nums text-primary">
                              {formatCurrency(service.DonGiaNiemYet ?? service.DonGia)}/{service.DonViTinh}
                            </span>
                          </div>
                          {service.DonViTinh === 'Kg' && Number(service.MucGiaToiThieu) > 0 && (
                            <p className="mt-1 text-xs tabular-nums text-slate-600">
                              Giá sàn {formatCurrency(service.MucGiaToiThieu)}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <CatalogMessage result={catalog?.services} loading="Đang tải bảng giá…"
                unavailable="Chưa tải được bảng giá." empty="Hiện chưa có dịch vụ niêm yết." />
            )}

            <h3 className="mb-4 mt-8 text-xl font-extrabold">Ưu đãi đang mở</h3>
            {promos.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {promos.map((promo) => (
                  <article key={promo.MaCode} className="evo-card flex flex-col items-start gap-2 p-5">
                    <span className="rounded-lg bg-primary-soft px-2.5 py-1 font-mono text-sm font-bold text-primary-hover">{promo.MaCode}</span>
                    <h4 className="font-extrabold">{promo.TenChuongTrinh}</h4>
                    <p className="text-sm text-slate-700">{formatPromoDiscount(promo)}</p>
                    <p className="mb-2 text-sm tabular-nums text-slate-600">Đơn từ {formatCurrency(promo.DonToiThieu)}</p>
                    <button
                      type="button"
                      className="evo-btn-secondary mt-auto min-h-11"
                      onClick={() => {
                        setBookingPromo({ MaCode: promo.MaCode });
                        openPortal('book');
                      }}
                    >
                      Dùng mã này đặt lịch <ArrowRight aria-hidden="true" className="size-4" />
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <CatalogMessage result={catalog?.promos} loading="Đang tải ưu đãi…"
                unavailable="Chưa tải được ưu đãi." empty="Hiện chưa có ưu đãi đang mở." />
            )}
          </div>
        </section>

        <section id="danh-gia" tabIndex={-1} aria-labelledby="reviews-title" className={SECTION}>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 id="reviews-title" className={SECTION_HEADING}>Đánh giá thực tế từ khách hàng Huế</h2>
            {ratingText && (
              <p className="inline-flex items-center gap-2 font-bold text-cyan-ink">
                <Star aria-hidden="true" className="size-5 fill-current text-amber-ink" /> {ratingText}
              </p>
            )}
          </div>
          {reviewItems.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reviewItems.map((review) => (
                <article key={review.MaDanhGia} className="evo-card flex flex-col items-start gap-3 p-5">
                  <RatingStars rating={review.SoSao} />
                  {review.TheNhanXet && (
                    <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-cyan-ink">{review.TheNhanXet}</span>
                  )}
                  {review.NhanXet && <blockquote className="break-words text-sm leading-relaxed text-slate-700">“{review.NhanXet}”</blockquote>}
                  <div className="mt-auto flex w-full flex-wrap items-center justify-between gap-2 border-t border-border-soft pt-3">
                    <h3 className="text-sm font-bold">{review.TenKhachHangAnDanh}</h3>
                    <span className="text-xs tabular-nums text-slate-600">{formatDate(review.ThoiDiemDanhGia)}</span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <CatalogMessage result={catalog?.reviews} loading="Đang tải đánh giá…"
              unavailable="Chưa tải được đánh giá." empty="Hiện chưa có đánh giá từ khách hàng." />
          )}
        </section>

        <section id={PORTAL_ID} tabIndex={-1} aria-labelledby="portal-title" className="border-t border-border-subtle bg-primary-soft/50">
          <div className={SECTION}>
            <h2 id="portal-title" className={`${SECTION_HEADING} mb-5`}>Tra cứu &amp; Đặt lịch</h2>
            <CustomerPortalPage
              embedded
              trackRefreshKey={trackRefreshKey}
              externalTab={portalTab}
              onTabChange={setPortalTab}
              preloadedServices={catalog ? services : null}
              preloadedPromos={catalog ? promos : null}
              skipInitialCatalogFetch
              bookingPromo={bookingPromo}
            />
          </div>
        </section>
      </main>

      <footer className="bg-primary-hover text-white">
        <div className={`${SECTION} grid gap-6 sm:grid-cols-2 lg:grid-cols-3`}>
          <div>
            <h2 className="text-xl font-extrabold">EVO Laundry TP. Huế</h2>
            <p className="mt-2 flex items-center gap-2 text-sm">
              <Clock3 aria-hidden="true" className="size-4 shrink-0" /> 3 ca mỗi ngày, {HOURS}
            </p>
            <p className="mt-2 text-sm">Số 42 Lê Lợi, TP. Huế</p>
            <p className="mt-2 text-sm">
              <a href="tel:0905123456" className="hover:underline">Hotline: 0905 123 456</a>
            </p>
          </div>
          <div>
            <h2 className="font-extrabold">Khu vực giao nhận</h2>
            <p className="mt-2 text-sm leading-relaxed">
              Lê Lợi, Hùng Vương, Nguyễn Huệ, Bà Triệu, Đống Đa, KTX Trường Bia, An Cựu City.
            </p>
          </div>
          <div>
            <h2 className="flex items-center gap-2 font-extrabold">
              <Truck aria-hidden="true" className="size-5" /> Giao nhận tận nơi
            </h2>
            <p className="mt-2 text-sm">{DELIVERY_FEE} lấy đồ hoặc giao trả</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
