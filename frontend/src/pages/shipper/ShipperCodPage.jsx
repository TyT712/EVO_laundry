import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MapPin, RefreshCw, Truck, Wallet } from 'lucide-react';
import { useApiData } from '../../api/useApiData';
import StatusBanner from '../../components/StatusBanner';
import { targetPath } from '../../config/appTarget';
import { formatCurrency, formatDateTime } from '../../utils/format';

const TABS = [
  ['pending', 'Đang giữ chưa nộp'],
  ['settled', 'Đã nộp quầy'],
];

const codUrl = (status, page) =>
  '/deliveries?' +
  new URLSearchParams({
    scope: 'mine',
    codStatus: status,
    paged: '1',
    limit: '25',
    page: String(page),
  });

function useRetainedUrlData(url, revision) {
  const query = useApiData(url, revision);
  const [saved, setSaved] = useState({ url: null, data: undefined });

  useEffect(() => {
    if (url && query.data !== undefined) {
      setSaved({ url, data: query.data });
    }
  }, [url, query.data]);

  const data = query.data !== undefined ? query.data : saved.url === url ? saved.data : undefined;
  return {
    data,
    hasData: data !== undefined,
    loading: Boolean(query.loading),
    error: query.error || '',
  };
}

export default function ShipperCodPage() {
  const [tab, setTab] = useState('pending');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);

  const pendingUrl = codUrl('pending', 1);
  const activeUrl = tab !== 'pending' || page > 1 ? codUrl(tab, page) : null;

  const pending = useRetainedUrlData(pendingUrl, revision);
  const otherPage = useRetainedUrlData(activeUrl, revision);
  const list = tab === 'pending' && page === 1 ? pending : otherPage;

  function selectTab(nextTab) {
    setTab(nextTab);
    setPage(1);
  }

  function handleRefresh() {
    setRevision((value) => value + 1);
  }

  const pendingCount = pending.data?.counts?.pendingCod ?? 0;
  const pendingAmount = pending.data?.counts?.pendingCodAmount;
  const isRefreshing = pending.loading || list.loading;
  const combinedError = pending.error || list.error;
  const items = Array.isArray(list.data?.items) ? list.data.items : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold text-ink">Sổ tiền COD</h1>
        <button
          type="button"
          disabled={isRefreshing}
          onClick={handleRefresh}
          className="evo-btn-secondary min-h-11 shrink-0 px-3.5 text-xs font-bold"
        >
          <RefreshCw
            aria-hidden="true"
            className={`size-4 ${isRefreshing ? 'animate-spin' : ''}`}
          />
          Làm mới
        </button>
      </div>

      {/* Hero COD total card */}
      <section
        aria-label="Tổng tiền COD đang giữ"
        className="rounded-3xl bg-gradient-to-br from-emerald-ink via-emerald-600 to-emerald-500 p-5 text-white shadow-lg shadow-emerald-900/15"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white/95">
            <Wallet aria-hidden="true" className="size-4 shrink-0" />
            Tiền COD đang giữ
          </span>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white tabular-nums">
            {pending.hasData ? `${pendingCount} lượt` : '—'}
          </span>
        </div>

        {pending.loading && !pending.hasData ? (
          <div className="mt-3 h-9 w-48 rounded-xl bg-white/25 animate-pulse" />
        ) : (
          <p className="mt-2 text-2xl min-[360px]:text-3xl font-extrabold tracking-tight text-white tabular-nums break-words">
            {pendingAmount !== undefined ? formatCurrency(pendingAmount) : '—'}
          </p>
        )}

        <p className="mt-2 text-xs font-medium text-white/90">
          Đối soát và nộp tiền mặt trực tiếp tại quầy khi chốt ca.
        </p>
      </section>

      {/* Filter pills — all >= 44px */}
      <div
        role="group"
        aria-label="Trạng thái tiền COD"
        className="flex flex-wrap items-center gap-2"
      >
        {TABS.map(([id, label]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => selectTab(id)}
              className={`inline-flex min-h-11 items-center rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-emerald-ink to-emerald-500 text-white shadow-sm shadow-emerald-900/15'
                  : 'evo-card text-slate-700 hover:bg-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Error + Retry */}
      {combinedError && (
        <div className="space-y-2.5">
          <StatusBanner type="error" message={combinedError} />
          <button
            type="button"
            disabled={isRefreshing}
            onClick={handleRefresh}
            className="evo-btn-secondary min-h-11 w-full sm:w-auto"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            Thử lại
          </button>
        </div>
      )}

      {/* Loading skeletons */}
      {list.loading && !list.hasData && (
        <div role="status" aria-label="Đang tải danh sách COD" className="space-y-2.5">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="evo-card rounded-2xl p-4 space-y-2 animate-pulse">
              <div className="flex items-center justify-between gap-2">
                <div className="h-4 w-32 rounded bg-slate-200" />
                <div className="h-5 w-24 rounded bg-slate-200" />
              </div>
              <div className="h-4 w-44 rounded bg-slate-200/80" />
              <div className="h-3.5 w-full max-w-xs rounded bg-slate-200/70" />
            </div>
          ))}
        </div>
      )}

      {/* Helpful empty state */}
      {!list.loading && !combinedError && list.hasData && items.length === 0 && (
        <div className="evo-card flex flex-col items-center justify-center gap-2.5 rounded-3xl px-5 py-9 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border-subtle bg-surface-subtle text-emerald-ink">
            <Wallet aria-hidden="true" className="size-6" />
          </div>
          <p className="text-sm font-extrabold text-ink">
            {tab === 'pending'
              ? 'Không còn khoản COD nào đang giữ'
              : 'Chưa có lượt COD đã nộp quầy'}
          </p>
          <p className="max-w-xs text-xs text-slate-600">
            {tab === 'pending'
              ? 'Mọi khoản tiền thu hộ đã được nộp đủ tại quầy hoặc chưa phát sinh lượt thu COD.'
              : 'Khi quầy xác nhận thu hồi tiền COD theo ca, lịch sử sẽ hiển thị tại đây.'}
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            {tab === 'pending' ? (
              <Link
                to={targetPath('/shipper')}
                className="evo-btn-secondary min-h-11 px-4 text-xs font-bold"
              >
                <Truck aria-hidden="true" className="size-4" />
                Về danh sách nhiệm vụ
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => selectTab('pending')}
                className="evo-btn-secondary min-h-11 px-4 text-xs font-bold"
              >
                Xem khoản đang giữ
              </button>
            )}
          </div>
        </div>
      )}

      {/* COD items */}
      <div className="space-y-2.5">
        {items.map((item) => (
          <article key={item.MaYeuCauGiaoNhan} className="evo-card rounded-2xl p-4 space-y-1.5">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 font-mono text-sm font-extrabold text-ink break-all">
                {item.MaDonGiat || item.MaYeuCauGiaoNhan}
              </p>
              <span className="shrink-0 text-base font-extrabold text-emerald-ink tabular-nums">
                {formatCurrency(item.SoTienThuHo)}
              </span>
            </div>

            {item.TenKhachHang && (
              <p
                dir="auto"
                className="min-w-0 text-sm font-bold text-ink break-words [overflow-wrap:anywhere]"
              >
                {item.TenKhachHang}
              </p>
            )}

            {item.DiaChiLayGiao && (
              <p className="flex min-w-0 items-start gap-1.5 text-xs text-slate-600">
                <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                <span
                  dir="auto"
                  className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]"
                >
                  {item.DiaChiLayGiao}
                </span>
              </p>
            )}

            <p className="text-xs text-slate-500 tabular-nums break-words">
              {item.MaCaThuHoiCOD
                ? `Ca nộp ${item.MaCaThuHoiCOD} · ${formatDateTime(item.ThoiDiemThuHoiCOD)}`
                : `Thu lúc ${formatDateTime(item.ThoiDiemCapNhat || item.ThoiGianHen)}`}
            </p>
          </article>
        ))}
      </div>

      {/* Pagination */}
      {(page > 1 || list.data?.hasMore) && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            className="evo-btn-secondary min-h-11 rounded-full px-3.5 text-xs font-bold"
            disabled={page === 1 || list.loading}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            Trang trước
          </button>
          <span className="text-xs font-bold text-slate-600 tabular-nums">Trang {page}</span>
          <button
            type="button"
            className="evo-btn-secondary min-h-11 rounded-full px-3.5 text-xs font-bold"
            disabled={!list.data?.hasMore || list.loading}
            onClick={() => setPage((value) => value + 1)}
          >
            Trang sau
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
