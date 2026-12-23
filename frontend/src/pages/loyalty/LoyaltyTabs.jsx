import { Check, Search, Tag, X } from 'lucide-react';
import { formatCurrency, formatDate, formatDateTime, formatTime } from '../../utils/format';

export function LoyaltyTabs({
  tab,
  loading,
  isOwner,
  search,
  setSearch,
  pointsList,
  vouchers,
  bookings,
  reviews,
  services,
  handleToggleVoucher,
  openConfirmBooking,
  handleCancelBooking,
}) {
  return (
    <>
      {tab === 'points' && (
        <div className="evo-card p-4 space-y-3">
          <div className="relative w-full sm:w-80">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, SĐT, mã khách..."
              className="evo-input pl-9 text-sm"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Mã KH</th>
                  <th className="px-3 py-2.5">Khách hàng</th>
                  <th className="px-3 py-2.5">SĐT</th>
                  <th className="px-3 py-2.5 text-right">Điểm hiện tại</th>
                  <th className="px-3 py-2.5 text-right">Quy đổi tối đa</th>
                  <th className="px-3 py-2.5 text-right">Số đơn</th>
                  <th className="px-3 py-2.5 text-right">Điểm đã dùng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {pointsList.map((c) => (
                  <tr key={c.MaKhachHang} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-600">{c.MaKhachHang}</td>
                    <td className="px-3 py-2.5 font-semibold text-ink">{c.HoTen}</td>
                    <td className="px-3 py-2.5 tabular-nums">{c.SoDienThoai}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-primary tabular-nums">
                      {Number(c.DiemTichLuy || 0).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-emerald-ink tabular-nums">
                      {formatCurrency(c.GiaTriDoiToiDa)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{c.TongSoDon || 0}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                      {Number(c.TongDiemDaDung || 0).toLocaleString('vi-VN')}
                    </td>
                  </tr>
                ))}
                {!loading && pointsList.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                      Không có dữ liệu.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'vouchers' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã code</th>
                <th className="px-3 py-2.5">Chương trình</th>
                <th className="px-3 py-2.5">Mức giảm</th>
                <th className="px-3 py-2.5">Điều kiện</th>
                <th className="px-3 py-2.5">Hiệu lực</th>
                <th className="px-3 py-2.5 text-right">Đã dùng</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                {isOwner && <th className="px-3 py-2.5 text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {vouchers.map((v) => (
                <tr key={v.MaKhuyenMai} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono font-bold text-primary">{v.MaCode}</td>
                  <td className="px-3 py-2.5 font-medium text-ink">{v.TenChuongTrinh}</td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums">
                    {v.LoaiGiam === 'Phần trăm'
                      ? `${v.GiaTriGiam}%${v.GiamToiDa ? ` (tối đa ${formatCurrency(v.GiamToiDa)})` : ''}`
                      : formatCurrency(v.GiaTriGiam)}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-600 tabular-nums">
                    Đơn ≥ {formatCurrency(v.DonToiThieu)}
                    {v.GioBatDauApDung && v.GioKetThucApDung
                      ? ` · ${formatTime(v.GioBatDauApDung)}–${formatTime(v.GioKetThucApDung)}`
                      : ''}
                  </td>
                  <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">
                    {formatDate(v.NgayBatDau)} – {formatDate(v.NgayKetThuc)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {v.DaSuDung}
                    {v.GioiHanLuot ? ` / ${v.GioiHanLuot}` : ''}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        v.TrangThai === 'Đang áp dụng'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                          : 'border-slate-300 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {v.TrangThai}
                    </span>
                  </td>
                  {isOwner && (
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleVoucher(v)}
                        className="evo-btn-secondary px-2.5 py-1 text-xs"
                      >
                        {v.TrangThai === 'Đang áp dụng' ? 'Tạm dừng' : 'Kích hoạt'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {!loading && vouchers.length === 0 && (
                <tr>
                  <td colSpan={isOwner ? 8 : 7} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có mã giảm giá.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã</th>
                <th className="px-3 py-2.5">Khách hàng</th>
                <th className="px-3 py-2.5">Hẹn lấy / Địa chỉ</th>
                <th className="px-3 py-2.5">Dịch vụ / Ghi chú</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {bookings.map((b) => (
                <tr key={b.MaDatLich} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold">{b.MaDatLich}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-ink">{b.HoTenKhach}</div>
                    <div className="text-xs text-slate-500 tabular-nums">{b.SoDienThoai}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    <div className="font-medium tabular-nums">
                      {formatDateTime(b.ThoiGianHenLay)}
                    </div>
                    <div className="text-slate-500">{b.DiaChiLayDo || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-700">
                    <div>{b.NhomDichVuDuKien || '—'}</div>
                    {Array.isArray(b.DichVuKhachChon) && b.DichVuKhachChon.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {b.DichVuKhachChon.map((it) => {
                          const svc = services.find((s) => s.MaDichVu === it.MaDichVu);
                          const isPiece = svc?.DonViTinh === 'Chiếc';
                          return (
                            <span
                              key={it.MaDichVu}
                              className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-primary"
                            >
                              {svc?.TenDichVu || it.MaDichVu}
                              {isPiece
                                ? ` × ${Math.max(1, Number(it.SoLuong) || 1)}`
                                : ' · Kg'}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {b.MaCodeKhuyenMai && (
                      <div className="mt-1">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-ink">
                          <Tag aria-hidden="true" className="h-3 w-3" />
                          {b.MaCodeKhuyenMai}
                        </span>
                      </div>
                    )}
                    {(b.GhiChuSach ?? b.GhiChu) && (
                      <div className="mt-1 text-slate-500">{b.GhiChuSach ?? b.GhiChu}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        b.TrangThaiDatLich === 'Chờ xác nhận'
                          ? 'border-amber-300 bg-amber-50 text-amber-ink'
                          : b.TrangThaiDatLich === 'Đã xác nhận'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                          : 'border-rose-300 bg-rose-50 text-danger-ink'
                      }`}
                    >
                      {b.TrangThaiDatLich}
                    </span>
                    {b.MaDonGiat && (
                      <div className="mt-0.5 font-mono text-[11px] text-primary">{b.MaDonGiat}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {b.TrangThaiDatLich === 'Chờ xác nhận' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openConfirmBooking(b)}
                          className="evo-btn-primary px-2.5 py-1 text-xs"
                        >
                          <Check aria-hidden="true" className="h-3.5 w-3.5" />
                          Xác nhận
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(b)}
                          className="evo-btn-secondary px-2.5 py-1 text-xs text-danger-ink"
                        >
                          <X aria-hidden="true" className="h-3.5 w-3.5" />
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">{b.TenNhanVienXuLy || '—'}</span>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && bookings.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có lịch đặt online.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã đơn</th>
                <th className="px-3 py-2.5">Khách hàng</th>
                <th className="px-3 py-2.5">Số sao</th>
                <th className="px-3 py-2.5">Nhận xét</th>
                <th className="px-3 py-2.5">Thời điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {reviews.map((r) => (
                <tr key={r.MaDanhGia}>
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-primary">
                    {r.MaDonGiat}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-ink">{r.TenKhachHang}</div>
                    <div className="text-xs text-slate-500 tabular-nums">{r.SoDienThoai || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5 font-bold text-amber-500 tabular-nums">
                    {'★'.repeat(Number(r.SoSao || 0))} ({r.SoSao}/5)
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-700">
                    {r.TheNhanXet && (
                      <div className="font-semibold text-slate-800">{r.TheNhanXet}</div>
                    )}
                    <div>{r.NhanXet || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs tabular-nums text-slate-500">
                    {formatDateTime(r.ThoiDiemDanhGia)}
                  </td>
                </tr>
              ))}
              {!loading && reviews.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có đánh giá.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
