import { useEffect, useMemo, useState } from 'react';
import { CreditCard, Download, Loader2, Printer } from 'lucide-react';
import {
  DEFAULT_PAGE_SIZE,
  TablePagination,
  TableSearchBar,
} from '../../components/TableControls';
import { downloadCsvEndpoint } from '../../utils/csvDownload';
import { formatCurrency, formatDate } from '../../utils/format';

export default function B2BStatementsTab({
  statements,
  loading,
  openStatementDetail,
  openPayStatement,
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [csvDownloadingId, setCsvDownloadingId] = useState('');
  const [csvError, setCsvError] = useState('');

  const handleExportCsv = async (maBangKe) => {
    setCsvError('');
    setCsvDownloadingId(maBangKe);
    try {
      await downloadCsvEndpoint(
        `/b2b/statements/${encodeURIComponent(maBangKe)}/export-csv`,
        `BangKe_${maBangKe}.csv`
      );
    } catch (err) {
      setCsvError(err?.message || 'Không thể xuất CSV bảng kê.');
    } finally {
      setCsvDownloadingId('');
    }
  };

  const filteredStatements = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return statements;
    return statements.filter((st) =>
      [st.MaBangKe, st.TenDonVi, st.SoHopDong, st.TrangThaiThanhToan]
        .some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [statements, search]);

  const totalPages = Math.max(1, Math.ceil(filteredStatements.length / DEFAULT_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedStatements = useMemo(() => {
    const start = (safePage - 1) * DEFAULT_PAGE_SIZE;
    return filteredStatements.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [filteredStatements, safePage]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  return (
    <div className="evo-card overflow-hidden">
      <TableSearchBar
        value={search}
        onChange={setSearch}
        placeholder="Tìm mã bảng kê, đối tác, số hợp đồng…"
        ariaLabel="Tìm bảng kê công nợ B2B"
        filteredCount={filteredStatements.length}
        totalCount={statements.length}
        unitLabel="bảng kê"
      />
      {csvError && (
        <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-danger-ink">
          {csvError}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Mã bảng kê</th>
              <th className="px-3 py-2.5">Đối tác</th>
              <th className="px-3 py-2.5">Kỳ đối soát</th>
              <th className="px-3 py-2.5">Hạn TT</th>
              <th className="px-3 py-2.5 text-right">Tổng phải thu</th>
              <th className="px-3 py-2.5">Trạng thái</th>
              <th className="px-3 py-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {loading && statements.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                  Đang tải danh sách bảng kê công nợ…
                </td>
              </tr>
            )}
            {pagedStatements.map((st) => (
              <tr key={st.MaBangKe} className="hover:bg-surface-subtle/60">
                <td className="px-3 py-2.5 font-mono text-xs font-bold text-primary">
                  {st.MaBangKe}
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-ink">{st.TenDonVi}</div>
                  <div className="text-xs text-slate-500">{st.SoHopDong}</div>
                </td>
                <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">
                  {formatDate(st.TuNgay)} – {formatDate(st.DenNgay)}
                </td>
                <td className="px-3 py-2.5 text-xs tabular-nums">
                  <div>{formatDate(st.HanThanhToan)}</div>
                  {Number(st.SoNgayQuaHan) > 0 && (
                    <div className="font-bold text-danger-ink">Quá hạn {st.SoNgayQuaHan} ngày</div>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ink">
                  {formatCurrency(st.TongPhaiThu)}
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                      st.TrangThaiThanhToan === 'Đã thanh toán'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                        : 'border-amber-300 bg-amber-50 text-amber-ink'
                    }`}
                  >
                    {st.TrangThaiThanhToan}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={csvDownloadingId === st.MaBangKe}
                      onClick={() => handleExportCsv(st.MaBangKe)}
                      className="evo-btn-secondary px-2.5 py-1 text-xs"
                    >
                      {csvDownloadingId === st.MaBangKe ? (
                        <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download aria-hidden="true" className="h-3.5 w-3.5" />
                      )}
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => openStatementDetail(st.MaBangKe)}
                      className="evo-btn-secondary px-2.5 py-1 text-xs"
                    >
                      <Printer aria-hidden="true" className="h-3.5 w-3.5" />
                      Chi tiết / In
                    </button>
                    {st.TrangThaiThanhToan !== 'Đã thanh toán' && (
                      <button
                        type="button"
                        onClick={() => openPayStatement(st)}
                        className="evo-btn-primary px-2.5 py-1 text-xs"
                      >
                        <CreditCard aria-hidden="true" className="h-3.5 w-3.5" />
                        Thu tiền
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && pagedStatements.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                  {search.trim() ? 'Không tìm thấy bảng kê công nợ phù hợp.' : 'Chưa có bảng kê công nợ.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePagination
        page={safePage}
        totalPages={totalPages}
        totalItems={filteredStatements.length}
        onPageChange={setPage}
        unitLabel="bảng kê"
      />
    </div>
  );
}
