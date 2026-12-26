import { useState } from 'react';
import { Clock } from 'lucide-react';
import { useApiData } from '../../api/useApiData';
import DeliveryTimeline from '../../components/DeliveryTimeline';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime, getHueDateString } from '../../utils/format';

export default function ShipperHistoryPage() {
  const [date, setDate] = useState(getHueDateString);
  const [period, setPeriod] = useState('day');
  const [id, setId] = useState(null);
  const { data, error, loading } = useApiData('/deliveries?scope=mine&limit=500', 0, true);
  const end = period === 'week' && date ? new Date(Date.parse(date) + 6 * 86400000).toISOString().slice(0, 10) : date;
  const items = data?.data?.filter((item) => {
    const finished = (item.ThoiDiemHoanThanh || item.ThoiDiemCapNhat || item.ThoiGianHen || '').slice(0, 10);
    return ['Giao thành công', 'Giao thất bại'].includes(item.TrangThaiGiaoNhan) && (!date || (finished >= date && finished <= end));
  });
  const success = items?.filter((item) => item.TrangThaiGiaoNhan === 'Giao thành công').length || 0;
  const failed = items?.filter((item) => item.TrangThaiGiaoNhan === 'Giao thất bại').length || 0;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-ink">Lịch sử giao nhận</h1>

      <div className="glass-card grid grid-cols-1 gap-3 rounded-3xl p-4 sm:grid-cols-2">
        <label className="block space-y-1 text-xs font-bold text-slate-700">
          <span>Ngày bắt đầu</span>
          <input
            type="date"
            className="evo-input text-sm tabular-nums"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="block space-y-1 text-xs font-bold text-slate-700">
          <span>Khoảng thời gian</span>
          <select
            className="evo-select text-sm"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="day">Ngày</option>
            <option value="week">7 ngày</option>
          </select>
        </label>
      </div>

      {data && (
        <div className="glass-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm">
          <div className="font-semibold text-slate-700 tabular-nums">
            Thành công <strong className="text-emerald-600">{success}</strong>
            <span className="mx-1.5 text-slate-400">·</span>
            Thất bại <strong className="text-[#e11d48]">{failed}</strong>
          </div>
          <div className="text-xs font-semibold text-slate-600 tabular-nums">
            Hoa hồng ước tính:{' '}
            <strong className="text-sm font-extrabold text-emerald-600">
              {formatCurrency(success * data.hoaHongMoiLuotShip)}
            </strong>
          </div>
        </div>
      )}

      <StatusBanner type="error" message={error} />
      {loading && (
        <p role="status" className="py-6 text-center text-sm font-medium text-slate-600">
          Đang tải lịch sử…
        </p>
      )}
      {items?.length === 0 && (
        <div className="glass-card rounded-3xl p-8 text-center text-sm font-medium text-slate-600">
          Chưa có lượt trong khoảng đã chọn.
        </div>
      )}

      <div className="space-y-3">
        {items?.map((item) => {
          const isSuccess = item.TrangThaiGiaoNhan === 'Giao thành công';
          return (
            <article key={item.MaYeuCauGiaoNhan} className="glass-card rounded-3xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold text-ink">{item.LoaiLuot}</h2>
                  <p className="font-mono text-xs font-semibold text-slate-500">
                    {item.MaDonGiat || item.MaYeuCauGiaoNhan}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    isSuccess
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-rose-200 bg-rose-50 text-[#e11d48]'
                  }`}
                >
                  {isSuccess ? 'Thành công' : 'Thất bại'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                <span>
                  {formatDateTime(item.ThoiDiemHoanThanh || item.ThoiDiemCapNhat || item.ThoiGianHen)}
                </span>
                {item.TenKhachHang && <span className="font-semibold text-ink">{item.TenKhachHang}</span>}
              </div>

              {item.LyDoThatBai && (
                <p className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-1.5 text-xs font-medium text-[#e11d48]">
                  {item.LyDoThatBai}
                </p>
              )}

              <button
                type="button"
                onClick={() => setId(item.MaYeuCauGiaoNhan)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-sky-200/80 bg-white/80 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-sky-50 hover:text-[#0369a1] cursor-pointer transition-colors"
              >
                <Clock aria-hidden="true" className="size-3.5" />
                Xem diễn tiến
              </button>
            </article>
          );
        })}
      </div>

      {id && (
        <Modal open title="Lịch sử lượt giao nhận" onClose={() => setId(null)}>
          <div className="p-4">
            <DeliveryTimeline id={id} />
          </div>
        </Modal>
      )}
    </div>
  );
}
