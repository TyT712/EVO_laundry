import { useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { QrCode, ReceiptText } from 'lucide-react';
import { api } from '../../api/client';
import { useApiData } from '../../api/useApiData';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { getHueDateString, toLocalDateTimeInputValue } from '../../utils/format';
import PortalTrackTab, { PortalTrackModals } from './PortalTrackTab';

function normalizePhone(raw) {
  return String(raw ?? '')
    .replace(/[\s.-]+/g, '')
    .replace(/^\+84/, '0');
}

export default function CustomerTrackPage() {
  const { maTraCuu = '' } = useParams();
  return <Tracking key={maTraCuu} code={maTraCuu} />;
}

function Tracking({ code }) {
  const navigate = useNavigate();
  const deliveryId = useId();
  const { meData } = useCustomerAuth() || {};
  const [trackCode, setTrackCode] = useState(code);
  const [revision, setRevision] = useState(0);
  const path = '/portal/track/' + encodeURIComponent(code);
  const { data: trackData, error, loading: tracking } = useApiData(code ? path : null, revision);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [extOpen, setExtOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [reviewForm, setReviewForm] = useState({ soSao: 5, theNhanXet: '', nhanXet: '' });
  const [extForm, setExtForm] = useState(() => ({ tuNgay: getHueDateString(), denNgay: getHueDateString(14), ghiChu: '' }));
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState({});
  const [modalError, setModalError] = useState('');
  const reload = () => setRevision((value) => value + 1);

  const defaultAddress =
    meData?.addresses?.find((a) => a.LaMacDinh)?.DiaChiChiTiet || meData?.profile?.DiaChi || '';
  const defaultPhone = meData?.profile?.SoDienThoai || '';

  const openReview = () => {
    setModalError('');
    setReviewOpen(true);
  };
  const closeReview = () => {
    setModalError('');
    setReviewOpen(false);
  };
  const openExt = () => {
    setModalError('');
    setExtOpen(true);
  };
  const closeExt = () => {
    setModalError('');
    setExtOpen(false);
  };
  const openDelivery = () => {
    setModalError('');
    setDeliveryOpen(true);
  };
  const closeDelivery = () => {
    setModalError('');
    setDeliveryOpen(false);
  };

  const handleReviewOpenChange = (next) => (next ? openReview() : closeReview());
  const handleExtOpenChange = (next) => (next ? openExt() : closeExt());
  const handleDeliveryOpenChange = (next) => (next ? openDelivery() : closeDelivery());

  async function submit(event, action, body, close, message) {
    event.preventDefault();
    setBusy(true);
    setModalError('');
    try {
      await api.post(path + '/' + action, body);
      close();
      setBanner({ type: 'success', message });
      reload();
    } catch (err) {
      setModalError(err.message || 'Có lỗi xảy ra, vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  function handleDeliverySubmit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const diaChiLayGiao = String(formData.get('diaChiLayGiao') || '').trim();
    const soDienThoaiNhan = normalizePhone(formData.get('soDienThoaiNhan'));
    const thoiGianHen = String(formData.get('thoiGianHen') || '');

    if (!diaChiLayGiao) {
      setModalError('Vui lòng nhập địa chỉ giao trả tại Huế.');
      return;
    }
    if (!/^0\d{8,10}$/.test(soDienThoaiNhan)) {
      setModalError('Số điện thoại nhận không hợp lệ (VD: 0905123456).');
      return;
    }

    submit(
      event,
      'request-delivery',
      { diaChiLayGiao, soDienThoaiNhan, thoiGianHen },
      closeDelivery,
      'Đã gửi yêu cầu giao trả.'
    );
  }

  return <>
    <h1 className="text-2xl font-extrabold">Tra cứu đơn giặt</h1>
    <StatusBanner type={error ? 'error' : banner.type} message={error || banner.message} />
    <PortalTrackTab
      trackCode={trackCode}
      setTrackCode={setTrackCode}
      tracking={tracking}
      trackData={trackData}
      showLabel={!code}
      setReviewOpen={handleReviewOpenChange}
      setExtOpen={handleExtOpenChange}
      setDeliveryOpen={handleDeliveryOpenChange}
      submitTrackingCode={(value) => {
        setBanner({});
        if (value === code) reload();
        else navigate('/track/' + encodeURIComponent(value));
      }}
    />

    {!code && !tracking && !trackData && (
      <div className="evo-card p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <ReceiptText aria-hidden="true" className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <h2 className="text-base font-bold text-ink">Tìm mã đơn giặt ở đâu?</h2>
            <p className="text-sm text-slate-600">
              Nhập <strong className="font-semibold text-ink">mã đơn</strong> (bắt đầu bằng{' '}
              <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-xs font-bold text-primary">DG...</code>)
              hoặc <strong className="font-semibold text-ink">quét mã QR</strong> in trên phiếu biên nhận K80 khi gửi đồ tại EVO Laundry.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle/70 px-4 py-3 text-sm">
          <div className="flex items-center gap-2 text-slate-600">
            <QrCode aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
            <span>Quên phiếu giấy? Xem nhanh lịch sử đơn bằng tài khoản của bạn.</span>
          </div>
          {meData?.profile ? (
            <Link to="/account?tab=orders" className="evo-btn-secondary shrink-0">
              Xem đơn của tôi
            </Link>
          ) : (
            <Link to="/account" className="evo-btn-secondary shrink-0">
              Đăng nhập xem lịch sử đơn
            </Link>
          )}
        </div>
      </div>
    )}

    <PortalTrackModals
      reviewOpen={reviewOpen}
      setReviewOpen={handleReviewOpenChange}
      reviewForm={reviewForm}
      setReviewForm={setReviewForm}
      extOpen={extOpen}
      setExtOpen={handleExtOpenChange}
      extForm={extForm}
      setExtForm={setExtForm}
      busy={busy}
      error={modalError}
      handleSubmitReview={(event) => submit(event, 'review', { ...reviewForm, soSao: Number(reviewForm.soSao) }, closeReview, 'Đã gửi đánh giá.')}
      handleSubmitExtension={(event) => submit(event, 'extend-storage', extForm, closeExt, 'Đã gửi yêu cầu gia hạn lưu kho.')}
    />

    <Modal open={deliveryOpen} title="Đặt giao trả tận nơi (20.000đ)" onClose={closeDelivery} closeDisabled={busy}>
      <form className="space-y-3.5 p-5" onSubmit={handleDeliverySubmit}>
        <StatusBanner type="error" message={modalError} />
        <div>
          <label htmlFor={`${deliveryId}-address`} className="mb-1 block text-xs font-bold text-slate-700">
            Địa chỉ giao trả tại Huế *
          </label>
          <input
            id={`${deliveryId}-address`}
            className="evo-input"
            required
            maxLength={255}
            name="diaChiLayGiao"
            defaultValue={defaultAddress}
            placeholder="VD: 42 Lê Lợi, phường Phú Hội, TP. Huế"
          />
        </div>
        <div>
          <label htmlFor={`${deliveryId}-phone`} className="mb-1 block text-xs font-bold text-slate-700">
            Số điện thoại nhận *
          </label>
          <input
            id={`${deliveryId}-phone`}
            className="evo-input"
            required
            type="tel"
            inputMode="tel"
            name="soDienThoaiNhan"
            defaultValue={defaultPhone}
            placeholder="VD: 0905123456"
            pattern="\s*(?:\+84|0)(?:[\s.\-]*[0-9]){8,10}\s*"
            title="Nhập số điện thoại Việt Nam (9–11 chữ số, bắt đầu bằng 0 hoặc +84, VD: 0905123456)"
          />
        </div>
        <div>
          <label htmlFor={`${deliveryId}-time`} className="mb-1 block text-xs font-bold text-slate-700">
            Thời gian hẹn *
          </label>
          <input
            id={`${deliveryId}-time`}
            className="evo-input tabular-nums"
            required
            type="datetime-local"
            name="thoiGianHen"
            min={toLocalDateTimeInputValue(new Date())}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={closeDelivery}
            disabled={busy}
            className="evo-btn-secondary px-4 py-2 text-sm"
          >
            Hủy
          </button>
          <button type="submit" className="evo-btn-primary px-4 py-2 text-sm" disabled={busy}>
            {busy ? 'Đang gửi...' : 'Gửi yêu cầu'}
          </button>
        </div>
      </form>
    </Modal>
  </>;
}
