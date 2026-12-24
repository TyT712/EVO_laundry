import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { WorkspaceTabs, useWorkspaceTab } from '../../components/WorkspaceNav';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format';

const personalTabs = [['profile', 'Điểm & Sổ địa chỉ'], ['bookings', 'Lịch đặt Online'], ['orders', 'Đơn giặt của tôi']];
const trackingPath = (code) => '/track/' + encodeURIComponent(code);

function OtpForm() {
  const { saveToken } = useCustomerAuth();
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState(false);
  const [demo, setDemo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      if (sent) {
        const data = await api.post('/portal/otp/verify', { soDienThoai: phone.trim(), otp: fields.get('otp') });
        saveToken(data.token);
      } else {
        const data = await api.post('/portal/otp/request', { soDienThoai: phone.trim() });
        setSent(true);
        setDemo(data.demoOtp || '');
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <form className="evo-card max-w-lg space-y-3 p-5" onSubmit={submit}>
    <p>Đăng nhập bằng số điện thoại khách hàng hoặc số đại diện doanh nghiệp đã được cấp quyền.</p>
    <StatusBanner type="error" message={error} />
    <label className="block">Số điện thoại<input className="evo-input" type="tel" required pattern="0[0-9]{8,10}" autoComplete="tel" readOnly={sent} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
    {sent && <label className="block">Mã OTP<input className="evo-input" name="otp" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} /></label>}
    {sent && demo && <p>Mã OTP demo <strong>{demo}</strong></p>}
    <div className="flex flex-wrap gap-2"><button className="evo-btn-primary" disabled={busy}>{sent ? 'Xác minh OTP' : 'Gửi mã OTP'}</button>
      {sent && <button type="button" className="evo-btn-secondary" disabled={busy} onClick={() => { setSent(false); setDemo(''); setError(''); }}>Đổi số hoặc gửi lại mã</button>}</div>
  </form>;
}

export default function CustomerAccountPage() {
  const { token, meData, authOptions, loading, error, refresh, saveToken } = useCustomerAuth();
  const [modal, setModal] = useState(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const tabs = [...(meData?.profile ? personalTabs : []), ...(meData?.b2b ? [['b2b', 'Doanh nghiệp B2B']] : [])];
  const [tab, select] = useWorkspaceTab(tabs.length ? tabs : personalTabs);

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
  const profile = meData?.profile;
  const address = modal?.kind === 'address' ? modal.item : null;

  return <>
    <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-extrabold">Tài khoản OTP</h1>
      {token && <button className="evo-btn-secondary" onClick={() => { setModal(null); setFormError(''); saveToken(''); }}>Đăng xuất</button>}</div>
    {!token && <OtpForm />}
    {loading && <p role="status">Đang tải tài khoản…</p>}
    <StatusBanner type="error" message={error || (!modal && formError)} />
    {error && <button className="evo-btn-secondary" onClick={refresh}>Thử lại</button>}
    {meData && !tabs.length && <p>Phiên này hiện không còn hợp đồng được cấp quyền.</p>}
    {tabs.length > 0 && <WorkspaceTabs {...{ tabs, tab, select }} />}
    {tab === 'profile' && profile && <>
      <section className="evo-card space-y-3 p-4"><h2 className="font-bold">{profile.HoTen} · {profile.SoDienThoai}</h2>
        <p><strong>{Number(profile.DiemTichLuy).toLocaleString('vi-VN')}</strong> điểm · Quy đổi tối đa {formatCurrency(profile.GiaTriDoiToiDa)} (100 điểm = 1.000đ)</p>
        <button className="evo-btn-secondary" onClick={() => open('name', profile)}>Sửa họ tên</button></section>
      <section className="evo-card space-y-3 p-4"><h2 className="font-bold">Sổ địa chỉ TP. Huế</h2>
        {meData.addresses.map((item) => <article className="space-y-1 border-t border-border-subtle py-3" key={item.MaDiaChi}>
          <h3 className="font-semibold">{item.NhanDiaChi} {item.LaMacDinh ? '· Mặc định' : ''}</h3><p>{item.DiaChiChiTiet}</p><p>{item.GhiChuDiaChi}</p>
          <div className="flex flex-wrap gap-2"><button className="evo-btn-secondary" onClick={() => open('address', item)}>Sửa</button>
            {!item.LaMacDinh && <button className="evo-btn-secondary" disabled={busy} onClick={() => perform(() => api.patch('/portal/me/addresses/' + item.MaDiaChi, { laMacDinh: true }, authOptions))}>Đặt mặc định</button>}
            <button className="evo-btn-secondary" onClick={() => open('delete', item)}>Xóa</button></div>
        </article>)}
        <button className="evo-btn-primary" onClick={() => open('address')}>Thêm địa chỉ</button></section>
    </>}
    {tab === 'bookings' && profile && <>
      {!meData.bookings.length && <p>Chưa có lịch đặt online.</p>}
      {meData.bookings.map((item) => <article className="evo-card space-y-2 p-4" key={item.MaDatLich}>
        <h2 className="font-bold">{item.MaDatLich} · {item.TrangThaiDatLich}</h2>
        <p>{formatDateTime(item.ThoiGianHenLay)} · {item.DiaChiLayDo}</p>
        {item.LyDoHuy && <p>{item.LyDoHuy}</p>}
        {item.MaTraCuu && <Link className="evo-btn-primary" to={trackingPath(item.MaTraCuu)}>Theo dõi đơn</Link>}
        {item.TrangThaiDatLich === 'Chờ xác nhận' && <button className="evo-btn-secondary" onClick={() => open('cancel', item)}>Hủy lịch đặt</button>}
      </article>)}
    </>}
    {tab === 'orders' && profile && <>
      <WorkspaceTabs tabs={[[false, 'Đang xử lý'], [true, 'Hoàn tất']]} tab={completed} select={setCompleted} />
      {!meData.orders.some((item) => ['Đã trả hàng', 'Đã hủy'].includes(item.TrangThaiDon) === completed) && <p>Chưa có đơn trong nhóm này.</p>}
      {meData.orders.filter((item) => ['Đã trả hàng', 'Đã hủy'].includes(item.TrangThaiDon) === completed).map((item) => <article key={item.MaDonGiat} className="evo-card space-y-2 p-4">
        <h2 className="font-bold">{item.MaDonGiat} · {item.TrangThaiDon}</h2><p>{formatDate(item.ThoiDiemTao)} · {formatCurrency(item.TongTienThanhToan)}</p>
        {item.SoNgayLuuTiem >= 10 && <p className="text-amber-ink">Đã lưu kho {item.SoNgayLuuTiem} ngày · {item.MocCanhBao}</p>}
        <div className="flex flex-wrap gap-2">
          {item.MaTraCuu && <Link className="evo-btn-secondary" to={trackingPath(item.MaTraCuu)}>Xem tiến độ</Link>}
          <Link className="evo-btn-primary" to="/book" state={{ services: item.services }}>Đặt lại nhanh</Link>
        </div>
      </article>)}
    </>}
    {tab === 'b2b' && meData?.b2b && <>
      {meData.b2b.contracts.map((contract) => <article key={contract.MaHopDong} className="evo-card space-y-2 p-4">
        <h2 className="font-bold">{contract.TenDonVi} · {contract.SoHopDong}</h2><p>{contract.TrangThaiHopDong} · {formatDate(contract.NgayBatDau)} – {formatDate(contract.NgayKetThuc)}</p>
        <label className="block">Dư nợ {formatCurrency(contract.TongCongNoHienTai)} / {formatCurrency(contract.HanMucCongNo)}
          <progress className="block w-full" value={Math.max(0, contract.TongCongNoHienTai)} max={Math.max(1, contract.HanMucCongNo)} /></label>
      </article>)}
      <h2 className="text-lg font-bold">Bảng kê đối soát</h2>
      {!meData.b2b.statementsSummary.length && <p>Chưa có bảng kê.</p>}
      {meData.b2b.statementsSummary.map((item) => <article className="evo-card flex flex-wrap items-center justify-between gap-3 p-4" key={item.MaBangKe}>
        <div><p className="font-bold">{item.MaBangKe} · {item.TenDonVi}</p><p>{formatDate(item.TuNgay)} – {formatDate(item.DenNgay)} · Còn nợ {formatCurrency(item.ConNo)}</p></div>
        <button className="evo-btn-secondary" disabled={busy} onClick={() => perform(() => api.get('/portal/me/b2b/statements/' + item.MaBangKe, authOptions), (detail) => open('statement', detail))}>Xem bảng kê</button>
      </article>)}
    </>}
    {modal && <Modal open title={titles[modal.kind]} onClose={() => setModal(null)} closeDisabled={busy} maxWidth={modal.kind === 'statement' ? 'max-w-3xl' : undefined}
      headerRight={modal.kind === 'statement' && <button className="evo-btn-primary no-print" onClick={() => window.print()}>In A4</button>}>
      {modal.kind === 'statement' ? <Statement detail={modal.item} /> :
        <form className="space-y-3 p-5" onSubmit={submit}>
          <StatusBanner type="error" message={formError} />
          {modal.kind === 'name' && <label className="block">Họ tên<input className="evo-input" name="hoTen" defaultValue={modal.item.HoTen} required maxLength={100} /></label>}
          {modal.kind === 'address' && <>
            <label className="block">Nhãn địa chỉ<input className="evo-input" name="nhanDiaChi" defaultValue={address?.NhanDiaChi} required maxLength={50} /></label>
            <label className="block">Địa chỉ chi tiết, TP. Huế<input className="evo-input" name="diaChiChiTiet" defaultValue={address?.DiaChiChiTiet} required maxLength={255} /></label>
            <label className="block">Ghi chú<input className="evo-input" name="ghiChuDiaChi" defaultValue={address?.GhiChuDiaChi} maxLength={255} /></label>
            <label className="block"><input name="laMacDinh" type="checkbox" defaultChecked={Boolean(address?.LaMacDinh || !meData.addresses.length)} /> Đặt mặc định</label>
          </>}
          {modal.kind === 'delete' && <p>Xóa địa chỉ {modal.item.NhanDiaChi} khỏi sổ địa chỉ?</p>}
          {modal.kind === 'cancel' && <label className="block">Lý do hủy lịch {modal.item.MaDatLich}<textarea className="evo-input" name="lyDoHuy" required maxLength={255} /></label>}
          <button className="evo-btn-primary" disabled={busy}>Xác nhận</button>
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
