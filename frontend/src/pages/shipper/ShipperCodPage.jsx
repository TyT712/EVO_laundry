import { useState } from 'react';
import { ChevronLeft, ChevronRight, Wallet } from 'lucide-react';
import { useApiData } from '../../api/useApiData';
import StatusBanner from '../../components/StatusBanner';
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

  const pendingCount = pending.data?.counts?.pendingCod ?? 0;

  return (
    <div className="space-y-4">
      <section
        className="rounded-3xl p-5 text-white shadow-lg shadow-emerald-900/15"
        style={{ background: 'linear-gradient(135deg, #047857 0%, #059669 52%, #10b981 100%)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white/95">
            <Wallet aria-hidden="true" className="size-4" />
            Tiền COD đang giữ
          </span>
          <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white tabular-nums">
            {pendingCount} lượt
          </span>
        </div>
        <p className="mt-2 text-3xl font-extrabold tracking-tight text-white tabular-nums">
          {pending.data ? formatCurrency(pending.data.counts?.pendingCodAmount) : '—'}
        </p>
        <p className="mt-2 text-xs font-medium text-white/85">
          Đối soát và nộp tiền mặt trực tiếp tại quầy khi chốt ca.
        </p>
      </section>

      <div
        role="group"
        aria-label="Trạng thái tiền COD"
        className="flex flex-wrap items-center gap-2"
      >
        {tabs.map(([id, label]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => select(id)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#059669] to-[#10b981] text-white shadow-sm shadow-emerald-900/15'
                  : 'glass-card text-slate-700 hover:bg-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <StatusBanner type="error" message={pending.error || list.error} />
      {list.loading && (
        <p role="status" className="py-6 text-center text-sm font-medium text-slate-600">
          Đang tải COD…
        </p>
      )}
      {list.data?.items.length === 0 && (
        <div className="glass-card rounded-3xl p-8 text-center text-sm font-medium text-slate-600">
          Chưa có lượt COD.
        </div>
      )}

      <div className="space-y-2.5">
        {list.data?.items.map((item) => (
          <article
            key={item.MaYeuCauGiaoNhan}
            className="glass-card flex items-center justify-between gap-3 rounded-2xl p-4"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="truncate font-mono text-sm font-extrabold text-ink">
                {item.MaDonGiat || item.MaYeuCauGiaoNhan}
              </p>
              <p className="truncate text-xs text-slate-600">
                {item.MaCaThuHoiCOD
                  ? `${item.MaCaThuHoiCOD} · ${formatDateTime(item.ThoiDiemThuHoiCOD)}`
                  : formatDateTime(item.ThoiDiemCapNhat || item.ThoiGianHen)}
              </p>
            </div>
            <span className="shrink-0 text-base font-extrabold text-emerald-600 tabular-nums">
              {formatCurrency(item.SoTienThuHo)}
            </span>
          </article>
        ))}
      </div>

      {(page > 1 || list.data?.hasMore) && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            className="glass-card inline-flex min-h-[40px] items-center gap-1 rounded-full px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-white disabled:opacity-45 cursor-pointer"
            disabled={page === 1 || list.loading}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            Trang trước
          </button>
          <span className="text-xs font-bold text-slate-600 tabular-nums">Trang {page}</span>
          <button
            type="button"
            className="glass-card inline-flex min-h-[40px] items-center gap-1 rounded-full px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-white disabled:opacity-45 cursor-pointer"
            disabled={!list.data?.hasMore || list.loading}
            onClick={() => setPage(page + 1)}
          >
            Trang sau
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
