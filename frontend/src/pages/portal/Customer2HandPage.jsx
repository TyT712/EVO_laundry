import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, Tag } from 'lucide-react';
import { useApiData } from '../../api/useApiData';
import StatusBanner from '../../components/StatusBanner';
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
  const description = String(lot.MoTaCongKhai ?? '').trim();
  const condition = String(lot.TinhTrangDo ?? '').trim();
  const canExpand = description.length > 180 || description.split('\n').length > 4;

  return (
    <article className="evo-card flex min-w-0 flex-col space-y-2.5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">Lô thanh lý</span>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
          tab === 'Đang bán'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-ink'
            : 'border-slate-200 bg-slate-100 text-slate-600'
        }`}>
          {tab}
        </span>
      </div>
      <h2 className="wrap-break-word text-lg font-bold text-ink">{lot.TieuDeCongKhai}</h2>
      {description && (
        <div>
          <p
            id={`lot-description-${lot.MaThanhLy}`}
            className={`text-sm leading-relaxed text-slate-700 whitespace-pre-line wrap-break-word ${canExpand && !expanded ? 'line-clamp-4' : ''}`}
          >
            {description}
          </p>
          {canExpand && (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={`lot-description-${lot.MaThanhLy}`}
              className="mt-1 inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary underline"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Thu gọn' : 'Xem thêm'}
            </button>
          )}
        </div>
      )}
      {condition && (
        <p className="text-sm text-slate-700 wrap-break-word">
          <span className="font-semibold text-ink">Tình trạng:</span> {condition}
        </p>
      )}
      <div className="mt-auto space-y-2.5 pt-1">
        <p className="font-data text-xl font-extrabold text-primary tabular-nums">{formatCurrency(lot.GiaNiemYet)}</p>
        {tab === 'Đang bán' && (
          <a href={`tel:${phoneLink}`} className="evo-btn-primary min-h-11 w-full">
            <Phone aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Gọi giữ lô · <span className="font-data">{formattedPhone}</span></span>
          </a>
        )}
      </div>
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
    <p className="text-sm text-slate-700">
      Xem và nhận lô thanh lý đã giặt sấy sạch thơm tại EVO Laundry, 42 Lê Lợi, TP. Huế (ẩn hoàn toàn thông tin chủ cũ).
    </p>
    <div role="group" aria-label="Lọc trạng thái lô thanh lý" className="flex flex-wrap gap-2">
      {tabs.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={tab === id}
          onClick={() => select(id)}
          className={`min-h-11 cursor-pointer rounded-xl border px-4 py-2 text-sm font-bold transition-colors ${
            tab === id
              ? 'border-primary bg-primary text-white'
              : 'border-border-subtle bg-white text-slate-700 hover:border-primary hover:bg-primary-soft hover:text-primary'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
    <form className="flex flex-wrap gap-2" onSubmit={submitSearch}>
      <input
        className="evo-input min-h-11 max-w-sm"
        aria-label="Tìm lô thanh lý"
        placeholder="Tên hoặc mô tả lô"
        maxLength={100}
        value={input}
        onChange={(event) => setInput(event.target.value)}
      />
      <button type="submit" className="evo-btn-secondary min-h-11">Tìm kiếm</button>
      {(input || search) && (
        <button type="button" className="evo-btn-secondary min-h-11" onClick={clearSearch}>Xóa tìm kiếm</button>
      )}
    </form>
    <StatusBanner type="error" message={error} />
    {error && (
      <button type="button" className="evo-btn-secondary min-h-11" onClick={() => setRefreshKey((key) => key + 1)}>
        Thử lại
      </button>
    )}
    {loading && <PortalCardSkeletons label="Đang tải lô thanh lý…" />}
    {data?.length === 0 && (
      <div className="evo-card space-y-3 p-5">
        <p role="status" className="font-bold text-ink">
          {search
            ? `Không tìm thấy lô thanh lý phù hợp với “${search}”.`
            : tab === 'Đang bán'
              ? 'Hiện chưa có lô 2hand nào đang mở bán.'
              : 'Chưa có lô 2hand nào trong mục Đã bán.'}
        </p>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Góc 2hand chỉ cập nhật định kỳ các lô đồ tồn quá hạn 365 ngày đã xử lý sạch thơm theo quy định. Bạn có thể xem thêm bảng giá dịch vụ giặt sấy của EVO Laundry.
        </p>
        <div className="flex flex-wrap gap-2">
          {search && (
            <button type="button" className="evo-btn-secondary min-h-11" onClick={clearSearch}>
              Xóa tìm kiếm
            </button>
          )}
          <Link to="/prices" className="evo-btn-primary min-h-11">
            <Tag aria-hidden="true" className="h-4 w-4" />
            Xem bảng giá dịch vụ
          </Link>
        </div>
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
