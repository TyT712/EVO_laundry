import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Clock, Plus, Receipt, RefreshCw, Wallet } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import StatusBanner from '../../components/StatusBanner';
import { getHueDateString, getHueMonthString } from '../../utils/format';
import { FinancePanels } from './finance/FinancePanels';
import { CreateExpenseModal, PaySalaryModal, SalaryConfigModal } from './finance/FinanceModals';

const createEmptyExpense = () => ({
  nhomChiPhi: 'Tiền điện',
  tenKhoanChi: '',
  soTien: '',
  ngayChi: getHueDateString(),
  phuongThucChi: 'Chuyển khoản',
  soChungTu: '',
  ghiChu: '',
});

export default function OwnerFinanceHrPage() {
  const [tab, setTab] = useState('pnl');
  const [year, setYear] = useState(() => getHueMonthString().slice(0, 4));
  const [month, setMonth] = useState(getHueMonthString);

  const [pnl, setPnl] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [payroll, setPayroll] = useState([]);
  const [salaryConfigs, setSalaryConfigs] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [expOpen, setExpOpen] = useState(false);
  const [expForm, setExpForm] = useState(createEmptyExpense);

  const [payTarget, setPayTarget] = useState(null);
  const [payForm, setPayForm] = useState({
    phuongThucChi: 'Chuyển khoản',
    thuongThem: '0',
    phatThem: '0',
    ghiChu: '',
  });

  const [cfgTarget, setCfgTarget] = useState(null);
  const [cfgForm, setCfgForm] = useState({
    luongCoBan: '0',
    donGiaMoiCa: '0',
    tyLeHoaHongDon: '0',
    hoaHongMoiLuotShip: '0',
  });

  const reqSeqRef = useRef(0);

  const loadData = useCallback(
    async (signal) => {
      const abortSignal = signal instanceof AbortSignal ? signal : undefined;
      const seq = ++reqSeqRef.current;
      setLoading(true);
      try {
        if (tab === 'pnl') {
          const list = await api.get('/finance/pnl', { params: { year }, forceRefresh: true, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setPnl(list || []);
        } else if (tab === 'expenses') {
          const list = await api.get('/finance/expenses', { params: { month }, forceRefresh: true, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setExpenses(list || []);
        } else if (tab === 'attendance') {
          const list = await api.get('/finance/attendance', { params: { month }, forceRefresh: true, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setAttendance(list || []);
        } else if (tab === 'payroll') {
          const [pRes, cRes] = await Promise.all([
            api.get('/finance/payroll', { params: { month }, forceRefresh: true, signal: abortSignal }),
            api.get('/finance/salary-configs', { forceRefresh: true, signal: abortSignal }),
          ]);
          if (seq !== reqSeqRef.current) return;
          setPayroll(pRes || []);
          setSalaryConfigs((cRes || []).filter((x) => x.VaiTro !== 'Chủ tiệm'));
        }
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== reqSeqRef.current) return;
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [tab, year, month]
  );

  const loadDataRef = useRef(loadData);
  useEffect(() => {
    loadDataRef.current = loadData;
  }, [loadData]);

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const handleCreateExpense = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post('/finance/expenses', {
        nhomChiPhi: expForm.nhomChiPhi,
        tenKhoanChi: expForm.tenKhoanChi.trim(),
        soTien: Number(expForm.soTien),
        ngayChi: expForm.ngayChi,
        phuongThucChi: expForm.phuongThucChi,
        soChungTu: expForm.soChungTu.trim() || null,
        ghiChu: expForm.ghiChu.trim() || null,
      });
      setExpOpen(false);
      setExpForm(createEmptyExpense());
      setBanner({ type: 'success', message: 'Đã ghi nhận khoản chi phí.' });
      await loadDataRef.current();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (maChiPhi) => {
    setBanner({ type: '', message: '' });
    try {
      await api.delete(`/finance/expenses/${maChiPhi}`);
      setBanner({ type: 'success', message: `Đã xóa khoản chi ${maChiPhi}.` });
      await loadDataRef.current();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  };

  const handlePaySalary = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      const [namStr, thangStr] = String(payTarget.ThangNam).split('-');
      await api.post('/finance/payroll/pay', {
        nam: Number(namStr),
        thang: Number(thangStr),
        maNhanVien: payTarget.MaNhanVien,
        phuongThucChi: payForm.phuongThucChi,
        thuongThem: Number(payForm.thuongThem || 0),
        phatThem: Number(payForm.phatThem || 0),
        ghiChu: payForm.ghiChu.trim() || null,
      });
      setPayTarget(null);
      setBanner({
        type: 'success',
        message: `Đã chi lương tháng ${payTarget.ThangNam} cho ${payTarget.HoTen}.`,
      });
      await loadDataRef.current();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSalaryConfig = async (e) => {
    e.preventDefault();
    if (!cfgTarget) return;
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      await api.put(`/finance/salary-configs/${cfgTarget.MaNhanVien}`, {
        luongCoBan: Number(cfgForm.luongCoBan || 0),
        donGiaMoiCa: Number(cfgForm.donGiaMoiCa || 0),
        tyLeHoaHongDon: Number(cfgForm.tyLeHoaHongDon || 0),
        hoaHongMoiLuotShip: Number(cfgForm.hoaHongMoiLuotShip || 0),
      });
      setCfgTarget(null);
      setBanner({ type: 'success', message: `Đã cập nhật cấu hình lương ${cfgTarget.HoTen}.` });
      await loadDataRef.current();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const openPaySalary = (p) => {
    setPayTarget(p);
    setPayForm({
      phuongThucChi: 'Chuyển khoản',
      thuongThem: '0',
      phatThem: '0',
      ghiChu: '',
    });
  };

  const openSalaryConfig = (c) => {
    setCfgTarget(c);
    setCfgForm({
      luongCoBan: String(c.LuongCoBan || 0),
      donGiaMoiCa: String(c.DonGiaMoiCa || 0),
      tyLeHoaHongDon: String(c.TyLeHoaHongDon || 0),
      hoaHongMoiLuotShip: String(c.HoaHongMoiLuotShip || 0),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Tài chính & Nhân sự</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'pnl' ? (
            <input
              type="number"
              min="2020"
              max="2035"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="evo-input w-24 text-xs tabular-nums"
            />
          ) : (
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="evo-input w-40 text-xs tabular-nums"
            />
          )}
          {tab === 'expenses' && (
            <button type="button" onClick={() => setExpOpen(true)} className="evo-btn-primary px-3 py-2 text-xs">
              <Plus aria-hidden="true" className="h-4 w-4" />
              Ghi chi phí
            </button>
          )}
          <button type="button" onClick={() => loadData()} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2">
        {[
          { id: 'pnl', label: 'Báo cáo P&L', icon: BarChart3 },
          { id: 'expenses', label: 'Chi phí vận hành', icon: Receipt },
          { id: 'attendance', label: 'Chấm công 3 ca', icon: Clock },
          { id: 'payroll', label: 'Bảng lương & Cấu hình', icon: Wallet },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                tab === t.id ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      <FinancePanels
        tab={tab}
        year={year}
        month={month}
        pnl={pnl}
        expenses={expenses}
        attendance={attendance}
        payroll={payroll}
        salaryConfigs={salaryConfigs}
        loading={loading}
        handleDeleteExpense={handleDeleteExpense}
        openPaySalary={openPaySalary}
        openSalaryConfig={openSalaryConfig}
      />

      <CreateExpenseModal
        expOpen={expOpen}
        setExpOpen={setExpOpen}
        expForm={expForm}
        setExpForm={setExpForm}
        saving={saving}
        handleCreateExpense={handleCreateExpense}
      />
      <PaySalaryModal
        payTarget={payTarget}
        setPayTarget={setPayTarget}
        payForm={payForm}
        setPayForm={setPayForm}
        saving={saving}
        handlePaySalary={handlePaySalary}
      />
      <SalaryConfigModal
        cfgTarget={cfgTarget}
        setCfgTarget={setCfgTarget}
        cfgForm={cfgForm}
        setCfgForm={setCfgForm}
        saving={saving}
        handleUpdateSalaryConfig={handleUpdateSalaryConfig}
      />
    </div>
  );
}
