import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client';
import {
  formatCurrency,
  formatDateTime,
  getOrderStatusBadge,
} from '../../utils/format';

const OVERDUE_MILESTONES = [
  { key: 'all', label: 'Tất cả' },
  { key: '10d', label: '10 ngày' },
  { key: '1m', label: '1 tháng' },
  { key: '3m', label: '3 tháng' },
  { key: '5-6m', label: '5-6 tháng' },
  { key: '1y', label: 'Quá 1 năm - Từ thiện' },
];

export default function OwnerIncidentsOverduePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'overdue' ? 'overdue' : 'incidents';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [incidents, setIncidents] = useState([]);
  const [overdueOrders, setOverdueOrders] = useState([]);
  const [compensationInputs, setCompensationInputs] = useState({});
  const [milestoneFilter, setMilestoneFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'overdue' || tabParam === 'incidents') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [incList, overList] = await Promise.all([
        api.get('/api/incidents'),
        api.get('/api/orders/overdue'),
      ]);
      const incArr = Array.isArray(incList) ? incList : [];
      setIncidents(incArr);
      setOverdueOrders(Array.isArray(overList) ? overList : []);

      const initialAmounts = {};
      for (const item of incArr) {
        initialAmounts[item.MaSuCo] = String(item.MucTienBoiThuong ?? 0);
      }
      setCompensationInputs((prev) => ({ ...initialAmounts, ...prev }));
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách sự cố và đồ tồn quá hạn.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'overdue' ? { tab: 'overdue' } : {});
  };

  const handleDecision = async (incident, trangThaiMoi) => {
    const maxCap = Number(incident.TongTienDichVu || 0) * 10;
    const rawVal = compensationInputs[incident.MaSuCo] ?? incident.MucTienBoiThuong ?? 0;
    const amount = Number(rawVal);

    if (Number.isNaN(amount) || amount < 0) {
      setError('Mức tiền bồi thường phải là số >= 0.');
      return;
    }
    if (trangThaiMoi === 'Đã đền bù' && amount > maxCap) {
      setError(
        `Vi phạm quy tắc EVO Laundry: Mức bồi thường (${formatCurrency(
          amount
        )}) vượt quá trần tối đa 10x phí dịch vụ (${formatCurrency(maxCap)}).`
      );
      return;
    }

    setProcessingId(incident.MaSuCo);
    setError('');
    setSuccess('');
    try {
      await api.patch(`/api/incidents/${encodeURIComponent(incident.MaSuCo)}`, {
        trangThaiMoi,
        mucTienBoiThuong: trangThaiMoi === 'Từ chối' ? 0 : amount,
      });
      setSuccess(
        `Đã cập nhật hồ sơ sự cố ${incident.MaSuCo} sang trạng thái "${trangThaiMoi}".`
      );
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessingId('');
    }
  };

  const filteredOverdue = useMemo(() => {
    return overdueOrders.filter((o) => {
      const days = Number(o.SoNgayLuuTiem || 0);
      switch (milestoneFilter) {
        case '10d':
          return days >= 10 && days < 30;
        case '1m':
          return days >= 30 && days < 90;
        case '3m':
          return days >= 90 && days < 150;
        case '5-6m':
          return days >= 150 && days < 365;
        case '1y':
          return days >= 365;
        default:
          return true;
      }
    });
  }, [overdueOrders, milestoneFilter]);

  const pendingIncidentsCount = incidents.filter(
    (i) => i.TrangThaiXuLy === 'Chờ duyệt'
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Xét duyệt Bồi thường & Cảnh báo Đồ quá hạn
          </h1>
          <p className="text-sm text-slate-500">
            Phê duyệt bồi thường sự cố (tối đa 10x tiền dịch vụ) và theo dõi 6 mốc nhắc khách hàng lấy đồ lưu tiệm lâu ngày.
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
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      {/* 2 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => switchTab('incidents')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
            activeTab === 'incidents'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          Hồ sơ Sự cố Bồi thường ({incidents.length})
          {pendingIncidentsCount > 0 && (
            <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
              {pendingIncidentsCount} chờ
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => switchTab('overdue')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
            activeTab === 'overdue'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Clock className="h-4 w-4" />
          Cảnh báo Đồ tồn quá hạn ({overdueOrders.length})
        </button>
      </div>

      {/* TAB 1: HỒ SƠ SỰ CỐ BỒI THƯỜNG */}
      {activeTab === 'incidents' && (
        <div className="space-y-4">
          {incidents.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              {loading ? 'Đang tải hồ sơ sự cố...' : 'Chưa có hồ sơ sự cố bồi thường nào.'}
            </div>
          ) : (
            incidents.map((sc) => {
              const isPending = sc.TrangThaiXuLy === 'Chờ duyệt';
              const maxCap = Number(sc.TongTienDichVu || 0) * 10;
              const inputVal = Number(
                compensationInputs[sc.MaSuCo] ?? sc.MucTienBoiThuong ?? 0
              );
              const overLimit = inputVal > maxCap;

              return (
                <div
                  key={sc.MaSuCo}
                  className={`rounded-2xl border bg-white p-5 shadow-xs space-y-4 ${
                    isPending ? 'border-amber-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-base font-extrabold text-blue-700">
                          {sc.MaSuCo}
                        </span>
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                          Đơn: {sc.MaDonGiat}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                            sc.TrangThaiXuLy === 'Đã đền bù'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : sc.TrangThaiXuLy === 'Từ chối'
                              ? 'bg-rose-100 text-rose-700 border-rose-200'
                              : 'bg-amber-100 text-amber-800 border-amber-200'
                          }`}
                        >
                          {sc.TrangThaiXuLy}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        Khách hàng:{' '}
                        <strong className="text-slate-900">
                          {sc.TenKhachHang}
                        </strong>{' '}
                        • SĐT: {sc.SoDienThoaiKhach || 'Khách vãng lai'} • Ghi nhận:{' '}
                        {formatDateTime(sc.ThoiDiemGhiNhan)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-slate-500">
                        Phí dịch vụ đơn • Trần 10x tối đa
                      </p>
                      <p className="text-sm font-bold text-slate-800">
                        {formatCurrency(sc.TongTienDichVu)} •{' '}
                        <span className="text-rose-600">
                          Tối đa {formatCurrency(maxCap)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                      <p className="text-xs font-semibold uppercase text-slate-500">
                        Hạng mục hư hỏng / thất lạc
                      </p>
                      <p className="mt-1 font-bold text-slate-900">
                        {sc.HangMucHuHong}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                      <p className="text-xs font-semibold uppercase text-slate-500">
                        Mô tả nguyên nhân
                      </p>
                      <p className="mt-1 text-slate-700">{sc.MoTaNguyenNhan}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                    {isPending ? (
                      <>
                        <div className="flex flex-wrap items-center gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Mức tiền bồi thường duyệt (đ)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              value={compensationInputs[sc.MaSuCo] ?? ''}
                              onChange={(e) =>
                                setCompensationInputs((prev) => ({
                                  ...prev,
                                  [sc.MaSuCo]: e.target.value,
                                }))
                              }
                              className={`w-48 rounded-xl border px-3 py-2 text-sm font-bold focus:outline-none ${
                                overLimit
                                  ? 'border-rose-500 bg-rose-50 text-rose-700'
                                  : 'border-slate-300 bg-white text-slate-900'
                              }`}
                            />
                          </div>
                          {overLimit && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 mt-4">
                              <AlertTriangle className="h-4 w-4" />
                              Vượt trần 10x phí dịch vụ!
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={processingId === sc.MaSuCo}
                            onClick={() => handleDecision(sc, 'Từ chối')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="h-4 w-4" />
                            Từ chối
                          </button>
                          <button
                            type="button"
                            disabled={processingId === sc.MaSuCo || overLimit}
                            onClick={() => handleDecision(sc, 'Đã đền bù')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            {processingId === sc.MaSuCo
                              ? 'Đang xử lý...'
                              : 'Duyệt đền bù'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="w-full flex items-center justify-between text-sm">
                        <span className="text-slate-500">
                          Số tiền đã chốt xử lý:
                        </span>
                        <span className="text-base font-extrabold text-slate-900">
                          {formatCurrency(sc.MucTienBoiThuong)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: CẢNH BÁO ĐỒ TỒN QUÁ HẠN (6 MỐC) */}
      {activeTab === 'overdue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {OVERDUE_MILESTONES.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMilestoneFilter(m.key)}
                className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer ${
                  milestoneFilter === m.key
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Mã đơn</th>
                    <th className="px-4 py-3 font-semibold">Khách hàng</th>
                    <th className="px-4 py-3 font-semibold">Ngày gửi đồ</th>
                    <th className="px-4 py-3 font-semibold">Trạng thái đơn</th>
                    <th className="px-4 py-3 font-semibold text-right">Tổng tiền</th>
                    <th className="px-4 py-3 font-semibold text-right">Lưu tiệm</th>
                    <th className="px-4 py-3 font-semibold">Mốc cảnh báo</th>
                    <th className="px-4 py-3 font-semibold text-right">Nhắc khách</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOverdue.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                        Không có đơn tồn quá hạn nào trong mốc cảnh báo đã chọn.
                      </td>
                    </tr>
                  ) : (
                    filteredOverdue.map((o) => {
                      const days = Number(o.SoNgayLuuTiem || 0);
                      const isCharity = days >= 365;
                      const isCritical = days >= 150;
                      return (
                        <tr
                          key={o.MaDonGiat}
                          className={
                            isCharity
                              ? 'bg-rose-50/60'
                              : isCritical
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="px-4 py-3 font-mono text-xs font-bold text-blue-700">
                            {o.MaDonGiat}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-900">
                              {o.TenKhachHang}
                            </p>
                            <p className="text-xs text-slate-500">
                              {o.SoDienThoai || 'Khách vãng lai (Không SĐT)'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {formatDateTime(o.ThoiDiemTao)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
                                o.TrangThaiDon
                              )}`}
                            >
                              {o.TrangThaiDon}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-900">
                            {formatCurrency(o.TongTienDon)}
                          </td>
                          <td className="px-4 py-3 text-right font-extrabold text-rose-700">
                            {days} ngày
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                                isCharity
                                  ? 'bg-rose-100 text-rose-700 border-rose-200'
                                  : isCritical
                                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                                  : 'bg-sky-100 text-sky-800 border-sky-200'
                              }`}
                            >
                              {o.MocCanhBao}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {o.SoDienThoai ? (
                              <a
                                href={`tel:${o.SoDienThoai}`}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
                              >
                                <PhoneCall className="h-3.5 w-3.5" />
                                Gọi nhắc
                              </a>
                            ) : (
                              <span className="text-xs text-slate-400">
                                Không có SĐT
                              </span>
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
      )}
    </div>
  );
}
