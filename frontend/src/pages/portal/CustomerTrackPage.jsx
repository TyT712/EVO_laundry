import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useApiData } from '../../api/useApiData';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { getHueDateString } from '../../utils/format';
import PortalTrackTab, { PortalTrackModals } from './PortalTrackTab';

export default function CustomerTrackPage() {
  const { maTraCuu = '' } = useParams();
  return <Tracking key={maTraCuu} code={maTraCuu} />;
}

function Tracking({ code }) {
  const navigate = useNavigate();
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
  const reload = () => setRevision((value) => value + 1);

  async function submit(event, action, body, close, message) {
    event.preventDefault();
    setBusy(true);
    setBanner({});
    try {
      await api.post(path + '/' + action, body);
      close(false);
      setBanner({ type: 'success', message });
      reload();
    } catch (err) { setBanner({ type: 'error', message: err.message }); }
    finally { setBusy(false); }
  }

  return <>
    <h1 className="text-2xl font-extrabold">Tra cứu đơn giặt</h1>
    <StatusBanner type={error ? 'error' : banner.type} message={error || banner.message} />
    <PortalTrackTab {...{ trackCode, setTrackCode, tracking, trackData, setReviewOpen, setExtOpen, setDeliveryOpen }}
      submitTrackingCode={(value) => value === code ? reload() : navigate('/track/' + encodeURIComponent(value))} />
    <PortalTrackModals {...{ reviewOpen, setReviewOpen, reviewForm, setReviewForm, extOpen, setExtOpen, extForm, setExtForm, busy }}
      error={banner.type === 'error' ? banner.message : ''}
      handleSubmitReview={(event) => submit(event, 'review', { ...reviewForm, soSao: Number(reviewForm.soSao) }, setReviewOpen, 'Đã gửi đánh giá.')}
      handleSubmitExtension={(event) => submit(event, 'extend-storage', extForm, setExtOpen, 'Đã gửi yêu cầu gia hạn lưu kho.')} />
    <Modal open={deliveryOpen} title="Đặt giao trả tận nơi (20.000đ)" onClose={() => setDeliveryOpen(false)} closeDisabled={busy}>
      <form className="space-y-3 p-5" onSubmit={(event) => submit(event, 'request-delivery', Object.fromEntries(new FormData(event.currentTarget)), setDeliveryOpen, 'Đã gửi yêu cầu giao trả.')}>
        <StatusBanner type="error" message={banner.type === 'error' && banner.message} />
        <label className="block">Địa chỉ giao trả tại Huế<input className="evo-input" required maxLength={255} name="diaChiLayGiao" /></label>
        <label className="block">Số điện thoại nhận<input className="evo-input" required type="tel" name="soDienThoaiNhan" pattern="0[0-9]{8,10}" /></label>
        <label className="block">Thời gian hẹn<input className="evo-input" required type="datetime-local" name="thoiGianHen" /></label>
        <button className="evo-btn-primary" disabled={busy}>Gửi yêu cầu</button>
      </form>
    </Modal>
  </>;
}
