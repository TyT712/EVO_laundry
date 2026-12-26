import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CUSTOMER_PORTAL_URL } from '../config/appTarget';
import { Printer } from 'lucide-react';
import Modal from './Modal';
import { formatCurrency, formatDateTime } from '../utils/format';

export default function ReceiptPrintModal({ open, onClose, order, items = [], deliveries = [] }) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const trackingCode = order?.MaTraCuu || order?.MaDonGiat || '';
  const portalOrigin =
    CUSTOMER_PORTAL_URL || (typeof window !== 'undefined' ? window.location.origin : '');
  const trackingUrl = trackingCode
    ? `${portalOrigin}/track/${encodeURIComponent(trackingCode)}`
    : '';

  useEffect(() => {
    let active = true;
    if (!open || !trackingUrl) {
      setQrDataUrl('');
      return () => {
        active = false;
      };
    }
    QRCode.toDataURL(trackingUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 240,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, trackingUrl]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      open={Boolean(open && order)}
      onClose={onClose}
      title="Phiếu K80"
      maxWidth="max-w-md"
      bodyClassName=""
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="evo-btn-secondary"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="evo-btn-primary"
          >
            <Printer aria-hidden="true" className="h-4 w-4" />
            In phiếu K80
          </button>
        </div>
      }
    >
      {order && (
        <div className="bg-slate-100 p-3 sm:p-4 overflow-x-auto flex justify-start sm:justify-center">
          <div
            id="k80-receipt-print"
            className="w-[80mm] max-w-full sm:w-[80mm] shrink-0 bg-white p-4 text-slate-900 shadow-sm border border-slate-200 font-mono text-[12px] leading-snug"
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
                        {!waitingWeight && (item.MucGiaToiThieuApDung ?? item.MucGiaToiThieu) > 0 && (
                          <span>Giá sàn {formatCurrency(item.MucGiaToiThieuApDung ?? item.MucGiaToiThieu)}</span>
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
              {Number(order.SoTienGiamKhuyenMai) > 0 && (
                <div className="flex justify-between">
                  <span>Khuyến mãi{order.MaCodeKhuyenMai ? ` (${order.MaCodeKhuyenMai})` : ''}:</span>
                  <span>-{formatCurrency(order.SoTienGiamKhuyenMai)}</span>
                </div>
              )}
              {Number(order.SoTienGiamTuDiem) > 0 && (
                <div className="flex justify-between">
                  <span>Đổi điểm ({order.DiemSuDung} điểm):</span>
                  <span>-{formatCurrency(order.SoTienGiamTuDiem)}</span>
                </div>
              )}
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

            {trackingCode && (
              <div className="mt-2.5 border-t border-dashed border-slate-400 pt-2 text-center text-[10px]">
                <p className="font-bold uppercase">Quét QR tra cứu tiến độ đơn</p>
                {qrDataUrl && (
                  <div className="my-1.5 flex justify-center">
                    <img
                      src={qrDataUrl}
                      alt={`Mã QR tra cứu đơn ${order.MaDonGiat}`}
                      width={128}
                      height={128}
                      className="h-32 w-32 border border-slate-200 bg-white p-1"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  </div>
                )}
                <p className="font-mono text-xs font-black tracking-wider mt-0.5">
                  {trackingCode}
                </p>
                <p className="text-[9px] text-slate-700 break-all">
                  {trackingUrl}
                </p>
              </div>
            )}

            <div className="mt-3 border-t border-dashed border-slate-400 pt-2 text-center text-[10px]">
              <p>Quý khách đọc SĐT hoặc quét mã tra cứu khi nhận đồ.</p>
              <p className="font-semibold">Cảm ơn quý khách đã tin dùng EVO Laundry!</p>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
