import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Clock, Plus, Receipt, RefreshCw, Wallet } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../../api/client';
import ConfirmModal from '../../components/ConfirmModal';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, getHueDateString, getHueMonthString } from '../../utils/format';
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
  const initialYear = getHueMonthString().slice(0, 4);
  const initialMonth = getHueMonthString();

  const [tab, setTab] = useState('pnl');
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);

  const cachedPnl = peekGetCacheData('/finance/pnl', { params: { year: initialYear } });
  const cachedExpenses = peekGetCacheData('/finance/expenses', { params: { month: initialMonth } });
  const cachedAttendance = peekGetCacheData('/finance/attendance', { params: { month: initialMonth } });
  const cachedPayroll = peekGetCacheData('/finance/payroll', { params: { month: initialMonth } });
  const cachedSalaryCfg = peekGetCacheData('/finance/salary-configs');

  const [pnl, setPnl] = useState(() => (Array.isArray(cachedPnl) ? cachedPnl : []));
  const [expenses, setExpenses] = useState(() => (Array.isArray(cachedExpenses) ? cachedExpenses : []));
  const [attendance, setAttendance] = useState(() => (Array.isArray(cachedAttendance) ? cachedAttendance : []));
  const [payroll, setPayroll] = useState(() => (Array.isArray(cachedPayroll) ? cachedPayroll : []));
  const [salaryConfigs, setSalaryConfigs] = useState(() =>
    Array.isArray(cachedSalaryCfg) ? cachedSalaryCfg.filter((x) => x.VaiTro !== 'Chủ tiệm') : []
  );

  const [loading, setLoading] = useState(() => !Array.isArray(cachedPnl));
  const [saving, setSaving] = useState(false);
  const [busyExpenseId, setBusyExpenseId] = useState('');
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [expOpen, setExpOpen] = useState(false);
  const [expError, setExpError] = useState('');
  const [expForm, setExpForm] = useState(createEmptyExpense);

  const [deleteExpTarget, setDeleteExpTarget] = useState(null);
  const [deleteExpError, setDeleteExpError] = useState('');

  const [payTarget, setPayTarget] = useState(null);
  const [payError, setPayError] = useState('');
  const [payForm, setPayForm] = useState({
    phuongThucChi: 'Chuyển khoản',
    thuongThem: '0',
    phatThem: '0',
    ghiChu: '',
  });

  const [cfgTarget, setCfgTarget] = useState(null);
  const [cfgError, setCfgError] = useState('');
  const [cfgForm, setCfgForm] = useState({
    luongCoBan: '0',
    donGiaMoiCa: '0',
    tyLeHoaHongDon: '0',
    hoaHongMoiLuotShip: '0',
  });

  const reqSeqRef = useRef(0);

  const loadData = useCallback(
    async (signal, force = false) => {
      const abortSignal = signal instanceof AbortSignal ? signal : undefined;
      const seq = ++reqSeqRef.current;

      // Hydrate warm cache immediately on tab/filter switch
      let hasWarm = false;
      if (!force) {
        if (tab === 'pnl') {
          const c = peekGetCacheData('/finance/pnl', { params: { year } });
          if (Array.isArray(c)) {
            setPnl(c);
            hasWarm = true;
          }
        } else if (tab === 'expenses') {
          const c = peekGetCacheData('/finance/expenses', { params: { month } });
          if (Array.isArray(c)) {
            setExpenses(c);
            hasWarm = true;
          }
        } else if (tab === 'attendance') {
          const c = peekGetCacheData('/finance/attendance', { params: { month } });
          if (Array.isArray(c)) {
            setAttendance(c);
            hasWarm = true;
          }
        } else if (tab === 'payroll') {
          const cp = peekGetCacheData('/finance/payroll', { params: { month } });
          const cc = peekGetCacheData('/finance/salary-configs');
          if (Array.isArray(cp)) setPayroll(cp);
          if (Array.isArray(cc)) setSalaryConfigs(cc.filter((x) => x.VaiTro !== 'Chủ tiệm'));
          if (Array.isArray(cp) && Array.isArray(cc)) hasWarm = true;
        }
      }
      setLoading(!hasWarm);

      try {
        if (tab === 'pnl') {
          const list = await api.get('/finance/pnl', { params: { year }, forceRefresh: force, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setPnl(Array.isArray(list) ? list : []);
        } else if (tab === 'expenses') {
          const list = await api.get('/finance/expenses', { params: { month }, forceRefresh: force, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setExpenses(Array.isArray(list) ? list : []);
        } else if (tab === 'attendance') {
          const list = await api.get('/finance/attendance', { params: { month }, forceRefresh: force, signal: abortSignal });
          if (seq !== reqSeqRef.current) return;
          setAttendance(Array.isArray(list) ? list : []);
        } else if (tab === 'payroll') {
          const [pRes, cRes] = await Promise.all([
            api.get('/finance/payroll', { params: { month }, forceRefresh: force, signal: abortSignal }),
            api.get('/finance/salary-configs', { forceRefresh: force, signal: abortSignal }),
          ]);
          if (seq !== reqSeqRef.current) return;
          setPayroll(Array.isArray(pRes) ? pRes : []);
          setSalaryConfigs((Array.isArray(cRes) ? cRes : []).filter((x) => x.VaiTro !== 'Chủ tiệm'));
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
    loadData(controller.signal, false);
    return () => controller.abort();
  }, [loadData]);

  const handleCreateExpense = async (e) => {
    e.preventDefault();
    setSaving(true);
    setExpError('');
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
      await loadDataRef.current(undefined, true);
    } catch (err) {
      setExpError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteExpense = async () => {
    if (!deleteExpTarget) return;
    setBusyExpenseId(deleteExpTarget.MaChiPhi);
    setDeleteExpError('');
    try {
      await api.delete(`/finance/expenses/${deleteExpTarget.MaChiPhi}`);
      const id = deleteExpTarget.MaChiPhi;
      setDeleteExpTarget(null);
      setBanner({ type: 'success', message: `Đã xóa khoản chi ${id}.` });
      await loadDataRef.current(undefined, true);
    } catch (err) {
      setDeleteExpError(getErrorMessage(err));
    } finally {
      setBusyExpenseId('');
    }
  };

  const handlePaySalary = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    setPayError('');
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
      const paid = payTarget;
      setPayTarget(null);
      setBanner({
        type: 'success',
        message: `Đã chi lương tháng ${paid.ThangNam} cho ${paid.HoTen}.`,
      });
      await loadDataRef.current(undefined, true);
    } catch (err) {
      setPayError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSalaryConfig = async (e) => {
    e.preventDefault();
    if (!cfgTarget) return;
    setSaving(true);
    setCfgError('');
    try {
      await api.put(`/finance/salary-configs/${cfgTarget.MaNhanVien}`, {
        luongCoBan: Number(cfgForm.luongCoBan || 0),
        donGiaMoiCa: Number(cfgForm.donGiaMoiCa || 0),
        tyLeHoaHongDon: Number(cfgForm.tyLeHoaHongDon || 0),
        hoaHongMoiLuotShip: Number(cfgForm.hoaHongMoiLuotShip || 0),
      });
      const updated = cfgTarget;
      setCfgTarget(null);
      setBanner({ type: 'success', message: `Đã cập nhật cấu hình lương ${updated.HoTen}.` });
      await loadDataRef.current(undefined, true);
    } catch (err) {
      setCfgError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openPaySalary = (p) => {
    setPayError('');
    setPayTarget(p);
    setPayForm({
      phuongThucChi: 'Chuyển khoản',
      thuongThem: '0',
      phatThem: '0',
      ghiChu: '',
    });
  };

  const openSalaryConfig = (c) => {
    setCfgError('');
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
              aria-label="Chọn năm báo cáo P&L"
              min="2020"
              max="2035"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="evo-input w-24 text-base sm:text-xs tabular-nums"
            />
          ) : (
            <input
              type="month"
              aria-label="Chọn tháng xem dữ liệu"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="evo-input w-40 text-base sm:text-xs tabular-nums"
            />
          )}
          {tab === 'expenses' && (
            <button
              type="button"
              onClick={() => {
                setExpError('');
                setExpOpen(true);
              }}
              className="evo-btn-primary px-3 py-2 text-xs"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Ghi chi phí
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => loadData(undefined, true)}
            className="evo-btn-secondary px-3 py-2 text-xs"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: '', message: '' })}
      />

      <div role="group" aria-label="Chọn mục tài chính và nhân sự" className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2">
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
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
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
        busyExpenseId={busyExpenseId}
        onRequestDeleteExpense={(ex) => {
          setDeleteExpError('');
          setDeleteExpTarget(ex);
        }}
        openPaySalary={openPaySalary}
        openSalaryConfig={openSalaryConfig}
      />

      <ConfirmModal
        open={Boolean(deleteExpTarget)}
        title="Xác nhận xóa khoản chi"
        message={
          deleteExpTarget
            ? `Bạn có chắc muốn xóa khoản chi ${deleteExpTarget.MaChiPhi} (${deleteExpTarget.TenKhoanChi} — ${formatCurrency(deleteExpTarget.SoTien)})?`
            : ''
        }
        confirmLabel="Xóa khoản chi"
        danger
        busy={Boolean(busyExpenseId)}
        error={deleteExpError}
        onConfirm={handleConfirmDeleteExpense}
        onClose={() => {
          setDeleteExpError('');
          setDeleteExpTarget(null);
        }}
      />

      <CreateExpenseModal
        expOpen={expOpen}
        setExpOpen={(open) => {
          if (!open) setExpError('');
          setExpOpen(open);
        }}
        expError={expError}
        onClearExpError={() => setExpError('')}
        expForm={expForm}
        setExpForm={setExpForm}
        saving={saving}
        handleCreateExpense={handleCreateExpense}
      />
      <PaySalaryModal
        payTarget={payTarget}
        setPayTarget={(val) => {
          if (!val) setPayError('');
          setPayTarget(val);
        }}
        payError={payError}
        onClearPayError={() => setPayError('')}
        payForm={payForm}
        setPayForm={setPayForm}
        saving={saving}
        handlePaySalary={handlePaySalary}
      />
      <SalaryConfigModal
        cfgTarget={cfgTarget}
        setCfgTarget={(val) => {
          if (!val) setCfgError('');
          setCfgTarget(val);
        }}
        cfgError={cfgError}
        onClearCfgError={() => setCfgError('')}
        cfgForm={cfgForm}
        setCfgForm={setCfgForm}
        saving={saving}
        handleUpdateSalaryConfig={handleUpdateSalaryConfig}
      />
    </div>
  );
}
