import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { api } from '../../api/client';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatTime,
  getShiftStatusBadge,
} from '../../utils/format';

export default function OwnerShiftsPage() {
  const [shifts, setShifts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('Tất cả');
  const [loading, setLoading] = useState(true);
  const [reconcilingId, setReconcilingId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadShifts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.get('/api/shifts');
      setShifts(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách ca làm việc.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShifts();
  }, [loadShifts]);

  const handleReconcile = async (shift) => {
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
      await loadShifts();
    } catch (err) {
      setError(err.message);
    } finally {
      setReconcilingId('');
    }
  };

  const stats = useMemo(() => {
    const waiting = shifts.filter((s) => s.TrangThaiChotCa === 'Đã chốt ca');
    const reconciled = shifts.filter((s) => s.TrangThaiChotCa === 'Đã đối soát');
    const open = shifts.filter((s) => s.TrangThaiChotCa === 'Đang mở ca');
    const totalDiff = shifts.reduce(
      (sum, s) =>
        s.ChenhLechTienMat !== null && s.ChenhLechTienMat !== undefined
          ? sum + Number(s.ChenhLechTienMat)
          : sum,
      0
    );
    return {
      waitingCount: waiting.length,
      reconciledCount: reconciled.length,
      openCount: open.length,
      totalDiff,
    };
  }, [shifts]);

  const filteredShifts = useMemo(() => {
    if (statusFilter === 'Tất cả') return shifts;
    return shifts.filter((s) => s.TrangThaiChotCa === statusFilter);
  }, [shifts, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Đối soát Ca làm việc & Két tiền mặt
          </h1>
          <p className="text-sm text-slate-500">
            Kiểm tra tiền mặt theo sổ (chỉ tính đơn thanh toán Tiền mặt trong ca), tiền thực nhận bàn giao và xác nhận đối soát.
          </p>
        </div>
        <button
          type="button"
          onClick={loadShifts}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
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

      {/* Thẻ tổng hợp nhanh */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
          <p className="text-xs font-semibold uppercase text-blue-700">
            Chờ Chủ tiệm đối soát
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {stats.waitingCount} ca
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-xs font-semibold uppercase text-emerald-700">
            Đang mở ca
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {stats.openCount} ca
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Đã đối soát hoàn tất
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {stats.reconciledCount} ca
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Tổng chênh lệch két
          </p>
          <p
            className={`mt-1 text-2xl font-extrabold ${
              stats.totalDiff === 0
                ? 'text-emerald-600'
                : stats.totalDiff < 0
                ? 'text-rose-600'
                : 'text-amber-600'
            }`}
          >
            {stats.totalDiff > 0 ? '+' : ''}
            {formatCurrency(stats.totalDiff)}
          </p>
        </div>
      </div>

      {/* Bộ lọc trạng thái */}
      <div className="flex flex-wrap items-center gap-2">
        {['Tất cả', 'Đã chốt ca', 'Đang mở ca', 'Đã đối soát'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
              statusFilter === st
                ? 'bg-blue-700 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Bảng đối soát ca */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <Wallet className="h-5 w-5 text-sky-600" />
          <h2 className="text-base font-bold text-slate-900">
            Chi tiết Đối soát Ca làm việc ({filteredShifts.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã ca / Ngày</th>
                <th className="px-4 py-3 font-semibold">Khung ca</th>
                <th className="px-4 py-3 font-semibold">Nhân viên trực ca</th>
                <th className="px-4 py-3 font-semibold text-right">Đơn thu</th>
                <th className="px-4 py-3 font-semibold text-right">Chuyển khoản</th>
                <th className="px-4 py-3 font-semibold text-right">Tiền mặt sổ</th>
                <th className="px-4 py-3 font-semibold text-right">Thực nhận</th>
                <th className="px-4 py-3 font-semibold text-right">Chênh lệch</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold text-right">Đối soát</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                    {loading ? 'Đang tải dữ liệu ca...' : 'Không có ca làm việc nào.'}
                  </td>
                </tr>
              ) : (
                filteredShifts.map((s) => {
                  const isOpen = s.TrangThaiChotCa === 'Đang mở ca';
                  const canReconcile = s.TrangThaiChotCa === 'Đã chốt ca';
                  const bookCash = isOpen
                    ? s.DoanhThuTienMatTinhToan ?? s.SoTienTheoSo
                    : s.SoTienTheoSo;
                  const diff = s.ChenhLechTienMat;
                  const diffNum =
                    diff === null || diff === undefined ? null : Number(diff);

                  return (
                    <tr key={s.MaCaLamViec} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-bold text-blue-700">
                          {s.MaCaLamViec}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDate(s.NgayLamViec)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{s.TenCa}</p>
                        <p className="text-xs text-slate-500">
                          {formatTime(s.GioBatDau)} – {formatTime(s.GioKetThuc)}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {s.TenNhanVienTrucCa}
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        {s.TongSoDonThuTien ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {formatCurrency(s.DoanhThuChuyenKhoan ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatCurrency(bookCash ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">
                        {s.SoTienThucNhan !== null &&
                        s.SoTienThucNhan !== undefined
                          ? formatCurrency(s.SoTienThucNhan)
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold">
                        {diffNum === null ? (
                          '—'
                        ) : (
                          <span
                            className={`inline-flex rounded-lg px-2 py-0.5 text-xs ${
                              diffNum === 0
                                ? 'bg-emerald-50 text-emerald-700'
                                : diffNum < 0
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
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
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {formatDateTime(s.ThoiGianBanGiao)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canReconcile ? (
                          <button
                            type="button"
                            disabled={reconcilingId === s.MaCaLamViec}
                            onClick={() => handleReconcile(s)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            {reconcilingId === s.MaCaLamViec
                              ? 'Đang duyệt...'
                              : 'Xác nhận Đối soát'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
