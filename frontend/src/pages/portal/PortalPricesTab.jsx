import { CalendarClock, Tag } from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/format';

export default function PortalPricesTab({
  services,
  promos,
  startBookingWithService,
  startBookingWithPromo,
}) {
  return (
    <div className="space-y-4">
      <div className="evo-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Nhóm</th>
              <th className="px-3 py-2.5">Dịch vụ</th>
              <th className="px-3 py-2.5 text-right">Đơn giá</th>
              <th className="px-3 py-2.5 text-right">Tối thiểu</th>
              <th className="px-3 py-2.5 text-right">Đặt lịch</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {services.map((s) => (
              <tr key={s.MaDichVu} className="hover:bg-surface-subtle/60">
                <td className="px-3 py-2.5 text-xs font-semibold text-slate-600">
                  {s.NhomDichVu}
                </td>
                <td className="px-3 py-2.5 font-semibold text-ink">{s.TenDichVu}</td>
                <td className="px-3 py-2.5 text-right font-bold text-primary tabular-nums">
                  {formatCurrency(s.DonGiaNiemYet)}/{s.DonViTinh}
                </td>
                <td className="px-3 py-2.5 text-right text-xs text-slate-600 tabular-nums">
                  {Number(s.MucGiaToiThieu) > 0 ? formatCurrency(s.MucGiaToiThieu) : '—'}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => startBookingWithService(s)}
                    className="evo-btn-secondary px-2.5 py-1 text-xs"
                  >
                    <CalendarClock aria-hidden="true" className="h-3.5 w-3.5" />
                    Đặt lịch
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {promos.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {promos.map((p) => (
            <div key={p.MaKhuyenMai} className="evo-card p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-extrabold text-primary">
                  {p.MaCode}
                </span>
                <span className="text-xs font-bold text-emerald-ink tabular-nums">
                  {p.LoaiGiam === 'Phần trăm'
                    ? `Giảm ${p.GiaTriGiam}%`
                    : `Giảm ${formatCurrency(p.GiaTriGiam)}`}
                </span>
              </div>
              <div className="text-sm font-semibold text-ink">{p.TenChuongTrinh}</div>
              <div className="text-xs text-slate-500 tabular-nums">
                Đơn từ {formatCurrency(p.DonToiThieu)} · HSD {formatDate(p.NgayKetThuc)}
              </div>
              <button
                type="button"
                onClick={() => startBookingWithPromo(p)}
                className="evo-btn-primary mt-2 w-full py-2 text-xs"
              >
                <Tag aria-hidden="true" className="h-3.5 w-3.5" />
                Dùng mã &amp; Đặt lịch
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
