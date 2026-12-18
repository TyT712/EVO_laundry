import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, RefreshCw, RotateCcw } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getShiftStatusBadge,
} from '../../utils/format';

export default function OwnerShiftsPage() {
  const [shifts, setShifts] = useState([]);
  const [stats, setStats] = useState({
    totalAll: 0,
    openCount: 0,
    waitingCount: 0,
    reconciledCount: 0,
    totalDiff: 0,
  });
  const [availableMonths, setAvailableMonths] = useState([]);
  const [staffOptions, setStaffOptions] = useState([]);

  const [status, setStatus] = useState('Tất cả');
  const [month, setMonth] = useState('');
  const [maNhanVien, setMaNhanVien] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [reopenTarget, setReopenTarget] = useState(null);
  const [reopenReason, setReopenReason] = useState('');

  const loadShifts = useCallback(
    async (targetPage = 1, append = false) => {
      setLoading(true);
      try {
        const d =
          (await api.get('/shifts', {
            params: {
              paged: 1,
              page: targetPage,
              limit: 30,
              status: status !== 'Tất cả' ? status : undefined,
              month: month || undefined,
              maNhanVien: maNhanVien || undefined,
            },
            forceRefresh: true,
          })) || {};
        setShifts((prev) => (append ? [...prev, ...(d.items || [])] : d.items || []));
        setTotal(Number(d.total || 0));
        setPage(Number(d.page || targetPage));
        setHasMore(Boolean(d.hasMore));
        if (d.stats) setStats(d.stats);
        if (d.availableMonths) setAvailableMonths(d.availableMonths);
        if (d.staffOptions) setStaffOptions(d.staffOptions);
      } catch (err) {
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        setLoading(false);
      }
    },
    [status, month, maNhanVien]
  );

  useEffect(() => {
    loadShifts(1, false);
  }, [loadShifts]);

  const handleReconcile = async (s) => {
    setBusyId(s.MaCaLamViec);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/shifts/${s.MaCaLamViec}/reconcile`);
      setBanner({ type: 'success', message: `Đã đối soát ca ${s.MaCaLamViec}.` });
      await loadShifts(1, false);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusyId('');
    }
  };

  const handleReopen = async (e) => {
    e.preventDefault();
    if (!reopenTarget || !reopenReason.trim()) return;
    setBusyId(reopenTarget.MaCaLamViec);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/shifts/${reopenTarget.MaCaLamViec}/reopen`, {
        lyDo: reopenReason.trim(),
      });
      setReopenTarget(null);
      setReopenReason('');
      setBanner({ type: 'success', message: `Đã mở lại ca ${reopenTarget.MaCaLamViec}.` });
      await loadShifts(1, false);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Đối soát ca làm việc</h1>
        </div>
        <button
          type="button"
          onClick={() => loadShifts(1, false)}
          className="evo-btn-secondary px-3 py-2 text-xs"
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Làm mới
        </button>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Đang mở</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-ink tabular-nums">
            {stats.openCount}
          </p>
        </div>
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Chờ đối soát</p>
          <p className="mt-1 text-2xl font-extrabold text-primary tabular-nums">
            {stats.waitingCount}
          </p>
        </div>
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Đã đối soát</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-700 tabular-nums">
            {stats.reconciledCount}
          </p>
        </div>
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Tổng chênh lệch két</p>
          <p
            className={`mt-1 text-2xl font-extrabold tabular-nums ${
              stats.totalDiff < 0 ? 'text-danger-ink' : 'text-emerald-ink'
            }`}
          >
            {formatCurrency(stats.totalDiff)}
          </p>
        </div>
      </div>

      <div className="evo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {['Tất cả', 'Đang mở', 'Đã chốt ca', 'Đã đối soát'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatus(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                status === st ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}

          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="evo-input w-36 text-xs tabular-nums"
          >
            <option value="">Tất cả tháng</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={maNhanVien}
            onChange={(e) => setMaNhanVien(e.target.value)}
            className="evo-input w-44 text-xs"
          >
            <option value="">Tất cả nhân viên</option>
            {staffOptions.map((nv) => (
              <option key={nv.MaNhanVien} value={nv.MaNhanVien}>
                {nv.HoTen}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Ngày / Ca</th>
                <th className="px-3 py-2.5">Nhân viên</th>
                <th className="px-3 py-2.5 text-right">Theo sổ (TM)</th>
                <th className="px-3 py-2.5 text-right">Thực nhận</th>
                <th className="px-3 py-2.5 text-right">Chênh lệch</th>
                <th className="px-3 py-2.5 text-right">Chuyển khoản</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {shifts.map((s) => (
                <tr key={s.MaCaLamViec} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5">
                    <div className="font-semibold tabular-nums">{formatDate(s.NgayLamViec)}</div>
                    <div className="text-xs text-slate-500">{s.TenCa}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-ink">{s.TenNhanVienTrucCa}</div>
                    {s.ThoiGianBanGiao && (
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Chốt: {formatDateTime(s.ThoiGianBanGiao)}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                    {formatCurrency(
                      s.TrangThaiChotCa === 'Đang mở' ? s.DoanhThuTienMatTinhToan : s.SoTienTheoSo
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {s.SoTienThucNhan != null ? formatCurrency(s.SoTienThucNhan) : '—'}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                      Number(s.ChenhLechKet) < 0
                        ? 'text-danger-ink'
                        : Number(s.ChenhLechKet) > 0
                        ? 'text-emerald-ink'
                        : 'text-slate-600'
                    }`}
                  >
                    {s.ChenhLechKet != null ? formatCurrency(s.ChenhLechKet) : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {formatCurrency(s.DoanhThuChuyenKhoan)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${getShiftStatusBadge(
                        s.TrangThaiChotCa
                      )}`}
                    >
                      {s.TrangThaiChotCa}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {s.TrangThaiChotCa === 'Đã chốt ca' && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === s.MaCaLamViec}
                          onClick={() => handleReconcile(s)}
                          className="evo-btn-primary px-2.5 py-1 text-xs"
                        >
                          <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                          Đối soát
                        </button>
                        <button
                          type="button"
                          disabled={busyId === s.MaCaLamViec}
                          onClick={() => {
                            setReopenTarget(s);
                            setReopenReason('');
                          }}
                          className="evo-btn-secondary px-2 py-1 text-xs"
                        >
                          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && shifts.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">
                    Không có ca làm việc.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
          <span className="tabular-nums">
            Hiển thị {shifts.length} / {total} ca
          </span>
          {hasMore && (
            <button
              type="button"
              disabled={loading}
              onClick={() => loadShifts(page + 1, true)}
              className="evo-btn-secondary px-3 py-1.5 text-xs"
            >
              Tải thêm
            </button>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(reopenTarget)}
        onClose={() => !busyId && setReopenTarget(null)}
        title={reopenTarget ? `Mở lại ca ${reopenTarget.MaCaLamViec}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleReopen} className="p-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Lý do mở lại *</label>
            <input
              type="text"
              required
              autoFocus
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReopenTarget(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={Boolean(busyId)} className="evo-btn-primary px-4 py-2 text-sm">
              Mở lại ca
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
