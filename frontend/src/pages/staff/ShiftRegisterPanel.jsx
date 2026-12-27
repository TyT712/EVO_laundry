import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Clock, Lock, Play, RefreshCw } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../../api/client';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import { PageLoader } from '../../components/PageState';
import StatusBanner from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import {
  formatCurrency,
  formatDate,
  formatTime,
  getRealtimeShift,
  getShiftStatusBadge,
} from '../../utils/format';

export default function ShiftRegisterPanel() {
  const { user } = useAuth();
  const isOwner = user?.VaiTro === 'Chủ tiệm';

  const cachedCatalog = peekGetCacheData('/api/shifts/catalog');
  const cachedCurrent = peekGetCacheData('/api/shifts/current');

  const [catalog, setCatalog] = useState(() => (Array.isArray(cachedCatalog) ? cachedCatalog : []));
  const [currentShift, setCurrentShift] = useState(() => {
    if (Array.isArray(cachedCurrent)) return cachedCurrent[0] ?? null;
    return cachedCurrent && typeof cachedCurrent === 'object' ? cachedCurrent : null;
  });
  const [loading, setLoading] = useState(() => cachedCurrent === undefined);
  const [banner, setBanner] = useState({ type: 'info', message: '' });

  const [selectedMaCa, setSelectedMaCa] = useState(() => getRealtimeShift().maCa);
  const [openingCash, setOpeningCash] = useState('');
  const [openingMismatch, setOpeningMismatch] = useState(false);
  const [mismatchConfirm, setMismatchConfirm] = useState(false);
  const [mismatchReason, setMismatchReason] = useState('');

  const [closeOpen, setCloseOpen] = useState(false);
  const [closeError, setCloseError] = useState('');
  const [actualCash, setActualCash] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async (force = false) => {
    if (force || peekGetCacheData('/api/shifts/current') === undefined) {
      setLoading(true);
    }
    try {
      const [cat, cur] = await Promise.all([
        api.get('/api/shifts/catalog', { forceRefresh: force }),
        api.get('/api/shifts/current', { forceRefresh: force }),
      ]);
      setCatalog(Array.isArray(cat) ? cat : []);
      const openSh = Array.isArray(cur) ? cur[0] ?? null : cur ?? null;
      setCurrentShift(openSh);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const resetOpeningMismatch = () => {
    setOpeningMismatch(false);
    setMismatchConfirm(false);
    setMismatchReason('');
  };

  const handleOpeningCashChange = (v) => {
    setOpeningCash(v);
    // Nhân viên sửa lại số đếm => huỷ trạng thái cảnh báo lệch để kiểm đếm lại từ đầu.
    if (openingMismatch) resetOpeningMismatch();
  };

  const handleOpenShift = async (e) => {
    e.preventDefault();
    if (!selectedMaCa) {
      setBanner({ type: 'error', message: 'Vui lòng chọn ca làm việc cần mở.' });
      return;
    }
    if (String(openingCash).trim() === '') {
      setBanner({
        type: 'error',
        message: 'Vui lòng đếm và nhập tiền mặt đầu ca hiện có trong két.',
      });
      return;
    }
    if (openingMismatch && mismatchConfirm && !mismatchReason.trim()) {
      setBanner({ type: 'error', message: 'Vui lòng nhập lý do lệch đầu ca.' });
      return;
    }
    setBusy(true);
    try {
      await api.post('/api/shifts/open', {
        maCa: selectedMaCa,
        soTienDauCa: Number(openingCash),
        ...(mismatchConfirm
          ? { xacNhanLech: true, lyDoLech: mismatchReason.trim() }
          : {}),
      });
      setOpeningCash('');
      resetOpeningMismatch();
      window.dispatchEvent(new Event('evo:shift-updated'));
      await loadData(true);
      setBanner({ type: 'success', message: 'Đã mở ca làm việc.' });
    } catch (err) {
      if (err?.code === 'OPENING_CASH_MISMATCH') {
        setOpeningMismatch(true);
        setMismatchConfirm(false);
        setMismatchReason('');
      } else if (err?.code === 'OPENING_MISMATCH_REASON_REQUIRED') {
        setOpeningMismatch(true);
      }
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (!currentShift) return;
    setCloseError('');
    if (String(actualCash).trim() === '') {
      setCloseError('Vui lòng đếm và nhập tổng tiền mặt hiện có trong két.');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/shifts/${currentShift.MaCaLamViec}/close`, {
        soTienThucNhan: Number(actualCash || 0),
        ghiChu: closeNote.trim() || null,
      });
      setCloseOpen(false);
      setActualCash('');
      setCloseNote('');
      window.dispatchEvent(new Event('evo:shift-updated'));
      await loadData(true);
      setBanner({ type: 'success', message: 'Đã chốt ca và bàn giao két.' });
    } catch (err) {
      setCloseError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoader label="Đang tải ca làm việc…" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold tracking-tight text-ink">Trạng thái ca hiện tại</h2>
        <button
          type="button"
          disabled={loading}
          onClick={() => loadData(true)}
          className="evo-btn-secondary px-3 py-1.5 text-xs"
        >
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          Làm mới
        </button>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'info', message: '' })}
      />

      {currentShift ? (
        <section className="rounded-2xl border border-emerald-300 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-ink">
                <Clock aria-hidden="true" className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">
                    {currentShift.TenCa} · {formatDate(currentShift.NgayLamViec)}
                  </span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getShiftStatusBadge(currentShift.TrangThaiChotCa)}`}>
                    {currentShift.TrangThaiChotCa}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {currentShift.TenNhanVienTrucCa} · Vào ca {formatTime(currentShift.GioVao)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                // Chốt ca mù: luôn mở với ô thực đếm trống để nhân viên tự kiểm đếm.
                setCloseError('');
                setActualCash('');
                setCloseNote('');
                setCloseOpen(true);
              }}
              className="evo-btn-primary"
            >
              <Lock aria-hidden="true" className="h-4 w-4" />
              Chốt ca
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-surface-subtle p-3.5">
              <p className="text-xs text-slate-500">Tiền mặt đầu ca đã đếm</p>
              <p className="mt-1 text-lg font-extrabold text-ink tabular-nums">
                {formatCurrency(currentShift.TienDauCa)}
              </p>
            </div>
            <div className="rounded-xl bg-surface-subtle p-3.5">
              <p className="text-xs text-slate-500">Số đơn đã thu trong ca</p>
              <p className="mt-1 text-lg font-extrabold text-ink tabular-nums">
                {currentShift.TongSoDonThuTien}
              </p>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            {isOwner
              ? 'Xem số liệu sổ sách và chuyển khoản ở tab Đối soát ca & Két tiền.'
              : 'Số liệu sổ sách & chuyển khoản được Chủ tiệm đối soát tự động sau khi chốt ca.'}
          </p>
        </section>
      ) : (
        <form
          onSubmit={handleOpenShift}
          className="rounded-2xl border border-border-subtle bg-white p-5 space-y-3"
        >
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px]">
              <label htmlFor="maCa" className="block text-xs font-semibold text-slate-700 mb-1">
                Khung ca
              </label>
              <select
                id="maCa"
                value={selectedMaCa}
                onChange={(e) => setSelectedMaCa(e.target.value)}
                className="evo-input"
              >
                {catalog.map((c) => (
                  <option key={c.MaCa} value={c.MaCa}>
                    {c.TenCa} ({formatTime(c.GioBatDau)}–{formatTime(c.GioKetThuc)})
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-[220px]">
              <label htmlFor="openingCash" className="block text-xs font-semibold text-slate-700 mb-1">
                Tiền mặt đầu ca hiện có trong két *
              </label>
              <MoneyInput
                id="openingCash"
                value={openingCash}
                onChange={handleOpeningCashChange}
                required
              />
            </div>
            <button type="submit" disabled={busy} className="evo-btn-gradient">
              <Play aria-hidden="true" className="h-4 w-4" />
              Mở ca két
            </button>
          </div>

          {openingMismatch && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5 text-xs text-amber-ink"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="font-semibold leading-relaxed">
                  Số tiền mặt đầu ca chưa khớp với két bàn giao. Hãy kiểm đếm lại một lần nữa.
                  Nếu chắc chắn lệch, tích xác nhận và nhập lý do để mở ca (Chủ tiệm sẽ nhận
                  cảnh báo đối soát).
                </p>
              </div>
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={mismatchConfirm}
                  onChange={(e) => setMismatchConfirm(e.target.checked)}
                  className="h-4 w-4 rounded border-amber-400 text-amber-600"
                />
                Tôi đã đếm lại và xác nhận két đầu ca bị lệch
              </label>
              {mismatchConfirm && (
                <div>
                  <label
                    htmlFor="mismatchReason"
                    className="mb-1 block text-xs font-semibold text-amber-ink"
                  >
                    Lý do lệch đầu ca *
                  </label>
                  <input
                    id="mismatchReason"
                    type="text"
                    required
                    maxLength={255}
                    value={mismatchReason}
                    onChange={(e) => setMismatchReason(e.target.value)}
                    placeholder="VD: Thiếu tiền lẻ do ca trước chưa bàn giao…"
                    className="evo-input text-base sm:text-sm"
                  />
                </div>
              )}
            </div>
          )}
        </form>
      )}

      <Modal
        open={closeOpen}
        onClose={() => !busy && setCloseOpen(false)}
        closeDisabled={busy}
        title="Chốt ca"
        error={closeError}
        onClearError={() => setCloseError('')}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCloseShift} className="space-y-4">
          <div>
            <label
              htmlFor="actualCash"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tổng tiền mặt hiện có trong két *
            </label>
            <p className="mb-1.5 text-xs text-slate-500">
              Đếm toàn bộ tiền mặt thực tế đang có trong ngăn kéo két và nhập vào đây.
            </p>
            <MoneyInput id="actualCash" value={actualCash} onChange={setActualCash} required />
          </div>
          <div>
            <label htmlFor="closeNote" className="block text-xs font-semibold text-slate-700 mb-1">
              Ghi chú
            </label>
            <input
              id="closeNote"
              type="text"
              maxLength={255}
              value={closeNote}
              onChange={(e) => setCloseNote(e.target.value)}
              className="evo-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => setCloseOpen(false)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              {busy ? 'Đang chốt…' : 'Xác nhận chốt ca'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
