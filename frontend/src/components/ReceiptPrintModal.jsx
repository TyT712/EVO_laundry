import { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../utils/format';

export default function ReceiptPrintModal({ open, onClose, order, items = [], deliveries = [] }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !order) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="k80-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs overscroll-contain"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <div>
            <h3 id="k80-modal-title" className="text-base font-bold text-slate-900">
              Phiếu Biên Nhận & Dán Giỏ (K80)
            </h3>
            <p className="text-xs text-slate-500">
              Khổ giấy nhiệt 80mm — dán trực tiếp lên giỏ nhựa của khách
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 cursor-pointer"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain bg-slate-100 p-4 flex justify-center">
          <div
            id="k80-receipt-print"
            className="w-[80mm] bg-white p-4 text-slate-900 shadow-sm border border-slate-200 font-mono text-[12px] leading-snug"
          >
            <div className="text-center border-b border-dashed border-slate-400 pb-2.5">
              <p className="text-base font-extrabold tracking-wide uppercase">
                EVO LAUNDRY
              </p>
              <p className="text-[11px]">Giặt sấy sạch thơm — Giỏ riêng từng khách</p>
              <p className="mt-1 text-[11px] font-bold">
                PHIẾU BIÊN NHẬN / DÁN GIỎ ĐỒ
              </p>
            </div>

            <div className="my-2.5 rounded border-2 border-slate-900 py-1.5 text-center">
              <p className="text-[10px] uppercase tracking-wider">MÃ ĐƠN GIẶT</p>
              <p className="text-xl font-black tracking-wider">{order.MaDonGiat}</p>
            </div>

            <div className="space-y-1 border-b border-dashed border-slate-400 pb-2.5 text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Khách hàng:</span>
                <span className="text-right font-bold">{order.TenKhachHang}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Số ĐT:</span>
                <span>{order.SoDienThoaiKhach || 'Khách vãng lai'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Nhận lúc:</span>
                <span>{formatDateTime(order.ThoiDiemTao)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Hẹn trả:</span>
                <span className="font-bold">{formatDateTime(order.ThoiGianHenTra)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Nhân viên:</span>
                <span>{order.TenNhanVienLap || order.MaNhanVienLap}</span>
              </div>
            </div>

            <div className="my-2.5 border-b border-dashed border-slate-400 pb-2.5">
              <p className="mb-1.5 text-[11px] font-bold uppercase">Chi tiết dịch vụ</p>
              <div className="space-y-1.5">
                {items.map((item) => {
                  const waitingWeight =
                    item.DonViTinh === 'Kg' && Number(item.SoLuong) <= 0;
                  return (
                    <div key={item.MaDichVu} className="text-[11px]">
                      <div className="flex justify-between gap-2 font-semibold">
                        <span>{item.TenDichVu}</span>
                        <span>
                          {waitingWeight
                            ? 'Chờ cân'
                            : formatCurrency(item.ThanhTien)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-600">
                        <span>
                          {waitingWeight
                            ? `Đơn giá: ${formatCurrency(item.DonGiaApDung)}/${item.DonViTinh}`
                            : `${item.SoLuong} ${item.DonViTinh} x ${formatCurrency(
                                item.DonGiaApDung
                              )}`}
                        </span>
                        {!waitingWeight && item.MucGiaToiThieu > 0 && (
                          <span>Min {formatCurrency(item.MucGiaToiThieu)}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {deliveries.length > 0 && (
              <div className="mb-2.5 border-b border-dashed border-slate-400 pb-2 text-[11px]">
                <p className="font-bold uppercase mb-1">Giao nhận tận nơi</p>
                {deliveries.map((d) => (
                  <div key={d.MaYeuCauGiaoNhan} className="flex justify-between">
                    <span>{d.LoaiLuot}</span>
                    <span>{formatCurrency(d.PhiGiaoNhan)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>Tiền dịch vụ:</span>
                <span>{formatCurrency(order.TongTienDichVu)}</span>
              </div>
              <div className="flex justify-between">
                <span>Phí giao nhận:</span>
                <span>{formatCurrency(order.TongPhiGiaoNhan)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-900 pt-1 text-sm font-black">
                <span>TỔNG CỘNG:</span>
                <span>
                  {order.ConChoCanKg && Number(order.TongTienThanhToan) === 0
                    ? 'Chờ cân sau giặt'
                    : formatCurrency(order.TongTienThanhToan)}
                </span>
              </div>
              <div className="flex justify-between pt-1">
                <span>Thanh toán:</span>
                <span className="font-bold">
                  {order.TrangThaiThanhToan}
                  {order.PhuongThucThanhToan ? ` (${order.PhuongThucThanhToan})` : ''}
                </span>
              </div>
            </div>

            {order.GhiChu && (
              <div className="mt-2.5 border-t border-dashed border-slate-400 pt-2 text-[11px]">
                <span className="font-bold">Ghi chú: </span>
                <span>{order.GhiChu}</span>
              </div>
            )}

            <div className="mt-3 border-t border-dashed border-slate-400 pt-2 text-center text-[10px]">
              <p>Quý khách đọc SĐT khi đến nhận đồ.</p>
              <p className="font-semibold">Cảm ơn quý khách đã tin dùng EVO Laundry!</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-3.5 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 shadow-xs cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            In phiếu K80
          </button>
        </div>
      </div>
    </div>
  );
}
