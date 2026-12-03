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
import ConfirmDialog from '../../components/ConfirmDialog';
import MoneyInput from '../../components/MoneyInput';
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
  const [confirmDecision, setConfirmDecision] = useState(null);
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

  const requestDecision = (incident, trangThaiMoi) => {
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
    setError('');
    setConfirmDecision({
      incident,
      trangThaiMoi,
      amount: trangThaiMoi === 'Từ chối' ? 0 : amount,
      maxCap,
    });
  };

  const handleDecision = async (incident, trangThaiMoi, fixedAmount) => {
    const amount = fixedAmount ?? 0;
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
      setConfirmDecision(null);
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
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Xét duyệt Bồi thường & Cảnh báo Đồ quá hạn
          </h1>
          <p className="text-sm text-slate-600">
            Phê duyệt bồi thường sự cố (tối đa 10x tiền dịch vụ) và theo dõi 6 mốc nhắc khách hàng lấy đồ lưu tiệm lâu ngày.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="evo-btn-secondary px-3.5 py-2 text-sm"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Làm mới
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-danger-ink"
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-ink flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {success}
        </div>
      )}

      {/* 2 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3">
        <button
          type="button"
          aria-pressed={activeTab === 'incidents'}
          onClick={() => switchTab('incidents')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            activeTab === 'incidents'
              ? 'bg-primary text-white shadow-xs'
              : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
          }`}
        >
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          Hồ sơ Sự cố Bồi thường ({incidents.length})
          {pendingIncidentsCount > 0 && (
            <span className="rounded-full bg-danger-ink px-2 py-0.5 text-xs font-bold text-white tabular-nums">
              {pendingIncidentsCount} chờ
            </span>
          )}
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'overdue'}
          onClick={() => switchTab('overdue')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            activeTab === 'overdue'
              ? 'bg-primary text-white shadow-xs'
              : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
          }`}
        >
          <Clock className="h-4 w-4" aria-hidden="true" />
          Cảnh báo Đồ tồn quá hạn ({overdueOrders.length})
        </button>
      </div>

      {/* TAB 1: HỒ SƠ SỰ CỐ BỒI THƯỜNG */}
      {activeTab === 'incidents' && (
        <div className="space-y-4">
          {incidents.length === 0 ? (
            <div className="evo-card p-10 text-center text-sm text-slate-600">
              {loading ? 'Đang tải hồ sơ sự cố…' : 'Chưa có hồ sơ sự cố bồi thường nào.'}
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
                    isPending ? 'border-amber-300' : 'border-border-subtle'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-soft pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-base font-extrabold text-primary">
                          {sc.MaSuCo}
                        </span>
                        <span className="rounded-lg bg-surface-subtle border border-border-subtle px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                          Đơn: {sc.MaDonGiat}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                            sc.TrangThaiXuLy === 'Đã đền bù'
                              ? 'bg-emerald-50 text-emerald-ink border-emerald-200'
                              : sc.TrangThaiXuLy === 'Từ chối'
                              ? 'bg-rose-50 text-danger-ink border-rose-200'
                              : 'bg-amber-50 text-amber-ink border-amber-200'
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
                        • SĐT: {sc.SoDienThoaiKhach || 'Khách vãng lai (chưa có SĐT)'} • Ghi nhận:{' '}
                        {formatDateTime(sc.ThoiDiemGhiNhan)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-slate-600">
                        Phí dịch vụ đơn • Trần 10x tối đa
                      </p>
                      <p className="text-base font-bold text-slate-800 tabular-nums">
                        {formatCurrency(sc.TongTienDichVu)} •{' '}
                        <span className="text-danger-ink">
                          Tối đa {formatCurrency(maxCap)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div className="rounded-xl bg-surface-subtle p-3.5 border border-border-subtle">
                      <p className="text-xs font-semibold uppercase text-slate-600">
                        Hạng mục hư hỏng / thất lạc
                      </p>
                      <p className="mt-1 font-bold text-slate-900">
                        {sc.HangMucHuHong}
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-subtle p-3.5 border border-border-subtle">
                      <p className="text-xs font-semibold uppercase text-slate-600">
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
                            <label
                              htmlFor={`comp-${sc.MaSuCo}`}
                              className="block text-xs font-semibold text-slate-700 mb-1"
                            >
                              Mức tiền bồi thường duyệt (đ)
                            </label>
                            <MoneyInput
                              id={`comp-${sc.MaSuCo}`}
                              name={`comp-${sc.MaSuCo}`}
                              value={compensationInputs[sc.MaSuCo] ?? ''}
                              onChange={(val) =>
                                setCompensationInputs((prev) => ({
                                  ...prev,
                                  [sc.MaSuCo]: val,
                                }))
                              }
                              aria-invalid={overLimit}
                              className={`w-48 rounded-xl border px-3 py-2 text-base sm:text-sm font-bold font-data tabular-nums focus-visible:outline-none focus-visible:ring-2 ${
                                overLimit
                                  ? 'border-danger-ink bg-rose-50 text-danger-ink focus-visible:ring-danger-ink'
                                  : 'border-slate-300 bg-white text-ink focus-visible:ring-primary'
                              }`}
                            />
                          </div>
                          {overLimit && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger-ink mt-4">
                              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                              Vượt trần 10x phí dịch vụ!
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={processingId === sc.MaSuCo}
                            onClick={() => requestDecision(sc, 'Từ chối')}
                            className="evo-btn-danger px-3.5 py-2 text-sm"
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            Từ chối
                          </button>
                          <button
                            type="button"
                            disabled={processingId === sc.MaSuCo || overLimit}
                            onClick={() => requestDecision(sc, 'Đã đền bù')}
                            className="evo-btn-primary px-4 py-2 text-sm"
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            {processingId === sc.MaSuCo
                              ? 'Đang xử lý…'
                              : 'Duyệt đền bù'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="w-full flex items-center justify-between text-sm">
                        <span className="text-slate-600">
                          Số tiền đã chốt xử lý:
                        </span>
                        <span className="text-base font-extrabold text-ink tabular-nums">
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
                aria-pressed={milestoneFilter === m.key}
                onClick={() => setMilestoneFilter(m.key)}
                className={`min-h-[36px] rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  milestoneFilter === m.key
                    ? 'bg-primary text-white shadow-xs'
                    : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="evo-card overflow-hidden">
            <div
              tabIndex={0}
              role="region"
              aria-label="Bảng cảnh báo đồ tồn quá hạn"
              className="overflow-x-auto"
            >
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mã đơn</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Khách hàng</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Ngày gửi đồ</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái đơn</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Tổng tiền</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Lưu tiệm</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mốc cảnh báo</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Nhắc khách</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {filteredOverdue.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-600">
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
                              ? 'bg-rose-50/70'
                              : isCritical
                              ? 'bg-amber-50/50'
                              : 'hover:bg-surface-subtle'
                          }
                        >
                          <td className="px-4 py-3 font-mono text-xs font-bold text-primary whitespace-nowrap">
                            {o.MaDonGiat}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-900">
                              {o.TenKhachHang}
                            </p>
                            <p className="text-xs text-slate-600">
                              {o.SoDienThoai || 'Khách vãng lai (chưa có SĐT)'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateTime(o.ThoiDiemTao)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
                                o.TrangThaiDon
                              )}`}
                            >
                              {o.TrangThaiDon}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatCurrency(o.TongTienDon)}
                          </td>
                          <td className="px-4 py-3 text-right font-extrabold text-danger-ink tabular-nums whitespace-nowrap">
                            {days} ngày
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                                isCharity
                                  ? 'bg-rose-50 text-danger-ink border-rose-200'
                                  : isCritical
                                  ? 'bg-amber-50 text-amber-ink border-amber-200'
                                  : 'bg-sky-50 text-primary border-sky-200'
                              }`}
                            >
                              {o.MocCanhBao}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {o.SoDienThoai ? (
                              <a
                                href={`tel:${o.SoDienThoai}`}
                                className="evo-btn-primary min-h-[32px] px-3 py-1.5 text-xs"
                              >
                                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                                Gọi nhắc
                              </a>
                            ) : (
                              <span className="text-xs text-slate-600">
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

      <ConfirmDialog
        open={Boolean(confirmDecision)}
        onClose={() => setConfirmDecision(null)}
        onConfirm={() =>
          confirmDecision &&
          handleDecision(
            confirmDecision.incident,
            confirmDecision.trangThaiMoi,
            confirmDecision.amount
          )
        }
        title={
          confirmDecision?.trangThaiMoi === 'Từ chối'
            ? 'Xác nhận Từ chối bồi thường'
            : 'Xác nhận Duyệt chi bồi thường'
        }
        description={
          confirmDecision?.trangThaiMoi === 'Từ chối'
            ? 'Hồ sơ sự cố sẽ chuyển sang trạng thái Từ chối với mức đền bù 0đ.'
            : 'Khoản tiền bồi thường được duyệt sẽ ghi nhận vào báo cáo tài chính của cửa hàng.'
        }
        variant={confirmDecision?.trangThaiMoi === 'Từ chối' ? 'danger' : 'primary'}
        confirmLabel={
          confirmDecision?.trangThaiMoi === 'Từ chối'
            ? 'Xác nhận từ chối'
            : 'Xác nhận duyệt đền bù'
        }
        loading={Boolean(
          confirmDecision && processingId === confirmDecision.incident.MaSuCo
        )}
        details={
          confirmDecision
            ? [
                {
                  label: 'Mã sự cố / Đơn giặt',
                  value: `${confirmDecision.incident.MaSuCo} • ${confirmDecision.incident.MaDonGiat}`,
                },
                {
                  label: 'Khách hàng',
                  value: confirmDecision.incident.TenKhachHang,
                },
                {
                  label: 'Hạng mục sự cố',
                  value: confirmDecision.incident.HangMucHuHong,
                },
                {
                  label: 'Số tiền bồi thường',
                  value: formatCurrency(confirmDecision.amount),
                  tone:
                    confirmDecision.trangThaiMoi === 'Từ chối'
                      ? 'danger'
                      : 'emerald',
                },
              ]
            : []
        }
      />
    </div>
  );
}
