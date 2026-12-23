import { Award, LogOut } from 'lucide-react';
import { formatCurrency, formatDateTime, getOrderStatusBadge } from '../../utils/format';

export default function PortalAccountTab({
  customerToken,
  meData,
  otpSent,
  setOtpSent,
  otpPhone,
  setOtpPhone,
  otpCode,
  setOtpCode,
  demoOtp,
  setDemoOtp,
  handleRequestOtp,
  handleVerifyOtp,
  handleLogoutCustomer,
  trackOrderFromHistory,
  busy,
}) {
  return (
    <div className="space-y-4">
      {!customerToken || !meData ? (
        <div className="evo-card mx-auto max-w-md p-5 space-y-4">
          <h2 className="text-base font-extrabold text-ink">Đăng nhập bằng SĐT</h2>
          {!otpSent ? (
            <form onSubmit={handleRequestOtp} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  required
                  value={otpPhone}
                  onChange={(e) => setOtpPhone(e.target.value)}
                  placeholder="0905xxxxxx"
                  className="evo-input text-sm tabular-nums"
                />
              </div>
              <button type="submit" disabled={busy} className="evo-btn-primary w-full py-2.5 text-sm">
                Gửi mã OTP
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              {demoOtp && (
                <div className="rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-primary tabular-nums">
                  Mã OTP (Demo): {demoOtp}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nhập mã OTP 6 chữ số
                </label>
                <input
                  type="text"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="evo-input text-center font-mono text-base tracking-widest"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setDemoOtp('');
                  }}
                  className="evo-btn-secondary flex-1 py-2 text-sm"
                >
                  Đổi SĐT
                </button>
                <button type="submit" disabled={busy} className="evo-btn-primary flex-1 py-2 text-sm">
                  Xác nhận
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="evo-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-lg font-extrabold text-ink">{meData.profile?.HoTen}</div>
              <div className="text-xs text-slate-500 tabular-nums">
                {meData.profile?.SoDienThoai} · {meData.profile?.DiaChi || 'TP. Huế'}
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right tabular-nums">
                <div className="flex items-center justify-end gap-1 text-xs font-bold text-slate-500">
                  <Award aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                  Điểm tích lũy
                </div>
                <div className="text-xl font-extrabold text-primary">
                  {Number(meData.profile?.DiemTichLuy || 0).toLocaleString('vi-VN')} điểm
                </div>
                <div className="text-xs font-semibold text-emerald-ink">
                  Quy đổi {formatCurrency(meData.profile?.GiaTriDoiToiDa)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogoutCustomer}
                className="evo-btn-secondary px-3 py-2 text-xs"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
                Thoát
              </button>
            </div>
          </div>

          <div className="evo-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Mã đơn</th>
                  <th className="px-3 py-2.5">Ngày tạo</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                  <th className="px-3 py-2.5 text-right">Tổng tiền</th>
                  <th className="px-3 py-2.5 text-right">Tra cứu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {(meData.orders || []).map((o) => (
                  <tr key={o.MaDonGiat}>
                    <td className="px-3 py-2.5 font-mono text-xs font-bold text-ink">
                      {o.MaDonGiat}
                    </td>
                    <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">
                      {formatDateTime(o.ThoiDiemTao)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
                          o.TrangThaiDon
                        )}`}
                      >
                        {o.TrangThaiDon}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                      {formatCurrency(o.TongTienThanhToan)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => trackOrderFromHistory(o.MaTraCuu)}
                        className="evo-btn-secondary px-2.5 py-1 text-xs"
                      >
                        Xem
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
