import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Lock, PlayCircle, RefreshCw, Truck, Wallet } from 'lucide-react';
import { api } from '../../api/client';
import ConfirmDialog from '../../components/ConfirmDialog';
import MoneyInput from '../../components/MoneyInput';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatTime,
  getRealtimeShift,
  getShiftStatusBadge,
} from '../../utils/format';

export default function PosShiftsPage() {
  const [realtimeShift, setRealtimeShift] = useState(() => getRealtimeShift());
  const [catalog, setCatalog] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [shiftPage, setShiftPage] = useState(1);
  const [totalShifts, setTotalShifts] = useState(0);
  const [hasMoreShifts, setHasMoreShifts] = useState(false);
  const [loadingMoreShifts, setLoadingMoreShifts] = useState(false);
  const [currentShift, setCurrentShift] = useState(null);
  const [pendingCodList, setPendingCodList] = useState([]);
  const [settlingCodId, setSettlingCodId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form mở ca — tự động chọn đúng ca theo thời gian thực (ngày luôn lấy SYSDATETIME ở máy chủ)
  const [selectedMaCa, setSelectedMaCa] = useState(() => getRealtimeShift().maCa);
  const [xacNhanNgoaiKhungGio, setXacNhanNgoaiKhungGio] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    const tick = setInterval(() => {
      setRealtimeShift(getRealtimeShift());
    }, 15000);
    return () => clearInterval(tick);
  }, []);

  // Form chốt ca
  const [soTienThucNhan, setSoTienThucNhan] = useState('');
  const [ghiChuBanGiao, setGhiChuBanGiao] = useState('');
  const [closing, setClosing] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);

  const loadData = useCallback(async ({ targetPage = 1, append = false } = {}) => {
    if (append) {
      setLoadingMoreShifts(true);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const [cat, listRes, cur, pendingCod] = await Promise.all([
        append ? Promise.resolve(null) : api.get('/api/shifts/catalog'),
        api.get(`/api/shifts?paged=1&page=${targetPage}&limit=25`),
        append ? Promise.resolve(null) : api.get('/api/shifts/current').catch(() => null),
        append ? Promise.resolve(null) : api.get('/api/deliveries?pendingCod=1').catch(() => []),
      ]);
      if (!append && cat) {
        const catList = Array.isArray(cat) ? cat : [];
        setCatalog(catList);
        if (catList.length > 0 && !catList.some((c) => c.MaCa === selectedMaCa)) {
          setSelectedMaCa(catList[0].MaCa);
        }
      }
      const items = Array.isArray(listRes?.items)
        ? listRes.items
        : Array.isArray(listRes)
        ? listRes
        : [];
      setShifts((prev) => (append ? [...prev, ...items] : items));
      setShiftPage(Number(listRes?.page || targetPage));
      setTotalShifts(Number(listRes?.total || items.length));
      setHasMoreShifts(Boolean(listRes?.hasMore));

      if (!append) {
        const activeCur = Array.isArray(cur) ? cur[0] ?? null : cur ?? null;
        setCurrentShift(activeCur);
        setPendingCodList(Array.isArray(pendingCod) ? pendingCod : []);
      }
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu ca làm việc.');
    } finally {
      setLoading(false);
      setLoadingMoreShifts(false);
    }
  }, [selectedMaCa]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isSelectedOffHours =
    !realtimeShift.isOperatingHours || selectedMaCa !== realtimeShift.maCa;

  const handleOpenShift = async (e) => {
    e.preventDefault();
    if (currentShift) {
      setError(`Đang có ca [${currentShift.MaCaLamViec}] chưa chốt. Vui lòng chốt ca hiện tại trước khi mở ca mới.`);
      return;
    }
    if (isSelectedOffHours && !xacNhanNgoaiKhungGio) {
      setError('Vui lòng đánh dấu xác nhận mở ca ngoài khung giờ hiện tại.');
      return;
    }
    setError('');
    setSuccess('');
    setOpening(true);
    try {
      await api.post('/api/shifts/open', {
        maCa: selectedMaCa,
        xacNhanNgoaiKhungGio,
      });
      setXacNhanNgoaiKhungGio(false);
      setSuccess('Đã mở ca làm việc mới thành công!');
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setOpening(false);
    }
  };

  const expectedCash = currentShift
    ? Number(currentShift.DoanhThuTienMatTinhToan ?? currentShift.SoTienTheoSo ?? 0)
    : 0;
  const actualInputNum =
    soTienThucNhan === '' ? null : Number(soTienThucNhan);
  const diffCash =
    actualInputNum !== null && !Number.isNaN(actualInputNum)
      ? actualInputNum - expectedCash
      : null;

  const executeCloseShift = async () => {
    if (!currentShift) return;
    const actualCash = Number(soTienThucNhan);
    setError('');
    setSuccess('');
    setClosing(true);
    try {
      await api.post(
        `/api/shifts/${encodeURIComponent(currentShift.MaCaLamViec)}/close`,
        {
          soTienThucNhan: actualCash,
          ghiChuBanGiao: ghiChuBanGiao.trim() || null,
        }
      );
      setCloseConfirmOpen(false);
      setSoTienThucNhan('');
      setGhiChuBanGiao('');
      setSuccess('Đã chốt & bàn giao ca làm việc thành công!');
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await loadData();
    } catch (err) {
      setError(err.message);
      setCloseConfirmOpen(false);
    } finally {
      setClosing(false);
    }
  };

  const handleSettleCod = async (item, method = 'Tiền mặt') => {
    if (!currentShift || currentShift.LaCaQuaNgay) {
      setError('Cần có ca làm việc đang mở trong hôm nay để quy tiền thu hộ COD vào két ca.');
      return;
    }
    setSettlingCodId(item.MaYeuCauGiaoNhan);
    setError('');
    setSuccess('');
    try {
      await api.post(`/api/deliveries/${encodeURIComponent(item.MaYeuCauGiaoNhan)}/settle-cod`, {
        maCaLamViec: currentShift.MaCaLamViec,
        phuongThucThanhToan: method,
      });
      setSuccess(
        `Đã quy ${formatCurrency(item.SoTienCanThuHo)} COD đơn ${item.MaDonGiat} (${method}) vào ca ${currentShift.MaCaLamViec}.`
      );
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSettlingCodId('');
    }
  };

  const handleCloseShift = (e) => {
    e.preventDefault();
    if (!currentShift) return;
    const actualCash = Number(soTienThucNhan);
    if (soTienThucNhan === '' || Number.isNaN(actualCash) || actualCash < 0) {
      setError('Vui lòng nhập số tiền mặt thực nhận hợp lệ (>= 0).');
      return;
    }
    if (actualCash !== expectedCash && !ghiChuBanGiao.trim()) {
      setError('Số tiền thực nhận có chênh lệch so với sổ quỹ. Vui lòng nhập lý do chênh lệch trước khi chốt ca.');
      return;
    }
    setError('');
    setCloseConfirmOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Quản lý Ca Làm Việc &amp; Chốt Két Tiền Mặt
          </h1>
          <p className="text-sm text-slate-600">
            3 ca cố định: Ca sáng (07:00–12:00), Ca chiều (12:00–17:00), Ca tối (17:00–22:00).
            Tiền chuyển khoản về thẳng Chủ tiệm, không cộng vào két tiền mặt bàn giao.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="evo-btn-secondary"
        >
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          Làm mới
        </button>
      </div>

      {error && (
        <div role="alert" aria-live="polite" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-danger-ink">
          {error}
        </div>
      )}
      {success && (
        <div role="status" aria-live="polite" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-ink flex items-center gap-2">
          <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Card Ca hiện tại & Chốt ca */}
        <div className="lg:col-span-7 evo-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border-soft pb-3">
            <div className="flex items-center gap-2">
              <Wallet aria-hidden="true" className="h-5 w-5 text-primary" />
              <h2 className="text-base font-bold text-ink">
                Ca làm việc đang mở &amp; Bàn giao tiền mặt
              </h2>
            </div>
            {currentShift && (
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-ink font-data">
                {currentShift.TenCa} ({formatTime(currentShift.GioBatDau)}–
                {formatTime(currentShift.GioKetThuc)})
              </span>
            )}
          </div>

          {!currentShift ? (
            <div className="rounded-xl border border-dashed border-border-subtle bg-surface-subtle py-8 px-4 text-center text-sm text-slate-600">
              Hiện chưa có ca nào đang mở. Hãy chọn khung ca bên phải để mở ca trước khi thu tiền đơn giặt.
            </div>
          ) : (
            <form onSubmit={handleCloseShift} className="space-y-4">
              {Boolean(currentShift.LaCaQuaNgay) && (
                <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-ink">
                  Ca làm việc này thuộc ngày {formatDate(currentShift.NgayLamViec)} chưa chốt bàn giao. Vui lòng chốt ca này trước khi mở ca hôm nay hoặc ghi nhận thanh toán mới.
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-surface-subtle p-3.5 border border-border-subtle">
                  <p className="text-xs text-slate-600">Số đơn đã thu trong ca</p>
                  <p className="mt-1 text-xl font-extrabold text-ink font-data">
                    {currentShift.TongSoDonThuTien ?? 0} đơn
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Trực ca: {currentShift.TenNhanVienTrucCa}
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50 p-3.5 border border-sky-300">
                  <p className="text-xs font-semibold text-primary">
                    Tiền mặt theo sổ (Két)
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-primary font-data">
                    {formatCurrency(expectedCash)}
                  </p>
                  <p className="text-xs text-primary mt-0.5">
                    Chỉ tính đơn thu Tiền mặt
                  </p>
                </div>
                <div className="rounded-xl bg-surface-subtle p-3.5 border border-border-subtle">
                  <p className="text-xs text-slate-600">Chuyển khoản (Tham khảo)</p>
                  <p className="mt-1 text-xl font-extrabold text-slate-700 font-data">
                    {formatCurrency(currentShift.DoanhThuChuyenKhoan ?? 0)}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Về thẳng TK Chủ tiệm
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border-subtle p-4 space-y-3 bg-surface-subtle">
                <div>
                  <label htmlFor="pos-shift-actual-cash" className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Số tiền mặt thực tế đếm tại két (VNĐ) <span className="text-danger-ink">*</span>
                  </label>
                  <MoneyInput
                    id="pos-shift-actual-cash"
                    name="soTienThucNhan"
                    required
                    aria-invalid={Boolean(error && (soTienThucNhan === '' || Number(soTienThucNhan) < 0))}
                    value={soTienThucNhan}
                    onChange={setSoTienThucNhan}
                    placeholder="Tự đếm két và nhập số tiền…"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold font-data text-ink focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  />
                  <p className="mt-1.5 text-xs text-slate-600 font-data">
                    Sổ quỹ hiện tại: <strong className="text-primary">{formatCurrency(expectedCash)}</strong> — Vui lòng tự đếm két và nhập số tiền thực nhận.
                  </p>
                </div>

                {diffCash !== null && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-sm font-bold flex items-center justify-between font-data ${
                      diffCash === 0
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                        : diffCash > 0
                        ? 'border-sky-300 bg-sky-50 text-primary'
                        : 'border-rose-300 bg-rose-50 text-danger-ink'
                    }`}
                  >
                    <span>
                      {diffCash === 0
                        ? 'Khớp sổ 100% (Không chênh lệch)'
                        : diffCash > 0
                        ? 'Thừa tiền mặt tại két'
                        : 'Thiếu tiền mặt tại két'}
                    </span>
                    <span>
                      {diffCash > 0 ? '+' : ''}
                      {formatCurrency(diffCash)}
                    </span>
                  </div>
                )}

                {diffCash !== null && diffCash !== 0 && (
                  <div>
                    <label htmlFor="pos-shift-diff-reason" className="block text-xs font-semibold text-slate-800 mb-1">
                      Lý do chênh lệch tiền mặt <span className="text-danger-ink">*</span>
                    </label>
                    <input
                      id="pos-shift-diff-reason"
                      name="ghiChuBanGiao"
                      type="text"
                      required
                      maxLength={300}
                      value={ghiChuBanGiao}
                      onChange={(e) => setGhiChuBanGiao(e.target.value)}
                      placeholder="VD: Nhầm tiền lẻ thối khách / chi tạm mua túi…"
                      className="evo-input bg-white"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={closing}
                  className="evo-btn-primary w-full py-2.5 font-bold"
                >
                  <Lock aria-hidden="true" className="h-4 w-4" />
                  {closing ? 'Đang chốt ca…' : 'Chốt & Bàn giao ca làm việc'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Card Mở ca mới */}
        <div className="lg:col-span-5 evo-card p-5">
          <div className="flex items-center justify-between gap-2 border-b border-border-soft pb-3 mb-4">
            <div className="flex items-center gap-2">
              <PlayCircle aria-hidden="true" className="h-5 w-5 text-primary" />
              <h2 className="text-base font-bold text-ink">Mở ca làm việc mới</h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-50 border border-cyan-300 px-2.5 py-0.5 text-xs font-bold text-cyan-ink font-data">
              <Clock aria-hidden="true" className="h-3 w-3" />
              {realtimeShift.timeText} • {realtimeShift.tenCa}
            </span>
          </div>

          <form onSubmit={handleOpenShift} className="space-y-4">
            <div>
              <p className="block text-xs font-semibold text-slate-700 mb-1.5">
                Chọn khung ca cố định
              </p>
              <div className="space-y-2">
                {catalog.map((ca) => {
                  const isNowShift =
                    realtimeShift.isOperatingHours && realtimeShift.maCa === ca.MaCa;
                  return (
                    <label
                      key={ca.MaCa}
                      className={`flex items-center justify-between rounded-xl border p-3 cursor-pointer transition-colors ${
                        selectedMaCa === ca.MaCa
                          ? 'border-primary bg-sky-50/70'
                          : 'border-border-subtle hover:bg-surface-subtle'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="maCa"
                          value={ca.MaCa}
                          checked={selectedMaCa === ca.MaCa}
                          onChange={(e) => {
                            setSelectedMaCa(e.target.value);
                            setXacNhanNgoaiKhungGio(false);
                          }}
                          className="text-primary"
                        />
                        <span className="text-sm font-bold text-ink">{ca.TenCa}</span>
                        {isNowShift && (
                          <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-xs font-bold text-cyan-ink">
                            Khung giờ hiện tại
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 font-data">
                        <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                        {formatTime(ca.GioBatDau)} – {formatTime(ca.GioKetThuc)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-xs text-slate-700 flex items-center justify-between">
              <span className="font-semibold">Ngày làm việc áp dụng</span>
              <span className="font-bold text-ink font-data">
                Hôm nay ({formatDate(new Date())})
              </span>
            </div>

            {currentShift ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-ink">
                Đang có ca <strong>{currentShift.TenCa}</strong> ({currentShift.MaCaLamViec}) mở ở bên trái. Mỗi thời điểm chỉ được mở 1 ca — vui lòng chốt ca hiện tại trước khi mở ca mới.
              </div>
            ) : isSelectedOffHours ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2 text-xs text-amber-ink">
                <p className="font-semibold">
                  Khung ca đang chọn ({selectedMaCa.replace('CA_', 'Ca ')}) nằm ngoài giờ hiện tại ({realtimeShift.timeText}).
                </p>
                <label htmlFor="pos-shift-confirm-offhours" className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    id="pos-shift-confirm-offhours"
                    type="checkbox"
                    checked={xacNhanNgoaiKhungGio}
                    onChange={(e) => setXacNhanNgoaiKhungGio(e.target.checked)}
                    className="h-4 w-4 rounded border-amber-400 text-primary"
                  />
                  Tôi xác nhận mở ca ngoài khung giờ hiện tại
                </label>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={opening || Boolean(currentShift) || (isSelectedOffHours && !xacNhanNgoaiKhungGio)}
              className="evo-btn-primary w-full py-2.5 font-bold"
            >
              {opening ? 'Đang mở ca…' : 'Xác nhận Mở ca làm việc'}
            </button>
          </form>
        </div>
      </div>

      {/* Danh sách tiền thu hộ COD của Shipper chờ quy vào ca */}
      {pendingCodList.length > 0 && (
        <div className="evo-card border-amber-300 bg-amber-50/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-amber-200 bg-amber-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Truck aria-hidden="true" className="h-5 w-5 text-amber-ink" />
              <h2 className="text-base font-bold text-amber-ink">
                Tiền thu hộ COD Shipper chờ quy vào ca ({pendingCodList.length})
              </h2>
            </div>
            <span className="text-xs font-semibold text-amber-ink font-data">
              Tổng chờ nộp:{' '}
              {formatCurrency(
                pendingCodList.reduce((acc, i) => acc + Number(i.SoTienCanThuHo ?? 0), 0)
              )}
            </span>
          </div>
          <div className="divide-y divide-amber-200/70">
            {pendingCodList.map((item) => (
              <div
                key={item.MaYeuCauGiaoNhan}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-ink">
                    Đơn {item.MaDonGiat} • {item.TenKhachHang}{' '}
                    <span className="font-mono text-xs font-normal text-slate-600">
                      ({item.MaYeuCauGiaoNhan})
                    </span>
                  </p>
                  <p className="text-xs text-slate-600">
                    Shipper: <strong>{item.TenNhanVienGiaoHang || 'Chưa gán'}</strong> • Đã giao lúc{' '}
                    {formatDateTime(item.ThoiDiemCapNhat)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-primary font-data">
                    {formatCurrency(item.SoTienCanThuHo)}
                  </span>
                  <button
                    type="button"
                    disabled={
                      settlingCodId === item.MaYeuCauGiaoNhan ||
                      !currentShift ||
                      Boolean(currentShift.LaCaQuaNgay)
                    }
                    onClick={() => handleSettleCod(item, 'Tiền mặt')}
                    className="evo-btn-primary min-h-[34px] px-3 py-1.5 text-xs"
                  >
                    {settlingCodId === item.MaYeuCauGiaoNhan
                      ? 'Đang quy…'
                      : 'Quy tiền mặt vào ca'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      settlingCodId === item.MaYeuCauGiaoNhan ||
                      !currentShift ||
                      Boolean(currentShift.LaCaQuaNgay)
                    }
                    onClick={() => handleSettleCod(item, 'Chuyển khoản')}
                    className="evo-btn-secondary min-h-[34px] px-3 py-1.5 text-xs"
                  >
                    Xác nhận CK
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bảng lịch sử các ca */}
      <div className="evo-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border-subtle bg-surface-subtle">
          <h2 className="text-base font-bold text-ink">
            Lịch sử &amp; Đối soát Ca làm việc
          </h2>
        </div>
        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng lịch sử và đối soát ca làm việc"
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Ngày / Ca</th>
                <th scope="col" className="px-4 py-3 font-semibold">Nhân viên trực</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Số đơn</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Tiền mặt sổ</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Thực nhận</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Chênh lệch</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Chuyển khoản</th>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-600">
                    Chưa có dữ liệu ca làm việc.
                  </td>
                </tr>
              ) : (
                shifts.map((s) => {
                  const diff = s.ChenhLechTienMat;
                  return (
                    <tr key={s.MaCaLamViec} className="hover:bg-surface-subtle">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-bold text-ink">{s.TenCa}</p>
                        <p className="text-xs text-slate-600 font-data">
                          {formatDate(s.NgayLamViec)} • {s.MaCaLamViec}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{s.TenNhanVienTrucCa}</td>
                      <td className="px-4 py-3 text-right font-medium font-data whitespace-nowrap">
                        {s.TongSoDonThuTien}
                      </td>
                      <td className="px-4 py-3 text-right text-base font-semibold text-ink font-data whitespace-nowrap">
                        {formatCurrency(
                          s.TrangThaiChotCa === 'Đang mở ca'
                            ? s.DoanhThuTienMatTinhToan
                            : s.SoTienTheoSo
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold font-data whitespace-nowrap">
                        {s.SoTienThucNhan !== null && s.SoTienThucNhan !== undefined
                          ? formatCurrency(s.SoTienThucNhan)
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold font-data whitespace-nowrap">
                        {diff === null || diff === undefined ? (
                          '—'
                        ) : (
                          <span
                            className={
                              Number(diff) === 0
                                ? 'text-emerald-ink'
                                : Number(diff) > 0
                                ? 'text-primary'
                                : 'text-danger-ink'
                            }
                          >
                            {Number(diff) > 0 ? '+' : ''}
                            {formatCurrency(diff)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600 font-data">
                        {formatCurrency(s.DoanhThuChuyenKhoan)}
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
                          <p className="text-xs text-slate-600 mt-0.5 font-data">
                            {formatDateTime(s.ThoiGianBanGiao)}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {hasMoreShifts && (
          <div className="border-t border-border-soft bg-surface-subtle px-5 py-3 flex justify-center">
            <button
              type="button"
              disabled={loadingMoreShifts}
              onClick={() => loadData({ targetPage: shiftPage + 1, append: true })}
              className="min-h-[36px] rounded-full border border-border-subtle bg-white px-5 py-2 text-xs font-bold text-primary hover:bg-sky-50 disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {loadingMoreShifts
                ? 'Đang tải thêm…'
                : `Xem thêm ca cũ (${shifts.length} / ${totalShifts})`}
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={closeConfirmOpen}
        onClose={() => setCloseConfirmOpen(false)}
        onConfirm={executeCloseShift}
        title="Xác nhận Chốt & Bàn giao ca?"
        description="Sau khi chốt ca, bạn không thể nhận thêm thanh toán tiền mặt vào ca này và số liệu sẽ chuyển sang Chủ tiệm đối soát."
        confirmLabel="Xác nhận chốt ca"
        variant={diffCash && diffCash < 0 ? 'amber' : 'primary'}
        loading={closing}
        details={
          currentShift
            ? [
                { label: 'Ca làm việc', value: `${currentShift.TenCa} (${currentShift.MaCaLamViec})` },
                { label: 'Tiền mặt theo sổ', value: formatCurrency(expectedCash) },
                { label: 'Tiền mặt thực đếm', value: formatCurrency(actualInputNum || 0) },
                ...(ghiChuBanGiao.trim()
                  ? [{ label: 'Lý do chênh lệch', value: ghiChuBanGiao.trim() }]
                  : []),
                {
                  label: 'Chênh lệch',
                  value: `${diffCash > 0 ? '+' : ''}${formatCurrency(diffCash || 0)}`,
                  tone: diffCash === 0 ? 'emerald' : diffCash < 0 ? 'danger' : undefined,
                },
              ]
            : []
        }
      />
    </div>
  );
}
