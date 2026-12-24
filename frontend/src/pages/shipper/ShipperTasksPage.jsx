import { useState } from 'react';
import { api } from '../../api/client';
import { useApiData } from '../../api/useApiData';
import DeliveryTimeline from '../../components/DeliveryTimeline';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { WorkspaceTabs } from '../../components/WorkspaceNav';
import { formatCurrency, formatDateTime } from '../../utils/format';

const PICKUP = 'Lấy đồ tận nơi';
const tabs = [['all', 'Tất cả'], [PICKUP, 'Lấy đồ'], ['Giao trả tận nơi', 'Giao trả'], ['pool', 'Chờ nhận']];
const reasons = ['Khách không nghe máy', 'Khách vắng mặt', 'Sai địa chỉ', 'Khách đổi lịch', 'Lý do khác'];

export default function ShipperTasksPage() {
  const [tab, select] = useState('all');
  const [revision, setRevision] = useState(0);
  const [timeline, setTimeline] = useState(null);
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pool = tab === 'pool';
  const query = new URLSearchParams({ scope: pool ? 'pool' : 'mine', group: 'pending', limit: '500' });
  if (tab !== 'all' && !pool) query.set('loaiLuot', tab);
  const { data, loading, error } = useApiData('/deliveries?' + query, revision);

  async function update(item, status, details = {}) {
    setBusy(true);
    setMessage('');
    try {
      const path = '/deliveries/' + item.MaYeuCauGiaoNhan;
      if (status === 'claim') await api.post(path + '/claim');
      else await api.patch(path + '/status', { trangThaiMoi: status, ...details });
      setAction(null);
      setRevision((value) => value + 1);
      if (status === 'claim') select('all');
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <h1 className="text-xl font-extrabold">Nhiệm vụ giao nhận</h1>
    <WorkspaceTabs {...{ tabs, tab, select }} />
    <StatusBanner type="error" message={error || (!action && message)} />
    {loading && <p role="status">Đang tải nhiệm vụ…</p>}
    {data?.length === 0 && <p>Chưa có lượt trong nhóm này.</p>}
    {data?.map((item) => {
      const pickup = item.LoaiLuot === PICKUP;
      const stage = item.TrangThaiGiaoNhan;
      return <article key={item.MaYeuCauGiaoNhan} className="evo-card space-y-2 p-4">
        <h2 className="font-bold">{item.LoaiLuot}</h2>
        <p>{formatDateTime(item.ThoiGianHen)} {item.KhungGioCoDinh}</p>
        {pool ? <><p>{item.KhuVuc}</p><button disabled={busy} className="evo-btn-primary" onClick={() => update(item, 'claim')}>Nhận lượt</button></> :
          <>
            <p className="font-semibold">{stage} · {item.TenKhachHang}</p>
            <p className="break-words">{item.DiaChiLayGiao}</p>
            {item.LaUuTienKhungGioB2B && <p className="font-semibold text-amber-ink">Ưu tiên khung giờ B2B</p>}
            {item.DiaChiLayGiao && <a className="mr-3 text-primary underline" target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(item.DiaChiLayGiao)}>Chỉ đường</a>}
            {item.SoDienThoaiNhan && <a className="text-primary underline" href={'tel:' + item.SoDienThoaiNhan}>{item.SoDienThoaiNhan}</a>}
            {item.SoTienThuHo > 0 && <p className="font-semibold tabular-nums">COD {formatCurrency(item.SoTienThuHo)}</p>}
            <div className="flex flex-wrap gap-2">
              {stage === 'Đã nhận lượt' && <button disabled={busy} className="evo-btn-primary" onClick={() => update(item, 'Đang thực hiện')}>{pickup ? 'Bắt đầu đi lấy' : 'Bắt đầu đi giao'}</button>}
              {stage === 'Đang thực hiện' && <button disabled={busy} className="evo-btn-primary" onClick={() => {
                const status = pickup ? 'Đã lấy đồ' : 'Giao thành công';
                if (pickup || item.SoTienThuHo > 0) { setMessage(''); setAction({ item, status }); }
                else update(item, status);
              }}>{pickup ? 'Đã lấy đồ từ khách' : 'Giao thành công'}</button>}
              {stage === 'Đã lấy đồ' && <button disabled={busy} className="evo-btn-primary" onClick={() => update(item, 'Giao thành công')}>Đã bàn giao về quầy</button>}
              {['Đã nhận lượt', 'Đang thực hiện'].includes(stage) && <button disabled={busy} className="evo-btn-secondary" onClick={() => { setMessage(''); setAction({ item, status: 'Giao thất bại' }); }}>Giao thất bại</button>}
              <button className="evo-btn-secondary" onClick={() => setTimeline(item.MaYeuCauGiaoNhan)}>Lịch sử lượt</button>
            </div>
          </>}
      </article>;
    })}
    {timeline && <Modal open title="Lịch sử giao nhận" onClose={() => setTimeline(null)}><DeliveryTimeline id={timeline} /></Modal>}
    {action && <Modal open title={action.status} onClose={() => { if (!busy) setAction(null); }} bottomSheet={action.status !== 'Giao thành công'} closeDisabled={busy}>
      <form className="space-y-3 p-4" onSubmit={(event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        if (fields.soTuiNhan) {
          fields.soTuiNhan = Number(fields.soTuiNhan);
          fields.ghiChuBanGiao = [fields.tinhTrang, fields.ghiChuBanGiao?.trim()].filter(Boolean).join(' · ').slice(0, 255);
          delete fields.tinhTrang;
        }
        if (fields.xacNhanDaThuCOD) fields.xacNhanDaThuCOD = true;
        update(action.item, action.status, fields);
      }}>
        <StatusBanner type="error" message={message} />
        {action.status === 'Đã lấy đồ' && <><label className="block">Số túi đã nhận<input className="evo-input" name="soTuiNhan" type="number" min="1" max="2147483647" required /></label>
          <label className="block">Tình trạng đồ<select className="evo-select" name="tinhTrang"><option>Nguyên vẹn</option><option>Đồ ẩm</option><option>Túi hở hoặc rách</option></select></label>
          <label className="block">Ghi chú bàn giao<textarea className="evo-input" name="ghiChuBanGiao" maxLength={255} /></label></>}
        {action.status === 'Giao thất bại' && <><label className="block">Lý do<select className="evo-select" name="lyDoThatBai" required defaultValue=""><option value="">Chọn lý do</option>{reasons.map((reason) => <option key={reason}>{reason}</option>)}</select></label>
          <label className="block">Đề xuất hẹn lại<input className="evo-input" name="thoiGianHenLaiDeXuat" type="datetime-local" /></label>
          <label className="block">Ghi chú<textarea className="evo-input" name="ghiChu" maxLength={255} /></label></>}
        {action.status === 'Giao thành công' && <label className="block"><input type="checkbox" name="xacNhanDaThuCOD" required /> Tôi đã thu đủ {formatCurrency(action.item.SoTienThuHo)}</label>}
        <button className="evo-btn-primary" disabled={busy}>Xác nhận</button>
      </form>
    </Modal>}
  </div>;
}
