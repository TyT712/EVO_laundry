import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  DollarSign,
  LayoutDashboard,
  Package,
  RefreshCw,
  ShoppingBag,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../../api/client';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format';

export default function OwnerDashboardPage() {
  const [kpi, setKpi] = useState(null);
  const [daily, setDaily] = useState([]);
  const [pendingImports, setPendingImports] = useState([]);
  const [pendingIncidents, setPendingIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [banner, setBanner] = useState({ type: '', message: '' });

  const loadData = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const [dashRes, dailyRes, impRes, incRes] = await Promise.all([
        api.get('/admin/dashboard', { forceRefresh: force }),
        api.get('/admin/reports/daily', { forceRefresh: force }),
        api.get('/inventory/imports', {
          params: { paged: 1, status: 'Chờ duyệt', limit: 10 },
          forceRefresh: force,
        }),
        api.get('/incidents', { params: { status: 'Chờ duyệt', limit: 10 }, forceRefresh: force }),
      ]);
      setKpi(dashRes || {});
      setDaily((dailyRes || []).slice(0, 14));
      setPendingImports(impRes?.items || []);
      setPendingIncidents(incRes || []);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const handleImportAction = async (maPhieuNhap, action) => {
    setBusyId(maPhieuNhap);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/inventory/imports/${maPhieuNhap}/${action}`);
      setBanner({
        type: 'success',
        message: `${action === 'approve' ? 'Đã duyệt' : 'Đã hủy'} phiếu nhập ${maPhieuNhap}.`,
      });
      await loadData(true);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusyId('');
    }
  };

  const handleIncidentAction = async (sc, trangThaiMoi) => {
    setBusyId(sc.MaSuCo);
    setBanner({ type: '', message: '' });
    try {
      await api.patch(`/incidents/${sc.MaSuCo}`, {
        trangThaiMoi,
        mucTienBoiThuong: Number(sc.MucTienBoiThuong || 0),
      });
      setBanner({
        type: 'success',
        message: `Đã cập nhật sự cố ${sc.MaSuCo} → ${trangThaiMoi}.`,
      });
      await loadData(true);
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
          <LayoutDashboard aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Tổng quan vận hành</h1>
        </div>
        <button
          type="button"
          onClick={() => loadData(true)}
          className="evo-btn-secondary px-3 py-2 text-xs"
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Làm mới
        </button>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="evo-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Doanh thu hôm nay</span>
            <DollarSign aria-hidden="true" className="h-4 w-4 text-emerald-ink" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-ink tabular-nums">
            {formatCurrency(kpi?.DoanhThuHomNay)}
          </p>
        </div>

        <Link to="/pos" className="evo-card p-4 transition hover:border-primary/50">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Đơn đang xử lý</span>
            <ShoppingBag aria-hidden="true" className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-primary tabular-nums">
            {kpi?.SoDonDangXuLy ?? 0}
          </p>
        </Link>

        <Link to="/owner/inventory" className="evo-card p-4 transition hover:border-amber-400">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Vật tư cảnh báo</span>
            <Package aria-hidden="true" className="h-4 w-4 text-amber-ink" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-ink tabular-nums">
            {kpi?.SoVatTuCanhBao ?? 0}
          </p>
        </Link>

        <Link to="/owner/incidents" className="evo-card p-4 transition hover:border-rose-400">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Đồ tồn quá hạn</span>
            <Archive aria-hidden="true" className="h-4 w-4 text-danger-ink" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-danger-ink tabular-nums">
            {kpi?.SoDonQuaHan ?? 0}
          </p>
        </Link>
      </div>

      {(pendingImports.length > 0 || pendingIncidents.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="evo-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink">
                Phiếu nhập chờ duyệt ({pendingImports.length})
              </h2>
              <Link to="/owner/inventory" className="text-xs font-bold text-primary hover:underline">
                Xem tất cả
              </Link>
            </div>
            <div className="divide-y divide-border-subtle">
              {pendingImports.map((pn) => (
                <div key={pn.MaPhieuNhap} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-primary">{pn.MaPhieuNhap}</div>
                    <div className="text-xs font-semibold text-ink truncate">
                      {pn.TenNhaCungCap} · {formatCurrency(pn.TongTienPhieuNhap)}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {formatDateTime(pn.ThoiDiemNhap)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === pn.MaPhieuNhap}
                      onClick={() => handleImportAction(pn.MaPhieuNhap, 'approve')}
                      className="evo-btn-primary px-2.5 py-1 text-xs"
                    >
                      <Check aria-hidden="true" className="h-3.5 w-3.5" />
                      Duyệt
                    </button>
                    <button
                      type="button"
                      disabled={busyId === pn.MaPhieuNhap}
                      onClick={() => handleImportAction(pn.MaPhieuNhap, 'cancel')}
                      className="evo-btn-secondary px-2 py-1 text-xs text-danger-ink"
                    >
                      <X aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {pendingImports.length === 0 && (
                <p className="py-4 text-center text-xs text-slate-500">Không có phiếu chờ duyệt.</p>
              )}
            </div>
          </div>

          <div className="evo-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
                <AlertTriangle aria-hidden="true" className="h-4 w-4 text-amber-ink" />
                Sự cố chờ duyệt ({pendingIncidents.length})
              </h2>
              <Link to="/owner/incidents" className="text-xs font-bold text-primary hover:underline">
                Xem tất cả
              </Link>
            </div>
            <div className="divide-y divide-border-subtle">
              {pendingIncidents.map((sc) => (
                <div key={sc.MaSuCo} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-primary">
                      {sc.MaSuCo} · {sc.MaDonGiat}
                    </div>
                    <div className="text-xs font-semibold text-ink truncate">
                      {sc.HangMucHuHong} — {formatCurrency(sc.MucTienBoiThuong)}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{sc.TenKhachHang}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === sc.MaSuCo}
                      onClick={() => handleIncidentAction(sc, 'Đã duyệt')}
                      className="evo-btn-primary px-2.5 py-1 text-xs"
                    >
                      Duyệt
                    </button>
                    <button
                      type="button"
                      disabled={busyId === sc.MaSuCo}
                      onClick={() => handleIncidentAction(sc, 'Từ chối')}
                      className="evo-btn-secondary px-2 py-1 text-xs text-danger-ink"
                    >
                      Từ chối
                    </button>
                  </div>
                </div>
              ))}
              {pendingIncidents.length === 0 && (
                <p className="py-4 text-center text-xs text-slate-500">Không có sự cố chờ duyệt.</p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="evo-card overflow-hidden">
        <div className="border-b border-border-subtle bg-surface-subtle px-4 py-3">
          <h2 className="text-sm font-extrabold text-ink">Báo cáo doanh thu 14 ngày gần nhất</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Ngày</th>
                <th className="px-3 py-2.5 text-right">Đơn B2C</th>
                <th className="px-3 py-2.5 text-right">DT B2C</th>
                <th className="px-3 py-2.5 text-right">DT B2B</th>
                <th className="px-3 py-2.5 text-right">Lưu kho / TL</th>
                <th className="px-3 py-2.5 text-right">Tổng thu</th>
                <th className="px-3 py-2.5 text-right">Chi vật tư & SC</th>
                <th className="px-3 py-2.5 text-right">Lợi nhuận thuần</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {daily.map((d) => (
                <tr key={d.NgayBaoCao} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-semibold tabular-nums">
                    {formatDate(d.NgayBaoCao)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{d.SoDonDaThanhToan || 0}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatCurrency(d.DoanhThuB2C)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatCurrency(d.DoanhThuB2B)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatCurrency(
                      Number(d.DoanhThuLuuKho || 0) + Number(d.DoanhThuThanhLy || 0)
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-ink tabular-nums">
                    {formatCurrency(d.TongDoanhThu)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">
                    {formatCurrency(
                      Number(d.ChiPhiNhapVatTu || 0) + Number(d.ChiPhiBoiThuong || 0)
                    )}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                      Number(d.LoiNhuanThuan) >= 0 ? 'text-emerald-ink' : 'text-danger-ink'
                    }`}
                  >
                    {formatCurrency(d.LoiNhuanThuan)}
                  </td>
                </tr>
              ))}
              {!loading && daily.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có dữ liệu báo cáo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
