import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Lock, PlayCircle, RefreshCw, Wallet } from 'lucide-react';
import { api } from '../../api/client';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatTime,
  getShiftStatusBadge,
} from '../../utils/format';

export default function PosShiftsPage() {
  const [catalog, setCatalog] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [currentShift, setCurrentShift] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form mở ca
  const [selectedMaCa, setSelectedMaCa] = useState('CA_SANG');
  const [ngayLamViec, setNgayLamViec] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [opening, setOpening] = useState(false);

  // Form chốt ca
  const [soTienThucNhan, setSoTienThucNhan] = useState('');
  const [closing, setClosing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cat, list, cur] = await Promise.all([
        api.get('/api/shifts/catalog'),
        api.get('/api/shifts'),
        api.get('/api/shifts/current').catch(() => null),
      ]);
      const catList = Array.isArray(cat) ? cat : [];
      setCatalog(catList);
      if (catList.length > 0 && !catList.some((c) => c.MaCa === selectedMaCa)) {
        setSelectedMaCa(catList[0].MaCa);
      }
      setShifts(Array.isArray(list) ? list : []);
      const activeCur = Array.isArray(cur) ? cur[0] ?? null : cur ?? null;
      setCurrentShift(activeCur);
      if (activeCur) {
        const expected =
          activeCur.DoanhThuTienMatTinhToan ?? activeCur.SoTienTheoSo ?? 0;
        setSoTienThucNhan(String(expected));
      }
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu ca làm việc.');
    } finally {
      setLoading(false);
    }
  }, [selectedMaCa]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenShift = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setOpening(true);
    try {
      await api.post('/api/shifts/open', {
        maCa: selectedMaCa,
        ngayLamViec,
      });
      setSuccess('Đã mở ca làm việc mới thành công!');
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setOpening(false);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (!currentShift) return;
    const actualCash = Number(soTienThucNhan);
    if (soTienThucNhan === '' || Number.isNaN(actualCash) || actualCash < 0) {
      setError('Vui lòng nhập số tiền mặt thực nhận hợp lệ (>= 0).');
      return;
    }

    setError('');
    setSuccess('');
    setClosing(true);
    try {
      await api.post(
        `/api/shifts/${encodeURIComponent(currentShift.MaCaLamViec)}/close`,
        { soTienThucNhan: actualCash }
      );
      setSuccess('Đã chốt & bàn giao ca làm việc thành công!');
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setClosing(false);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Quản lý Ca Làm Việc & Chốt Két Tiền Mặt
          </h1>
          <p className="text-sm text-slate-500">
            3 ca cố định: Ca sáng (07:00–12:00), Ca chiều (12:00–17:00), Ca tối (17:00–22:00).
            Tiền chuyển khoản về thẳng Chủ tiệm, không cộng vào két tiền mặt bàn giao.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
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
          <CheckCircle2 className="h-4 w-4" />
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Card Ca hiện tại & Chốt ca */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-sky-600" />
              <h2 className="text-base font-bold text-slate-900">
                Ca làm việc đang mở & Bàn giao tiền mặt
              </h2>
            </div>
            {currentShift && (
              <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                {currentShift.TenCa} ({formatTime(currentShift.GioBatDau)}–
                {formatTime(currentShift.GioKetThuc)})
              </span>
            )}
          </div>

          {!currentShift ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-8 px-4 text-center text-sm text-slate-500">
              Hiện chưa có ca nào đang mở. Hãy chọn khung ca bên phải để mở ca trước khi thu tiền đơn giặt.
            </div>
          ) : (
            <form onSubmit={handleCloseShift} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                  <p className="text-xs text-slate-500">Số đơn đã thu trong ca</p>
                  <p className="mt-1 text-xl font-extrabold text-slate-900">
                    {currentShift.TongSoDonThuTien ?? 0} đơn
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Trực ca: {currentShift.TenNhanVienTrucCa}
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50 p-3.5 border border-sky-200">
                  <p className="text-xs font-semibold text-sky-700">
                    Tiền mặt theo sổ (Két)
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-blue-700">
                    {formatCurrency(expectedCash)}
                  </p>
                  <p className="text-[11px] text-sky-700 mt-0.5">
                    Chỉ tính đơn thu Tiền mặt
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                  <p className="text-xs text-slate-500">Chuyển khoản (Tham khảo)</p>
                  <p className="mt-1 text-xl font-extrabold text-slate-700">
                    {formatCurrency(currentShift.DoanhThuChuyenKhoan ?? 0)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Về thẳng TK Chủ tiệm
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Số tiền mặt thực tế đếm tại két (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    required
                    value={soTienThucNhan}
                    onChange={(e) => setSoTienThucNhan(e.target.value)}
                    placeholder="Nhập số tiền thực đếm..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>

                {diffCash !== null && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-sm font-bold flex items-center justify-between ${
                      diffCash === 0
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : diffCash > 0
                        ? 'border-sky-200 bg-sky-50 text-sky-800'
                        : 'border-rose-200 bg-rose-50 text-rose-700'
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

                <button
                  type="submit"
                  disabled={closing}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  {closing ? 'Đang chốt ca...' : 'Chốt & Bàn giao ca làm việc'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Card Mở ca mới */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-4">
            <PlayCircle className="h-5 w-5 text-sky-600" />
            <h2 className="text-base font-bold text-slate-900">Mở ca làm việc mới</h2>
          </div>

          <form onSubmit={handleOpenShift} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Chọn khung ca cố định
              </label>
              <div className="space-y-2">
                {catalog.map((ca) => (
                  <label
                    key={ca.MaCa}
                    className={`flex items-center justify-between rounded-xl border p-3 cursor-pointer transition-colors ${
                      selectedMaCa === ca.MaCa
                        ? 'border-sky-500 bg-sky-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="maCa"
                        value={ca.MaCa}
                        checked={selectedMaCa === ca.MaCa}
                        onChange={(e) => setSelectedMaCa(e.target.value)}
                        className="text-sky-600"
                      />
                      <span className="text-sm font-bold text-slate-900">{ca.TenCa}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                      <Clock className="h-3.5 w-3.5" />
                      {formatTime(ca.GioBatDau)} – {formatTime(ca.GioKetThuc)}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ngày làm việc
              </label>
              <input
                type="date"
                value={ngayLamViec}
                onChange={(e) => setNgayLamViec(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={opening}
              className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
            >
              {opening ? 'Đang mở ca...' : 'Xác nhận Mở ca làm việc'}
            </button>
          </form>
        </div>
      </div>

      {/* Bảng lịch sử các ca */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h2 className="text-base font-bold text-slate-900">
            Lịch sử & Đối soát Ca làm việc
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Ngày / Ca</th>
                <th className="px-4 py-3 font-semibold">Nhân viên trực</th>
                <th className="px-4 py-3 font-semibold text-right">Số đơn</th>
                <th className="px-4 py-3 font-semibold text-right">Tiền mặt sổ</th>
                <th className="px-4 py-3 font-semibold text-right">Thực nhận</th>
                <th className="px-4 py-3 font-semibold text-right">Chênh lệch</th>
                <th className="px-4 py-3 font-semibold text-right">Chuyển khoản</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Chưa có dữ liệu ca làm việc.
                  </td>
                </tr>
              ) : (
                shifts.map((s) => {
                  const diff = s.ChenhLechTienMat;
                  return (
                    <tr key={s.MaCaLamViec} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{s.TenCa}</p>
                        <p className="text-xs text-slate-500">
                          {formatDate(s.NgayLamViec)} • {s.MaCaLamViec}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{s.TenNhanVienTrucCa}</td>
                      <td className="px-4 py-3 text-right font-medium">
                        {s.TongSoDonThuTien}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatCurrency(
                          s.TrangThaiChotCa === 'Đang mở ca'
                            ? s.DoanhThuTienMatTinhToan
                            : s.SoTienTheoSo
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {s.SoTienThucNhan !== null && s.SoTienThucNhan !== undefined
                          ? formatCurrency(s.SoTienThucNhan)
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold">
                        {diff === null || diff === undefined ? (
                          '—'
                        ) : (
                          <span
                            className={
                              Number(diff) === 0
                                ? 'text-emerald-600'
                                : Number(diff) > 0
                                ? 'text-sky-600'
                                : 'text-rose-600'
                            }
                          >
                            {Number(diff) > 0 ? '+' : ''}
                            {formatCurrency(diff)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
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
                          <p className="text-[11px] text-slate-400 mt-0.5">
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
      </div>
    </div>
  );
}
