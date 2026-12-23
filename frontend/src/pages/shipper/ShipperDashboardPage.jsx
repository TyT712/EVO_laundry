import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { CheckCircle2, Clock, Coins, MapPin, Navigation, Phone, RefreshCw, Truck, XCircle } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDateTime,
  getDeliveryStatusBadge,
} from '../../utils/format';

const AUTO_REFRESH_COOLDOWN_MS = 15_000;

function DeliveryCard({ item, group, busyId, onUpdateStatus, priority = false }) {
  const cod = Number(item.SoTienCanThuHo || 0);
  const isBusy = busyId === item.MaYeuCauGiaoNhan;
  const b2bType = item.LoaiDoiTacB2B || 'Doanh nghiệp';
  const displayName = (item.LaDonB2B && item.TenDonViB2B) || item.TenKhachHang;
  const address = item.DiaChiLayGiao?.trim();
  const mapsQuery = address && (/huế/iu.test(address.normalize('NFC')) ? address : `${address}, TP. Huế`);

  return (
    <div
      className={`evo-card p-4 space-y-3 ${
        priority ? 'border-2 border-amber-400 bg-amber-50/30' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-bold text-primary">{item.MaDonGiat}</span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
              {item.LoaiLuot}
            </span>
            {priority ? (
              <span className="inline-flex items-center rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-ink">
                ƯU TIÊN B2B · {b2bType}
              </span>
            ) : (
              item.LaDonB2B && (
                <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                  B2B · {b2bType}
                  {item.KhungGioCoDinh ? ` · ${item.KhungGioCoDinh}` : ''}
                </span>
              )
            )}
          </div>
          <div className="mt-1 text-base font-extrabold text-ink">{displayName}</div>
          {item.LaDonB2B && item.TenDonViB2B && item.TenKhachHang && (
            <div className="text-xs text-slate-500">{item.TenKhachHang}</div>
          )}
        </div>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${getDeliveryStatusBadge(
            item.TrangThaiGiaoNhan
          )}`}
        >
          {item.TrangThaiGiaoNhan}
        </span>
      </div>

      {priority && item.KhungGioCoDinh && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-ink tabular-nums">
          <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
          Khung giờ cố định: {item.KhungGioCoDinh}
        </div>
      )}

      <div className="space-y-1.5 text-sm">
        <div className="flex flex-wrap gap-2">
          {item.SoDienThoaiNhan && (
            <a href={`tel:${item.SoDienThoaiNhan}`} className="evo-btn-secondary min-h-[44px] flex-1 px-2">
              <Phone aria-hidden="true" className="size-4 shrink-0" />
              <span className="text-center leading-tight">
                Gọi khách
                <span className="block text-xs tabular-nums">{item.SoDienThoaiNhan}</span>
              </span>
            </a>
          )}
          {mapsQuery && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="evo-btn-secondary min-h-[44px] flex-1 px-2"
            >
              <Navigation aria-hidden="true" className="size-4 shrink-0" />
              Chỉ đường
            </a>
          )}
        </div>
        <div className="flex items-start gap-2 text-slate-700">
          <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <span>{item.DiaChiLayGiao}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
          <Clock aria-hidden="true" className="h-3.5 w-3.5" />
          Hẹn: {formatDateTime(item.ThoiGianHen)}
        </div>
      </div>

      <div
        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-bold tabular-nums ${
          cod > 0
            ? 'border-amber-300 bg-amber-50 text-amber-ink'
            : 'border-emerald-300 bg-emerald-50 text-emerald-ink'
        }`}
      >
        <span>{cod > 0 ? 'Thu hộ COD' : 'Đã thanh toán'}</span>
        <span className="text-base">{formatCurrency(cod)}</span>
      </div>

      {item.GhiChu && (
        <div className="rounded-lg bg-surface-subtle px-3 py-2 text-xs text-slate-600">
          {item.GhiChu}
        </div>
      )}

      {group === 'pending' && (
        <div className="flex flex-wrap gap-2 pt-1">
          {item.TrangThaiGiaoNhan === 'Chờ điều phối' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onUpdateStatus(item, 'Đã nhận lượt')}
              className="evo-btn-primary flex-1 py-2.5 text-sm"
            >
              Nhận lượt
            </button>
          )}
          {item.TrangThaiGiaoNhan === 'Đã nhận lượt' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onUpdateStatus(item, 'Đang thực hiện')}
              className="evo-btn-primary flex-1 py-2.5 text-sm"
            >
              Bắt đầu đi
            </button>
          )}
          {(item.TrangThaiGiaoNhan === 'Đang thực hiện' ||
            item.TrangThaiGiaoNhan === 'Giao thất bại') && (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onUpdateStatus(item, 'Giao thành công')}
                className="evo-btn-primary flex-1 py-2.5 text-sm"
              >
                <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                Thành công
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onUpdateStatus(item, 'Giao thất bại')}
                className="evo-btn-secondary px-4 py-2.5 text-sm text-danger-ink"
              >
                <XCircle aria-hidden="true" className="h-4 w-4" />
                Thất bại
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function ShipperDashboardPage() {
  const [group, setGroup] = useState('pending');
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({
    pending: 0,
    done: 0,
    all: 0,
    pendingCod: 0,
    pendingCodAmount: 0,
  });
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [banner, setBanner] = useState({ type: '', message: '' });

  const reqSeqRef = useRef(0);
  const lastRefreshAtRef = useRef(0);

  const loadDeliveries = useCallback(
    async (targetPage = 1, append = false, signal = undefined) => {
      const seq = ++reqSeqRef.current;
      lastRefreshAtRef.current = Date.now();
      setLoading(true);
      try {
        const d =
          (await api.get('/deliveries', {
            params: { paged: 1, group, page: targetPage, limit: 20 },
            forceRefresh: true,
            signal,
          })) || {};
        if (seq !== reqSeqRef.current) return;
        setItems((prev) => (append ? [...prev, ...(d.items || [])] : d.items || []));
        setPage(Number(d.page || targetPage));
        setHasMore(Boolean(d.hasMore));
        if (d.counts) setCounts(d.counts);
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== reqSeqRef.current) return;
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [group]
  );

  const loadDeliveriesRef = useRef(loadDeliveries);
  useEffect(() => {
    loadDeliveriesRef.current = loadDeliveries;
  }, [loadDeliveries]);

  useEffect(() => {
    const controller = new AbortController();
    loadDeliveries(1, false, controller.signal);
    return () => controller.abort();
  }, [loadDeliveries]);

  const refreshWhenVisible = useEffectEvent(() => {
    if (document.visibilityState !== 'visible' || loading || busyId || page !== 1) return;
    if (Date.now() - lastRefreshAtRef.current < AUTO_REFRESH_COOLDOWN_MS) return;
    loadDeliveriesRef.current(1, false);
  });

  useEffect(() => {
    const handleReturn = () => refreshWhenVisible();
    window.addEventListener('focus', handleReturn);
    document.addEventListener('visibilitychange', handleReturn);
    return () => {
      window.removeEventListener('focus', handleReturn);
      document.removeEventListener('visibilitychange', handleReturn);
    };
  }, []);

  const updateStatus = async (item, trangThaiMoi) => {
    setBusyId(item.MaYeuCauGiaoNhan);
    setBanner({ type: '', message: '' });
    try {
      await api.patch(`/deliveries/${item.MaYeuCauGiaoNhan}/status`, { trangThaiMoi });
      setBanner({
        type: 'success',
        message: `${item.MaYeuCauGiaoNhan} → ${trangThaiMoi}`,
      });
      await loadDeliveriesRef.current(1, false);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusyId('');
    }
  };

  const priorityItems =
    group === 'pending' ? items.filter((item) => item.LaUuTienKhungGioB2B) : [];
  const regularItems =
    group === 'pending' ? items.filter((item) => !item.LaUuTienKhungGioB2B) : items;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Lịch giao nhận</h1>
        </div>
        <button
          type="button"
          onClick={() => loadDeliveries(1, false)}
          className="evo-btn-secondary px-3 py-2 text-xs"
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Làm mới
        </button>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div
        className={`evo-card flex items-center justify-between gap-3 p-4 ${
          counts.pendingCodAmount > 0
            ? 'border-amber-300 bg-amber-50/70'
            : 'border-emerald-300 bg-emerald-50/70'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              counts.pendingCodAmount > 0
                ? 'bg-amber-100 text-amber-ink'
                : 'bg-emerald-100 text-emerald-ink'
            }`}
          >
            <Coins aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-600">COD đang giữ chưa nộp quầy</div>
            <div className="text-xs text-slate-500 tabular-nums">{counts.pendingCod || 0} đơn</div>
          </div>
        </div>
        <div
          className={`text-xl font-extrabold tabular-nums ${
            counts.pendingCodAmount > 0 ? 'text-amber-ink' : 'text-emerald-ink'
          }`}
        >
          {formatCurrency(counts.pendingCodAmount)}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setGroup('pending')}
          className={`rounded-xl py-2.5 text-sm font-bold transition ${
            group === 'pending'
              ? 'bg-primary text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Chờ giao ({counts.pending})
        </button>
        <button
          type="button"
          onClick={() => setGroup('done')}
          className={`rounded-xl py-2.5 text-sm font-bold transition ${
            group === 'done'
              ? 'bg-primary text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Hoàn thành ({counts.done})
        </button>
      </div>

      <div className="space-y-3">
        {priorityItems.length > 0 && (
          <div className="rounded-xl border-2 border-amber-400 bg-amber-50 px-3.5 py-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-amber-ink">
              <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
              Ưu tiên khung giờ Doanh nghiệp B2B ({priorityItems.length})
            </div>
            <p className="mt-1 text-xs font-medium text-amber-ink/80">
              Lượt lấy / trả đồ của hợp đồng B2B cố định nằm trong khung ±60 phút — xử lý trước.
            </p>
          </div>
        )}

        {priorityItems.map((item) => (
          <DeliveryCard
            key={item.MaYeuCauGiaoNhan}
            item={item}
            group={group}
            busyId={busyId}
            onUpdateStatus={updateStatus}
            priority
          />
        ))}

        {regularItems.map((item) => (
          <DeliveryCard
            key={item.MaYeuCauGiaoNhan}
            item={item}
            group={group}
            busyId={busyId}
            onUpdateStatus={updateStatus}
          />
        ))}

        {!loading && items.length === 0 && (
          <div className="evo-card p-8 text-center text-sm text-slate-500">
            Không có lượt giao nhận.
          </div>
        )}

        {hasMore && (
          <button
            type="button"
            disabled={loading}
            onClick={() => loadDeliveries(page + 1, true)}
            className="evo-btn-secondary w-full py-2.5 text-sm"
          >
            Tải thêm
          </button>
        )}
      </div>
    </div>
  );
}
