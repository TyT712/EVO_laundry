import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  History,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getShiftStatusBadge,
} from '../../utils/format';

const DRAWER_ACTION_OPTIONS = [
  { value: 'Nạp két', label: 'Nạp tiền vào két' },
  { value: 'Rút két', label: 'Rút tiền khỏi két' },
  { value: 'Điều chỉnh', label: 'Chốt lại số dư két' },
];

export default function ShiftHistoryPanel({ reconcile }) {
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

  const [drawer, setDrawer] = useState(null);
  const [drawerHistoryOpen, setDrawerHistoryOpen] = useState(false);
  const [drawerModalOpen, setDrawerModalOpen] = useState(false);
  const [drawerForm, setDrawerForm] = useState({
    loaiThaoTac: 'Nạp két',
    soTien: '',
    lyDo: '',
  });
  const [drawerBusy, setDrawerBusy] = useState(false);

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
        const [d, drawerData] = await Promise.all([
          api.get('/shifts', {
            params: {
              paged: 1,
              page: targetPage,
              limit: 30,
              status: status !== 'Tất cả' ? status : undefined,
              month: month || undefined,
              maNhanVien: maNhanVien || undefined,
            },
            forceRefresh: true,
          }),
          append || !reconcile
            ? Promise.resolve(null)
            : api.get('/shifts/cash-drawer', { forceRefresh: true }).catch(() => null),
        ]);
        const data = d || {};
        setShifts((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []));
        setTotal(Number(data.total || 0));
        setPage(Number(data.page || targetPage));
        setHasMore(Boolean(data.hasMore));
        if (data.stats) setStats(data.stats);
        if (data.availableMonths) setAvailableMonths(data.availableMonths);
        if (data.staffOptions) setStaffOptions(data.staffOptions);
        if (drawerData) setDrawer(drawerData);
      } catch (err) {
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        setLoading(false);
      }
    },
    [status, month, maNhanVien, reconcile]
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
      window.dispatchEvent(new Event('evo:shift-updated'));
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusyId('');
    }
  };

  const openDrawerModal = (loaiThaoTac) => {
    setDrawerForm({ loaiThaoTac, soTien: '', lyDo: '' });
    setDrawerModalOpen(true);
  };

  const handleUpdateDrawer = async (e) => {
    e.preventDefault();
    const soTien = String(drawerForm.soTien ?? '').trim();
    if (soTien === '' || !Number.isFinite(Number(soTien)) || Number(soTien) < 0) {
      setBanner({ type: 'error', message: 'Vui lòng nhập số tiền hợp lệ (>= 0).' });
      return;
    }
    if (drawerForm.loaiThaoTac !== 'Điều chỉnh' && Number(soTien) <= 0) {
      setBanner({ type: 'error', message: 'Số tiền nạp hoặc rút két phải lớn hơn 0.' });
      return;
    }
    if (!drawerForm.lyDo.trim()) {
      setBanner({ type: 'error', message: 'Vui lòng nhập lý do cập nhật két tiền mặt.' });
      return;
    }

    setDrawerBusy(true);
    setBanner({ type: '', message: '' });
    try {
      const res = await api.post('/shifts/cash-drawer', {
        loaiThaoTac: drawerForm.loaiThaoTac,
        soTien: Number(soTien),
        lyDo: drawerForm.lyDo.trim(),
      });
      if (res?.drawer) {
        setDrawer(res.drawer);
      } else {
        const fresh = await api
          .get('/shifts/cash-drawer', { forceRefresh: true })
          .catch(() => null);
        if (fresh) setDrawer(fresh);
      }
      setDrawerModalOpen(false);
      setBanner({
        type: 'success',
        message: `Đã cập nhật két tiền mặt: ${drawerForm.loaiThaoTac}.`,
      });
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setDrawerBusy(false);
    }
  };

  const drawerHistory = (drawer?.lichSuKet || []).slice(0, 5);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">{reconcile ? 'Đối soát ca làm việc' : 'Lịch sử ca'}</h1>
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

      {/* Quản lý két tiền mặt */}
      {reconcile && (
      <section className="evo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet aria-hidden="true" className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-extrabold text-ink">Quản lý két tiền mặt</h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerHistoryOpen((v) => !v)}
            aria-expanded={drawerHistoryOpen}
            className="evo-btn-secondary px-3 py-1.5 text-xs"
          >
            <History aria-hidden="true" className="h-3.5 w-3.5" />
            Lịch sử nạp/rút két
            {drawerHistory.length > 0 ? ` (${drawerHistory.length})` : ''}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <p className="text-xs font-semibold text-slate-600">Số dư két tiền mặt hiện tại</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-ink tabular-nums">
              {formatCurrency(drawer?.soDuKetHienTai)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              Mốc cập nhật gần nhất:{' '}
              {drawer?.thoiDiemMoc ? formatDateTime(drawer.thoiDiemMoc) : '—'}
              {drawer?.nguonMoc ? ` · ${drawer.nguonMoc}` : ''}
            </p>
          </div>

          {drawer?.caDangMo && (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3.5">
              <p className="text-xs font-semibold text-slate-600">
                Ước tính két hiện tại (kèm ca đang mở)
              </p>
              <p className="mt-1 text-2xl font-extrabold text-primary tabular-nums">
                {formatCurrency(drawer?.soDuKetUocTinhHienTai)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Ca đang mở: {drawer.caDangMo.TenCa} ·{' '}
                {drawer.caDangMo.TenNhanVienTrucCa || '—'}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openDrawerModal('Nạp két')}
            className="evo-btn-primary px-3 py-2 text-xs"
          >
            <Plus aria-hidden="true" className="h-3.5 w-3.5" />
            Nạp tiền vào két
          </button>
          <button
            type="button"
            onClick={() => openDrawerModal('Rút két')}
            className="evo-btn-secondary px-3 py-2 text-xs"
          >
            <Minus aria-hidden="true" className="h-3.5 w-3.5" />
            Rút tiền khỏi két
          </button>
          <button
            type="button"
            onClick={() => openDrawerModal('Điều chỉnh')}
            className="evo-btn-secondary px-3 py-2 text-xs"
          >
            <Wallet aria-hidden="true" className="h-3.5 w-3.5" />
            Chốt lại số dư két
          </button>
        </div>

        {drawerHistoryOpen && (
          <div className="overflow-x-auto rounded-xl border border-border-subtle">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-subtle font-bold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Thời điểm</th>
                  <th className="px-3 py-2">Loại thao tác</th>
                  <th className="px-3 py-2 text-right">Biến động</th>
                  <th className="px-3 py-2">Người thực hiện</th>
                  <th className="px-3 py-2">Lý do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {drawerHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                      Chưa có lịch sử nạp/rút két.
                    </td>
                  </tr>
                ) : (
                  drawerHistory.map((item) => (
                    <tr key={item.MaNhatKy}>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                        {formatDateTime(item.ThoiDiemThaoTac)}
                      </td>
                      <td className="px-3 py-2 font-semibold">{item.loai || '—'}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                        {formatCurrency(item.soDuTruoc)} → {formatCurrency(item.soDuSau)}
                      </td>
                      <td className="px-3 py-2">{item.TenChuTiem || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{item.lyDo || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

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
                <th className="px-3 py-2.5 text-right">Đầu ca</th>
                <th className="px-3 py-2.5 text-right">Thu TM (Sổ)</th>
                <th className="px-3 py-2.5 text-right">Kỳ vọng két</th>
                <th className="px-3 py-2.5 text-right">Thực đếm</th>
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
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {s.TienDauCa != null ? (
                      <div className="font-semibold text-ink">{formatCurrency(s.TienDauCa)}</div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                    {s.CoLechDauCa && (
                      <div
                        className="mt-1 flex flex-col items-end gap-0.5"
                        title={
                          s.GhiChuSach ||
                          `Lệch đầu ca ${formatCurrency(s.ChenhLechDauCa)}`
                        }
                      >
                        <span className="inline-flex items-center rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-danger-ink">
                          Lệch {formatCurrency(s.ChenhLechDauCa)}
                        </span>
                        {s.GhiChuSach && (
                          <span className="max-w-[180px] truncate text-[11px] font-normal text-slate-500">
                            {s.GhiChuSach}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                    {formatCurrency(s.DoanhThuTienMatTinhToan)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                    {s.TrangThaiChotCa === 'Đang mở'
                      ? formatCurrency(
                          (Number(s.TienDauCa) || 0) + Number(s.DoanhThuTienMatTinhToan || 0)
                        )
                      : formatCurrency(s.SoTienTheoSo)}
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
                    {reconcile && s.TrangThaiChotCa === 'Đã chốt ca' && (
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
                  <td colSpan={10} className="px-3 py-8 text-center text-sm text-slate-500">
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
        open={drawerModalOpen}
        onClose={() => !drawerBusy && setDrawerModalOpen(false)}
        title="Cập nhật két tiền mặt"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdateDrawer} className="p-5 space-y-3.5">
          <div className="rounded-xl bg-surface-subtle px-4 py-3 text-sm flex items-center justify-between">
            <span className="text-slate-600">Số dư két hiện tại</span>
            <span className="font-extrabold text-ink tabular-nums">
              {formatCurrency(drawer?.soDuKetHienTai)}
            </span>
          </div>

          <div>
            <label htmlFor="drawerAction" className="mb-1 block text-xs font-bold text-slate-700">
              Loại thao tác *
            </label>
            <select
              id="drawerAction"
              value={drawerForm.loaiThaoTac}
              onChange={(e) => setDrawerForm((f) => ({ ...f, loaiThaoTac: e.target.value }))}
              className="evo-input text-sm"
            >
              {DRAWER_ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="drawerAmount" className="mb-1 block text-xs font-bold text-slate-700">
              {drawerForm.loaiThaoTac === 'Điều chỉnh'
                ? 'Số dư két sau khi chốt *'
                : 'Số tiền *'}
            </label>
            <MoneyInput
              id="drawerAmount"
              value={drawerForm.soTien}
              onChange={(v) => setDrawerForm((f) => ({ ...f, soTien: v }))}
              required
            />
          </div>

          <div>
            <label htmlFor="drawerReason" className="mb-1 block text-xs font-bold text-slate-700">
              Lý do *
            </label>
            <input
              id="drawerReason"
              type="text"
              required
              value={drawerForm.lyDo}
              onChange={(e) => setDrawerForm((f) => ({ ...f, lyDo: e.target.value }))}
              placeholder={
                drawerForm.loaiThaoTac === 'Nạp két'
                  ? 'VD: Bỏ thêm tiền lẻ đầu ngày'
                  : drawerForm.loaiThaoTac === 'Rút két'
                  ? 'VD: Rút tiền mặt cuối ngày về quỹ chính'
                  : 'VD: Chốt lại số dư két sau kiểm kê'
              }
              className="evo-input text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDrawerModalOpen(false)}
              disabled={drawerBusy}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={drawerBusy}
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              {drawerBusy ? 'Đang xử lý…' : 'Xác nhận cập nhật'}
            </button>
          </div>
        </form>
      </Modal>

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
