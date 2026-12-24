import { useState } from 'react';
import { useApiData } from '../../api/useApiData';
import StatusBanner from '../../components/StatusBanner';
import { WorkspaceTabs } from '../../components/WorkspaceNav';
import { formatCurrency } from '../../utils/format';

const tabs = [['Đang bán', 'Đang bán'], ['Đã bán', 'Đã bán']];
export default function Customer2HandPage() {
  const [tab, select] = useState('Đang bán');
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const { data, error, loading } = useApiData('/portal/2hand?' + new URLSearchParams({ status: tab, search }));
  const phone = import.meta.env.VITE_STORE_PHONE || '0905123456';
  return <>
    <h1 className="text-2xl font-extrabold">Góc thanh lý 2hand</h1>
    <p>Xem và nhận lô thanh lý tại EVO Laundry, 42 Lê Lợi, TP. Huế.</p>
    <WorkspaceTabs {...{ tabs, tab, select }} />
    <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); setSearch(input.trim()); }}>
      <input className="evo-input max-w-sm" aria-label="Tìm lô thanh lý" placeholder="Tên hoặc mô tả lô" maxLength={100} value={input} onChange={(event) => setInput(event.target.value)} />
      <button className="evo-btn-secondary">Tìm kiếm</button>
    </form>
    <StatusBanner type="error" message={error} />
    {loading && <p role="status">Đang tải lô thanh lý…</p>}
    {data?.length === 0 && <p>Chưa có lô phù hợp.</p>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data?.map((lot) => <article key={lot.MaThanhLy} className="evo-card space-y-2 p-4">
        <p className="text-sm text-slate-600">Lô thanh lý · {tab}</p>
        <h2 className="text-lg font-bold">{lot.TieuDeCongKhai}</h2>
        <p className="whitespace-pre-line break-words">{lot.MoTaCongKhai}</p>
        <p>{lot.TinhTrangDo}</p><p className="font-bold text-primary">{formatCurrency(lot.GiaNiemYet)}</p>
        {tab === 'Đang bán' && phone && <a href={'tel:' + phone} className="evo-btn-primary">Gọi giữ lô</a>}
      </article>)}
    </div>
  </>;
}
