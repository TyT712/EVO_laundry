import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Clock,
  CreditCard,
  Plus,
  Receipt,
  RefreshCw,
  Settings2,
  Trash2,
  Wallet,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format';

const EXPENSE_GROUPS = [
  'Tiền mặt bằng',
  'Tiền điện',
  'Tiền nước',
  'Bảo trì máy móc',
  'Marketing',
  'Chi phí khác',
];

const EMPTY_EXPENSE = {
  nhomChiPhi: 'Tiền điện',
  tenKhoanChi: '',
  soTien: '',
  ngayChi: new Date().toISOString().slice(0, 10),
  phuongThucChi: 'Chuyển khoản',
  soChungTu: '',
  ghiChu: '',
};

export default function OwnerFinanceHrPage() {
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const [tab, setTab] = useState('pnl');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [month, setMonth] = useState(defaultMonth);

  const [pnl, setPnl] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [payroll, setPayroll] = useState([]);
  const [salaryConfigs, setSalaryConfigs] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [expOpen, setExpOpen] = useState(false);
  const [expForm, setExpForm] = useState(EMPTY_EXPENSE);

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
      setExpForm(EMPTY_EXPENSE);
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
        <div className="evo-card overflow-x-auto">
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
              {expenses.map((ex) => (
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
                      onClick={() => handleDeleteExpense(ex.MaChiPhi)}
                      className="evo-icon-btn text-danger-ink"
                      aria-label="Xóa khoản chi"
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && expenses.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có khoản chi trong tháng {month}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="evo-card overflow-x-auto">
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
              {attendance.map((a) => (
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
              {!loading && attendance.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có dữ liệu chấm công tháng {month}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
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
                          onClick={() => {
                            setPayTarget(p);
                            setPayForm({
                              phuongThucChi: 'Chuyển khoản',
                              thuongThem: '0',
                              phatThem: '0',
                              ghiChu: '',
                            });
                          }}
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
                          onClick={() => {
                            setCfgTarget(c);
                            setCfgForm({
                              luongCoBan: String(c.LuongCoBan || 0),
                              donGiaMoiCa: String(c.DonGiaMoiCa || 0),
                              tyLeHoaHongDon: String(c.TyLeHoaHongDon || 0),
                              hoaHongMoiLuotShip: String(c.HoaHongMoiLuotShip || 0),
                            });
                          }}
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

      {/* Modal Ghi chi phí */}
      <Modal open={expOpen} onClose={() => !saving && setExpOpen(false)} title="Ghi nhận chi phí" maxWidth="max-w-md">
        <form onSubmit={handleCreateExpense} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Nhóm chi phí *</label>
              <select
                value={expForm.nhomChiPhi}
                onChange={(e) => setExpForm({ ...expForm, nhomChiPhi: e.target.value })}
                className="evo-input text-sm"
              >
                {EXPENSE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ngày chi *</label>
              <input
                type="date"
                required
                value={expForm.ngayChi}
                onChange={(e) => setExpForm({ ...expForm, ngayChi: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Tên khoản chi *</label>
            <input
              type="text"
              required
              value={expForm.tenKhoanChi}
              onChange={(e) => setExpForm({ ...expForm, tenKhoanChi: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Số tiền *</label>
              <input
                type="number"
                min="1000"
                required
                value={expForm.soTien}
                onChange={(e) => setExpForm({ ...expForm, soTien: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Phương thức</label>
              <select
                value={expForm.phuongThucChi}
                onChange={(e) => setExpForm({ ...expForm, phuongThucChi: e.target.value })}
                className="evo-input text-sm"
              >
                <option value="Chuyển khoản">Chuyển khoản</option>
                <option value="Tiền mặt">Tiền mặt</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Số chứng từ / Ghi chú</label>
            <input
              type="text"
              value={expForm.ghiChu}
              onChange={(e) => setExpForm({ ...expForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExpOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Lưu
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Chi lương */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => !saving && setPayTarget(null)}
        title={payTarget ? `Chi lương ${payTarget.ThangNam} — ${payTarget.HoTen}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePaySalary} className="p-5 space-y-3.5">
          {payTarget && (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3.5 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Lương tính toán</span>
                <span className="font-bold">{formatCurrency(payTarget.TongThucLinh)}</span>
              </div>
              <div className="mt-1 flex justify-between text-base font-extrabold text-primary">
                <span>Thực chi</span>
                <span>
                  {formatCurrency(
                    Math.max(
                      0,
                      Number(payTarget.TongThucLinh || 0) +
                        Number(payForm.thuongThem || 0) -
                        Number(payForm.phatThem || 0)
                    )
                  )}
                </span>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Thưởng thêm</label>
              <input
                type="number"
                min="0"
                value={payForm.thuongThem}
                onChange={(e) => setPayForm({ ...payForm, thuongThem: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Phạt thêm</label>
              <input
                type="number"
                min="0"
                value={payForm.phatThem}
                onChange={(e) => setPayForm({ ...payForm, phatThem: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Phương thức chi</label>
            <select
              value={payForm.phuongThucChi}
              onChange={(e) => setPayForm({ ...payForm, phuongThucChi: e.target.value })}
              className="evo-input text-sm"
            >
              <option value="Chuyển khoản">Chuyển khoản</option>
              <option value="Tiền mặt">Tiền mặt</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={payForm.ghiChu}
              onChange={(e) => setPayForm({ ...payForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayTarget(null)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Xác nhận chi lương
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Cấu hình lương */}
      <Modal
        open={Boolean(cfgTarget)}
        onClose={() => !saving && setCfgTarget(null)}
        title={cfgTarget ? `Cấu hình lương — ${cfgTarget.HoTen}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdateSalaryConfig} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Lương cơ bản</label>
              <input
                type="number"
                min="0"
                value={cfgForm.luongCoBan}
                onChange={(e) => setCfgForm({ ...cfgForm, luongCoBan: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đơn giá mỗi ca</label>
              <input
                type="number"
                min="0"
                value={cfgForm.donGiaMoiCa}
                onChange={(e) => setCfgForm({ ...cfgForm, donGiaMoiCa: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Hoa hồng đơn (%)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={cfgForm.tyLeHoaHongDon}
                onChange={(e) => setCfgForm({ ...cfgForm, tyLeHoaHongDon: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Hoa hồng / lượt ship</label>
              <input
                type="number"
                min="0"
                value={cfgForm.hoaHongMoiLuotShip}
                onChange={(e) => setCfgForm({ ...cfgForm, hoaHongMoiLuotShip: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCfgTarget(null)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Lưu
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
