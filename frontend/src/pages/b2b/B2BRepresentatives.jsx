import { useState } from 'react';
import { api } from '../../api/client';
import { useApiData } from '../../api/useApiData';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { formatDateTime } from '../../utils/format';

export default function B2BRepresentatives({ contracts }) {
  const [selected, setSelected] = useState('');
  const [revision, setRevision] = useState(0);
  const [revoke, setRevoke] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const contract = contracts.find((item) => item.MaHopDong === selected) || contracts[0];
  const path = contract ? '/b2b/contracts/' + encodeURIComponent(contract.MaHopDong) + '/representatives' : null;
  const { data, error: fetchError, loading } = useApiData(path, revision);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    try {
      if (revoke) {
        await api.delete(revoke.path + '/' + encodeURIComponent(revoke.item.MaDaiDien));
        setRevoke(null);
      } else {
        await api.post(path, values);
        form.reset();
      }
      setRevision((value) => value + 1);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (!contract) return <p>Chưa có hợp đồng để cấp quyền đại diện.</p>;
  return <section className="evo-card space-y-4 p-4">
    <h2 className="text-lg font-bold">Đại diện B2B</h2>
    <label className="block">Hợp đồng<select className="evo-select" value={contract.MaHopDong} disabled={busy} onChange={(event) => { setError(''); setSelected(event.target.value); }}>
      {contracts.map((item) => <option key={item.MaHopDong} value={item.MaHopDong}>{item.SoHopDong} · {item.TenDonVi}</option>)}
    </select></label>
    <StatusBanner type="error" message={fetchError || (!revoke && error)} />
    <form className="flex flex-wrap items-end gap-3" onSubmit={save} key={contract.MaHopDong}>
      <label>Họ tên đại diện<input className="evo-input" name="hoTen" required maxLength={100} /></label>
      <label>Số điện thoại OTP<input className="evo-input" type="tel" name="soDienThoai" required pattern="0[0-9]{8,10}" /></label>
      <button className="evo-btn-primary" disabled={busy}>Cấp quyền</button>
    </form>
    {loading && <p role="status">Đang tải danh sách đại diện…</p>}
    {data?.length === 0 && <p>Chưa có đại diện.</p>}
    <ul className="divide-y divide-border-subtle">
      {data?.map((item) => <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={item.MaDaiDien}>
        <div><p className="font-bold">{item.HoTen} · {item.SoDienThoai}</p><p>{item.TrangThai} · {formatDateTime(item.NgayCapQuyen)}</p></div>
        {item.TrangThai === 'Đang hoạt động' && <button className="evo-btn-secondary" disabled={busy} onClick={() => { setError(''); setRevoke({ item, path }); }}>Thu hồi quyền</button>}
      </li>)}
    </ul>
    <Modal open={Boolean(revoke)} title="Thu hồi quyền đại diện B2B" closeDisabled={busy} onClose={() => setRevoke(null)}>
      <form className="space-y-3 p-5" onSubmit={save}>
        <StatusBanner type="error" message={error} />
        <p>Thu hồi quyền xem hợp đồng và bảng kê của {revoke?.item.HoTen} ({revoke?.item.SoDienThoai})?</p>
        <button className="evo-btn-primary" disabled={busy}>Xác nhận thu hồi</button>
      </form>
    </Modal>
  </section>;
}
