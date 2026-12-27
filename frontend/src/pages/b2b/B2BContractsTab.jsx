import { useEffect, useMemo, useState } from 'react';
import { Clock, Edit3 } from 'lucide-react';
import {
  DEFAULT_PAGE_SIZE,
  TablePagination,
  TableSearchBar,
} from '../../components/TableControls';
import { formatCurrency } from '../../utils/format';

export default function B2BContractsTab({
  contracts,
  loading,
  isOwner,
  openEditContract,
  openCreateOrder,
  openCloseStatement,
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const filteredContracts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contracts;
    return contracts.filter((c) =>
      [c.SoHopDong, c.TenDonVi, c.LoaiDoiTac, c.SoDienThoaiLienHe, c.TrangThaiHopDong]
        .some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [contracts, search]);

  const totalPages = Math.max(1, Math.ceil(filteredContracts.length / DEFAULT_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedContracts = useMemo(() => {
    const start = (safePage - 1) * DEFAULT_PAGE_SIZE;
    return filteredContracts.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [filteredContracts, safePage]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  return (
    <div className="evo-card overflow-hidden">
      <TableSearchBar
        value={search}
        onChange={setSearch}
        placeholder="Tìm số HĐ, tên đơn vị, loại đối tác, SĐT…"
        ariaLabel="Tìm hợp đồng B2B"
        filteredCount={filteredContracts.length}
        totalCount={contracts.length}
        unitLabel="hợp đồng"
      />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Số HĐ</th>
              <th className="px-3 py-2.5">Đơn vị</th>
              <th className="px-3 py-2.5 text-right">Chiết khấu</th>
              <th className="px-3 py-2.5 text-right">Công nợ hiện tại</th>
              <th className="px-3 py-2.5 text-right">Hạn mức</th>
              <th className="px-3 py-2.5">Trạng thái</th>
              <th className="px-3 py-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {loading && contracts.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                  Đang tải danh sách hợp đồng B2B…
                </td>
              </tr>
            )}
            {pagedContracts.map((c) => (
              <tr key={c.MaHopDong} className="hover:bg-surface-subtle/60">
                <td className="px-3 py-2.5 font-mono text-xs font-bold text-primary">
                  {c.SoHopDong}
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-ink">{c.TenDonVi}</div>
                  <div className="text-xs text-slate-500">
                    {c.LoaiDoiTac} · {c.SoDienThoaiLienHe || '—'}
                  </div>
                  {(c.GioLayCoDinh || c.GioGiaoCoDinh) && (
                    <div
                      className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-ink tabular-nums"
                      title={
                        c.MaShipperMacDinh
                          ? `Shipper phụ trách mặc định: ${c.MaShipperMacDinh}`
                          : undefined
                      }
                    >
                      <Clock aria-hidden="true" className="h-3 w-3 shrink-0" />
                      {[
                        c.GioLayCoDinh ? `Lấy ${c.GioLayCoDinh}` : null,
                        c.GioGiaoCoDinh ? `Giao ${c.GioGiaoCoDinh}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-bold text-emerald-ink tabular-nums">
                  {Number(c.TyLeChietKhau || 0)}%
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  <div className="font-bold text-ink">{formatCurrency(c.TongCongNoHienTai)}</div>
                  <div className="text-[11px] text-slate-500">
                    {c.SoDonChuaChotKy || 0} đơn chưa chốt
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                  {formatCurrency(c.HanMucCongNo)}
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                      c.TrangThaiHopDong === 'Đang hiệu lực'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                        : 'border-slate-300 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {c.TrangThaiHopDong}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex flex-wrap justify-end gap-1.5">
                    {c.TrangThaiHopDong === 'Đang hiệu lực' && (
                      <button
                        type="button"
                        onClick={() => openCreateOrder(c)}
                        className="evo-btn-primary px-2.5 py-1 text-xs"
                      >
                        + Đơn B2B
                      </button>
                    )}
                    {isOwner && (
                      <>
                        <button
                          type="button"
                          onClick={() => openCloseStatement(c)}
                          className="evo-btn-secondary px-2.5 py-1 text-xs"
                        >
                          Chốt kỳ
                        </button>
                        <button
                          type="button"
                          aria-label={`Sửa hợp đồng ${c.SoHopDong}`}
                          title="Sửa hợp đồng"
                          onClick={() => openEditContract(c)}
                          className="evo-btn-secondary px-2 py-1 text-xs"
                        >
                          <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && pagedContracts.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                  {search.trim() ? 'Không tìm thấy hợp đồng B2B phù hợp.' : 'Chưa có hợp đồng B2B.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePagination
        page={safePage}
        totalPages={totalPages}
        totalItems={filteredContracts.length}
        onPageChange={setPage}
        unitLabel="hợp đồng"
      />
    </div>
  );
}
