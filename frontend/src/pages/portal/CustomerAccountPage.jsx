import { useState } from 'react';
import { Building2, CalendarClock, LogOut, MapPin, Package } from 'lucide-react';
import { api } from '../../api/client';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { useWorkspaceTab } from '../../components/WorkspaceNav';
import { formatCurrency, formatDate } from '../../utils/format';
import AccountOtpLogin from './AccountOtpLogin';
import AccountBookingsTab, { pendingBooking } from './AccountBookingsTab';
import { AccountAddressBook, AccountMemberBanner } from './AccountMemberHub';
import { AccountB2bTab, AccountOrdersTab } from './AccountHistoryTabs';

const trackingPath = (code) => '/track/' + encodeURIComponent(code);

export default function CustomerAccountPage() {
  const { token, meData, authOptions, loading, error, refresh, saveToken } = useCustomerAuth();
  const [modal, setModal] = useState(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const profile = meData?.profile;
  const tabs = profile ? [
    ['profile', 'Hồ sơ & Địa chỉ', MapPin, meData.addresses.length],
    ['bookings', 'Lịch đặt Online', CalendarClock, meData.bookings.length],
    ['orders', 'Đơn giặt của tôi', Package, meData.orders.length],
  ] : [];
  if (meData?.b2b) tabs.push(['b2b', 'Doanh nghiệp B2B', Building2, meData.b2b.contracts.length]);
  const [tab, select] = useWorkspaceTab(tabs.length ? tabs : [['profile']]);

  function logout() {
    setModal(null);
    setFormError('');
    setCompleted(false);
    saveToken('');
  }

  function open(kind, item = null) {
    setFormError('');
    setModal({ kind, item });
  }
  async function perform(operation, done = () => { refresh(); setModal(null); }) {
    setBusy(true);
    setFormError('');
    try { done(await operation()); }
    catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  }

  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const item = modal.item;
    if (modal.kind === 'name') perform(() => api.patch('/portal/me/profile', values, authOptions));
    if (modal.kind === 'address') {
      values.laMacDinh = values.laMacDinh === 'on';
      perform(() => item ? api.patch('/portal/me/addresses/' + item.MaDiaChi, values, authOptions) : api.post('/portal/me/addresses', values, authOptions));
    }
    if (modal.kind === 'delete') perform(() => api.delete('/portal/me/addresses/' + item.MaDiaChi, authOptions));
    if (modal.kind === 'cancel') perform(() => api.post('/portal/me/bookings/' + item.MaDatLich + '/cancel', values, authOptions));
  }

  const titles = { name: 'Sửa họ tên', address: 'Địa chỉ tại TP. Huế', delete: 'Xóa địa chỉ', cancel: 'Hủy lịch đặt', statement: 'Bảng kê đối soát A4' };
  const address = modal?.kind === 'address' ? modal.item : null;

  return <>
    {token ? <>
      {profile || meData?.b2b ? <AccountMemberBanner profile={profile} onEditName={() => open('name', profile)} onLogout={logout} />
        : <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">Tài khoản OTP</h1>
          <button type="button" className="evo-btn-secondary" onClick={logout}><LogOut size={16} aria-hidden="true" />Đăng xuất</button>
        </header>}
      {loading && <p role="status">Đang tải tài khoản…</p>}
      <StatusBanner type="error" message={error || (!modal && formError)} />
      {error && <button type="button" className="evo-btn-secondary" onClick={refresh}>Thử lại</button>}
      {meData && !tabs.length && <p>Phiên này hiện không còn hợp đồng được cấp quyền.</p>}
      {tabs.length > 0 && <div role="group" aria-label="Nội dung tài khoản" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {tabs.map(([id, label, Icon, count]) => {
          const pending = id === 'bookings' && meData.bookings.some((item) => item.TrangThaiDatLich === pendingBooking);
          return <button key={id} type="button" aria-pressed={tab === id} onClick={() => select(id)}
            className={`flex min-h-11 min-w-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2 py-2 text-left text-xs font-semibold transition-colors sm:gap-2 sm:px-3 sm:text-sm ${tab === id ? 'border-primary bg-primary text-white' : 'border-border-subtle bg-white text-muted-foreground hover:border-sky-200 hover:bg-primary-soft hover:text-primary'}`}>
            <Icon size={17} className="shrink-0" aria-hidden="true" />
            <span>{label}</span>
            <span className={`ml-auto shrink-0 rounded-full px-1.5 py-0.5 font-data text-xs ${pending ? 'bg-amber-100 text-amber-ink' : tab === id ? 'bg-white/20 text-white' : 'bg-surface-subtle text-muted-foreground'}`}>{count}</span>
            {pending && <span className="sr-only">Có lịch chờ xác nhận</span>}
          </button>;
        })}
      </div>}
      {tab === 'profile' && profile && <AccountAddressBook addresses={meData.addresses} busy={busy}
        onEdit={(item) => open('address', item)} onDelete={(item) => open('delete', item)}
        onSetDefault={(item) => perform(() => api.patch('/portal/me/addresses/' + item.MaDiaChi, { laMacDinh: true }, authOptions))} />}
      {tab === 'bookings' && profile && <AccountBookingsTab bookings={meData.bookings} onCancel={(item) => open('cancel', item)} trackingPath={trackingPath} />}
      {tab === 'orders' && profile && <AccountOrdersTab orders={meData.orders} trackingPath={trackingPath} completed={completed} setCompleted={setCompleted} />}
      {tab === 'b2b' && meData?.b2b && <AccountB2bTab b2b={meData.b2b} busy={busy}
        onStatement={(item) => perform(() => api.get('/portal/me/b2b/statements/' + item.MaBangKe, authOptions), (detail) => open('statement', detail))} />}
    </> : <AccountOtpLogin onVerified={saveToken} />}
    {token && modal && <Modal open title={titles[modal.kind]} onClose={() => setModal(null)} closeDisabled={busy} maxWidth={modal.kind === 'statement' ? 'max-w-3xl' : undefined}
      headerRight={modal.kind === 'statement' && <button className="evo-btn-primary no-print" onClick={() => window.print()}>In A4</button>}>
      {modal.kind === 'statement' ? <Statement detail={modal.item} /> :
        <form className="space-y-3 p-5" onSubmit={submit}>
          <StatusBanner type="error" message={formError} />
          {modal.kind === 'name' && <label className="block">Họ tên<input className="evo-input" name="hoTen" defaultValue={modal.item.HoTen} required maxLength={100} /></label>}
          {modal.kind === 'address' && <>
            <label className="block">Nhãn địa chỉ<input className="evo-input" name="nhanDiaChi" defaultValue={address?.NhanDiaChi} required maxLength={50} /></label>
            <label className="block">Địa chỉ chi tiết, TP. Huế<input className="evo-input" name="diaChiChiTiet" defaultValue={address?.DiaChiChiTiet} required maxLength={255} /></label>
            <label className="block">Ghi chú<input className="evo-input" name="ghiChuDiaChi" defaultValue={address?.GhiChuDiaChi} maxLength={255} /></label>
            <label className="block cursor-pointer"><input className="cursor-pointer" name="laMacDinh" type="checkbox" defaultChecked={Boolean(address?.LaMacDinh || !meData.addresses.length)} /> Đặt mặc định</label>
          </>}
          {modal.kind === 'delete' && <p>Xóa địa chỉ {modal.item.NhanDiaChi} khỏi sổ địa chỉ?</p>}
          {modal.kind === 'cancel' && <label className="block">Lý do hủy lịch {modal.item.MaDatLich}<textarea className="evo-input" name="lyDoHuy" required maxLength={255} /></label>}
          <button className={modal.kind === 'cancel' || modal.kind === 'delete' ? 'evo-btn-danger' : 'evo-btn-primary'} disabled={busy}>
            {modal.kind === 'cancel' ? 'Xác nhận hủy lịch' : modal.kind === 'delete' ? 'Xác nhận xóa' : 'Xác nhận'}
          </button>
        </form>}
    </Modal>}
  </>;
}

function Statement({ detail: { statement, orders } }) {
  return <div className="print-area space-y-4 p-5">
    <h2 className="text-xl font-bold">Bảng kê đối soát {statement.MaBangKe}</h2>
    <p>{statement.TenDonVi} · Hợp đồng {statement.SoHopDong}</p>
    <p>Kỳ {formatDate(statement.TuNgay)} – {formatDate(statement.DenNgay)} · Hạn {formatDate(statement.HanThanhToan)}</p>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm tabular-nums">
      <thead><tr><th>Đơn giặt</th><th>Ngày</th><th>Dịch vụ</th><th>Giao nhận</th><th>Tổng</th></tr></thead>
      <tbody>{orders.map((item) => <tr className="border-t" key={item.MaDonGiat}><td>{item.MaDonGiat}</td><td>{formatDate(item.ThoiDiemTao)}</td><td>{formatCurrency(item.TongTienDichVu)}</td><td>{formatCurrency(item.TongPhiGiaoNhan)}</td><td>{formatCurrency(item.TongTienThanhToan)}</td></tr>)}</tbody>
    </table></div>
    <p>Phải thu {formatCurrency(statement.TongPhaiThu)} · Đã thu {formatCurrency(statement.DaThanhToan)} · Còn nợ <strong>{formatCurrency(statement.ConNo)}</strong></p>
  </div>;
}
