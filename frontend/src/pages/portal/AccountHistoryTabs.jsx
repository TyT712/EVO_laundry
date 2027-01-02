import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Download, FileText, Loader2, RotateCcw } from 'lucide-react';
import StatusBanner from '../../components/StatusBanner';
import { downloadCsvEndpoint } from '../../utils/csvDownload';
import { formatCurrency, formatDate, getHueDateString, getOrderStatusBadge } from '../../utils/format';

const PAGE_SIZE = 12;
const isFinished = (item) => ['Đã trả hàng', 'Đã hủy'].includes(item.TrangThaiDon);

function getStatementStatusBadge(item, todayYmd) {
  const status = String(item.TrangThaiThanhToan || '').trim();
  const isOverdue =
    status === 'Quá hạn' ||
    (status !== 'Đã thanh toán' &&
      Number(item.ConNo) > 0 &&
      item.HanThanhToan &&
      String(item.HanThanhToan).slice(0, 10) < todayYmd);

  if (status === 'Đã thanh toán') {
    return { label: status, cls: 'border-emerald-200 bg-emerald-50 text-emerald-ink' };
  }
  if (isOverdue) {
    return { label: status === 'Quá hạn' ? status : 'Quá hạn', cls: 'border-rose-200 bg-rose-50 text-danger-ink' };
  }
  return {
    label: status || 'Chưa thanh toán',
    cls: 'border-amber-200 bg-amber-50 text-amber-ink',
  };
}

export function AccountOrdersTab({ orders, trackingPath, completed, setCompleted }) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const finished = orders.filter(isFinished);
  const active = orders.filter((item) => !isFinished(item));
  const visible = completed ? finished : active;
  const displayed = visible.slice(0, visibleCount);
  const remainingCount = visible.length - displayed.length;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [completed]);

  return <section aria-label="Đơn giặt của tôi" className="space-y-3">
    <div role="group" aria-label="Lọc đơn giặt" className="inline-flex flex-wrap gap-1.5 rounded-xl border border-border-soft bg-surface-subtle p-1">
      {[[false, 'Đang xử lý', active.length], [true, 'Hoàn tất', finished.length]].map(([value, label, count]) =>
        <button key={label} type="button" aria-pressed={completed === value}
          className={`min-h-11 cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${completed === value ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-primary-soft hover:text-primary'}`}
          onClick={() => {
            setCompleted(value);
            setVisibleCount(PAGE_SIZE);
          }}>{label} <span className="font-data">({count})</span></button>)}
    </div>
    {!visible.length && <p className="evo-card p-5 text-sm text-muted-foreground">Chưa có đơn trong nhóm này.</p>}
    {displayed.map((item) => {
      const tone = item.TrangThaiDon === 'Đã trả hàng'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-ink'
        : getOrderStatusBadge(item.TrangThaiDon);
      const canReorder = Array.isArray(item.services) && item.services.length > 0;
      return <article key={item.MaDonGiat} className="evo-card min-w-0 space-y-3 p-4 sm:p-5">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-data font-bold">{item.MaDonGiat}</h2>
          <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${tone}`}>{item.TrangThaiDon}</span>
        </header>
        <dl className="grid grid-cols-1 gap-3 rounded-xl border border-border-soft bg-surface-subtle p-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">Ngày tạo</dt><dd className="mt-1 font-data font-semibold whitespace-nowrap">{formatDate(item.ThoiDiemTao)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Tổng thanh toán</dt><dd className="mt-1 font-data font-bold whitespace-nowrap">{formatCurrency(item.TongTienThanhToan)}</dd></div>
        </dl>
        {item.SoNgayLuuTiem >= 10 && <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-ink">
          <AlertTriangle className="mt-0.5 shrink-0" size={16} aria-hidden="true" />
          <span>Đã lưu kho <strong className="font-data">{item.SoNgayLuuTiem}</strong> ngày{item.MocCanhBao && ` · ${item.MocCanhBao}`}</span>
        </p>}
        <div className="flex flex-wrap gap-2">
          {item.MaTraCuu && <Link className="evo-btn-secondary min-h-11" to={trackingPath(item.MaTraCuu)}>Xem tiến độ</Link>}
          {canReorder && (
            <Link className="evo-btn-primary min-h-11" to="/book" state={{ services: item.services }}>
              <RotateCcw size={15} aria-hidden="true" />Đặt lại nhanh
            </Link>
          )}
        </div>
      </article>;
    })}
    {remainingCount > 0 && <div className="flex justify-center pt-1">
      <button type="button" className="evo-btn-secondary min-h-11" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
        Xem thêm (còn {remainingCount} đơn)
      </button>
    </div>}
  </section>;
}

export function AccountB2bTab({ b2b, busy, loadingStatementId = '', statementError = '', onStatement }) {
  const [csvDownloadingId, setCsvDownloadingId] = useState('');
  const [csvError, setCsvError] = useState('');
  const contracts = b2b.contracts || [];
  const statementsSummary = b2b.statementsSummary || [];
  const todayYmd = getHueDateString();

  const handleExportStatementCsv = async (maBangKe) => {
    setCsvError('');
    setCsvDownloadingId(maBangKe);
    try {
      const token =
        typeof localStorage !== 'undefined'
          ? localStorage.getItem('evo_customer_token') || undefined
          : undefined;
      await downloadCsvEndpoint(
        `/portal/me/b2b/statements/${encodeURIComponent(maBangKe)}/export-csv`,
        `BangKe_${maBangKe}.csv`,
        { token }
      );
    } catch (err) {
      setCsvError(err?.message || 'Không thể xuất CSV bảng kê.');
    } finally {
      setCsvDownloadingId('');
    }
  };

  return <section aria-label="Doanh nghiệp B2B" className="space-y-3">
    {!contracts.length && <p className="evo-card p-5 text-sm text-muted-foreground">Chưa có hợp đồng doanh nghiệp nào.</p>}
    {contracts.map((contract) => {
      const limit = Number(contract.HanMucCongNo) || 0;
      const debt = Number(contract.TongCongNoHienTai) || 0;
      const percent = limit > 0 ? Math.max(0, Math.round(debt / limit * 100)) : null;
      return <article key={contract.MaHopDong} className="evo-card min-w-0 space-y-3 p-4 sm:p-5">
        <h2 dir="auto" className="min-w-0 font-bold wrap-break-word">{contract.TenDonVi} · <span className="font-data">{contract.SoHopDong}</span></h2>
        <p className="text-sm text-muted-foreground">{contract.TrangThaiHopDong} · <span className="font-data">{formatDate(contract.NgayBatDau)} – {formatDate(contract.NgayKetThuc)}</span></p>
        <div className="space-y-2 rounded-xl border border-border-soft bg-surface-subtle p-3">
          <div className="flex flex-wrap justify-between gap-1 text-sm">
            <p>Dư nợ / Hạn mức <strong className="font-data">{formatCurrency(debt)} / {formatCurrency(limit)}</strong></p>
            {percent !== null && <p className={`font-data font-bold ${debt > limit ? 'text-danger-ink' : 'text-primary'}`}>{percent}%</p>}
          </div>
          <progress aria-label="Tỷ lệ sử dụng hạn mức công nợ" className={`block h-2 w-full appearance-none overflow-hidden rounded-full bg-border-subtle [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full ${debt > limit ? '[&::-moz-progress-bar]:bg-danger-ink [&::-webkit-progress-value]:bg-danger-ink' : '[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary'}`}
            value={Math.min(100, percent ?? (debt > 0 ? 100 : 0))} max={100} />
        </div>
      </article>;
    })}

    <h2 className="pt-2 text-lg font-extrabold">Bảng kê đối soát</h2>
    <StatusBanner type="error" message={statementError} />
    <StatusBanner type="error" message={csvError} />
    {!statementsSummary.length && <p className="evo-card p-5 text-sm text-muted-foreground">Chưa có bảng kê.</p>}
    {statementsSummary.map((item) => {
      const badge = getStatementStatusBadge(item, todayYmd);
      const isOpening = loadingStatementId === item.MaBangKe;
      return (
        <article className="evo-card flex min-w-0 flex-wrap items-center justify-between gap-3 p-4 sm:p-5" key={item.MaBangKe}>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 dir="auto" className="min-w-0 font-bold wrap-break-word">
                <span className="font-data">{item.MaBangKe}</span> · {item.TenDonVi}
              </h3>
              <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge.cls}`}>
                {badge.label}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Kỳ <span className="font-data">{formatDate(item.TuNgay)} – {formatDate(item.DenNgay)}</span>
              {item.HanThanhToan && (
                <> · Hạn TT <strong className="font-data text-ink whitespace-nowrap">{formatDate(item.HanThanhToan)}</strong></>
              )}
              {' · '}Còn nợ <strong className="font-data text-ink whitespace-nowrap">{formatCurrency(item.ConNo)}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="evo-btn-secondary min-h-11 shrink-0"
              disabled={busy || Boolean(loadingStatementId)}
              onClick={() => onStatement(item)}
            >
              {isOpening ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}
              {isOpening ? 'Đang mở…' : 'Xem bảng kê'}
            </button>
            <button
              type="button"
              className="evo-btn-secondary min-h-11 shrink-0"
              disabled={csvDownloadingId === item.MaBangKe}
              onClick={() => handleExportStatementCsv(item.MaBangKe)}
            >
              {csvDownloadingId === item.MaBangKe ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <Download size={16} aria-hidden="true" />
              )}
              {csvDownloadingId === item.MaBangKe ? 'Đang xuất…' : 'Xuất CSV'}
            </button>
          </div>
        </article>
      );
    })}
  </section>;
}
