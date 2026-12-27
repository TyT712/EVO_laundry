import { useEffect, useMemo, useState } from 'react';
import { CreditCard, Settings2, Trash2 } from 'lucide-react';
import {
  DEFAULT_PAGE_SIZE,
  TablePagination,
  TableSearchBar,
} from '../../../components/TableControls';
import { formatCurrency, formatDate, formatDateTime } from '../../../utils/format';

export function FinancePanels({
  tab,
  year,
  month,
  pnl,
  expenses,
  attendance,
  payroll,
  salaryConfigs,
  loading,
  busyExpenseId = '',
  onRequestDeleteExpense,
  openPaySalary,
  openSalaryConfig,
}) {
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expensePage, setExpensePage] = useState(1);

  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendancePage, setAttendancePage] = useState(1);

  const filteredExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase();
    if (!q) return expenses;
    return expenses.filter((ex) =>
      [ex.NhomChiPhi, ex.TenKhoanChi, ex.SoChungTu, ex.GhiChu, ex.PhuongThucChi]
        .some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [expenses, expenseSearch]);

  const expenseTotalPages = Math.max(1, Math.ceil(filteredExpenses.length / DEFAULT_PAGE_SIZE));
  const safeExpensePage = Math.min(expensePage, expenseTotalPages);
  const pagedExpenses = useMemo(() => {
    const start = (safeExpensePage - 1) * DEFAULT_PAGE_SIZE;
    return filteredExpenses.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [filteredExpenses, safeExpensePage]);

  const filteredAttendance = useMemo(() => {
    const q = attendanceSearch.trim().toLowerCase();
    if (!q) return attendance;
    return attendance.filter((a) =>
      [a.TenNhanVien, a.VaiTro, a.TenCa, a.TrangThaiCong, a.NgayLamViec]
        .some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [attendance, attendanceSearch]);

  const attendanceTotalPages = Math.max(1, Math.ceil(filteredAttendance.length / DEFAULT_PAGE_SIZE));
  const safeAttendancePage = Math.min(attendancePage, attendanceTotalPages);
  const pagedAttendance = useMemo(() => {
    const start = (safeAttendancePage - 1) * DEFAULT_PAGE_SIZE;
    return filteredAttendance.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [filteredAttendance, safeAttendancePage]);

  useEffect(() => {
    setExpensePage(1);
  }, [expenseSearch, month]);

  useEffect(() => {
    setAttendancePage(1);
  }, [attendanceSearch, month]);
  return (
    <>
      {tab === 'pnl' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Tháng</th>
                <th className="px-3 py-2.5 text-right">DT B2C</th>
                <th className="px-3 py-2.5 text-right">DT B2B</th>
                <th className="px-3 py-2.5 text-right">Lưu kho / TL</th>
                <th className="px-3 py-2.5 text-right">Tổng thu</th>
                <th className="px-3 py-2.5 text-right">Vật tư & SC</th>
                <th className="px-3 py-2.5 text-right">Chi vận hành</th>
                <th className="px-3 py-2.5 text-right">Lương</th>
                <th className="px-3 py-2.5 text-right">Lãi ròng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading && pnl.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-sm text-slate-500">
                    Đang tải báo cáo P&L năm {year}…
                  </td>
                </tr>
              )}
              {pnl.map((r) => (
                <tr key={r.ThangNam} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono font-bold text-ink">{r.ThangNam}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatCurrency(r.DoanhThuB2C)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatCurrency(r.DoanhThuB2B)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatCurrency(
                      Number(r.DoanhThuLuuKho || 0) + Number(r.DoanhThuThanhLy || 0)
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ink">
                    {formatCurrency(r.TongDoanhThu)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {formatCurrency(
                      Number(r.ChiPhiNhapVatTu || 0) + Number(r.ChiPhiBoiThuong || 0)
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {formatCurrency(r.ChiPhiVanHanhKhac)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {formatCurrency(r.ChiPhiLuong)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-extrabold tabular-nums ${
                      Number(r.LaiRong) >= 0 ? 'text-emerald-ink' : 'text-danger-ink'
                    }`}
                  >
                    {formatCurrency(r.LaiRong)}
                  </td>
                </tr>
              ))}
              {!loading && pnl.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có dữ liệu P&L năm {year}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="evo-card overflow-hidden">
          <TableSearchBar
            value={expenseSearch}
            onChange={setExpenseSearch}
            placeholder="Tìm nhóm chi, khoản chi, số chứng từ…"
            ariaLabel="Tìm khoản chi phí vận hành"
            filteredCount={filteredExpenses.length}
            totalCount={expenses.length}
            unitLabel="khoản chi"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Ngày chi</th>
                  <th className="px-3 py-2.5">Nhóm</th>
                  <th className="px-3 py-2.5">Khoản chi</th>
                  <th className="px-3 py-2.5">Chứng từ</th>
                  <th className="px-3 py-2.5 text-right">Số tiền</th>
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {loading && expenses.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                      Đang tải danh sách chi phí tháng {month}…
                    </td>
                  </tr>
                )}
                {pagedExpenses.map((ex) => (
                  <tr key={ex.MaChiPhi} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5 tabular-nums">{formatDate(ex.NgayChi)}</td>
                    <td className="px-3 py-2.5 text-xs font-semibold text-slate-700">
                      {ex.NhomChiPhi}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-ink">{ex.TenKhoanChi}</div>
                      {ex.GhiChu && <div className="text-xs text-slate-500">{ex.GhiChu}</div>}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-600">
                      {ex.SoChungTu || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums text-danger-ink">
                      {formatCurrency(ex.SoTien)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={busyExpenseId === ex.MaChiPhi}
                        onClick={() => onRequestDeleteExpense?.(ex)}
                        className="evo-icon-btn text-danger-ink"
                        aria-label={`Xóa khoản chi ${ex.TenKhoanChi}`}
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && pagedExpenses.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                      {expenseSearch.trim()
                        ? 'Không tìm thấy khoản chi phù hợp.'
                        : `Chưa có khoản chi trong tháng ${month}.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={safeExpensePage}
            totalPages={expenseTotalPages}
            totalItems={filteredExpenses.length}
            onPageChange={setExpensePage}
            unitLabel="khoản chi"
          />
        </div>
      )}

      {tab === 'attendance' && (
        <div className="evo-card overflow-hidden">
          <TableSearchBar
            value={attendanceSearch}
            onChange={setAttendanceSearch}
            placeholder="Tìm nhân viên, vai trò, ca, trạng thái…"
            ariaLabel="Tìm bản ghi chấm công"
            filteredCount={filteredAttendance.length}
            totalCount={attendance.length}
            unitLabel="lượt chấm công"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Ngày</th>
                  <th className="px-3 py-2.5">Nhân viên</th>
                  <th className="px-3 py-2.5">Ca</th>
                  <th className="px-3 py-2.5">Giờ vào</th>
                  <th className="px-3 py-2.5">Giờ ra</th>
                  <th className="px-3 py-2.5 text-right">Đi trễ</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {loading && attendance.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                      Đang tải dữ liệu chấm công tháng {month}…
                    </td>
                  </tr>
                )}
                {pagedAttendance.map((a) => (
                  <tr key={a.MaCaLamViec}>
                    <td className="px-3 py-2.5 tabular-nums">{formatDate(a.NgayLamViec)}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-ink">{a.TenNhanVien}</div>
                      <div className="text-xs text-slate-500">{a.VaiTro}</div>
                    </td>
                    <td className="px-3 py-2.5 font-medium">{a.TenCa}</td>
                    <td className="px-3 py-2.5 text-xs tabular-nums">{formatDateTime(a.GioVao)}</td>
                    <td className="px-3 py-2.5 text-xs tabular-nums">
                      {a.GioRa ? formatDateTime(a.GioRa) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right text-xs tabular-nums">
                      {Number(a.SoPhutDiTre) > 0 ? `${a.SoPhutDiTre}p` : '0'}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-semibold">{a.TrangThaiCong}</td>
                  </tr>
                ))}
                {!loading && pagedAttendance.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                      {attendanceSearch.trim()
                        ? 'Không tìm thấy bản ghi chấm công phù hợp.'
                        : `Chưa có dữ liệu chấm công tháng ${month}.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={safeAttendancePage}
            totalPages={attendanceTotalPages}
            totalItems={filteredAttendance.length}
            onPageChange={setAttendancePage}
            unitLabel="lượt chấm công"
          />
        </div>
      )}

      {tab === 'payroll' && (
        <div className="space-y-4">
          <div className="evo-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Nhân viên</th>
                  <th className="px-3 py-2.5 text-right">Cơ bản</th>
                  <th className="px-3 py-2.5 text-right">Theo ca</th>
                  <th className="px-3 py-2.5 text-right">Hoa hồng</th>
                  <th className="px-3 py-2.5 text-right">Thiếu két</th>
                  <th className="px-3 py-2.5 text-right">Thực lĩnh</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {loading && payroll.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">
                      Đang tải bảng lương tháng {month}…
                    </td>
                  </tr>
                )}
                {payroll.map((p) => (
                  <tr key={`${p.ThangNam}-${p.MaNhanVien}`} className="hover:bg-surface-subtle/60">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-ink">{p.HoTen}</div>
                      <div className="text-xs text-slate-500">
                        {p.VaiTro} · {p.SoCaLam} ca
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatCurrency(p.LuongCoBan)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatCurrency(p.LuongTheoCa)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-emerald-ink tabular-nums">
                      {formatCurrency(p.TienHoaHong)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-danger-ink tabular-nums">
                      {Number(p.KhauTruChenhLechKet) > 0
                        ? `-${formatCurrency(p.KhauTruChenhLechKet)}`
                        : '0đ'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-primary tabular-nums">
                      {formatCurrency(
                        p.TrangThaiChiTra === 'Đã chi trả' ? p.SoTienDaChiTra : p.TongThucLinh
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                          p.TrangThaiChiTra === 'Đã chi trả'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                            : 'border-amber-300 bg-amber-50 text-amber-ink'
                        }`}
                      >
                        {p.TrangThaiChiTra}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {p.TrangThaiChiTra !== 'Đã chi trả' ? (
                        <button
                          type="button"
                          onClick={() => openPaySalary(p)}
                          className="evo-btn-primary px-2.5 py-1 text-xs"
                        >
                          <CreditCard aria-hidden="true" className="h-3.5 w-3.5" />
                          Chi lương
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500 tabular-nums">
                          {formatDate(p.NgayChiTra)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {!loading && payroll.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">
                      Chưa có bảng lương tháng {month}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="evo-card overflow-hidden">
            <div className="border-b border-border-subtle bg-surface-subtle px-4 py-3">
              <h2 className="text-sm font-extrabold text-ink">Cấu hình lương nhân viên</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Nhân viên</th>
                    <th className="px-3 py-2.5 text-right">Lương cơ bản</th>
                    <th className="px-3 py-2.5 text-right">Đơn giá / ca</th>
                    <th className="px-3 py-2.5 text-right">Hoa hồng đơn (%)</th>
                    <th className="px-3 py-2.5 text-right">Hoa hồng / lượt ship</th>
                    <th className="px-3 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {salaryConfigs.map((c) => (
                    <tr key={c.MaNhanVien}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-ink">{c.HoTen}</div>
                        <div className="text-xs text-slate-500">{c.VaiTro}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatCurrency(c.LuongCoBan)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatCurrency(c.DonGiaMoiCa)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {Number(c.TyLeHoaHongDon || 0)}%
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatCurrency(c.HoaHongMoiLuotShip)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => openSalaryConfig(c)}
                          className="evo-btn-secondary px-2.5 py-1 text-xs"
                        >
                          <Settings2 aria-hidden="true" className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
