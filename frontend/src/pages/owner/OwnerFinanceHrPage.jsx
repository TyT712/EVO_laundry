import { useCallback, useEffect, useState } from 'react';
import {
  BadgeDollarSign,
  Calculator,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  PlusCircle,
  Printer,
  Receipt,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { api } from '../../api/client';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDate, formatDateTime, getRealtimeShift } from '../../utils/format';

const EXPENSE_GROUPS = ['Mặt bằng', 'Điện', 'Nước', 'Bảo trì máy', 'Marketing', 'Khác'];
const SHIFTS = [
  { id: 'CA_SANG', label: 'Ca sáng (07:00–12:00)' },
  { id: 'CA_CHIEU', label: 'Ca chiều (12:00–17:00)' },
  { id: 'CA_TOI', label: 'Ca tối (17:00–22:00)' },
];

function getCurrentMonth() {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getTodayDate() {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(
    shifted.getUTCDate()
  ).padStart(2, '0')}`;
}

function getPayrollBadge(status) {
  if (status === 'Đã thanh toán') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (status === 'Đã duyệt') return 'bg-sky-50 text-sky-700 border-sky-200';
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

function getAttendanceBadge(status) {
  if (status === 'Đúng giờ') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (status === 'Đi trễ' || status === 'Về sớm') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-rose-50 text-rose-700 border-rose-200';
}

export default function OwnerFinanceHrPage() {
  const [activeTab, setActiveTab] = useState('pnl'); // 'pnl' | 'expenses' | 'attendance' | 'payroll'
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // P&L state
  const [pnlData, setPnlData] = useState(null);

  // Expenses state
  const [expenseGroupFilter, setExpenseGroupFilter] = useState('all');
  const [expenses, setExpenses] = useState([]);
  const [expensesTotal, setExpensesTotal] = useState(0);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expGroup, setExpGroup] = useState('Điện');
  const [expName, setExpName] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(getTodayDate);
  const [expMethod, setExpMethod] = useState('Chuyển khoản');
  const [expVoucherNo, setExpVoucherNo] = useState('');
  const [expNote, setExpNote] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);

  // Attendance state
  const [attendanceRows, setAttendanceRows] = useState([]);
  const [salaryConfigs, setSalaryConfigs] = useState([]);
  const [checkInStaffId, setCheckInStaffId] = useState('');
  const [checkInShiftId, setCheckInShiftId] = useState(() => getRealtimeShift().maCa || 'CA_SANG');
  const [checkInNote, setCheckInNote] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);

  // Payroll state
  const [payrollSlips, setPayrollSlips] = useState([]);
  const [payrollTotal, setPayrollTotal] = useState(0);
  const [calculatingPayroll, setCalculatingPayroll] = useState(false);

  // Salary config modal
  const [editConfigTarget, setEditConfigTarget] = useState(null);
  const [cfgBase, setCfgBase] = useState('0');
  const [cfgPerShift, setCfgPerShift] = useState('150000');
  const [cfgOrderPct, setCfgOrderPct] = useState('0');
  const [cfgShipFee, setCfgShipFee] = useState('0');
  const [cfgNote, setCfgNote] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Payroll approval / adjustment modal
  const [editSlipTarget, setEditSlipTarget] = useState(null);
  const [slipBonus, setSlipBonus] = useState('0');
  const [slipCashDeduct, setSlipCashDeduct] = useState('0');
  const [slipOtherDeduct, setSlipOtherDeduct] = useState('0');
  const [slipStatus, setSlipStatus] = useState('Đã duyệt');
  const [slipMethod, setSlipMethod] = useState('Chuyển khoản');
  const [slipNote, setSlipNote] = useState('');
  const [savingSlip, setSavingSlip] = useState(false);

  // Printable payslip preview
  const [printSlip, setPrintSlip] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const expParams = new URLSearchParams({ kyKeToan: selectedMonth });
      if (expenseGroupFilter !== 'all') expParams.set('nhomChiPhi', expenseGroupFilter);

      const [pnlRes, expRes, attRes, cfgRes, payRes] = await Promise.all([
        api.get(`/api/finance/pnl?thangNam=${encodeURIComponent(selectedMonth)}`, { skipCache: true }),
        api.get(`/api/finance/expenses?${expParams.toString()}`, { skipCache: true }),
        api.get(`/api/finance/attendance?thangNam=${encodeURIComponent(selectedMonth)}`, {
          skipCache: true,
        }),
        api.get('/api/finance/salary-configs', { skipCache: true }),
        api.get(`/api/finance/payroll?thangNam=${encodeURIComponent(selectedMonth)}`, {
          skipCache: true,
        }),
      ]);

      setPnlData(pnlRes);
      setExpenses(expRes?.items ?? []);
      setExpensesTotal(Number(expRes?.totalAmount || 0));
      setAttendanceRows(Array.isArray(attRes) ? attRes : []);
      const cfgs = Array.isArray(cfgRes) ? cfgRes : [];
      setSalaryConfigs(cfgs);
      if (!checkInStaffId && cfgs.length > 0) {
        setCheckInStaffId(cfgs[0].MaNhanVien);
      }
      setPayrollSlips(payRes?.slips ?? []);
      setPayrollTotal(Number(payRes?.totalNetPay || 0));
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu Tài chính & Nhân sự.');
    } finally {
      setLoading(false);
    }
  }, [checkInStaffId, expenseGroupFilter, selectedMonth]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateExpense = async (e) => {
    e.preventDefault();
    setSavingExpense(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/finance/expenses', {
        nhomChiPhi: expGroup,
        tenKhoanChi: expName,
        soTien: Number(expAmount),
        ngayChi: expDate,
        phuongThucChi: expMethod,
        soChungTu: expVoucherNo,
        ghiChu: expNote,
      });
      setShowExpenseModal(false);
      setExpName('');
      setExpAmount('');
      setExpVoucherNo('');
      setExpNote('');
      setSuccess('Đã ghi nhận khoản chi phí vận hành vào báo cáo P&L.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể ghi nhận chi phí.');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (maChiPhi) => {
    if (!window.confirm(`Xóa khoản chi phí ${maChiPhi}?`)) return;
    setError('');
    setSuccess('');
    try {
      await api.delete(`/api/finance/expenses/${maChiPhi}`);
      setSuccess('Đã xóa khoản chi phí vận hành.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể xóa khoản chi phí.');
    }
  };

  const handleCheckIn = async (e) => {
    e.preventDefault();
    setCheckingIn(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/finance/attendance/check-in', {
        maNhanVien: checkInStaffId || undefined,
        maCa: checkInShiftId,
        ghiChu: checkInNote,
      });
      setCheckInNote('');
      setSuccess('Đã ghi nhận chấm công vào ca.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể chấm công vào ca.');
    } finally {
      setCheckingIn(false);
    }
  };

  const handleCheckOut = async (maChamCong) => {
    setError('');
    setSuccess('');
    try {
      await api.post(`/api/finance/attendance/${maChamCong}/check-out`, {});
      setSuccess('Đã ghi nhận giờ ra ca.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể chấm công ra ca.');
    }
  };

  const handleCalculatePayroll = async () => {
    setCalculatingPayroll(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/finance/payroll/calculate', { thangNam: selectedMonth });
      setSuccess(
        `Đã tự động tổng hợp số ca, lượt ship và chênh lệch két cho bảng lương tháng ${selectedMonth}.`
      );
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể tính bảng lương tháng.');
    } finally {
      setCalculatingPayroll(false);
    }
  };

  const openEditConfigModal = (cfg) => {
    setEditConfigTarget(cfg);
    setCfgBase(String(cfg.LuongCoBan || 0));
    setCfgPerShift(String(cfg.DonGiaMoiCa || 0));
    setCfgOrderPct(String(cfg.TyLeHoaHongDon || 0));
    setCfgShipFee(String(cfg.HoaHongMoiLuotShip || 0));
    setCfgNote(cfg.GhiChu || '');
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!editConfigTarget) return;
    setSavingConfig(true);
    setError('');
    setSuccess('');
    try {
      await api.put(`/api/finance/salary-configs/${editConfigTarget.MaNhanVien}`, {
        luongCoBan: Number(cfgBase || 0),
        donGiaMoiCa: Number(cfgPerShift || 0),
        tyLeHoaHongDon: Number(cfgOrderPct || 0),
        hoaHongMoiLuotShip: Number(cfgShipFee || 0),
        ghiChu: cfgNote,
      });
      setEditConfigTarget(null);
      setSuccess(`Đã lưu cấu hình lương cho ${editConfigTarget.HoTen}.`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể lưu cấu hình lương.');
    } finally {
      setSavingConfig(false);
    }
  };

  const openEditSlipModal = (slip) => {
    setEditSlipTarget(slip);
    setSlipBonus(String(slip.ThuongKhac || 0));
    setSlipCashDeduct(String(slip.KhauTruChenhLechKet || 0));
    setSlipOtherDeduct(String(slip.KhauTruKhac || 0));
    setSlipStatus(slip.TrangThaiDuyet === 'Nháp' ? 'Đã duyệt' : 'Đã thanh toán');
    setSlipMethod(slip.PhuongThucThanhToan || 'Chuyển khoản');
    setSlipNote(slip.GhiChu || '');
  };

  const handleSaveSlip = async (e) => {
    e.preventDefault();
    if (!editSlipTarget) return;
    setSavingSlip(true);
    setError('');
    setSuccess('');
    try {
      await api.patch(`/api/finance/payroll/${editSlipTarget.MaBangLuong}`, {
        thuongKhac: Number(slipBonus || 0),
        khauTruChenhLechKet: Number(slipCashDeduct || 0),
        khauTruKhac: Number(slipOtherDeduct || 0),
        trangThaiMoi: slipStatus,
        phuongThucThanhToan: slipMethod,
        ghiChu: slipNote,
      });
      setEditSlipTarget(null);
      setSuccess(
        `Đã cập nhật phiếu lương ${editSlipTarget.TenNhanVien} sang trạng thái "${slipStatus}".`
      );
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể cập nhật phiếu lương.');
    } finally {
      setSavingSlip(false);
    }
  };

  const sel = pnlData?.selected || {};
  const revTotal = Number(sel.TongDoanhThu || 0);
  const expTotal = Number(sel.TongChiPhi || 0);
  const netProfit = Number(sel.LaiRong || 0);
  const marginPct = Number(sel.BienLoiNhuanPct || 0);

  const revenueStreams = [
    { label: 'Đơn lẻ B2C (đã thu)', value: Number(sel.DoanhThuB2C || 0), color: 'bg-sky-500' },
    { label: 'Bán Gói giặt tháng', value: Number(sel.DoanhThuGoiThang || 0), color: 'bg-indigo-500' },
    { label: 'Thực thu Công nợ B2B', value: Number(sel.DoanhThuB2B || 0), color: 'bg-teal-500' },
    { label: 'Phí lưu kho gia hạn', value: Number(sel.DoanhThuLuuKho || 0), color: 'bg-amber-500' },
    { label: 'Thanh lý Kệ 2hand', value: Number(sel.DoanhThuThanhLy || 0), color: 'bg-emerald-500' },
  ];

  const costStreams = [
    { label: 'Chi phí vận hành (Mặt bằng/Điện/Nước...)', value: Number(sel.ChiPhiVanHanh || 0), color: 'bg-rose-500' },
    { label: 'Chi phí lương & hoa hồng', value: Number(sel.ChiPhiLuong || 0), color: 'bg-orange-500' },
    { label: 'Nhập vật tư tiêu hao', value: Number(sel.ChiPhiVatTu || 0), color: 'bg-amber-500' },
    { label: 'Bồi thường sự cố', value: Number(sel.ChiPhiBoiThuong || 0), color: 'bg-slate-500' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800 mb-2">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Tài chính P&L · Chấm công 3 ca & Lương/Hoa hồng</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Báo cáo Lãi/Lỗ (P&L) & Nhân sự
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Theo dõi lợi nhuận ròng thực tế theo kỳ, chi phí vận hành, chấm công 3 ca và lương hoa
            hồng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Chọn tháng báo cáo"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-ink"
          />
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {error && <StatusBanner type="error" message={error} onDismiss={() => setError('')} />}
      {success && <StatusBanner type="success" message={success} onDismiss={() => setSuccess('')} />}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3">
        {[
          { id: 'pnl', label: 'Báo cáo P&L tháng', icon: TrendingUp },
          { id: 'expenses', label: 'Chi phí vận hành', icon: Receipt, count: expenses.length },
          { id: 'attendance', label: 'Chấm công 3 ca', icon: Clock, count: attendanceRows.length },
          { id: 'payroll', label: 'Bảng lương & Hoa hồng', icon: BadgeDollarSign, count: payrollSlips.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-primary text-white shadow-xs'
                  : 'bg-white border border-border-subtle text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BÁO CÁO P&L THÁNG */}
      {activeTab === 'pnl' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Tổng doanh thu ({selectedMonth})
              </p>
              <p className="mt-2 text-2xl font-extrabold text-sky-700 tabular-nums">
                {formatCurrency(revTotal)}
              </p>
              <p className="mt-1 text-xs text-slate-500">B2C + Gói tháng + B2B + Lưu kho + 2hand</p>
            </div>
            <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Tổng chi phí</p>
              <p className="mt-2 text-2xl font-extrabold text-rose-700 tabular-nums">
                {formatCurrency(expTotal)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Vật tư + Vận hành + Bồi thường + Lương</p>
            </div>
            <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Lãi ròng thực tế</p>
              <p
                className={`mt-2 text-2xl font-extrabold tabular-nums ${
                  netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatCurrency(netProfit)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Lãi gộp: {formatCurrency(sel.LaiGop || 0)}
              </p>
            </div>
            <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Biên lợi nhuận ròng</p>
              <p
                className={`mt-2 text-2xl font-extrabold tabular-nums ${
                  marginPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {marginPct.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-500">Tỷ suất Lãi ròng / Tổng doanh thu</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Cơ cấu Doanh thu */}
            <div className="rounded-2xl border border-border-subtle bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-base font-extrabold text-ink">Cơ cấu Doanh thu kỳ {selectedMonth}</h2>
              <div className="space-y-3">
                {revenueStreams.map((item) => {
                  const pct = revTotal > 0 ? Math.round((item.value / revTotal) * 100) : 0;
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700">{item.label}</span>
                        <span className="font-bold text-ink tabular-nums">
                          {formatCurrency(item.value)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${item.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Cơ cấu Chi phí */}
            <div className="rounded-2xl border border-border-subtle bg-white p-5 shadow-xs space-y-4">
              <h2 className="text-base font-extrabold text-ink">Cơ cấu Chi phí kỳ {selectedMonth}</h2>
              <div className="space-y-3">
                {costStreams.map((item) => {
                  const pct = expTotal > 0 ? Math.round((item.value / expTotal) * 100) : 0;
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700">{item.label}</span>
                        <span className="font-bold text-ink tabular-nums">
                          {formatCurrency(item.value)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${item.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Lịch sử P&L các tháng */}
          <div className="rounded-2xl border border-border-subtle bg-white shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink">Đối chiếu Lãi/Lỗ qua các kỳ</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-4 text-left">Kỳ (YYYY-MM)</th>
                    <th className="py-2.5 px-3 text-right">Tổng doanh thu</th>
                    <th className="py-2.5 px-3 text-right">Vật tư + Bồi thường</th>
                    <th className="py-2.5 px-3 text-right">Vận hành</th>
                    <th className="py-2.5 px-3 text-right">Lương</th>
                    <th className="py-2.5 px-3 text-right">Lãi ròng</th>
                    <th className="py-2.5 px-4 text-right">Biên LN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(pnlData?.months ?? []).map((m) => (
                    <tr
                      key={m.ThangNam}
                      onClick={() => setSelectedMonth(m.ThangNam)}
                      className={`cursor-pointer hover:bg-sky-50/50 ${
                        m.ThangNam === selectedMonth ? 'bg-sky-50/70 font-semibold' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono font-bold text-primary">{m.ThangNam}</td>
                      <td className="py-2.5 px-3 text-right text-sky-700 font-semibold">
                        {formatCurrency(m.TongDoanhThu)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-600">
                        {formatCurrency(Number(m.ChiPhiVatTu || 0) + Number(m.ChiPhiBoiThuong || 0))}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-600">
                        {formatCurrency(m.ChiPhiVanHanh)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-600">
                        {formatCurrency(m.ChiPhiLuong)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-extrabold ${
                          Number(m.LaiRong) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatCurrency(m.LaiRong)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-xs font-bold">
                        {Number(m.BienLoiNhuanPct || 0).toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CHI PHÍ VẬN HÀNH */}
      {activeTab === 'expenses' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {['all', ...EXPENSE_GROUPS].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setExpenseGroupFilter(g)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    expenseGroupFilter === g
                      ? 'bg-sky-50 border-sky-300 text-sky-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {g === 'all' ? 'Tất cả nhóm' : g}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold text-rose-700 tabular-nums">
                Tổng chi kỳ {selectedMonth}: {formatCurrency(expensesTotal)}
              </span>
              <button
                type="button"
                onClick={() => setShowExpenseModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Ghi nhận chi phí</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-border-subtle bg-white shadow-xs overflow-hidden">
            {expenses.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Chưa có khoản chi phí vận hành nào trong kỳ {selectedMonth}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                      <th className="py-3 px-4 text-left">Ngày chi / Mã</th>
                      <th className="py-3 px-3 text-left">Nhóm</th>
                      <th className="py-3 px-3 text-left">Nội dung khoản chi</th>
                      <th className="py-3 px-3 text-left">Phương thức / Chứng từ</th>
                      <th className="py-3 px-3 text-right">Số tiền</th>
                      <th className="py-3 px-4 text-right">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenses.map((item) => (
                      <tr key={item.MaChiPhi} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-xs">
                          <p className="font-bold text-ink">{formatDate(item.NgayChi)}</p>
                          <p className="font-mono text-slate-400">{item.MaChiPhi}</p>
                        </td>
                        <td className="py-3 px-3">
                          <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            {item.NhomChiPhi}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold text-ink">{item.TenKhoanChi}</p>
                          {item.GhiChu && <p className="text-xs text-slate-500">{item.GhiChu}</p>}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          <p>{item.PhuongThucChi}</p>
                          {item.SoChungTu && <p className="font-mono">CT: {item.SoChungTu}</p>}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-rose-700 tabular-nums">
                          {formatCurrency(item.SoTien)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(item.MaChiPhi)}
                            aria-label={`Xóa khoản chi ${item.TenKhoanChi}`}
                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CHẤM CÔNG 3 CA */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCheckIn}
            className="rounded-2xl border border-border-subtle bg-white p-5 shadow-xs flex flex-col lg:flex-row lg:items-end gap-3"
          >
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-700 mb-1">Nhân viên</label>
              <select
                value={checkInStaffId}
                onChange={(e) => setCheckInStaffId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {salaryConfigs.map((nv) => (
                  <option key={nv.MaNhanVien} value={nv.MaNhanVien}>
                    {nv.HoTen} ({nv.VaiTro})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-700 mb-1">Ca làm việc</label>
              <select
                value={checkInShiftId}
                onChange={(e) => setCheckInShiftId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {SHIFTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                value={checkInNote}
                onChange={(e) => setCheckInNote(e.target.value)}
                placeholder="VD: Trực quầy sáng / giao hàng tuyến Lê Lợi"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={checkingIn}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              <span>{checkingIn ? 'Đang chấm…' : 'Chấm công Vào ca'}</span>
            </button>
          </form>

          <div className="rounded-2xl border border-border-subtle bg-white shadow-xs overflow-hidden">
            {attendanceRows.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Chưa có bản ghi chấm công nào trong tháng {selectedMonth}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                      <th className="py-3 px-4 text-left">Ngày / Ca</th>
                      <th className="py-3 px-3 text-left">Nhân viên</th>
                      <th className="py-3 px-3 text-left">Giờ vào</th>
                      <th className="py-3 px-3 text-left">Giờ ra</th>
                      <th className="py-3 px-3 text-left">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendanceRows.map((row) => (
                      <tr key={row.MaChamCong} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-xs">
                          <p className="font-bold text-ink">{formatDate(row.NgayLamViec)}</p>
                          <p className="text-slate-500">{row.TenCa}</p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-bold text-ink">{row.TenNhanVien}</p>
                          <p className="text-xs text-slate-500">{row.VaiTro}</p>
                        </td>
                        <td className="py-3 px-3 text-xs tabular-nums">{formatDateTime(row.GioVao)}</td>
                        <td className="py-3 px-3 text-xs tabular-nums">
                          {row.GioRa ? formatDateTime(row.GioRa) : <span className="text-amber-600 font-semibold">Đang trong ca</span>}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getAttendanceBadge(
                              row.TrangThaiCong
                            )}`}
                          >
                            {row.TrangThaiCong}
                            {Number(row.SoPhutDiTre) > 0 ? ` (+${row.SoPhutDiTre}p)` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!row.GioRa && (
                            <button
                              type="button"
                              onClick={() => handleCheckOut(row.MaChamCong)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              <span>Chấm ra ca</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: BẢNG LƯƠNG & HOA HỒNG */}
      {activeTab === 'payroll' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-ink">
                Tổng quỹ lương tháng {selectedMonth}:{' '}
                <span className="text-lg font-extrabold text-primary tabular-nums">
                  {formatCurrency(payrollTotal)}
                </span>
              </p>
              <p className="text-xs text-slate-500">
                Tự động đếm ca từ CALAMVIEC + CHAMCONGCA, hoa hồng Shipper và tổng thiếu két tiền
                mặt.
              </p>
            </div>
            <button
              type="button"
              disabled={calculatingPayroll}
              onClick={handleCalculatePayroll}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50"
            >
              <Calculator className="h-4 w-4" />
              <span>
                {calculatingPayroll ? 'Đang tổng hợp…' : `Tính / Đồng bộ Bảng lương ${selectedMonth}`}
              </span>
            </button>
          </div>

          {/* Payroll Table */}
          <div className="rounded-2xl border border-border-subtle bg-white shadow-xs overflow-hidden">
            {payrollSlips.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Chưa có bảng lương kỳ {selectedMonth}. Bấm "Tính / Đồng bộ Bảng lương" để hệ thống tự
                tổng hợp.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                      <th className="py-3 px-4 text-left">Nhân sự</th>
                      <th className="py-3 px-2 text-right">Ca / Ship</th>
                      <th className="py-3 px-2 text-right">LCB + Theo ca</th>
                      <th className="py-3 px-2 text-right">Hoa hồng + Thưởng</th>
                      <th className="py-3 px-2 text-right">Khấu trừ két / khác</th>
                      <th className="py-3 px-3 text-right">Thực lĩnh</th>
                      <th className="py-3 px-3">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {payrollSlips.map((s) => (
                      <tr key={s.MaBangLuong} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-bold text-ink">{s.TenNhanVien}</p>
                          <p className="text-xs text-slate-500">{s.VaiTro}</p>
                        </td>
                        <td className="py-3 px-2 text-right text-xs">
                          <p className="font-bold text-ink">{s.SoCaLam} ca</p>
                          <p className="text-slate-500">{s.SoLuotShipHoanThanh} lượt ship</p>
                        </td>
                        <td className="py-3 px-2 text-right text-xs">
                          <p>{formatCurrency(s.LuongCoBan)}</p>
                          <p className="text-slate-500">+{formatCurrency(s.LuongTheoCa)}</p>
                        </td>
                        <td className="py-3 px-2 text-right text-xs">
                          <p className="text-emerald-700 font-semibold">
                            +{formatCurrency(s.TienHoaHong)}
                          </p>
                          {Number(s.ThuongKhac) > 0 && (
                            <p className="text-sky-700">+{formatCurrency(s.ThuongKhac)}</p>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right text-xs text-rose-700">
                          {Number(s.KhauTruChenhLechKet) + Number(s.KhauTruKhac) > 0
                            ? `-${formatCurrency(
                                Number(s.KhauTruChenhLechKet) + Number(s.KhauTruKhac)
                              )}`
                            : '0đ'}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-primary">
                          {formatCurrency(s.TongThucLinh)}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getPayrollBadge(
                              s.TrangThaiDuyet
                            )}`}
                          >
                            {s.TrangThaiDuyet}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPrintSlip(s)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Phiếu</span>
                            </button>
                            {s.TrangThaiDuyet !== 'Đã thanh toán' && (
                              <button
                                type="button"
                                onClick={() => openEditSlipModal(s)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Duyệt / Chi</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Cấu hình mức lương nhân sự */}
          <div className="rounded-2xl border border-border-subtle bg-white shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-primary" />
                <span>Cấu hình Mức lương & Hoa hồng từng nhân viên</span>
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-4 text-left">Nhân viên</th>
                    <th className="py-2.5 px-3 text-right">Lương cơ bản</th>
                    <th className="py-2.5 px-3 text-right">Đơn giá / ca</th>
                    <th className="py-2.5 px-3 text-right">% HH đơn</th>
                    <th className="py-2.5 px-3 text-right">HH / lượt ship</th>
                    <th className="py-2.5 px-4 text-right">Chỉnh sửa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {salaryConfigs.map((cfg) => (
                    <tr key={cfg.MaNhanVien}>
                      <td className="py-2.5 px-4">
                        <p className="font-bold text-ink">{cfg.HoTen}</p>
                        <p className="text-xs text-slate-500">{cfg.VaiTro}</p>
                      </td>
                      <td className="py-2.5 px-3 text-right">{formatCurrency(cfg.LuongCoBan)}</td>
                      <td className="py-2.5 px-3 text-right">{formatCurrency(cfg.DonGiaMoiCa)}</td>
                      <td className="py-2.5 px-3 text-right">{Number(cfg.TyLeHoaHongDon || 0)}%</td>
                      <td className="py-2.5 px-3 text-right">
                        {formatCurrency(cfg.HoaHongMoiLuotShip)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditConfigModal(cfg)}
                          className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Sửa mức lương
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

      {/* MODAL: GHI NHẬN CHI PHÍ VẬN HÀNH */}
      <Modal
        open={showExpenseModal}
        onClose={() => setShowExpenseModal(false)}
        title="Ghi nhận Chi phí Vận hành mới"
      >
        <form onSubmit={handleCreateExpense} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nhóm chi phí *</label>
              <select
                value={expGroup}
                onChange={(e) => setExpGroup(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {EXPENSE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Ngày chi *</label>
              <input
                type="date"
                required
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên khoản chi *</label>
            <input
              type="text"
              required
              value={expName}
              onChange={(e) => setExpName(e.target.value)}
              placeholder="VD: Tiền điện 3 pha tháng 12/2026 (cơ sở Lê Lợi, TP. Huế)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Số tiền (VNĐ) *</label>
            <MoneyInput value={expAmount} onChange={setExpAmount} placeholder="3.500.000" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phương thức chi</label>
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Chuyển khoản">Chuyển khoản</option>
                <option value="Tiền mặt">Tiền mặt</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Số chứng từ / HĐ</label>
              <input
                type="text"
                value={expVoucherNo}
                onChange={(e) => setExpVoucherNo(e.target.value)}
                placeholder="VD: EVN-122026"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú</label>
            <input
              type="text"
              value={expNote}
              onChange={(e) => setExpNote(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowExpenseModal(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingExpense}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {savingExpense ? 'Đang lưu…' : 'Lưu Khoản chi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: CẤU HÌNH LƯƠNG */}
      <Modal
        open={Boolean(editConfigTarget)}
        onClose={() => setEditConfigTarget(null)}
        title={`Cấu hình lương — ${editConfigTarget?.HoTen || ''}`}
      >
        <form onSubmit={handleSaveConfig} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Lương cơ bản / tháng</label>
              <MoneyInput value={cfgBase} onChange={setCfgBase} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Đơn giá mỗi ca (5h)</label>
              <MoneyInput value={cfgPerShift} onChange={setCfgPerShift} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">% Hoa hồng đơn lập</label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.1"
                value={cfgOrderPct}
                onChange={(e) => setCfgOrderPct(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Hoa hồng / lượt ship</label>
              <MoneyInput value={cfgShipFee} onChange={setCfgShipFee} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú</label>
            <input
              type="text"
              value={cfgNote}
              onChange={(e) => setCfgNote(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditConfigTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingConfig}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {savingConfig ? 'Đang lưu…' : 'Lưu Cấu hình'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: DUYỆT / ĐIỀU CHỈNH / THANH TOÁN PHIẾU LƯƠNG */}
      <Modal
        open={Boolean(editSlipTarget)}
        onClose={() => setEditSlipTarget(null)}
        title={`Duyệt & Chi trả Lương — ${editSlipTarget?.TenNhanVien || ''}`}
      >
        {editSlipTarget && (
          <form onSubmit={handleSaveSlip} className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <p>
                Lương cơ bản: <strong>{formatCurrency(editSlipTarget.LuongCoBan)}</strong> · Theo
                ca ({editSlipTarget.SoCaLam} ca):{' '}
                <strong>{formatCurrency(editSlipTarget.LuongTheoCa)}</strong>
              </p>
              <p>
                Hoa hồng ({editSlipTarget.SoLuotShipHoanThanh} ship):{' '}
                <strong className="text-emerald-700">
                  {formatCurrency(editSlipTarget.TienHoaHong)}
                </strong>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Thưởng khác</label>
                <MoneyInput value={slipBonus} onChange={setSlipBonus} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Khấu trừ thiếu két</label>
                <MoneyInput value={slipCashDeduct} onChange={setSlipCashDeduct} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Khấu trừ khác</label>
                <MoneyInput value={slipOtherDeduct} onChange={setSlipOtherDeduct} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Trạng thái duyệt</label>
                <select
                  value={slipStatus}
                  onChange={(e) => setSlipStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="Nháp">Lưu Nháp</option>
                  <option value="Đã duyệt">Đã duyệt (hạch toán P&L)</option>
                  <option value="Đã thanh toán">Đã thanh toán (khóa sổ)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phương thức chi</label>
                <select
                  value={slipMethod}
                  onChange={(e) => setSlipMethod(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="Chuyển khoản">Chuyển khoản</option>
                  <option value="Tiền mặt">Tiền mặt</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú phiếu lương</label>
              <input
                type="text"
                value={slipNote}
                onChange={(e) => setSlipNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditSlipTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingSlip}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {savingSlip ? 'Đang lưu…' : 'Xác nhận Cập nhật'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL: IN PHIẾU LƯƠNG */}
      <Modal
        open={Boolean(printSlip)}
        onClose={() => setPrintSlip(null)}
        title={`Phiếu lương tháng ${printSlip?.ThangNam || ''} — ${printSlip?.TenNhanVien || ''}`}
      >
        {printSlip && (
          <div className="space-y-4">
            <div className="flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
              >
                <Printer className="h-4 w-4" />
                <span>In Phiếu lương</span>
              </button>
            </div>
            <div className="rounded-2xl border border-slate-200 p-5 space-y-3 text-sm">
              <div className="text-center border-b border-slate-200 pb-3">
                <p className="font-extrabold text-ink">EVO LAUNDRY — TP. HUẾ</p>
                <p className="text-xs font-bold uppercase text-primary mt-1">
                  PHIẾU LƯƠNG THÁNG {printSlip.ThangNam}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <p>
                  Nhân viên: <strong>{printSlip.TenNhanVien}</strong>
                </p>
                <p className="text-right">
                  Vai trò: <strong>{printSlip.VaiTro}</strong>
                </p>
                <p>
                  Số ca làm: <strong>{printSlip.SoCaLam} ca</strong>
                </p>
                <p className="text-right">
                  Giao hàng thành công: <strong>{printSlip.SoLuotShipHoanThanh} lượt</strong>
                </p>
              </div>
              <div className="border-t border-slate-200 pt-3 space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span>Lương cơ bản</span>
                  <strong>{formatCurrency(printSlip.LuongCoBan)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Lương theo ca</span>
                  <strong>{formatCurrency(printSlip.LuongTheoCa)}</strong>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Hoa hồng đơn & ship</span>
                  <strong>+{formatCurrency(printSlip.TienHoaHong)}</strong>
                </div>
                <div className="flex justify-between text-sky-700">
                  <span>Thưởng khác</span>
                  <strong>+{formatCurrency(printSlip.ThuongKhac)}</strong>
                </div>
                <div className="flex justify-between text-rose-700">
                  <span>Khấu trừ chênh lệch két</span>
                  <strong>-{formatCurrency(printSlip.KhauTruChenhLechKet)}</strong>
                </div>
                <div className="flex justify-between text-rose-700">
                  <span>Khấu trừ khác</span>
                  <strong>-{formatCurrency(printSlip.KhauTruKhac)}</strong>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-primary">
                  <span>TỔNG THỰC LĨNH</span>
                  <span>{formatCurrency(printSlip.TongThucLinh)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
