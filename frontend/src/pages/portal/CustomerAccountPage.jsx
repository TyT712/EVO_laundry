import { useState } from 'react';
import { Building2, CalendarClock, Loader2, LogOut, MapPin, Package } from 'lucide-react';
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
const HUE_ADDRESS_RE = /(?:^|[\s,])Huế(?:\s|[,.]|$)/iu;

function AccountSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Đang tải tài khoản…</span>
      <div aria-hidden="true" className="grid gap-4 rounded-3xl border border-sky-200/70 bg-white/86 p-5 sm:p-6 md:grid-cols-2 motion-safe:animate-pulse">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-full bg-primary-soft" />
            <div className="space-y-2 flex-1">
              <div className="h-5 w-40 rounded bg-slate-200" />
              <div className="h-4 w-28 rounded bg-slate-100" />
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <div className="h-11 w-32 rounded-xl bg-primary-soft" />
            <div className="h-11 w-28 rounded-xl bg-slate-100" />
          </div>
        </div>
        <div className="space-y-3 rounded-2xl bg-surface-subtle p-4">
          <div className="h-4 w-28 rounded bg-slate-200" />
          <div className="h-8 w-36 rounded bg-primary-soft" />
          <div className="h-2 w-full rounded-full bg-slate-200" />
        </div>
      </div>
      <div aria-hidden="true" className="flex flex-wrap gap-2 motion-safe:animate-pulse">
        <div className="h-11 w-36 rounded-xl bg-white border border-border-subtle" />
        <div className="h-11 w-28 rounded-xl bg-white border border-border-subtle" />
        <div className="h-11 w-28 rounded-xl bg-white border border-border-subtle" />
      </div>
      <div aria-hidden="true" className="grid gap-3 sm:grid-cols-2 motion-safe:animate-pulse">
        {[0, 1].map((idx) => (
          <div key={idx} className="evo-card space-y-3 p-4">
            <div className="h-5 w-1/2 rounded bg-slate-200" />
            <div className="h-4 w-5/6 rounded bg-slate-100" />
            <div className="h-4 w-2/3 rounded bg-slate-100" />
            <div className="flex gap-2 pt-2">
              <div className="h-11 w-20 rounded-xl bg-slate-100" />
              <div className="h-11 w-28 rounded-xl bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CustomerAccountPage() {
  const { token, meData, authOptions, loading, refreshing, error, refresh, saveToken } = useCustomerAuth();
  const [modal, setModal] = useState(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [loadingStatementId, setLoadingStatementId] = useState('');
  const [statementError, setStatementError] = useState('');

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
    setStatementError('');
    setLoadingStatementId('');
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
    if (busy) return;
    setBusy(true);
    setFormError('');
    try {
      done(await operation());
    } catch (err) {
      setFormError(err.message || 'Có lỗi xảy ra, vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function openStatement(item) {
    if (busy || loadingStatementId) return;
    setLoadingStatementId(item.MaBangKe);
    setStatementError('');
    try {
      const detail = await api.get('/portal/me/b2b/statements/' + item.MaBangKe, authOptions);
      open('statement', detail);
    } catch (err) {
      setStatementError(err.message || 'Không mở được bảng kê đối soát. Vui lòng thử lại.');
    } finally {
      setLoadingStatementId('');
    }
  }

  function submit(event) {
    event.preventDefault();
    if (busy || !modal) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const item = modal.item;
    if (modal.kind === 'name') {
      const hoTen = String(values.hoTen || '').trim();
      if (!hoTen) {
        setFormError('Vui lòng nhập họ tên hợp lệ, không để trống.');
        return;
      }
      perform(() => api.patch('/portal/me/profile', { hoTen }, authOptions));
    }
    if (modal.kind === 'address') {
      const nhanDiaChi = String(values.nhanDiaChi || '').trim();
      const diaChiChiTiet = String(values.diaChiChiTiet || '').trim();
      const ghiChuDiaChi = String(values.ghiChuDiaChi || '').trim();
      if (!nhanDiaChi || !diaChiChiTiet) {
        setFormError('Vui lòng nhập đầy đủ nhãn địa chỉ và địa chỉ chi tiết.');
        return;
      }
      if (!HUE_ADDRESS_RE.test(diaChiChiTiet)) {
        setFormError("Địa chỉ giao nhận phải nằm trong phạm vi TP. Huế — vui lòng ghi rõ 'Huế' (VD: 42 Lê Lợi, P. Phú Hội, TP. Huế).");
        return;
      }
      const payload = { nhanDiaChi, diaChiChiTiet, ghiChuDiaChi, laMacDinh: values.laMacDinh === 'on' };
      perform(() => item ? api.patch('/portal/me/addresses/' + item.MaDiaChi, payload, authOptions) : api.post('/portal/me/addresses', payload, authOptions));
    }
    if (modal.kind === 'delete') perform(() => api.delete('/portal/me/addresses/' + item.MaDiaChi, authOptions));
    if (modal.kind === 'cancel') {
      const lyDoHuy = String(values.lyDoHuy || '').trim();
      if (!lyDoHuy) {
        setFormError('Vui lòng nhập lý do hủy lịch đặt.');
        return;
      }
      perform(() => api.post('/portal/me/bookings/' + item.MaDatLich + '/cancel', { lyDoHuy }, authOptions));
    }
  }

  const titles = {
    name: 'Sửa họ tên',
    address: 'Địa chỉ tại TP. Huế',
    delete: 'Xóa địa chỉ',
    cancel: 'Hủy lịch đặt',
    statement: 'Bảng kê đối soát A4',
  };
  const address = modal?.kind === 'address' ? modal.item : null;

  return <>
    {token ? <>
      {profile || meData?.b2b ? (
        <AccountMemberBanner profile={profile} onEditName={() => open('name', profile)} onLogout={logout} />
      ) : !loading && (
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">Tài khoản</h1>
          <button type="button" className="evo-btn-secondary min-h-11" onClick={logout}>
            <LogOut size={16} aria-hidden="true" />Đăng xuất
          </button>
        </header>
      )}

      {loading && !meData && <AccountSkeleton />}

      {refreshing && meData && (
        <p role="status" className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-primary-soft/80 px-3 py-1 text-xs font-semibold text-primary">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          Đang cập nhật dữ liệu tài khoản…
        </p>
      )}

      <StatusBanner type="error" message={error || (!modal && formError)} />
      {error && (
        <div>
          <button type="button" className="evo-btn-secondary min-h-11" disabled={refreshing} onClick={refresh}>
            {refreshing ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
            {refreshing ? 'Đang tải lại…' : 'Thử lại'}
          </button>
        </div>
      )}

      {meData && !tabs.length && (
        <p className="evo-card p-5 text-sm text-muted-foreground">Phiên này hiện không còn hợp đồng được cấp quyền.</p>
      )}

      {tabs.length > 0 && (
        <div role="group" aria-label="Nội dung tài khoản" className="flex flex-wrap gap-2">
          {tabs.map(([id, label, Icon, count]) => {
            const pending = id === 'bookings' && meData.bookings.some((item) => item.TrangThaiDatLich === pendingBooking);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => select(id)}
                className={`flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-bold whitespace-nowrap transition-colors ${
                  tab === id
                    ? 'border-primary bg-primary text-white'
                    : 'border-border-subtle bg-white text-ink hover:border-primary hover:bg-primary-soft hover:text-primary'
                }`}
              >
                <Icon size={16} className="shrink-0" aria-hidden="true" />
                <span>{label}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 font-data text-xs tabular-nums ${
                  pending
                    ? 'bg-amber-100 text-amber-ink'
                    : tab === id
                      ? 'bg-white/20 text-white'
                      : 'bg-surface-subtle text-muted-foreground'
                }`}>
                  {count}
                </span>
                {pending && <span className="sr-only">Có lịch chờ xác nhận</span>}
              </button>
            );
          })}
        </div>
      )}

      {tab === 'profile' && profile && (
        <AccountAddressBook
          addresses={meData.addresses}
          busy={busy}
          onEdit={(item) => open('address', item)}
          onDelete={(item) => open('delete', item)}
          onSetDefault={(item) => perform(() => api.patch('/portal/me/addresses/' + item.MaDiaChi, { laMacDinh: true }, authOptions))}
        />
      )}
      {tab === 'bookings' && profile && (
        <AccountBookingsTab
          bookings={meData.bookings}
          onCancel={(item) => open('cancel', item)}
          trackingPath={trackingPath}
        />
      )}
      {tab === 'orders' && profile && (
        <AccountOrdersTab
          orders={meData.orders}
          trackingPath={trackingPath}
          completed={completed}
          setCompleted={setCompleted}
        />
      )}
      {tab === 'b2b' && meData?.b2b && (
        <AccountB2bTab
          b2b={meData.b2b}
          busy={busy}
          loadingStatementId={loadingStatementId}
          statementError={statementError}
          onStatement={openStatement}
        />
      )}
    </> : <AccountOtpLogin onVerified={saveToken} />}

    {token && modal && (
      <Modal
        open
        title={titles[modal.kind]}
        onClose={closeModal}
        closeDisabled={busy}
        maxWidth={modal.kind === 'statement' ? 'max-w-3xl' : undefined}
        headerRight={modal.kind === 'statement' && (
          <button
            type="button"
            className="evo-btn-primary no-print min-h-11 whitespace-nowrap"
            onClick={() => window.print()}
          >
            In A4
          </button>
        )}
      >
        {modal.kind === 'statement' ? <Statement detail={modal.item} /> : (
          <form noValidate className="space-y-3.5" onSubmit={submit}>
            <StatusBanner type="error" message={formError} autoScroll={false} />
            {modal.kind === 'name' && (
              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>Họ tên *</span>
                <input
                  className="evo-input font-normal"
                  name="hoTen"
                  defaultValue={modal.item.HoTen}
                  placeholder="VD: Nguyễn Văn An"
                  required
                  maxLength={100}
                />
              </label>
            )}
            {modal.kind === 'address' && <>
              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>Nhãn địa chỉ *</span>
                <input
                  className="evo-input font-normal"
                  name="nhanDiaChi"
                  defaultValue={address?.NhanDiaChi}
                  placeholder="VD: Nhà riêng, Công ty, KTX..."
                  required
                  maxLength={50}
                />
              </label>
              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>Địa chỉ chi tiết (TP. Huế) *</span>
                <input
                  className="evo-input font-normal"
                  name="diaChiChiTiet"
                  defaultValue={address?.DiaChiChiTiet}
                  placeholder="VD: 42 Lê Lợi, P. Phú Hội, TP. Huế"
                  required
                  maxLength={255}
                />
                <span className="block text-xs font-normal text-slate-600">
                  Phạm vi giao nhận nội thành TP. Huế — vui lòng ghi rõ &lsquo;Huế&rsquo; trong địa chỉ.
                </span>
              </label>
              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>Ghi chú địa chỉ</span>
                <input
                  className="evo-input font-normal"
                  name="ghiChuDiaChi"
                  defaultValue={address?.GhiChuDiaChi}
                  placeholder="VD: Gọi trước 10 phút, gửi bảo vệ..."
                  maxLength={255}
                />
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border-soft bg-surface-subtle px-3 text-sm font-semibold text-ink">
                <input
                  className="h-4 w-4 shrink-0 cursor-pointer accent-primary"
                  name="laMacDinh"
                  type="checkbox"
                  defaultChecked={Boolean(address?.LaMacDinh || !meData.addresses.length)}
                />
                <span>Đặt làm địa chỉ mặc định</span>
              </label>
            </>}
            {modal.kind === 'delete' && (
              <p className="text-sm wrap-break-word text-slate-700">
                Xóa địa chỉ <strong className="text-ink">{modal.item.NhanDiaChi}</strong> khỏi sổ địa chỉ?
              </p>
            )}
            {modal.kind === 'cancel' && (
              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>Lý do hủy lịch <span className="font-data">{modal.item.MaDatLich}</span> *</span>
                <textarea
                  className="evo-input font-normal"
                  rows={3}
                  name="lyDoHuy"
                  placeholder="VD: Thay đổi thời gian hẹn lấy đồ..."
                  required
                  maxLength={255}
                />
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="evo-btn-secondary min-h-11" disabled={busy} onClick={closeModal}>
                Hủy
              </button>
              <button
                type="submit"
                className={`${modal.kind === 'cancel' || modal.kind === 'delete' ? 'evo-btn-danger' : 'evo-btn-primary'} min-h-11`}
                disabled={busy}
              >
                {busy
                  ? 'Đang xử lý…'
                  : modal.kind === 'cancel'
                    ? 'Xác nhận hủy lịch'
                    : modal.kind === 'delete'
                      ? 'Xác nhận xóa'
                      : 'Xác nhận'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    )}
  </>;
}

function Statement({ detail: { statement, orders = [] } }) {
  return <div className="print-area space-y-4">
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
