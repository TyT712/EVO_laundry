import { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  formatCurrency,
  formatDateTime,
  getDeliveryStatusBadge,
} from '../../utils/format';

export default function ShipperDashboardPage() {
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filter, setFilter] = useState('pending'); // 'pending' | 'done' | 'all'
  const [updatingId, setUpdatingId] = useState('');

  // Form nhập lý do thất bại/hẹn lại
  const [failTargetId, setFailTargetId] = useState('');
  const [failReason, setFailReason] = useState('');

  const loadDeliveries = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get('/api/deliveries');
      setDeliveries(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách giao nhận.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDeliveries();
  }, [loadDeliveries]);

  const filtered = useMemo(() => {
    return deliveries.filter((d) => {
      const isDone =
        d.TrangThaiGiaoNhan === 'Giao thành công' ||
        (d.LoaiLuot === 'Lấy đồ tận nơi' && d.TrangThaiGiaoNhan === 'Đã lấy đồ');
      if (filter === 'pending') return !isDone;
      if (filter === 'done') return isDone;
      return true;
    });
  }, [deliveries, filter]);

  const updateStatus = async (maYeuCau, trangThaiGiaoNhan, ghiChu) => {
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
      setSuccess(`Đã cập nhật lượt ${maYeuCau} sang "${trangThaiGiaoNhan}".`);
      await loadDeliveries();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Lịch Giao Nhận Shipper
          </h1>
          <p className="text-xs text-slate-500">
            Kiểm tra kỹ trạng thái thu hộ (COD) trước khi thu tiền khách.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDeliveries}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Tải lại
        </button>
      </div>

      {/* Tabs Mobile-first */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200/70 p-1">
        {[
          { key: 'pending', label: 'Cần xử lý' },
          { key: 'done', label: 'Đã xong' },
          { key: 'all', label: 'Tất cả' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={`rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
              filter === t.key
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải chuyến giao nhận...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Không có lượt giao nhận nào trong mục này.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const isPickup = item.LoaiLuot === 'Lấy đồ tận nơi';
            const noCod =
              item.TrangThaiThanhToan === 'Đã thanh toán' ||
              Number(item.SoTienCanThuHo) <= 0;
            const isBusy = updatingId === item.MaYeuCauGiaoNhan;

            return (
              <div
                key={item.MaYeuCauGiaoNhan}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3.5"
              >
                {/* Header loại lượt + trạng thái */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                      isPickup
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-sky-100 text-blue-800'
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" />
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
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Đơn: <strong className="text-blue-700">{item.MaDonGiat}</strong> •{' '}
                    {item.MaYeuCauGiaoNhan}
                  </span>
                  <span>Hẹn: {formatDateTime(item.ThoiGianHen)}</span>
                </div>

                {/* Thông tin khách + nút gọi điện */}
                <div className="rounded-xl bg-slate-50 p-3.5 space-y-2 border border-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-bold text-slate-900">
                      {item.TenKhachHang}
                    </p>
                    <a
                      href={`tel:${item.SoDienThoaiNhan}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {item.SoDienThoaiNhan}
                    </a>
                  </div>

                  <div className="flex items-start gap-2 text-sm text-slate-700">
                    <MapPin className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                    <span className="font-medium">{item.DiaChiLayGiao}</span>
                  </div>

                  {item.GhiChu && (
                    <p className="text-xs text-slate-600 bg-white rounded-lg px-2.5 py-1.5 border border-slate-200/70">
                      Ghi chú: {item.GhiChu}
                    </p>
                  )}
                </div>

                {/* Hộp hiển thị Số tiền thu hộ COD (Chống thu 2 lần) */}
                {noCod ? (
                  <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3.5 text-center">
                    <div className="inline-flex items-center gap-1.5 text-emerald-800 font-extrabold text-sm">
                      <ShieldCheck className="h-5 w-5" />
                      KHÔNG THU TIỀN HỘ (0đ)
                    </div>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      {item.TrangThaiThanhToan === 'Đã thanh toán'
                        ? 'Đơn đã thanh toán trước tại quầy / chuyển khoản — tuyệt đối không thu lần 2.'
                        : 'Lượt này chỉ lấy/giao đồ, không thu tiền hộ.'}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3.5 text-center">
                    <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                      SỐ TIỀN CẦN THU HỘ (COD)
                    </p>
                    <p className="text-2xl font-black text-rose-700 mt-0.5">
                      {formatCurrency(item.SoTienCanThuHo)}
                    </p>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      (Đã gồm phí ship {formatCurrency(item.PhiGiaoNhan)})
                    </p>
                  </div>
                )}

                {/* Nút thao tác lớn Mobile-first */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {isPickup ? (
                    <button
                      type="button"
                      disabled={isBusy || item.TrangThaiGiaoNhan === 'Đã lấy đồ'}
                      onClick={() => updateStatus(item.MaYeuCauGiaoNhan, 'Đã lấy đồ')}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 py-3 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                    >
                      <PackageCheck className="h-4 w-4" />
                      Đã lấy đồ
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={
                          isBusy ||
                          item.TrangThaiGiaoNhan === 'Đang đi giao' ||
                          item.TrangThaiGiaoNhan === 'Giao thành công'
                        }
                        onClick={() => updateStatus(item.MaYeuCauGiaoNhan, 'Đang đi giao')}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 py-3 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                      >
                        <Truck className="h-4 w-4" />
                        Đang đi giao
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || item.TrangThaiGiaoNhan === 'Giao thành công'}
                        onClick={() => updateStatus(item.MaYeuCauGiaoNhan, 'Giao thành công')}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Giao thành công
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={isBusy || item.TrangThaiGiaoNhan === 'Giao thành công'}
                    onClick={() => {
                      setFailTargetId(
                        failTargetId === item.MaYeuCauGiaoNhan ? '' : item.MaYeuCauGiaoNhan
                      );
                      setFailReason('');
                    }}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 py-3 text-sm font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer ${
                      isPickup ? '' : 'sm:col-span-2'
                    }`}
                  >
                    <XCircle className="h-4 w-4" />
                    Giao thất bại / hẹn lại
                  </button>
                </div>

                {failTargetId === item.MaYeuCauGiaoNhan && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2">
                    <label className="block text-xs font-semibold text-rose-800">
                      Lý do giao thất bại / giờ hẹn lại
                    </label>
                    <input
                      type="text"
                      value={failReason}
                      onChange={(e) => setFailReason(e.target.value)}
                      placeholder="VD: Khách không nghe máy, hẹn giao lại 18h..."
                      className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setFailTargetId('')}
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-white cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={!failReason.trim() || isBusy}
                        onClick={() =>
                          updateStatus(
                            item.MaYeuCauGiaoNhan,
                            'Giao thất bại/hẹn lại',
                            failReason.trim()
                          )
                        }
                        className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                      >
                        Xác nhận hẹn lại
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
