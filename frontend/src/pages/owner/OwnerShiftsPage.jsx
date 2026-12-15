import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardCheck,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
} from 'lucide-react';
import { api } from '../../api/client';
import ConfirmDialog from '../../components/ConfirmDialog';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatTime,
  getShiftStatusBadge,
} from '../../utils/format';

const PAGE_LIMIT = 30;

export default function OwnerShiftsPage() {
  const [shifts, setShifts] = useState([]);
  const [stats, setStats] = useState({
    totalAll: 0,
    openCount: 0,
    waitingCount: 0,
    reconciledCount: 0,
    totalDiff: 0,
  });
  const [statusFilter, setStatusFilter] = useState('Tất cả');
  const [rangeFilter, setRangeFilter] = useState('30d');
  const [monthFilter, setMonthFilter] = useState('');
  const [staffFilter, setStaffFilter] = useState('');
  const [maCaFilter, setMaCaFilter] = useState('Tất cả');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [availableMonths, setAvailableMonths] = useState([]);
  const [staffOptions, setStaffOptions] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reconcilingId, setReconcilingId] = useState('');
  const [confirmShift, setConfirmShift] = useState(null);
  const [reopenShiftTarget, setReopenShiftTarget] = useState(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopening, setReopening] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadShifts = useCallback(
    async (
      targetPage = 1,
      append = false,
      status = statusFilter,
      month = monthFilter,
      range = rangeFilter,
      maNV = staffFilter,
      maCa = maCaFilter,
      search = debouncedSearch
    ) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const params = new URLSearchParams({
          paged: '1',
          page: String(targetPage),
          limit: String(PAGE_LIMIT),
        });
        if (status && status !== 'Tất cả') {
          params.set('status', status);
        }
        if (month) {
          params.set('month', month);
        } else if (range) {
          params.set('range', range);
        }
        if (maNV) {
          params.set('maNhanVien', maNV);
        }
        if (maCa && maCa !== 'Tất cả') {
          params.set('maCa', maCa);
        }
        if (search) {
          params.set('search', search);
        }
        const data = await api.get(`/api/shifts?${params.toString()}`);
        const items = Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data)
          ? data
          : [];
        setShifts((prev) => (append ? [...prev, ...items] : items));
        setPage(data?.page ?? targetPage);
        setTotal(Number(data?.total ?? items.length));
        setHasMore(Boolean(data?.hasMore));
        if (Array.isArray(data?.availableMonths)) {
          setAvailableMonths(data.availableMonths);
        }
        if (Array.isArray(data?.staffOptions)) {
          setStaffOptions(data.staffOptions);
        }
        if (data?.stats) {
          setStats({
            totalAll: Number(data.stats.totalAll ?? 0),
            openCount: Number(data.stats.openCount ?? 0),
            waitingCount: Number(data.stats.waitingCount ?? 0),
            reconciledCount: Number(data.stats.reconciledCount ?? 0),
            totalDiff: Number(data.stats.totalDiff ?? 0),
          });
        }
      } catch (err) {
        setError(err.message || 'Không thể tải danh sách ca làm việc.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [statusFilter, monthFilter, rangeFilter, staffFilter, maCaFilter, debouncedSearch]
  );

  useEffect(() => {
    loadShifts(1, false, statusFilter, monthFilter, rangeFilter, staffFilter, maCaFilter, debouncedSearch);
  }, [loadShifts, statusFilter, monthFilter, rangeFilter, staffFilter, maCaFilter, debouncedSearch]);

  const handleReconcile = async (shift) => {
    if (!shift) return;
    setReconcilingId(shift.MaCaLamViec);
    setError('');
    setSuccess('');
    try {
      await api.post(
        `/api/shifts/${encodeURIComponent(shift.MaCaLamViec)}/reconcile`
      );
      setSuccess(
        `Đã xác nhận đối soát két tiền mặt ca ${shift.TenCa} (${formatDate(
          shift.NgayLamViec
        )} - ${shift.MaCaLamViec}).`
      );
      setConfirmShift(null);
      await loadShifts(1, false, statusFilter, monthFilter);
    } catch (err) {
      setError(err.message);
    } finally {
      setReconcilingId('');
    }
  };

  const handleReopenShift = async (e) => {
    e.preventDefault();
    if (!reopenShiftTarget) return;
    if (!reopenReason.trim()) {
      setError('Vui lòng nhập lý do mở lại ca đã chốt.');
      return;
    }
    setReopening(true);
    setError('');
    setSuccess('');
    try {
      await api.post(
        `/api/shifts/${encodeURIComponent(reopenShiftTarget.MaCaLamViec)}/reopen`,
        { lyDo: reopenReason.trim() }
      );
      setSuccess(
        `Đã mở lại ca ${reopenShiftTarget.MaCaLamViec} để nhân viên kiểm đếm và chốt lại.`
      );
      setReopenShiftTarget(null);
      setReopenReason('');
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await loadShifts(1, false, statusFilter, monthFilter);
    } catch (err) {
      setError(err.message);
    } finally {
      setReopening(false);
    }
  };

  const confirmDiff =
    confirmShift?.ChenhLechTienMat !== null &&
    confirmShift?.ChenhLechTienMat !== undefined
      ? Number(confirmShift.ChenhLechTienMat)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Đối soát Ca làm việc &amp; Két tiền mặt
          </h1>
        </div>
        <button
          type="button"
          onClick={() => loadShifts(1, false)}
          className="evo-btn-secondary min-h-[40px] px-3.5 py-2 text-sm"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Làm mới
        </button>
      </div>

      <StatusBanner type="error" message={error} autoFocus />
      <StatusBanner type="success" message={success} />

      {/* Thẻ tổng hợp nhanh (2x2 gọn trên mobile để danh sách chờ đối soát xuất hiện sớm - P2) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('Đã chốt ca')}
          className="text-left rounded-2xl border border-sky-200 bg-sky-50/70 p-3 sm:p-4 hover:bg-sky-100/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <p className="text-[11px] sm:text-xs font-semibold uppercase text-primary">
            Chờ đối soát
          </p>
          <p className="mt-1 text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.waitingCount} ca
          </p>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('Đang mở ca')}
          className="text-left rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 sm:p-4 hover:bg-emerald-100/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-ink"
        >
          <p className="text-[11px] sm:text-xs font-semibold uppercase text-emerald-ink">
            Đang mở ca
          </p>
          <p className="mt-1 text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.openCount} ca
          </p>
        </button>
        <div className="evo-card p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs font-semibold uppercase text-slate-600">
            Đã đối soát
          </p>
          <p className="mt-1 text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.reconciledCount} ca
          </p>
        </div>
        <div className="evo-card p-3 sm:p-4">
          <p className="text-[11px] sm:text-xs font-semibold uppercase text-slate-600">
            Chênh lệch két
          </p>
          <p
            className={`mt-1 text-lg sm:text-2xl font-extrabold tabular-nums ${
              stats.totalDiff === 0
                ? 'text-emerald-ink'
                : stats.totalDiff < 0
                ? 'text-danger-ink'
                : 'text-amber-ink'
            }`}
          >
            {stats.totalDiff > 0 ? '+' : ''}
            {formatCurrency(stats.totalDiff)}
          </p>
        </div>
      </div>

      {/* Bộ lọc trạng thái, kỳ, nhân viên, khung ca & tìm kiếm */}
      <div className="evo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {['Tất cả', 'Đã chốt ca', 'Đang mở ca', 'Đã đối soát'].map((st) => (
              <button
                key={st}
                type="button"
                aria-pressed={statusFilter === st}
                onClick={() => setStatusFilter(st)}
                className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  statusFilter === st
                    ? 'bg-primary text-white shadow-xs'
                    : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-border-subtle bg-canvas p-1 gap-1">
            {[
              { id: '7d', label: '7 ngày' },
              { id: '30d', label: '30 ngày' },
              { id: 'all', label: 'Tất cả' },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={!monthFilter && rangeFilter === r.id}
                onClick={() => {
                  setMonthFilter('');
                  setRangeFilter(r.id);
                }}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer ${
                  !monthFilter && rangeFilter === r.id
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            />
            <input
              type="search"
              aria-label="Tìm mã ca hoặc tên nhân viên"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm mã ca, tên nhân viên…"
              className="evo-input min-h-[40px] pl-9 text-sm"
            />
          </div>

          <select
            aria-label="Lọc theo nhân viên trực ca"
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-border-subtle bg-white px-3 py-2 text-sm font-semibold text-ink cursor-pointer"
          >
            <option value="">Tất cả nhân viên</option>
            {staffOptions.map((nv) => (
              <option key={nv.MaNhanVien} value={nv.MaNhanVien}>
                {nv.HoTen}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo khung ca"
            value={maCaFilter}
            onChange={(e) => setMaCaFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-border-subtle bg-white px-3 py-2 text-sm font-semibold text-ink cursor-pointer"
          >
            <option value="Tất cả">Tất cả khung ca</option>
            <option value="CA_SANG">Ca sáng (07:00–12:00)</option>
            <option value="CA_CHIEU">Ca chiều (12:00–17:00)</option>
            <option value="CA_TOI">Ca tối (17:00–22:00)</option>
          </select>

          <select
            id="owner-shift-month"
            name="shiftMonth"
            aria-label="Lọc theo tháng"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-border-subtle bg-white px-3 py-2 text-sm font-semibold text-ink cursor-pointer"
          >
            <option value="">Theo khoảng ngày nhanh</option>
            {availableMonths.map((ym) => {
              const [y, m] = ym.split('-');
              return (
                <option key={ym} value={ym}>
                  Tháng {m}/{y}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Bảng đối soát ca */}
      <div className="evo-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-border-subtle bg-surface-subtle">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Chi tiết Đối soát Ca làm việc ({shifts.length}/{total})
            </h2>
          </div>
          {stats.totalAll > 0 && (
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              Tổng cộng {stats.totalAll} ca trong hệ thống
            </span>
          )}
        </div>

        {/* Danh sách thẻ ưu tiên thao tác trên mobile (< md, nút >= 44px - P2) */}
        <div className="md:hidden divide-y divide-border-soft">
          {shifts.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-600">
              {loading ? 'Đang tải dữ liệu ca…' : 'Không có ca làm việc nào.'}
            </div>
          ) : (
            shifts.map((s) => {
              const isOpen = s.TrangThaiChotCa === 'Đang mở ca';
              const canReconcile = s.TrangThaiChotCa === 'Đã chốt ca';
              const bookCash = isOpen
                ? s.DoanhThuTienMatTinhToan ?? s.SoTienTheoSo
                : s.SoTienTheoSo;
              const diff = s.ChenhLechTienMat;
              const diffNum = diff === null || diff === undefined ? null : Number(diff);

              return (
                <div key={s.MaCaLamViec} className="p-4 space-y-3 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-primary">
                        {s.MaCaLamViec}
                      </p>
                      <p className="text-sm font-bold text-ink mt-0.5">
                        {s.TenCa} • {formatDate(s.NgayLamViec)}
                      </p>
                      <p className="text-xs text-slate-600">
                        NV trực: <span className="font-semibold text-slate-800">{s.TenNhanVienTrucCa}</span>
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getShiftStatusBadge(
                        s.TrangThaiChotCa
                      )}`}
                    >
                      {s.TrangThaiChotCa}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-border-subtle bg-surface-subtle p-2.5 text-xs">
                    <div>
                      <p className="text-[11px] text-slate-500">Tiền mặt sổ</p>
                      <p className="font-bold text-ink tabular-nums mt-0.5">
                        {formatCurrency(bookCash ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Thực nhận</p>
                      <p className="font-bold text-slate-800 tabular-nums mt-0.5">
                        {s.SoTienThucNhan !== null && s.SoTienThucNhan !== undefined
                          ? formatCurrency(s.SoTienThucNhan)
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Chênh lệch</p>
                      <p
                        className={`font-extrabold tabular-nums mt-0.5 ${
                          diffNum === null
                            ? 'text-slate-500'
                            : diffNum === 0
                            ? 'text-emerald-ink'
                            : diffNum < 0
                            ? 'text-danger-ink'
                            : 'text-amber-ink'
                        }`}
                      >
                        {diffNum === null
                          ? '—'
                          : `${diffNum > 0 ? '+' : ''}${formatCurrency(diffNum)}`}
                      </p>
                    </div>
                  </div>

                  {canReconcile && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={reopening}
                        onClick={() => {
                          setReopenShiftTarget(s);
                          setReopenReason('');
                          setError('');
                        }}
                        className="evo-btn-secondary min-h-[44px] px-3 py-2 text-xs"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        Mở lại ca
                      </button>
                      <button
                        type="button"
                        disabled={reconcilingId === s.MaCaLamViec}
                        onClick={() => setConfirmShift(s)}
                        className="evo-btn-primary min-h-[44px] px-3 py-2 text-xs"
                      >
                        <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                        {reconcilingId === s.MaCaLamViec ? 'Đang duyệt…' : 'Đối soát'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng chi tiết đối soát ca làm việc"
          className="hidden md:block evo-table-scroll"
        >
          <table className="w-full min-w-[980px] text-left text-sm">
            <caption className="sr-only">Chi tiết đối soát ca làm việc</caption>
            <thead className="sticky top-0 z-10 bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mã ca / Ngày</th>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Khung ca</th>
                <th scope="col" className="px-4 py-3 font-semibold">Nhân viên trực ca</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Đơn thu</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Chuyển khoản</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Tiền mặt sổ</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Thực nhận</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Chênh lệch</th>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Đối soát</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-600">
                    {loading ? 'Đang tải dữ liệu ca…' : 'Không có ca làm việc nào.'}
                  </td>
                </tr>
              ) : (
                shifts.map((s) => {
                  const isOpen = s.TrangThaiChotCa === 'Đang mở ca';
                  const canReconcile = s.TrangThaiChotCa === 'Đã chốt ca';
                  const bookCash = isOpen
                    ? s.DoanhThuTienMatTinhToan ?? s.SoTienTheoSo
                    : s.SoTienTheoSo;
                  const diff = s.ChenhLechTienMat;
                  const diffNum =
                    diff === null || diff === undefined ? null : Number(diff);

                  return (
                    <tr key={s.MaCaLamViec} className="hover:bg-surface-subtle">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-primary">
                          {s.MaCaLamViec}
                        </p>
                        <p className="text-xs text-slate-600 tabular-nums">
                          {formatDate(s.NgayLamViec)}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-bold text-slate-900">{s.TenCa}</p>
                        <p className="text-xs text-slate-600 tabular-nums">
                          {formatTime(s.GioBatDau)} – {formatTime(s.GioKetThuc)}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {s.TenNhanVienTrucCa}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums whitespace-nowrap">
                        {s.TongSoDonThuTien ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-700 tabular-nums whitespace-nowrap">
                        {formatCurrency(s.DoanhThuChuyenKhoan ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-right text-base font-bold text-ink tabular-nums whitespace-nowrap">
                        {formatCurrency(bookCash ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                        {s.SoTienThucNhan !== null &&
                        s.SoTienThucNhan !== undefined
                          ? formatCurrency(s.SoTienThucNhan)
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold tabular-nums whitespace-nowrap">
                        {diffNum === null ? (
                          '—'
                        ) : (
                          <span
                            className={`inline-flex rounded-lg px-2 py-0.5 text-xs ${
                              diffNum === 0
                                ? 'bg-emerald-50 text-emerald-ink'
                                : diffNum < 0
                                ? 'bg-rose-50 text-danger-ink'
                                : 'bg-amber-50 text-amber-ink'
                            }`}
                          >
                            {diffNum > 0 ? '+' : ''}
                            {formatCurrency(diffNum)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getShiftStatusBadge(
                            s.TrangThaiChotCa
                          )}`}
                        >
                          {s.TrangThaiChotCa}
                        </span>
                        {s.ThoiGianBanGiao && (
                          <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                            {formatDateTime(s.ThoiGianBanGiao)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canReconcile ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={reopening}
                              onClick={() => {
                                setReopenShiftTarget(s);
                                setReopenReason('');
                                setError('');
                              }}
                              className="evo-btn-secondary min-h-[36px] px-2.5 py-1.5 text-xs"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              Mở lại ca
                            </button>
                            <button
                              type="button"
                              disabled={reconcilingId === s.MaCaLamViec}
                              onClick={() => setConfirmShift(s)}
                              className="evo-btn-primary min-h-[36px] px-3 py-1.5 text-xs"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              {reconcilingId === s.MaCaLamViec
                                ? 'Đang duyệt…'
                                : 'Xác nhận Đối soát'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-600">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="flex items-center justify-between border-t border-border-subtle bg-surface-subtle px-5 py-3">
            <span className="text-xs text-slate-600 tabular-nums">
              Đang hiển thị {shifts.length} / {total} ca
            </span>
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => loadShifts(page + 1, true, statusFilter, monthFilter)}
              className="evo-btn-secondary min-h-[36px] px-4 py-1.5 text-xs"
            >
              {loadingMore ? 'Đang tải thêm…' : `Xem thêm ca (còn ${total - shifts.length})`}
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmShift)}
        onClose={() => setConfirmShift(null)}
        onConfirm={() => handleReconcile(confirmShift)}
        title="Xác nhận Đối soát Ca làm việc"
        description="Hành động này sẽ chốt hoàn tất đối soát két tiền mặt của ca làm việc và không thể hoàn tác."
        variant="primary"
        confirmLabel="Xác nhận đối soát"
        loading={Boolean(confirmShift && reconcilingId === confirmShift.MaCaLamViec)}
        details={
          confirmShift
            ? [
                {
                  label: 'Mã ca / Ngày',
                  value: `${confirmShift.MaCaLamViec} (${formatDate(
                    confirmShift.NgayLamViec
                  )})`,
                },
                {
                  label: 'Khung ca & Nhân viên',
                  value: `${confirmShift.TenCa} • ${confirmShift.TenNhanVienTrucCa}`,
                },
                {
                  label: 'Tiền mặt theo sổ',
                  value: formatCurrency(confirmShift.SoTienTheoSo ?? 0),
                },
                {
                  label: 'Thực nhận bàn giao',
                  value:
                    confirmShift.SoTienThucNhan !== null &&
                    confirmShift.SoTienThucNhan !== undefined
                      ? formatCurrency(confirmShift.SoTienThucNhan)
                      : '—',
                },
                {
                  label: 'Chênh lệch két',
                  value:
                    confirmDiff === null
                      ? '—'
                      : `${confirmDiff > 0 ? '+' : ''}${formatCurrency(confirmDiff)}`,
                  tone:
                    confirmDiff === 0
                      ? 'emerald'
                      : confirmDiff < 0
                      ? 'danger'
                      : 'amber',
                },
              ]
            : []
        }
      />
      <Modal
        open={Boolean(reopenShiftTarget)}
        onClose={() => {
          if (!reopening) {
            setReopenShiftTarget(null);
            setReopenReason('');
          }
        }}
        title={
          reopenShiftTarget
            ? `Mở lại ca ${reopenShiftTarget.MaCaLamViec}`
            : 'Mở lại ca đã chốt'
        }
        subtitle="Cho phép nhân viên kiểm đếm và chốt lại khi nhập nhầm tiền mặt thực nhận (sẽ ghi nhật ký Chủ tiệm)."
      >
        <form onSubmit={handleReopenShift} className="p-5 space-y-4">
          {reopenShiftTarget && (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3 text-xs space-y-1">
              <p className="font-bold text-ink">
                {reopenShiftTarget.TenCa} • {formatDate(reopenShiftTarget.NgayLamViec)} • NV: {reopenShiftTarget.TenNhanVienTrucCa}
              </p>
              <p className="text-slate-600 font-data">
                Sổ quỹ: {formatCurrency(reopenShiftTarget.SoTienTheoSo ?? 0)} • Thực nhận đã nhập: {formatCurrency(reopenShiftTarget.SoTienThucNhan ?? 0)}
              </p>
            </div>
          )}
          <div>
            <label htmlFor="owner-reopen-reason" className="block text-xs font-semibold text-slate-700 mb-1">
              Lý do mở lại ca <span className="text-danger-ink">*</span>
            </label>
            <textarea
              id="owner-reopen-reason"
              rows={3}
              required
              maxLength={300}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="VD: Nhân viên gõ nhầm 605.000 thành 506.000 khi bàn giao…"
              className="evo-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={reopening}
              onClick={() => {
                setReopenShiftTarget(null);
                setReopenReason('');
              }}
              className="evo-btn-secondary"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={reopening || !reopenReason.trim()}
              className="evo-btn-primary"
            >
              {reopening ? 'Đang mở lại…' : 'Xác nhận Mở lại ca'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
