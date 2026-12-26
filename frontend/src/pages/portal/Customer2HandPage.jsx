import { useState } from 'react';
import { Phone } from 'lucide-react';
import { useApiData } from '../../api/useApiData';
import StatusBanner from '../../components/StatusBanner';
import { WorkspaceTabs } from '../../components/WorkspaceNav';
import { formatCurrency } from '../../utils/format';
import { PortalCardSkeletons } from './portalShared';

const tabs = [['Đang bán', 'Đang bán'], ['Đã bán', 'Đã bán']];
const pageSize = 12;
const storePhone = import.meta.env.VITE_STORE_PHONE || '0905123456';
const phoneLink = storePhone.replace(/[^+\d]/g, '');
const formattedPhone = phoneLink
  .replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3')
  .replace(/^(\+84)(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4');

function LotCard({ lot, tab }) {
  const [expanded, setExpanded] = useState(false);
  const description = lot.MoTaCongKhai ?? '';
  const canExpand = description.length > 180 || description.split('\n').length > 4;

  return (
    <article className="evo-card min-w-0 space-y-2 p-4">
      <p className="text-sm text-slate-600">Lô thanh lý · {tab}</p>
      <h2 className="wrap-break-word text-lg font-bold">{lot.TieuDeCongKhai}</h2>
      <p id={`lot-description-${lot.MaThanhLy}`} className={`whitespace-pre-line wrap-break-word ${canExpand && !expanded ? 'line-clamp-4' : ''}`}>
        {description}
      </p>
      {canExpand && (
        <button type="button" aria-expanded={expanded} aria-controls={`lot-description-${lot.MaThanhLy}`}
          className="min-h-11 cursor-pointer text-sm font-semibold text-primary underline" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Thu gọn' : 'Xem thêm'}
        </button>
      )}
      <p className="wrap-break-word">{lot.TinhTrangDo}</p>
      <p className="font-data font-bold text-primary">{formatCurrency(lot.GiaNiemYet)}</p>
      {tab === 'Đang bán' && (
        <a href={`tel:${phoneLink}`} className="evo-btn-primary min-h-11">
          <Phone aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>Gọi giữ lô · <span className="font-data">{formattedPhone}</span></span>
        </a>
      )}
    </article>
  );
}

export default function Customer2HandPage() {
  const [tab, setTab] = useState('Đang bán');
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [refreshKey, setRefreshKey] = useState(0);
  const { data, error, loading } = useApiData('/portal/2hand?' + new URLSearchParams({ status: tab, search }), refreshKey);
  const lots = data?.slice(0, visibleCount) ?? [];

  function select(nextTab) {
    if (nextTab === tab) return;
    setTab(nextTab);
    setVisibleCount(pageSize);
  }

  function submitSearch(event) {
    event.preventDefault();
    const query = input.trim();
    if (query === search) return;
    setSearch(query);
    setVisibleCount(pageSize);
  }

  function clearSearch() {
    setInput('');
    if (!search) return;
    setSearch('');
    setVisibleCount(pageSize);
  }

  return <>
    <h1 className="text-2xl font-extrabold">Góc thanh lý 2hand</h1>
    <p>Xem và nhận lô thanh lý tại EVO Laundry, 42 Lê Lợi, TP. Huế.</p>
    <WorkspaceTabs {...{ tabs, tab, select }} />
    <form className="flex flex-wrap gap-2" onSubmit={submitSearch}>
      <input className="evo-input max-w-sm" aria-label="Tìm lô thanh lý" placeholder="Tên hoặc mô tả lô" maxLength={100} value={input} onChange={(event) => setInput(event.target.value)} />
      <button type="submit" className="evo-btn-secondary min-h-11">Tìm kiếm</button>
      {(input || search) && <button type="button" className="evo-btn-secondary min-h-11" onClick={clearSearch}>Xóa tìm kiếm</button>}
    </form>
    <StatusBanner type="error" message={error} />
    {error && <button type="button" className="evo-btn-secondary min-h-11" onClick={() => setRefreshKey((key) => key + 1)}>Thử lại</button>}
    {loading && <PortalCardSkeletons label="Đang tải lô thanh lý…" />}
    {data?.length === 0 && (
      <div className="evo-card space-y-3 p-5">
        <p role="status">Chưa có lô phù hợp.</p>
        {search && <button type="button" className="evo-btn-secondary min-h-11" onClick={clearSearch}>Xóa tìm kiếm</button>}
      </div>
    )}
    {lots.length > 0 && (
      <>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lots.map((lot) => <LotCard key={lot.MaThanhLy} lot={lot} tab={tab} />)}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm text-muted-foreground">
            Đang hiển thị <span className="font-data">{lots.length}/{data.length}</span> lô
          </p>
          {lots.length < data.length && (
            <button type="button" className="evo-btn-secondary min-h-11" onClick={() => setVisibleCount((count) => count + pageSize)}>
              Xem thêm
            </button>
          )}
        </div>
      </>
    )}
  </>;
}
