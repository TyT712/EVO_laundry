import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  RefreshCw,
  Search,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { api } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';

export default function OwnerDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [reports, setReports] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [reportMode, setReportMode] = useState('day'); // 'day' | 'week' | 'month'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashData, reportList, customerList] = await Promise.all([
        api.get('/api/admin/dashboard'),
        api.get('/api/admin/reports/daily'),
        api.get('/api/customers'),
      ]);
      setDashboard(dashData || {});
      setReports(Array.isArray(reportList) ? reportList : []);
      setCustomers(Array.isArray(customerList) ? customerList : []);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu tổng quan Chủ tiệm.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const kpiCards = [
    {
      label: 'Doanh thu hôm nay',
      value: formatCurrency(dashboard?.DoanhThuHomNay ?? 0),
      sub: 'Tổng thu dịch vụ & giao nhận',
      to: '/owner/shifts',
      linkText: 'Xem đối soát ca',
      icon: TrendingUp,
      tone: 'border-sky-200 bg-sky-50/70 text-sky-700',
      iconTone: 'bg-sky-600 text-white',
    },
    {
      label: 'Đơn đang xử lý',
      value: `${dashboard?.SoDonDangXuLy ?? 0} đơn`,
      sub: 'Nhận đồ / Đang giặt / Chờ trả',
      to: '/pos',
      linkText: 'Mở danh sách đơn',
      icon: ClipboardList,
      tone: 'border-blue-200 bg-blue-50/70 text-blue-700',
      iconTone: 'bg-blue-700 text-white',
    },
    {
      label: 'Vật tư cảnh báo tồn',
      value: `${dashboard?.SoVatTuCanhBao ?? 0} loại`,
      sub: 'Chạm hoặc dưới mức tối thiểu',
      to: '/owner/inventory',
      linkText: 'Kiểm tra tồn kho',
      icon: Boxes,
      tone:
        Number(dashboard?.SoVatTuCanhBao ?? 0) > 0
          ? 'border-rose-200 bg-rose-50/70 text-rose-700'
          : 'border-slate-200 bg-white text-slate-700',
      iconTone:
        Number(dashboard?.SoVatTuCanhBao ?? 0) > 0
          ? 'bg-rose-600 text-white'
          : 'bg-slate-600 text-white',
    },
    {
      label: 'Đơn tồn quá hạn',
      value: `${dashboard?.SoDonQuaHan ?? 0} đơn`,
      sub: 'Từ mốc 10 ngày đến > 1 năm',
      to: '/owner/incidents?tab=overdue',
      linkText: 'Nhắc khách lấy đồ',
      icon: Clock,
      tone:
        Number(dashboard?.SoDonQuaHan ?? 0) > 0
          ? 'border-amber-200 bg-amber-50/70 text-amber-800'
          : 'border-slate-200 bg-white text-slate-700',
      iconTone:
        Number(dashboard?.SoDonQuaHan ?? 0) > 0
          ? 'bg-amber-600 text-white'
          : 'bg-slate-600 text-white',
    },
    {
      label: 'Phiếu nhập chờ duyệt',
      value: `${dashboard?.SoPhieuNhapChoDuyet ?? 0} phiếu`,
      sub: 'Duyệt để Trigger cộng tồn',
      to: '/owner/inventory',
      linkText: 'Phê duyệt nhập kho',
      icon: FileCheck2,
      tone:
        Number(dashboard?.SoPhieuNhapChoDuyet ?? 0) > 0
          ? 'border-indigo-200 bg-indigo-50/70 text-indigo-700'
          : 'border-slate-200 bg-white text-slate-700',
      iconTone:
        Number(dashboard?.SoPhieuNhapChoDuyet ?? 0) > 0
          ? 'bg-indigo-600 text-white'
          : 'bg-slate-600 text-white',
    },
    {
      label: 'Sự cố chờ duyệt',
      value: `${dashboard?.SoSuCoChoDuyet ?? 0} hồ sơ`,
      sub: 'Giới hạn bồi thường <= 10x phí DV',
      to: '/owner/incidents',
      linkText: 'Xét duyệt đền bù',
      icon: AlertTriangle,
      tone:
        Number(dashboard?.SoSuCoChoDuyet ?? 0) > 0
          ? 'border-rose-200 bg-rose-50/70 text-rose-700'
          : 'border-slate-200 bg-white text-slate-700',
      iconTone:
        Number(dashboard?.SoSuCoChoDuyet ?? 0) > 0
          ? 'bg-rose-600 text-white'
          : 'bg-slate-600 text-white',
    },
  ];

  // Gom nhóm dữ liệu báo cáo theo Ngày / Tuần / Tháng từ vw_BaoCaoTaiChinhTheoNgay
  const aggregatedReports = useMemo(() => {
    const source =
      reports.length > 0
        ? reports
        : Array.isArray(dashboard?.BaoCao14Ngay)
        ? dashboard.BaoCao14Ngay
        : [];

    if (reportMode === 'day') {
      return source.map((r) => ({
        key: String(r.NgayBaoCao),
        shortLabel: formatDate(r.NgayBaoCao).slice(0, 5),
        fullLabel: formatDate(r.NgayBaoCao),
        SoDonDaThanhToan: Number(r.SoDonDaThanhToan || 0),
        DoanhThuDichVu: Number(r.DoanhThuDichVu || 0),
        DoanhThuGiaoNhan: Number(r.DoanhThuGiaoNhan || 0),
        TongDoanhThu: Number(r.TongDoanhThu || 0),
        ChiPhiNhapVatTu: Number(r.ChiPhiNhapVatTu || 0),
        ChiPhiBoiThuong: Number(r.ChiPhiBoiThuong || 0),
        LoiNhuanThuan: Number(r.LoiNhuanThuan || 0),
      }));
    }

    const groups = new Map();
    const pad2 = (n) => String(n).padStart(2, '0');

    for (const r of source) {
      const d = new Date(r.NgayBaoCao);
      if (Number.isNaN(d.getTime())) continue;

      let key = '';
      let shortLabel = '';
      let fullLabel = '';

      if (reportMode === 'month') {
        const y = d.getUTCFullYear();
        const m = d.getUTCMonth() + 1;
        key = `${y}-${pad2(m)}`;
        shortLabel = `T${pad2(m)}/${y}`;
        fullLabel = `Tháng ${pad2(m)}/${y}`;
      } else {
        // Gom theo tuần (Thứ 2 -> Chủ nhật)
        const dayOfWeek = d.getUTCDay(); // 0=CN, 1=T2..6=T7
        const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMon));
        const sun = new Date(Date.UTC(mon.getUTCFullYear(), mon.getUTCMonth(), mon.getUTCDate() + 6));
        key = `${mon.getUTCFullYear()}-${pad2(mon.getUTCMonth() + 1)}-${pad2(mon.getUTCDate())}`;
        const monStr = `${pad2(mon.getUTCDate())}/${pad2(mon.getUTCMonth() + 1)}`;
        const sunStr = `${pad2(sun.getUTCDate())}/${pad2(sun.getUTCMonth() + 1)}`;
        shortLabel = `${monStr}-${sunStr}`;
        fullLabel = `Tuần ${monStr} – ${sunStr}/${sun.getUTCFullYear()}`;
      }

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          shortLabel,
          fullLabel,
          SoDonDaThanhToan: 0,
          DoanhThuDichVu: 0,
          DoanhThuGiaoNhan: 0,
          TongDoanhThu: 0,
          ChiPhiNhapVatTu: 0,
          ChiPhiBoiThuong: 0,
          LoiNhuanThuan: 0,
        });
      }

      const acc = groups.get(key);
      acc.SoDonDaThanhToan += Number(r.SoDonDaThanhToan || 0);
      acc.DoanhThuDichVu += Number(r.DoanhThuDichVu || 0);
      acc.DoanhThuGiaoNhan += Number(r.DoanhThuGiaoNhan || 0);
      acc.TongDoanhThu += Number(r.TongDoanhThu || 0);
      acc.ChiPhiNhapVatTu += Number(r.ChiPhiNhapVatTu || 0);
      acc.ChiPhiBoiThuong += Number(r.ChiPhiBoiThuong || 0);
      acc.LoiNhuanThuan += Number(r.LoiNhuanThuan || 0);
    }

    return Array.from(groups.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [reports, dashboard, reportMode]);

  // Dữ liệu vẽ biểu đồ (tối đa 30 mốc gần nhất theo chiều thời gian tăng dần)
  const chartData = useMemo(() => {
    const limit = reportMode === 'day' ? 30 : 12;
    return [...aggregatedReports.slice(0, limit)].reverse();
  }, [aggregatedReports, reportMode]);

  const maxChartAmount = useMemo(() => {
    if (chartData.length === 0) return 1;
    return Math.max(
      1,
      ...chartData.map((r) =>
        Math.max(
          Number(r.TongDoanhThu || 0),
          Number(r.ChiPhiNhapVatTu || 0) + Number(r.ChiPhiBoiThuong || 0)
        )
      )
    );
  }, [chartData]);

  const summaryTotals = useMemo(() => {
    return reports.reduce(
      (acc, r) => ({
        soDon: acc.soDon + Number(r.SoDonDaThanhToan || 0),
        dichVu: acc.dichVu + Number(r.DoanhThuDichVu || 0),
        giaoNhan: acc.giaoNhan + Number(r.DoanhThuGiaoNhan || 0),
        tongThu: acc.tongThu + Number(r.TongDoanhThu || 0),
        nhapVatTu: acc.nhapVatTu + Number(r.ChiPhiNhapVatTu || 0),
        boiThuong: acc.boiThuong + Number(r.ChiPhiBoiThuong || 0),
        loiNhuan: acc.loiNhuan + Number(r.LoiNhuanThuan || 0),
      }),
      {
        soDon: 0,
        dichVu: 0,
        giaoNhan: 0,
        tongThu: 0,
        nhapVatTu: 0,
        boiThuong: 0,
        loiNhuan: 0,
      }
    );
  }, [reports]);

  const filteredCustomers = useMemo(() => {
    const kw = customerSearch.trim().toLowerCase();
    if (!kw) return customers;
    return customers.filter(
      (c) =>
        String(c.MaKhachHang || '').toLowerCase().includes(kw) ||
        String(c.HoTen || '').toLowerCase().includes(kw) ||
        String(c.SoDienThoai || '').toLowerCase().includes(kw) ||
        String(c.DiaChi || '').toLowerCase().includes(kw)
    );
  }, [customers, customerSearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Tổng quan Điều hành & Báo cáo Tài chính
          </h1>
          <p className="text-sm text-slate-500">
            Theo dõi KPI vận hành theo thời gian thực, doanh thu – chi phí theo ngày và tệp khách hàng thân thiết.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          Làm mới
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* 6 Thẻ KPI nổi bật */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className={`group rounded-2xl border p-4 shadow-xs transition-shadow hover:shadow-md ${card.tone}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
                    {card.label}
                  </p>
                  <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                    {loading && !dashboard ? '...' : card.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">{card.sub}</p>
                </div>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs ${card.iconTone}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-900/10 flex items-center justify-between text-xs font-semibold">
                <span>{card.linkText}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Biểu đồ thanh trực quan Doanh thu vs Chi phí */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-sky-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Biểu đồ Doanh thu & Chi phí{' '}
                {reportMode === 'day'
                  ? 'theo Ngày (30 ngày gần nhất)'
                  : reportMode === 'week'
                  ? 'theo Tuần'
                  : 'theo Tháng'}
              </h2>
              <p className="text-xs text-slate-500">
                Nguồn: dbo.vw_BaoCaoTaiChinhTheoNgay
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Bộ chọn Theo ngày / Theo tuần / Theo tháng */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
              {[
                { id: 'day', label: 'Theo ngày' },
                { id: 'week', label: 'Theo tuần' },
                { id: 'month', label: 'Theo tháng' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setReportMode(m.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    reportMode === m.id
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs bg-sky-600" />
                Doanh thu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs bg-rose-400" />
                Chi phí
              </span>
            </div>
          </div>
        </div>

        {chartData.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Chưa có phát sinh doanh thu hoặc chi phí để vẽ biểu đồ.
          </p>
        ) : (
          <div className="overflow-x-auto pb-2">
            <div className="min-w-[540px] flex items-end gap-2 sm:gap-3 h-64 pt-8 px-2 border-b border-slate-200">
              {chartData.map((row) => {
                const rev = Number(row.TongDoanhThu || 0);
                const cost =
                  Number(row.ChiPhiNhapVatTu || 0) +
                  Number(row.ChiPhiBoiThuong || 0);
                const revPct = rev > 0 ? Math.max(6, Math.round((rev / maxChartAmount) * 100)) : 2;
                const costPct = cost > 0 ? Math.max(6, Math.round((cost / maxChartAmount) * 100)) : 2;
                return (
                  <div
                    key={row.key}
                    className="flex-1 min-w-[38px] flex flex-col items-center gap-1.5 h-full justify-end group"
                    title={`${row.fullLabel} | Thu: ${formatCurrency(rev)} | Chi: ${formatCurrency(cost)} | Lãi: ${formatCurrency(row.LoiNhuanThuan)}`}
                  >
                    {reportMode !== 'day' && (
                      <span className="text-[10px] font-bold text-emerald-700 whitespace-nowrap">
                        +{formatCurrency(row.LoiNhuanThuan)}
                      </span>
                    )}
                    <div className="w-full flex items-end justify-center gap-1 h-40">
                      <div
                        style={{ height: `${revPct}%` }}
                        className={`${
                          reportMode === 'day' ? 'w-2.5 sm:w-3.5' : 'w-6 sm:w-8'
                        } rounded-t-md bg-sky-600 transition-all group-hover:bg-blue-700`}
                      />
                      <div
                        style={{ height: `${costPct}%` }}
                        className={`${
                          reportMode === 'day' ? 'w-2.5 sm:w-3.5' : 'w-6 sm:w-8'
                        } rounded-t-md bg-rose-400 transition-all group-hover:bg-rose-600`}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                      {row.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bảng chi tiết Báo cáo Tài chính theo chế độ đang chọn */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h2 className="text-base font-bold text-slate-900">
            Báo cáo Tài chính Chi tiết{' '}
            {reportMode === 'day'
              ? `Theo ngày (${aggregatedReports.length} ngày)`
              : reportMode === 'week'
              ? `Theo tuần (${aggregatedReports.length} tuần)`
              : `Theo tháng (${aggregatedReports.length} tháng)`}
          </h2>
          <span className="text-xs font-semibold text-slate-600">
            Lợi nhuận thuần lũy kế:{' '}
            <strong
              className={
                summaryTotals.loiNhuan >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }
            >
              {formatCurrency(summaryTotals.loiNhuan)}
            </strong>
          </span>
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="px-4 py-3 font-semibold">
                  {reportMode === 'day'
                    ? 'Ngày báo cáo'
                    : reportMode === 'week'
                    ? 'Tuần báo cáo'
                    : 'Tháng báo cáo'}
                </th>
                <th className="px-4 py-3 font-semibold text-right">Số đơn đã thu</th>
                <th className="px-4 py-3 font-semibold text-right">DT Dịch vụ</th>
                <th className="px-4 py-3 font-semibold text-right">DT Giao nhận</th>
                <th className="px-4 py-3 font-semibold text-right">Tổng doanh thu</th>
                <th className="px-4 py-3 font-semibold text-right">Chi nhập vật tư</th>
                <th className="px-4 py-3 font-semibold text-right">Chi bồi thường</th>
                <th className="px-4 py-3 font-semibold text-right">Lợi nhuận thuần</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {aggregatedReports.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Chưa có dữ liệu báo cáo tài chính.
                  </td>
                </tr>
              ) : (
                aggregatedReports.map((r) => {
                  const profit = Number(r.LoiNhuanThuan || 0);
                  return (
                    <tr key={r.key} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {r.fullLabel}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700 tabular-nums">
                        {r.SoDonDaThanhToan}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-700 tabular-nums">
                        {formatCurrency(r.DoanhThuDichVu)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-700 tabular-nums">
                        {formatCurrency(r.DoanhThuGiaoNhan)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-blue-700 tabular-nums">
                        {formatCurrency(r.TongDoanhThu)}
                      </td>
                      <td className="px-4 py-3 text-right text-rose-600 tabular-nums">
                        {formatCurrency(r.ChiPhiNhapVatTu)}
                      </td>
                      <td className="px-4 py-3 text-right text-rose-600 tabular-nums">
                        {formatCurrency(r.ChiPhiBoiThuong)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-extrabold tabular-nums ${
                          profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {profit > 0 ? '+' : ''}
                        {formatCurrency(profit)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {reports.length > 0 && (
              <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                <tr>
                  <td className="px-4 py-3">Tổng cộng</td>
                  <td className="px-4 py-3 text-right">{summaryTotals.soDon}</td>
                  <td className="px-4 py-3 text-right">
                    {formatCurrency(summaryTotals.dichVu)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatCurrency(summaryTotals.giaoNhan)}
                  </td>
                  <td className="px-4 py-3 text-right text-blue-700">
                    {formatCurrency(summaryTotals.tongThu)}
                  </td>
                  <td className="px-4 py-3 text-right text-rose-600">
                    {formatCurrency(summaryTotals.nhapVatTu)}
                  </td>
                  <td className="px-4 py-3 text-right text-rose-600">
                    {formatCurrency(summaryTotals.boiThuong)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right ${
                      summaryTotals.loiNhuan >= 0
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {formatCurrency(summaryTotals.loiNhuan)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Danh sách khách hàng & tổng số đơn đã gửi */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-sky-600" />
            <h2 className="text-base font-bold text-slate-900">
              Danh sách Khách hàng & Tổng số đơn đã gửi ({filteredCustomers.length})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                name="dashboardCustomerSearch"
                autoComplete="off"
                aria-label="Tìm kiếm khách hàng theo tên, SĐT hoặc mã khách"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Tìm tên, SĐT, mã khách…"
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/25"
              />
            </div>
            <Link
              to="/owner/customers"
              className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
            >
              Quản lý chi tiết
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã KH</th>
                <th className="px-4 py-3 font-semibold">Họ tên khách hàng</th>
                <th className="px-4 py-3 font-semibold">Số điện thoại</th>
                <th className="px-4 py-3 font-semibold">Địa chỉ</th>
                <th className="px-4 py-3 font-semibold text-right">Tổng đơn đã gửi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Không có khách hàng nào khớp điều kiện tìm kiếm.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => (
                  <tr key={c.MaKhachHang} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                      {c.MaKhachHang}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <UserCheck className="h-4 w-4 text-sky-600 shrink-0" />
                        <span>{c.HoTen}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {c.SoDienThoai ? (
                        <span className="font-semibold text-slate-800">
                          {c.SoDienThoai}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                          Khách vãng lai
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {c.DiaChi || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                        <CheckCircle2 className="h-3 w-3" />
                        {c.SoDonDaGui ?? 0} đơn
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
