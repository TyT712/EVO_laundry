import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  PackageCheck,
  Phone,
  RefreshCw,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client';
import ConfirmDialog from '../../components/ConfirmDialog';
import { PageLoader } from '../../components/PageState';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDateTime,
  formatTime,
  getDeliveryStatusBadge,
} from '../../utils/format';

const PAGE_LIMIT = 25;

export default function ShipperDashboardPage() {
  const [deliveries, setDeliveries] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, done: 0, all: 0 });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filter, setFilter] = useState('pending'); // 'pending' | 'done' | 'all'
  const [updatingId, setUpdatingId] = useState('');
  const inFlightRef = useRef(new Set());
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef(null);

  // Form nhập lý do thất bại/hẹn lại & xác nhận COD trước khi đánh dấu Giao thành công (R14)
  const [failTargetId, setFailTargetId] = useState('');
  const [failReason, setFailReason] = useState('');
  const [confirmFailItem, setConfirmFailItem] = useState(null);
  const [confirmDeliverItem, setConfirmDeliverItem] = useState(null);

  // P2: Lọc nhóm trạng thái ngay trên server trước khi phân trang, hủy request cũ & chặn ghi đè khi đổi tab nhanh
  const loadDeliveries = useCallback(
    async ({ targetPage = 1, append = false, group = filter } = {}) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqSeq = ++requestSeqRef.current;

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const res = await api.get(
          `/api/deliveries?paged=1&group=${encodeURIComponent(group)}&page=${targetPage}&limit=${PAGE_LIMIT}`,
          { skipCache: true, signal: controller.signal }
        );
        if (reqSeq !== requestSeqRef.current) return;
        const items = Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res)
          ? res
          : [];
        setDeliveries((prev) => (append ? [...prev, ...items] : items));
        setPage(Number(res?.page || targetPage));
        setTotal(Number(res?.total ?? items.length));
        setHasMore(Boolean(res?.hasMore));
        if (res?.counts) {
          setCounts({
            pending: Number(res.counts.pending ?? 0),
            done: Number(res.counts.done ?? 0),
            all: Number(res.counts.all ?? 0),
          });
        }
        setLastUpdatedAt(new Date());
      } catch (err) {
        if (err?.name === 'AbortError' || reqSeq !== requestSeqRef.current) return;
        setError(err.message || 'Không thể tải danh sách giao nhận.');
      } finally {
        if (reqSeq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [filter]
  );

  useEffect(() => {
    loadDeliveries({ targetPage: 1, append: false, group: filter });
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [filter, loadDeliveries]);

  const updateStatus = async (maYeuCau, trangThaiGiaoNhan, ghiChu) => {
    if (inFlightRef.current.has(maYeuCau)) return;
    inFlightRef.current.add(maYeuCau);
    setUpdatingId(maYeuCau);
    setError('');
    setSuccess('');
    try {
      await api.patch(`/api/deliveries/${encodeURIComponent(maYeuCau)}/status`, {
        trangThaiMoi: trangThaiGiaoNhan,
        ghiChu: ghiChu ?? undefined,
      });
      setFailTargetId('');
      setFailReason('');
      setConfirmFailItem(null);
      setConfirmDeliverItem(null);
      setSuccess(`Đã cập nhật lượt ${maYeuCau} sang "${trangThaiGiaoNhan}".`);
      await loadDeliveries({ targetPage: 1, append: false, group: filter });
    } catch (err) {
      setError(err.message);
      setConfirmDeliverItem(null);
    } finally {
      inFlightRef.current.delete(maYeuCau);
      setUpdatingId('');
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Lịch Giao Nhận Shipper
          </h1>
            {lastUpdatedAt && (
              <p className="text-xs font-data text-slate-500 mt-1">
                Cập nhật lúc {formatTime(lastUpdatedAt)}
              </p>
            )}
          </div>
        <button
          type="button"
          onClick={() => loadDeliveries({ targetPage: 1, append: false, group: filter })}
          className="evo-btn-secondary shrink-0 whitespace-nowrap min-h-[44px] px-3.5 py-2 text-xs"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
          Tải lại
        </button>
      </div>

      {/* Tabs Mobile-first (>= 44px touch target + số lượng độc lập từ server - P2) */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-border-soft border border-border-subtle p-1">
        {[
          { key: 'pending', label: 'Cần xử lý', count: counts.pending },
          { key: 'done', label: 'Đã xong', count: counts.done },
          { key: 'all', label: 'Tất cả', count: counts.all },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={filter === t.key}
            onClick={() => setFilter(t.key)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl py-2 px-1.5 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              filter === t.key
                ? 'bg-primary text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <span>{t.label}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] font-data ${
                filter === t.key
                  ? 'bg-white/20 text-white'
                  : 'bg-white text-slate-700'
              }`}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      <StatusBanner type="error" message={error} autoFocus />
      <StatusBanner type="success" message={success} />

      {loading ? (
        <div aria-busy="true">
          <PageLoader label="Đang tải chuyến giao nhận…" />
        </div>
      ) : deliveries.length === 0 ? (
        <div className="evo-card p-8 text-center space-y-3">
          <div
            className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border ${
              filter === 'pending'
                ? 'bg-emerald-50 text-emerald-ink border-emerald-200'
                : 'bg-surface-subtle text-primary border-border-subtle'
            }`}
          >
            {filter === 'pending' ? (
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Truck className="h-6 w-6" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-1">
            <p className="text-base font-bold text-ink">
              {filter === 'pending'
                ? 'Hiện chưa có chuyến cần xử lý'
                : filter === 'done'
                ? 'Chưa có chuyến đã hoàn thành'
                : 'Chưa có chuyến giao nhận nào được phân công'}
            </p>
            <p className="text-sm text-slate-600">
              {filter === 'pending' && counts.done > 0
                ? 'Chuyển sang tab "Đã xong" để xem lịch sử hoặc bấm nút Tải lại ở góc trên khi có chuyến mới.'
                : 'Khi quầy phân công chuyến giao nhận cho bạn, danh sách sẽ hiển thị tại đây.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {deliveries.map((item) => {
            const isPickup = item.LoaiLuot === 'Lấy đồ tận nơi';
            const isCompleted =
              item.TrangThaiGiaoNhan === 'Giao thành công' ||
              (isPickup && item.TrangThaiGiaoNhan === 'Đã lấy đồ');
            const appointmentTime = item.ThoiGianHen ? new Date(item.ThoiGianHen).getTime() : NaN;
            const isOverdueAppointment =
              !isCompleted && Number.isFinite(appointmentTime) && appointmentTime < Date.now();
            const noCod =
              item.TrangThaiThanhToan === 'Đã thanh toán' ||
              Number(item.SoTienCanThuHo) <= 0;
            const isBusy = updatingId === item.MaYeuCauGiaoNhan;
            const orderNotReadyForDropoff =
              !isPickup &&
              item.TrangThaiDon &&
              item.TrangThaiDon !== 'Chờ trả hàng' &&
              item.TrangThaiDon !== 'Đã trả hàng';

            return (
              <div
                key={item.MaYeuCauGiaoNhan}
                className="evo-card p-4 space-y-3.5"
              >
                {/* Header loại lượt + trạng thái */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${
                      isPickup
                        ? 'bg-amber-50 text-amber-ink border-amber-200'
                        : 'bg-sky-50 text-cyan-ink border-sky-200'
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.LoaiLuot}
                  </span>

                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${getDeliveryStatusBadge(
                      item.TrangThaiGiaoNhan
                    )}`}
                  >
                    {item.TrangThaiGiaoNhan}
                  </span>
                </div>

                {/* Mã đơn & Giờ hẹn */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-slate-600">
                  <span>
                    Đơn: <strong className="text-primary">{item.MaDonGiat}</strong> •{' '}
                    {item.MaYeuCauGiaoNhan}
                  </span>
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    {isOverdueAppointment && (
                      <span className="rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-danger-ink">
                        Quá hẹn
                      </span>
                    )}
                    <span className={isOverdueAppointment ? 'font-semibold text-danger-ink' : ''}>
                      Hẹn: {formatDateTime(item.ThoiGianHen)}
                    </span>
                  </span>
                </div>

                {/* Thông tin khách + nút gọi điện */}
                <div className="rounded-xl bg-surface-subtle p-3.5 space-y-2 border border-border-subtle">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-bold text-ink">
                      {item.TenKhachHang}
                    </p>
                    <a
                      href={`tel:${item.SoDienThoaiNhan}`}
                      className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-emerald-ink px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-ink tabular-nums"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      {item.SoDienThoaiNhan}
                    </a>
                  </div>

                  <div className="flex items-start gap-2 text-sm text-slate-700">
                    <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="font-medium">{item.DiaChiLayGiao}</span>
                  </div>

                  {item.GhiChu && (
                    <p className="text-xs text-slate-600 bg-white rounded-lg px-2.5 py-1.5 border border-border-subtle">
                      Ghi chú: {item.GhiChu}
                    </p>
                  )}
                </div>

                {/* Hộp hiển thị Số tiền thu hộ COD (Chống thu 2 lần) */}
                {noCod ? (
                  <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3.5 text-center">
                    <div className="inline-flex items-center gap-1.5 text-emerald-ink font-extrabold text-sm">
                      <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                      KHÔNG THU TIỀN HỘ (0đ)
                    </div>
                    <p className="text-xs text-emerald-ink mt-0.5">
                      {item.TrangThaiThanhToan === 'Đã thanh toán'
                        ? 'Đơn đã thanh toán trước tại quầy / chuyển khoản — tuyệt đối không thu lần 2.'
                        : 'Lượt này chỉ lấy/giao đồ, không thu tiền hộ.'}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3.5 text-center">
                    <p className="text-xs font-bold uppercase tracking-wide text-amber-ink">
                      SỐ TIỀN CẦN THU HỘ (COD)
                    </p>
                    <p className="text-2xl font-black text-danger-ink mt-0.5 tabular-nums">
                      {formatCurrency(item.SoTienCanThuHo)}
                    </p>
                    <p className="text-xs text-amber-ink mt-0.5 tabular-nums">
                      (Đã gồm phí ship {formatCurrency(item.PhiGiaoNhan)})
                    </p>
                  </div>
                )}

                {orderNotReadyForDropoff && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-ink">
                    Đơn đang ở trạng thái <strong>{item.TrangThaiDon}</strong> tại tiệm — chờ quầy cân xong &amp; chuyển &ldquo;Chờ trả hàng&rdquo; trước khi giao.
                  </div>
                )}

                {/* Nút thao tác lớn Mobile-first (>= 44px touch target & xác nhận COD - R14) */}
                {isCompleted ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs font-bold text-emerald-ink">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isPickup ? 'Đã hoàn tất lượt lấy đồ' : 'Đã giao thành công'}
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {isPickup ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateStatus(item.MaYeuCauGiaoNhan, 'Đã lấy đồ')}
                        className="evo-btn-primary min-h-[46px] py-3 text-sm"
                      >
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                        {isBusy ? 'Đang gửi…' : 'Đã lấy đồ'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={
                            isBusy ||
                            orderNotReadyForDropoff ||
                            item.TrangThaiGiaoNhan === 'Đang đi giao'
                          }
                          onClick={() => updateStatus(item.MaYeuCauGiaoNhan, 'Đang đi giao')}
                          className="evo-btn-primary min-h-[46px] py-3 text-sm"
                        >
                          <Truck className="h-4 w-4" aria-hidden="true" />
                          {isBusy ? 'Đang gửi…' : 'Đang đi giao'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || orderNotReadyForDropoff}
                          onClick={() => {
                            if (!noCod) {
                              setConfirmDeliverItem(item);
                            } else {
                              updateStatus(item.MaYeuCauGiaoNhan, 'Giao thành công');
                            }
                          }}
                          className="evo-btn-success min-h-[46px] py-3 text-sm"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          {isBusy
                            ? 'Đang gửi…'
                            : !noCod
                              ? `Giao xong • Thu ${formatCurrency(item.SoTienCanThuHo)}`
                              : 'Giao thành công'}
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setFailTargetId(
                          failTargetId === item.MaYeuCauGiaoNhan ? '' : item.MaYeuCauGiaoNhan
                        );
                        setFailReason('');
                      }}
                      className={`evo-btn-secondary min-h-[46px] py-3 text-sm border-rose-200 text-danger-ink hover:bg-rose-50 hover:text-danger-ink ${
                        isPickup ? '' : 'sm:col-span-2'
                      }`}
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      {isPickup ? 'Lấy thất bại / hẹn lại' : 'Giao thất bại / hẹn lại'}
                    </button>
                  </div>
                )}

                {!isCompleted && failTargetId === item.MaYeuCauGiaoNhan && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2">
                    <label
                      htmlFor={`fail-reason-${item.MaYeuCauGiaoNhan}`}
                      className="block text-xs font-semibold text-danger-ink"
                    >
                      {isPickup
                        ? 'Lý do lấy thất bại / giờ hẹn lại'
                        : 'Lý do giao thất bại / giờ hẹn lại'}
                    </label>
                    <input
                      id={`fail-reason-${item.MaYeuCauGiaoNhan}`}
                      name={`fail-reason-${item.MaYeuCauGiaoNhan}`}
                      type="text"
                      autoComplete="off"
                      value={failReason}
                      onChange={(e) => setFailReason(e.target.value)}
                      placeholder="VD: Khách không nghe máy, hẹn lại 18h…"
                      className="evo-input"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setFailTargetId('')}
                        className="evo-btn-secondary px-3 py-1.5 text-xs"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={!failReason.trim() || isBusy}
                        onClick={() =>
                          setConfirmFailItem({
                            item,
                            reason: failReason.trim(),
                          })
                        }
                        className="rounded-lg bg-danger-ink px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-ink"
                      >
                        Xác nhận hẹn lại
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {hasMore && (
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() =>
                  loadDeliveries({ targetPage: page + 1, append: true, group: filter })
                }
                className="evo-btn-secondary min-h-[44px] w-full text-xs font-bold"
              >
                {loadingMore
                  ? 'Đang tải thêm chuyến…'
                  : `Xem thêm chuyến cũ (${deliveries.length} / ${total})`}
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeliverItem)}
        onClose={() => setConfirmDeliverItem(null)}
        onConfirm={() =>
          confirmDeliverItem &&
          updateStatus(confirmDeliverItem.MaYeuCauGiaoNhan, 'Giao thành công')
        }
        title="Xác nhận đã giao hàng & thu đủ tiền COD?"
        description="Vui lòng kiểm tra chắc chắn đã thu đúng số tiền thu hộ từ khách trước khi xác nhận Giao thành công. Sau đó nộp lại khoản COD này về quầy để quy vào ca."
        variant="primary"
        confirmLabel={
          confirmDeliverItem
            ? `Đã thu đủ ${formatCurrency(confirmDeliverItem.SoTienCanThuHo)}`
            : 'Xác nhận'
        }
        loading={Boolean(
          confirmDeliverItem && updatingId === confirmDeliverItem.MaYeuCauGiaoNhan
        )}
        details={
          confirmDeliverItem
            ? [
                {
                  label: 'Đơn giặt / Mã lượt',
                  value: `${confirmDeliverItem.MaDonGiat} • ${confirmDeliverItem.MaYeuCauGiaoNhan}`,
                },
                {
                  label: 'Khách hàng',
                  value: `${confirmDeliverItem.TenKhachHang} (${confirmDeliverItem.SoDienThoaiNhan})`,
                },
                {
                  label: 'Số tiền COD cần thu',
                  value: formatCurrency(confirmDeliverItem.SoTienCanThuHo),
                  tone: 'danger',
                },
              ]
            : []
        }
      />

      <ConfirmDialog
        open={Boolean(confirmFailItem)}
        onClose={() => setConfirmFailItem(null)}
        onConfirm={() =>
          confirmFailItem &&
          updateStatus(
            confirmFailItem.item.MaYeuCauGiaoNhan,
            'Giao thất bại/hẹn lại',
            confirmFailItem.reason
          )
        }
        title="Xác nhận báo Giao thất bại / Hẹn lại?"
        description="Trạng thái lượt giao nhận sẽ chuyển sang Giao thất bại/hẹn lại và lưu ghi chú cho quầy xử lý."
        variant="danger"
        confirmLabel="Xác nhận báo hẹn lại"
        loading={Boolean(
          confirmFailItem && updatingId === confirmFailItem.item.MaYeuCauGiaoNhan
        )}
        details={
          confirmFailItem
            ? [
                {
                  label: 'Đơn giặt / Mã lượt',
                  value: `${confirmFailItem.item.MaDonGiat} • ${confirmFailItem.item.MaYeuCauGiaoNhan}`,
                },
                {
                  label: 'Khách hàng',
                  value: confirmFailItem.item.TenKhachHang,
                },
                {
                  label: 'Lý do hẹn lại',
                  value: confirmFailItem.reason,
                  tone: 'danger',
                },
              ]
            : []
        }
      />
    </div>
  );
}
