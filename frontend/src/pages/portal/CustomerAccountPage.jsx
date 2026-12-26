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
    ['bookings', 'Lịch đặt', CalendarClock, meData.bookings.length],
    ['orders', 'Đơn giặt', Package, meData.orders.length],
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
  function closeModal() {
    setModal(null);
    setFormError('');
  }
  async function perform(operation, done = () => { refresh(); closeModal(); }) {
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
    if (modal.kind === 'name') {
      const hoTen = String(values.hoTen || '').trim();
      if (!hoTen) {
        setFormError('Vui lòng nhập thông tin hợp lệ, không để trống.');
        return;
      }
      perform(() => api.patch('/portal/me/profile', { hoTen }, authOptions));
    }
    if (modal.kind === 'address') {
      const nhanDiaChi = String(values.nhanDiaChi || '').trim();
      const diaChiChiTiet = String(values.diaChiChiTiet || '').trim();
      const ghiChuDiaChi = String(values.ghiChuDiaChi || '').trim();
      if (!nhanDiaChi || !diaChiChiTiet) {
        setFormError('Vui lòng nhập thông tin hợp lệ, không để trống.');
        return;
      }
      const payload = { nhanDiaChi, diaChiChiTiet, ghiChuDiaChi, laMacDinh: values.laMacDinh === 'on' };
      perform(() => item ? api.patch('/portal/me/addresses/' + item.MaDiaChi, payload, authOptions) : api.post('/portal/me/addresses', payload, authOptions));
    }
    if (modal.kind === 'delete') perform(() => api.delete('/portal/me/addresses/' + item.MaDiaChi, authOptions));
    if (modal.kind === 'cancel') {
      const lyDoHuy = String(values.lyDoHuy || '').trim();
      if (!lyDoHuy) {
        setFormError('Vui lòng nhập thông tin hợp lệ, không để trống.');
        return;
      }
      perform(() => api.post('/portal/me/bookings/' + item.MaDatLich + '/cancel', { lyDoHuy }, authOptions));
    }
  }

  const titles = { name: 'Sửa họ tên', address: 'Địa chỉ tại TP. Huế', delete: 'Xóa địa chỉ', cancel: 'Hủy lịch đặt', statement: 'Bảng kê đối soát A4' };
  const address = modal?.kind === 'address' ? modal.item : null;

  return <>
    {token ? <>
      {profile || meData?.b2b ? <AccountMemberBanner profile={profile} onEditName={() => open('name', profile)} onLogout={logout} />
        : <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">Tài khoản</h1>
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
            className={`flex min-h-11 min-w-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2 py-2 text-left text-xs font-semibold whitespace-nowrap transition-colors sm:gap-2 sm:px-3 sm:text-sm ${tab === id ? 'border-primary bg-primary text-white' : 'border-border-subtle bg-white text-muted-foreground hover:border-sky-200 hover:bg-primary-soft hover:text-primary'}`}>
            <Icon size={16} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{label}</span>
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
    {token && modal && <Modal open title={titles[modal.kind]} onClose={closeModal} closeDisabled={busy} maxWidth={modal.kind === 'statement' ? 'max-w-3xl' : undefined}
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
          {modal.kind === 'delete' && <p className="text-sm wrap-break-word">Xóa địa chỉ <strong>{modal.item.NhanDiaChi}</strong> khỏi sổ địa chỉ?</p>}
          {modal.kind === 'cancel' && <label className="block">Lý do hủy lịch {modal.item.MaDatLich}<textarea className="evo-input" name="lyDoHuy" required maxLength={255} /></label>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="evo-btn-secondary" disabled={busy} onClick={closeModal}>Hủy</button>
            <button type="submit" className={modal.kind === 'cancel' || modal.kind === 'delete' ? 'evo-btn-danger' : 'evo-btn-primary'} disabled={busy}>
              {modal.kind === 'cancel' ? 'Xác nhận hủy lịch' : modal.kind === 'delete' ? 'Xác nhận xóa' : 'Xác nhận'}
            </button>
          </div>
        </form>}
    </Modal>}
  </>;
}

function Statement({ detail: { statement, orders = [] } }) {
  return <div className="print-area space-y-4 p-5">
    <div className="space-y-1">
      <h2 className="text-xl font-bold wrap-break-word">Bảng kê đối soát <span className="font-data">{statement.MaBangKe}</span></h2>
      <p dir="auto" className="text-sm font-medium text-ink wrap-break-word">{statement.TenDonVi} · Hợp đồng <span className="font-data">{statement.SoHopDong}</span></p>
      <p className="text-sm text-muted-foreground">
        Kỳ <span className="font-data">{formatDate(statement.TuNgay)} – {formatDate(statement.DenNgay)}</span> · Hạn thanh toán <span className="font-data font-semibold text-ink">{formatDate(statement.HanThanhToan)}</span>
      </p>
    </div>
    <div className="overflow-x-auto rounded-xl border border-border-soft">
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="bg-surface-subtle text-xs font-semibold text-muted-foreground">
          <tr>
            <th className="px-2.5 py-2 whitespace-nowrap">Đơn giặt</th>
            <th className="px-2.5 py-2 whitespace-nowrap">Ngày</th>
            <th className="px-2.5 py-2 text-right whitespace-nowrap">Dịch vụ</th>
            <th className="px-2.5 py-2 text-right whitespace-nowrap">Giao nhận</th>
            <th className="px-2.5 py-2 text-right whitespace-nowrap">Tổng</th>
          </tr>
        </thead>
        <tbody>
          {orders.length ? orders.map((item) => (
            <tr className="border-t border-border-soft" key={item.MaDonGiat}>
              <td className="px-2.5 py-2 font-data font-medium whitespace-nowrap">{item.MaDonGiat}</td>
              <td className="px-2.5 py-2 font-data whitespace-nowrap">{formatDate(item.ThoiDiemTao)}</td>
              <td className="px-2.5 py-2 text-right font-data whitespace-nowrap">{formatCurrency(item.TongTienDichVu)}</td>
              <td className="px-2.5 py-2 text-right font-data whitespace-nowrap">{formatCurrency(item.TongPhiGiaoNhan)}</td>
              <td className="px-2.5 py-2 text-right font-data font-semibold whitespace-nowrap">{formatCurrency(item.TongTienThanhToan)}</td>
            </tr>
          )) : (
            <tr className="border-t border-border-soft">
              <td colSpan={5} className="px-2.5 py-6 text-center text-sm text-muted-foreground">
                Chưa có đơn trong kỳ bảng kê.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
    <dl className="grid grid-cols-1 gap-2 rounded-xl border border-border-soft bg-surface-subtle p-3.5 text-sm sm:grid-cols-3">
      <div className="flex items-center justify-between gap-2 sm:block">
        <dt className="text-xs text-muted-foreground">Phải thu</dt>
        <dd className="font-data font-semibold whitespace-nowrap sm:mt-0.5">{formatCurrency(statement.TongPhaiThu)}</dd>
      </div>
      <div className="flex items-center justify-between gap-2 sm:block">
        <dt className="text-xs text-muted-foreground">Đã thu</dt>
        <dd className="font-data font-semibold text-emerald-ink whitespace-nowrap sm:mt-0.5">{formatCurrency(statement.DaThanhToan)}</dd>
      </div>
      <div className="flex items-center justify-between gap-2 sm:block">
        <dt className="text-xs text-muted-foreground">Còn nợ</dt>
        <dd className="font-data text-base font-bold text-ink whitespace-nowrap sm:mt-0.5">{formatCurrency(statement.ConNo)}</dd>
      </div>
    </dl>
  </div>;
}
