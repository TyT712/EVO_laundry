import { useState } from 'react';
import { useApiData } from '../../api/useApiData';
import StatusBanner from '../../components/StatusBanner';
import { WorkspaceTabs } from '../../components/WorkspaceNav';
import { formatCurrency, formatDateTime } from '../../utils/format';

const tabs = [['pending', 'Đang giữ chưa nộp quầy'], ['settled', 'Đã nộp quầy']];
const codUrl = (status, page) => '/deliveries?' + new URLSearchParams({
  scope: 'mine', codStatus: status, paged: '1', limit: '25', page,
});

export default function ShipperCodPage() {
  const [tab, setTab] = useState('pending');
  const [page, setPage] = useState(1);
  const pending = useApiData(codUrl('pending', 1));
  const otherPage = useApiData(tab !== 'pending' || page > 1 ? codUrl(tab, page) : null);
  const list = tab === 'pending' && page === 1 ? pending : otherPage;
  function select(nextTab) {
    setTab(nextTab);
    setPage(1);
  }

  return <div className="space-y-4">
    <div className="evo-card p-4">
      <h1 className="font-bold">Tiền COD đang giữ</h1>
      <p className="text-2xl font-extrabold tabular-nums">{pending.data ? formatCurrency(pending.data.counts?.pendingCodAmount) : '—'}</p>
    </div>
    <WorkspaceTabs {...{ tabs, tab, select }} />
    <StatusBanner type="error" message={pending.error || list.error} />
    {list.loading && <p role="status">Đang tải COD…</p>}
    {list.data?.items.length === 0 && <p>Chưa có lượt COD.</p>}
    {list.data?.items.map((item) => <article key={item.MaYeuCauGiaoNhan} className="evo-card p-4">
      <p className="font-semibold">{item.MaYeuCauGiaoNhan} · {formatCurrency(item.SoTienThuHo)}</p>
      {item.MaCaThuHoiCOD && <p>{item.MaCaThuHoiCOD} · {formatDateTime(item.ThoiDiemThuHoiCOD)}</p>}
    </article>)}
    {(page > 1 || list.data?.hasMore) && <div className="flex items-center justify-between gap-2">
      <button className="evo-btn-secondary" disabled={page === 1 || list.loading} onClick={() => setPage(page - 1)}>Trang trước</button>
      <span>Trang {page}</span>
      <button className="evo-btn-secondary" disabled={!list.data?.hasMore || list.loading} onClick={() => setPage(page + 1)}>Trang sau</button>
    </div>}
  </div>;
}
