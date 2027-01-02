import { useState } from 'react';
import { AlertTriangle, Banknote, MessageCircle, Printer, Scale, Tag, Truck, X } from 'lucide-react';
import ShelfLocationEditor from '../../components/ShelfLocationEditor';
import Modal from '../../components/Modal';
import { PageLoader } from '../../components/PageState';
import StatusBanner from '../../components/StatusBanner';
import ZaloReminderModal from '../../components/ZaloReminderModal';
import { normalizeZaloPhone } from '../../utils/zaloReminder';
import {
  formatCurrency,
  formatDateTime,
  getDeliveryStatusBadge,
  getOrderStatusBadge,
  getPaymentStatusBadge,
} from '../../utils/format';

const NEXT_STATUS = {
  'Tiếp nhận': 'Đang giặt',
  'Đang giặt': 'Đang sấy/là',
  'Đang sấy/là': 'Chờ trả hàng',
  'Chờ trả hàng': 'Đã trả hàng',
};

export default function PosOrderDetailPanel({
  detail,
  detailLoading,
  detailError = '',
  onClearDetailError,
  detailNotice = '',
  onClearNotice,
  reloadDetail,
  setDetail,
  weightMap,
  setWeightMap,
  handleSaveWeight,
  handleStatusChange,
  onRequestCancel,
  vouchers,
  voucherCode,
  setVoucherCode,
  handleApplyVoucher,
  setPayOpen,
  setDiemSuDung,
  setPrintOpen,
  setDelOpen,
  setDelForm,
  handleSettleCod,
  setIncOpen,
  busy,
}) {
  const [zaloOpen, setZaloOpen] = useState(false);
  const ord = detail?.order;
  const pendingCod = detail?.deliveries?.some(
    (item) =>
      item.TrangThaiGiaoNhan === 'Giao thành công' &&
      Number(item.SoTienThuHo ?? item.SoTienCanThuHo ?? 0) > 0 &&
      !item.MaCaThuHoiCOD
  );
  const canShowPay =
    ord &&
    ord.TrangThaiThanhToan === 'Chưa thanh toán' &&
    ord.TrangThaiDon !== 'Đã hủy' &&
    !ord.MaHopDong &&
    !pendingCod;

  return (
    <>
    <Modal
      open={Boolean(detail || detailLoading)}
      onClose={() => {
        setZaloOpen(false);
        setDetail(null);
      }}
      title={ord ? `Đơn ${ord.MaDonGiat}` : 'Chi tiết đơn'}
      error={detailError}
      onClearError={onClearDetailError}
      maxWidth="max-w-3xl"
    >
      {detailLoading || !ord ? (
        <PageLoader label="Đang tải chi tiết…" />
      ) : (
        <div className="space-y-5">
          {detailNotice && (
            <StatusBanner
              type="success"
              message={detailNotice}
              autoScroll={false}
              onClose={onClearNotice}
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-soft pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(ord.TrangThaiDon)}`}>
                {ord.TrangThaiDon}
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getPaymentStatusBadge(ord.TrangThaiThanhToan)}`}>
                {ord.TrangThaiThanhToan}
                {ord.PhuongThucThanhToan ? ` · ${ord.PhuongThucThanhToan}` : ''}
              </span>
              {ord.MaTraCuu && (
                <span className="font-mono text-xs text-slate-500">QR: {ord.MaTraCuu}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <ShelfLocationEditor order={ord} onSaved={reloadDetail} compact />
              <button type="button" onClick={() => setPrintOpen(true)} className="evo-btn-secondary py-1.5 px-3 text-xs">
                <Printer aria-hidden="true" className="h-3.5 w-3.5" />
                In K80
              </button>
              {ord.TrangThaiDon === 'Chờ trả hàng' && normalizeZaloPhone(ord.SoDienThoaiKhach) && (
                <button
                  type="button"
                  onClick={() => setZaloOpen(true)}
                  className="evo-btn-secondary py-1.5 px-3 text-xs"
                >
                  <MessageCircle aria-hidden="true" className="h-3.5 w-3.5" />
                  Nhắc Zalo/SMS
                </button>
              )}
              {NEXT_STATUS[ord.TrangThaiDon] && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange(NEXT_STATUS[ord.TrangThaiDon])}
                  className="evo-btn-primary py-1.5 px-3 text-xs"
                >
                  → {NEXT_STATUS[ord.TrangThaiDon]}
                </button>
              )}
              {canShowPay && (
                <button
                  type="button"
                  disabled={busy || Boolean(ord.ConChoCanKg)}
                  title={ord.ConChoCanKg ? 'Cần cân đủ khối lượng (Kg) trước khi thu tiền' : undefined}
                  onClick={() => {
                    setDiemSuDung(0);
                    setPayOpen(true);
                  }}
                  className="evo-btn-gradient py-1.5 px-3 text-xs"
                >
                  <Banknote aria-hidden="true" className="h-3.5 w-3.5" />
                  Thu tiền
                </button>
              )}
              {ord.TrangThaiThanhToan === 'Chưa thanh toán' &&
                !['Đã trả hàng', 'Đã hủy'].includes(ord.TrangThaiDon) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => (onRequestCancel ? onRequestCancel(ord) : handleStatusChange('Đã hủy'))}
                    className="evo-btn-danger py-1.5 px-3 text-xs"
                  >
                    Hủy đơn
                  </button>
                )}
            </div>
          </div>

          {canShowPay && Boolean(ord.ConChoCanKg) && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-ink">
              Nút <strong>Thu tiền</strong> đang tạm khóa: vui lòng nhập khối lượng sau giặt (&gt; 0 Kg) cho các dòng dịch vụ tính theo Kg bên dưới.
            </p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="text-slate-500">Khách hàng</p>
              <p className="font-bold text-ink">{ord.TenKhachHang}</p>
            </div>
            <div>
              <p className="text-slate-500">SĐT / Điểm</p>
              <p className="font-semibold text-ink tabular-nums">
                {ord.SoDienThoaiKhach
                  ? `${ord.SoDienThoaiKhach} · ${Number(ord.DiemTichLuyHienTai || 0).toLocaleString('vi-VN')} điểm`
                  : 'Khách vãng lai'}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Nhận lúc</p>
              <p className="font-semibold text-ink tabular-nums">{formatDateTime(ord.ThoiDiemTao)}</p>
            </div>
            <div>
              <p className="text-slate-500">Hẹn trả</p>
              <p className="font-semibold text-ink tabular-nums">{formatDateTime(ord.ThoiGianHenTra)}</p>
            </div>
          </div>

          {/* Dịch vụ & Cân sau giặt */}
          <div className="rounded-xl border border-border-soft overflow-x-auto">
            <table className="min-w-full divide-y divide-border-soft text-xs">
              <thead className="bg-surface-subtle text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-left whitespace-nowrap">Dịch vụ</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">Đơn giá</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">Số lượng</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {(detail.items || []).map((it) => {
                  const editableKg =
                    it.DonViTinh === 'Kg' &&
                    ord.TrangThaiThanhToan !== 'Đã thanh toán' &&
                    !['Đã trả hàng', 'Đã hủy'].includes(ord.TrangThaiDon);
                  const currentWeight = Number(weightMap[it.MaDichVu]);
                  const weightValid = Number.isFinite(currentWeight) && currentWeight > 0;
                  return (
                    <tr key={it.MaDichVu}>
                      <td className="px-3 py-2 font-semibold text-ink">
                        {it.TenDichVu}
                        {it.MucGiaToiThieuApDung > 0 && (
                          <span className="ml-1.5 text-[11px] font-normal text-slate-500 whitespace-nowrap">
                            (Sàn {formatCurrency(it.MucGiaToiThieuApDung)})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                        {formatCurrency(it.DonGiaApDung)}/{it.DonViTinh}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {editableKg ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              step="0.1"
                              min="0.1"
                              aria-label={`Khối lượng (Kg) cho ${it.TenDichVu}`}
                              value={weightMap[it.MaDichVu] ?? ''}
                              onChange={(e) =>
                                setWeightMap((prev) => ({ ...prev, [it.MaDichVu]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveWeight(it.MaDichVu);
                                }
                              }}
                              className="evo-input w-20 py-1 px-2 text-right text-base sm:text-xs tabular-nums"
                            />
                            <button
                              type="button"
                              disabled={busy || !weightValid}
                              onClick={() => handleSaveWeight(it.MaDichVu)}
                              className="evo-btn-primary py-1 px-2 text-xs"
                            >
                              <Scale aria-hidden="true" className="h-3 w-3" />
                              Lưu
                            </button>
                          </div>
                        ) : (
                          <span className="tabular-nums font-semibold">
                            {it.SoLuong} {it.DonViTinh}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums whitespace-nowrap">
                        {formatCurrency(it.ThanhTien)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tổng tiền & Khuyến mãi */}
          <div className="flex flex-col sm:flex-row justify-between gap-4 rounded-xl bg-surface-subtle p-3.5 text-xs">
            {ord.TrangThaiThanhToan === 'Chưa thanh toán' && !ord.MaHopDong && !ord.ConChoCanKg ? (
              <div className="flex flex-wrap items-center gap-2">
                <Tag aria-hidden="true" className="h-4 w-4 text-primary shrink-0" />
                <select
                  aria-label="Chọn mã giảm giá áp dụng cho đơn"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  className="evo-input py-1.5 text-base sm:text-xs w-44"
                >
                  <option value="">Chọn mã giảm giá</option>
                  {vouchers.map((v) => (
                    <option key={v.MaKhuyenMai} value={v.MaCode}>
                      {v.MaCode} — {v.LoaiGiam === 'Phần trăm' ? `${v.GiaTriGiam}%` : formatCurrency(v.GiaTriGiam)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !voucherCode}
                  onClick={() => handleApplyVoucher(voucherCode)}
                  className="evo-btn-secondary py-1.5 px-2.5 text-xs"
                >
                  Áp mã
                </button>
                {ord.MaKhuyenMai && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setVoucherCode('');
                      handleApplyVoucher(null);
                    }}
                    className="evo-icon-btn text-slate-500 hover:text-danger-ink"
                    title="Gỡ mã khuyến mãi"
                    aria-label="Gỡ mã khuyến mãi"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                )}
              </div>
            ) : (
              <div />
            )}

            <div className="space-y-1 text-right tabular-nums min-w-[200px]">
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Dịch vụ:</span>
                <span className="font-semibold">{formatCurrency(ord.TongTienDichVu)}</span>
              </div>
              {Number(ord.TongPhiGiaoNhan) > 0 && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-600">Giao nhận:</span>
                  <span className="font-semibold">{formatCurrency(ord.TongPhiGiaoNhan)}</span>
                </div>
              )}
              {Number(ord.SoTienGiamKhuyenMai) > 0 && (
                <div className="flex justify-between gap-4 text-emerald-ink">
                  <span>Khuyến mãi ({ord.MaCodeKhuyenMai}):</span>
                  <span>-{formatCurrency(ord.SoTienGiamKhuyenMai)}</span>
                </div>
              )}
              {Number(ord.SoTienGiamTuDiem) > 0 && (
                <div className="flex justify-between gap-4 text-emerald-ink">
                  <span>Đổi {ord.DiemSuDung} điểm:</span>
                  <span>-{formatCurrency(ord.SoTienGiamTuDiem)}</span>
                </div>
              )}
              <div className="flex justify-between gap-4 border-t border-border-subtle pt-1 text-sm font-extrabold text-ink">
                <span>Phải thu:</span>
                <span className="text-primary">{formatCurrency(ord.TongTienThanhToan)}</span>
              </div>
            </div>
          </div>

          {/* Giao nhận & Sự cố */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-border-soft p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-600 flex items-center gap-1.5">
                  <Truck aria-hidden="true" className="h-3.5 w-3.5" /> Giao nhận ({detail.deliveries?.length || 0})
                </span>
                {ord.TrangThaiDon !== 'Đã hủy' && (
                  <button
                    type="button"
                    onClick={() => {
                      setDelForm({
                        loaiLuot: 'Giao trả tận nơi',
                        diaChiLayGiao: ord.DiaChiKhach || '',
                        soDienThoaiNhan: ord.SoDienThoaiKhach || '',
                        maNhanVienShipper: '',
                        thuHoTienDon: ord.TrangThaiThanhToan === 'Chưa thanh toán',
                      });
                      setDelOpen(true);
                    }}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    + Tạo lượt
                  </button>
                )}
              </div>
              {(detail.deliveries || []).map((d) => (
                <div key={d.MaYeuCauGiaoNhan} className="rounded-lg bg-surface-subtle p-2 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{d.LoaiLuot}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getDeliveryStatusBadge(d.TrangThaiGiaoNhan)}`}>
                      {d.TrangThaiGiaoNhan}
                    </span>
                  </div>
                  <p className="text-slate-600">{d.TenNhanVienGiaoHang || 'Chưa phân công'}</p>
                  {d.TrangThaiGiaoNhan === 'Giao thành công' &&
                    ord.TrangThaiThanhToan === 'Chưa thanh toán' &&
                    Number(d.SoTienThuHo ?? d.SoTienCanThuHo ?? 0) > 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSettleCod(d.MaYeuCauGiaoNhan)}
                        className="evo-btn-primary py-1 px-2.5 text-xs mt-1"
                      >
                        Quy COD {formatCurrency(d.SoTienThuHo ?? d.SoTienCanThuHo)} vào ca
                      </button>
                    )}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-border-soft p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-600 flex items-center gap-1.5">
                  <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" /> Sự cố ({detail.incidents?.length || 0})
                </span>
                <button
                  type="button"
                  onClick={() => setIncOpen(true)}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Báo sự cố
                </button>
              </div>
              {(detail.incidents || []).map((sc) => (
                <div key={sc.MaSuCo} className="rounded-lg bg-surface-subtle p-2 text-xs">
                  <div className="flex justify-between gap-2 font-semibold">
                    <span className="min-w-0 truncate">{sc.HangMucHuHong}</span>
                    <span className="shrink-0 tabular-nums text-danger-ink">{formatCurrency(sc.MucTienBoiThuong)}</span>
                  </div>
                  <p className="text-slate-500 mt-0.5">{sc.TrangThaiXuLy}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
    <ZaloReminderModal
      open={zaloOpen}
      onClose={() => setZaloOpen(false)}
      order={ord}
      isOverdue={false}
    />
    </>
  );
}
