import { useState } from 'react';
import { HelpCircle, Phone, Scale, ShieldCheck, Sparkles, Truck, Warehouse } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { APP_TARGET } from '../config/appTarget';
import { CustomerAuthProvider, useCustomerAuth } from '../context/CustomerAuthContext';
import Modal from './Modal';
import { NavDrawer, WorkspaceLink } from './WorkspaceNav';

const STORE_PHONE = String(import.meta.env.VITE_STORE_PHONE || '0905123456').trim() || '0905123456';
const STORE_PHONE_HREF = `tel:${STORE_PHONE.replace(/[^+\d]/g, '') || '0905123456'}`;
const STORE_PHONE_DIGITS = STORE_PHONE.replace(/\D/g, '');
const STORE_PHONE_DISPLAY = STORE_PHONE_DIGITS.length === 10
  ? STORE_PHONE_DIGITS.replace(/(\d{4})(\d{3})(\d{3})/, '$1 $2 $3')
  : STORE_PHONE;

const POLICY_ITEMS = [
  {
    icon: Scale,
    title: 'Cân chính xác sau khi giặt & giá sàn tối thiểu',
    body: 'Đồ tính theo Kg (Áo quần, Chăn ga) được giặt sấy riêng từng đơn và cân sau khi giặt để chốt tiền chính xác. Nếu khối lượng thực tế thấp hơn định mức, hệ thống áp dụng giá sàn tối thiểu công khai trên bảng giá. Dịch vụ Là hơi tính theo chiếc ngay khi tiếp nhận.',
  },
  {
    icon: Truck,
    title: 'Giao nhận tận nơi nội thành TP. Huế (20.000đ/lượt)',
    body: 'Phí lấy đồ hoặc giao trả tận nơi đồng giá 20.000đ/lượt trong phạm vi nội thành TP. Huế, phục vụ 07:00–22:00 mỗi ngày. Đơn đã thanh toán trước khi giao không thu thêm tiền hộ (COD = 0đ).',
  },
  {
    icon: Sparkles,
    title: 'Điểm tích lũy & Săn mã giờ vàng',
    body: 'Khách hàng có số điện thoại được tích tự động 1 điểm cho mỗi 1.000đ thanh toán và quy đổi theo bội số 100 điểm = 1.000đ. Ngoài ra có thể săn mã giờ vàng lúc 00:00 và 12:00 hằng ngày.',
  },
  {
    icon: Warehouse,
    title: 'Lưu kho 30 ngày & Gia hạn trực tuyến',
    body: 'Miễn phí lưu kho trong 30 ngày đầu kể từ ngày tạo đơn. Sau 30 ngày, phí lưu kho là 5.000đ/tuần và bạn có thể gửi yêu cầu gia hạn trực tiếp tại trang Tra cứu đơn.',
  },
  {
    icon: ShieldCheck,
    title: 'Bồi thường sự cố & Kệ thanh lý 2hand Zero-PII',
    body: 'Mọi sự cố hư hỏng hoặc thất lạc được đối chiếu minh bạch với tổng mức bồi thường tích lũy tối đa 10 lần tổng tiền dịch vụ của đơn. Đồ tồn quá 365 ngày chỉ đưa lên Góc 2hand khi hết gia hạn và đã liên hệ ít nhất 3 lần ở 3 ngày khác nhau (hoặc khách xác nhận bỏ đồ); toàn bộ thông tin chủ cũ được ẩn hoàn toàn (Zero-PII).',
  },
];

function CustomerShell() {
  const { token } = useCustomerAuth();
  const [policyOpen, setPolicyOpen] = useState(false);

  const accountLabel = token ? (
    <>
      <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
      Tài khoản
      <span className="sr-only"> (đã đăng nhập)</span>
    </>
  ) : (
    'Tài khoản'
  );

  const navItems = [
    ['/prices', 'Bảng giá'],
    ['/track', 'Tra cứu đơn'],
    ['/2hand', 'Góc 2hand'],
    ['/book', 'Đặt lịch'],
    ['/account', accountLabel],
    ...(APP_TARGET === 'all' ? [['/login', 'Nhân viên']] : []),
  ];

  const desktopLinks = navItems.map(([to, label]) => (
    <WorkspaceLink key={to} to={to}>{label}</WorkspaceLink>
  ));

  const drawerLinks = [
    <WorkspaceLink key="/" to="/" end className="min-h-11">Trang chủ</WorkspaceLink>,
    ...navItems.map(([to, label]) => (
      <WorkspaceLink key={to} to={to} className="min-h-11">{label}</WorkspaceLink>
    )),
  ];

  return <div className="flex min-h-screen flex-col bg-transparent text-ink">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg">Đến nội dung chính</a>
    <header className="sticky top-0 z-30 border-b border-sky-200/50 bg-white/75 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link to="/" className="text-xl font-extrabold text-primary">EVO Laundry</Link>
        <nav aria-label="Cổng khách hàng" className="hidden items-center gap-1 lg:flex">{desktopLinks}</nav>
        <NavDrawer subtitle="TP. Huế · Cổng khách hàng">{drawerLinks}</NavDrawer>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 space-y-5 bg-transparent p-4 sm:p-6"><Outlet /></main>
    <footer className="border-t border-sky-200/50 bg-white/75 px-4 py-5 text-center text-sm text-slate-600 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <span>EVO Laundry · 42 Lê Lợi, TP. Huế · <span className="whitespace-nowrap font-data">07:00–22:00</span></span>
        <span aria-hidden="true" className="hidden text-slate-300 sm:inline">·</span>
        <a href={STORE_PHONE_HREF} className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap px-1 font-semibold text-primary hover:underline">
          <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-data">{STORE_PHONE_DISPLAY}</span>
        </a>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <Link to="/prices" className="inline-flex min-h-11 items-center whitespace-nowrap px-1 font-semibold text-primary hover:underline">Bảng giá dịch vụ</Link>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <button
          type="button"
          onClick={() => setPolicyOpen(true)}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap px-1 font-semibold text-primary hover:underline"
        >
          <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Chính sách &amp; FAQ</span>
        </button>
      </div>
    </footer>

    <Modal
      open={policyOpen}
      onClose={() => setPolicyOpen(false)}
      title="Chính sách & Câu hỏi thường gặp"
      subtitle="Quy định dịch vụ minh bạch tại EVO Laundry · 42 Lê Lợi, TP. Huế"
      maxWidth="max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a href={STORE_PHONE_HREF} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
            <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Hotline hỗ trợ: <span className="font-data">{STORE_PHONE_DISPLAY}</span></span>
          </a>
          <button type="button" onClick={() => setPolicyOpen(false)} className="evo-btn-primary min-h-11">
            Đã hiểu
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {POLICY_ITEMS.map(({ icon: Icon, title, body }) => (
          <section key={title} className="flex items-start gap-3 rounded-xl border border-border-soft bg-surface-subtle p-3.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h3 className="text-sm font-bold text-ink">{title}</h3>
              <p className="text-sm leading-relaxed text-slate-600">{body}</p>
            </div>
          </section>
        ))}
      </div>
    </Modal>
  </div>;
}

export default function CustomerLayout() {
  return <CustomerAuthProvider><CustomerShell /></CustomerAuthProvider>;
}
