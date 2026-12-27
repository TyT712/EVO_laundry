import { useEffect, useMemo, useState } from 'react';
import { Check, Tag, X } from 'lucide-react';
import {
  DEFAULT_PAGE_SIZE,
  TablePagination,
  TableSearchBar,
} from '../../components/TableControls';
import { formatCurrency, formatDate, formatDateTime, formatTime } from '../../utils/format';

export function LoyaltyTabs({
  tab,
  loading,
  isOwner,
  vouchers,
  bookings,
  reviews,
  services,
  busyId = '',
  onRequestToggleVoucher,
  openConfirmBooking,
  onRequestCancelBooking,
}) {
  const [voucherSearch, setVoucherSearch] = useState('');
  const [voucherPage, setVoucherPage] = useState(1);

  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingPage, setBookingPage] = useState(1);

  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewPage, setReviewPage] = useState(1);

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    if (!q) return vouchers;
    return vouchers.filter((v) =>
      [v.MaCode, v.TenChuongTrinh, v.LoaiGiam, v.TrangThai]
        .some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [vouchers, voucherSearch]);

  const voucherTotalPages = Math.max(1, Math.ceil(filteredVouchers.length / DEFAULT_PAGE_SIZE));
  const safeVoucherPage = Math.min(voucherPage, voucherTotalPages);
  const pagedVouchers = useMemo(() => {
    const start = (safeVoucherPage - 1) * DEFAULT_PAGE_SIZE;
    return filteredVouchers.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [filteredVouchers, safeVoucherPage]);

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter((b) =>
      [
        b.MaDatLich,
        b.HoTenKhach,
        b.SoDienThoai,
        b.DiaChiLayDo,
        b.NhomDichVuDuKien,
        b.MaDonGiat,
        b.MaCodeKhuyenMai,
        b.TrangThaiDatLich,
      ].some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [bookings, bookingSearch]);

  const bookingTotalPages = Math.max(1, Math.ceil(filteredBookings.length / DEFAULT_PAGE_SIZE));
  const safeBookingPage = Math.min(bookingPage, bookingTotalPages);
  const pagedBookings = useMemo(() => {
    const start = (safeBookingPage - 1) * DEFAULT_PAGE_SIZE;
    return filteredBookings.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [filteredBookings, safeBookingPage]);

  const filteredReviews = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    if (!q) return reviews;
    return reviews.filter((r) =>
      [r.MaDonGiat, r.TenKhachHang, r.SoDienThoai, r.TheNhanXet, r.NhanXet]
        .some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [reviews, reviewSearch]);

  const reviewTotalPages = Math.max(1, Math.ceil(filteredReviews.length / DEFAULT_PAGE_SIZE));
  const safeReviewPage = Math.min(reviewPage, reviewTotalPages);
  const pagedReviews = useMemo(() => {
    const start = (safeReviewPage - 1) * DEFAULT_PAGE_SIZE;
    return filteredReviews.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [filteredReviews, safeReviewPage]);

  useEffect(() => {
    setVoucherPage(1);
  }, [voucherSearch]);

  useEffect(() => {
    setBookingPage(1);
  }, [bookingSearch]);

  useEffect(() => {
    setReviewPage(1);
  }, [reviewSearch]);

  return (
    <>
      {tab === 'vouchers' && (
        <div className="evo-card overflow-hidden">
          <TableSearchBar
            value={voucherSearch}
            onChange={setVoucherSearch}
            placeholder="Tìm mã code, tên chương trình…"
            ariaLabel="Tìm mã giảm giá"
            filteredCount={filteredVouchers.length}
            totalCount={vouchers.length}
            unitLabel="mã giảm giá"
          />
          <div className="overflow-x-auto">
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
                {loading && vouchers.length === 0 && (
                  <tr>
                    <td colSpan={isOwner ? 8 : 7} className="px-3 py-8 text-center text-sm text-slate-500">
                      Đang tải mã giảm giá…
                    </td>
                  </tr>
                )}
                {pagedVouchers.map((v) => (
                  <tr key={v.MaKhuyenMai} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5 font-mono font-bold text-primary whitespace-nowrap">{v.MaCode}</td>
                    <td className="px-3 py-2.5 font-medium text-ink">{v.TenChuongTrinh}</td>
                    <td className="px-3 py-2.5 font-semibold tabular-nums whitespace-nowrap">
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
                    <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDate(v.NgayBatDau)} – {formatDate(v.NgayKetThuc)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">
                      {v.DaSuDung}
                      {v.GioiHanLuot ? ` / ${v.GioiHanLuot}` : ''}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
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
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === v.MaKhuyenMai}
                          onClick={() => onRequestToggleVoucher?.(v)}
                          className="evo-btn-secondary px-2.5 py-1 text-xs"
                        >
                          {v.TrangThai === 'Đang áp dụng' ? 'Tạm dừng' : 'Kích hoạt'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {!loading && pagedVouchers.length === 0 && (
                  <tr>
                    <td colSpan={isOwner ? 8 : 7} className="px-3 py-8 text-center text-sm text-slate-500">
                      {voucherSearch.trim() ? 'Không tìm thấy mã giảm giá phù hợp.' : 'Chưa có mã giảm giá.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={safeVoucherPage}
            totalPages={voucherTotalPages}
            totalItems={filteredVouchers.length}
            onPageChange={setVoucherPage}
            unitLabel="mã giảm giá"
          />
        </div>
      )}

      {tab === 'bookings' && (
        <div className="evo-card overflow-hidden">
          <TableSearchBar
            value={bookingSearch}
            onChange={setBookingSearch}
            placeholder="Tìm mã đặt lịch, khách, SĐT, địa chỉ…"
            ariaLabel="Tìm lịch đặt online"
            filteredCount={filteredBookings.length}
            totalCount={bookings.length}
            unitLabel="lịch đặt"
          />
          <div className="overflow-x-auto">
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
                {loading && bookings.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                      Đang tải lịch đặt online…
                    </td>
                  </tr>
                )}
                {pagedBookings.map((b) => (
                  <tr key={b.MaDatLich} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold whitespace-nowrap">{b.MaDatLich}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-ink">{b.HoTenKhach}</div>
                      <div className="text-xs text-slate-500 tabular-nums">{b.SoDienThoai}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <div className="font-medium tabular-nums whitespace-nowrap">
                        {formatDateTime(b.ThoiGianHenLay)}
                      </div>
                      <div className="text-slate-500 max-w-xs truncate" title={b.DiaChiLayDo || undefined}>
                        {b.DiaChiLayDo || '—'}
                      </div>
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
                    <td className="px-3 py-2.5 whitespace-nowrap">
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
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {b.TrangThaiDatLich === 'Chờ xác nhận' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === b.MaDatLich}
                            onClick={() => openConfirmBooking(b)}
                            className="evo-btn-primary px-2.5 py-1 text-xs"
                          >
                            <Check aria-hidden="true" className="h-3.5 w-3.5" />
                            Xác nhận
                          </button>
                          <button
                            type="button"
                            disabled={busyId === b.MaDatLich}
                            onClick={() => onRequestCancelBooking?.(b)}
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
                {!loading && pagedBookings.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                      {bookingSearch.trim() ? 'Không tìm thấy lịch đặt phù hợp.' : 'Chưa có lịch đặt online.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={safeBookingPage}
            totalPages={bookingTotalPages}
            totalItems={filteredBookings.length}
            onPageChange={setBookingPage}
            unitLabel="lịch đặt"
          />
        </div>
      )}

      {tab === 'reviews' && (
        <div className="evo-card overflow-hidden">
          <TableSearchBar
            value={reviewSearch}
            onChange={setReviewSearch}
            placeholder="Tìm mã đơn, khách hàng, nhận xét…"
            ariaLabel="Tìm đánh giá khách hàng"
            filteredCount={filteredReviews.length}
            totalCount={reviews.length}
            unitLabel="đánh giá"
          />
          <div className="overflow-x-auto">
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
                {loading && reviews.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-500">
                      Đang tải đánh giá khách hàng…
                    </td>
                  </tr>
                )}
                {pagedReviews.map((r) => {
                  const safeStars = Math.max(0, Math.min(5, Math.round(Number(r.SoSao) || 0)));
                  return (
                    <tr key={r.MaDanhGia}>
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold text-primary whitespace-nowrap">
                        {r.MaDonGiat}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-ink">{r.TenKhachHang}</div>
                        <div className="text-xs text-slate-500 tabular-nums">{r.SoDienThoai || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5 font-bold text-amber-500 tabular-nums whitespace-nowrap">
                        {'★'.repeat(safeStars)}
                        <span className="text-slate-300">{'☆'.repeat(5 - safeStars)}</span>{' '}
                        <span className="text-xs text-slate-600">({safeStars}/5)</span>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-700">
                        {r.TheNhanXet && (
                          <div className="font-semibold text-slate-800">{r.TheNhanXet}</div>
                        )}
                        <div>{r.NhanXet || '—'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-xs tabular-nums text-slate-500 whitespace-nowrap">
                        {formatDateTime(r.ThoiDiemDanhGia)}
                      </td>
                    </tr>
                  );
                })}
                {!loading && pagedReviews.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-500">
                      {reviewSearch.trim() ? 'Không tìm thấy đánh giá phù hợp.' : 'Chưa có đánh giá.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={safeReviewPage}
            totalPages={reviewTotalPages}
            totalItems={filteredReviews.length}
            onPageChange={setReviewPage}
            unitLabel="đánh giá"
          />
        </div>
      )}
    </>
  );
}
