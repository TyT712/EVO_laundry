import ShelfLocationEditor from './ShelfLocationEditor';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Archive, CalendarClock, Eye, MessageCircle, PhoneCall, RefreshCw, ShieldCheck } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../api/client';
import Modal from './Modal';
import MoneyInput from './MoneyInput';
import { EmptyState, PageLoader } from './PageState';
import StatusBanner from './StatusBanner';
import { DEFAULT_PAGE_SIZE, TablePagination, TableSearchBar } from './TableControls';
import ZaloReminderModal from './ZaloReminderModal';
import { formatCurrency, formatDate, formatDateTime, getHueDateString } from '../utils/format';
import { normalizeZaloPhone } from '../utils/zaloReminder';

const tiers = [
  ['10–30 ngày', (days) => days >= 10 && days <= 30],
  ['31–365 ngày', (days) => days >= 31 && days <= 365],
  ['Trên 365 ngày', (days) => days > 365],
];
const emptyClearance = {
  hinhThucXuLy: 'Bán thanh lý',
  moTaDoTon: '',
  giaNiemYet: '',
  tieuDeCongKhai: '',
  moTaCongKhai: '',
  tinhTrangDo: '',
  ghiChu: '',
};

function legalChecks(row) {
  return [
    ['Quá 365 ngày', row.SoNgayLuuTiem > 365],
    ['Hết hạn gia hạn', !row.GiaHanDenNgay || String(row.GiaHanDenNgay).slice(0, 10) < getHueDateString()],
    ['Đủ 3 ngày liên hệ hoặc khách bỏ đồ', row.SoNgayLienHeKhacNhau >= 3 || row.DaXacNhanBoDo],
  ];
}

export default function OverdueClearanceWorkspace({ isOwner = false }) {
  const [tier, setTier] = useState(null);
  const [lotAction, setLotAction] = useState(null);
  const [lotSellPrice, setLotSellPrice] = useState('');
  const [formError, setFormError] = useState('');
  const [contactError, setContactError] = useState('');
  const [extError, setExtError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [tab, setTab] = useState('overdue');
  const [filter, setFilter] = useState('ACTIVE');

  const cachedOverdue = peekGetCacheData('/overdue?filter=ACTIVE');
  const cachedClearances = peekGetCacheData('/overdue/clearances');
  const cachedShift = peekGetCacheData('/shifts/current');

  const [overdue, setOverdue] = useState(() => (Array.isArray(cachedOverdue) ? cachedOverdue : []));
  const [clearances, setClearances] = useState(() => (Array.isArray(cachedClearances) ? cachedClearances : []));
  const [activeShift, setActiveShift] = useState(() => {
    if (Array.isArray(cachedShift)) return cachedShift[0] ?? null;
    return cachedShift && typeof cachedShift === 'object' ? cachedShift : null;
  });
  const [loading, setLoading] = useState(() => !Array.isArray(cachedOverdue));
  const [banner, setBanner] = useState({ type: 'info', message: '' });

  const [history, setHistory] = useState(null);
  const [contactTarget, setContactTarget] = useState(null);
  const [zaloTarget, setZaloTarget] = useState(null);
  const [contactForm, setContactForm] = useState({
    kenhLienHe: 'Gọi điện',
    ketQuaLienHe: 'Không nghe máy',
    ghiChu: '',
  });

  const [extTarget, setExtTarget] = useState(null);
  const [extForm, setExtForm] = useState(() => ({
    tuNgay: getHueDateString(),
    denNgay: getHueDateString(14),
    phuongThucThanhToan: 'Tiền mặt',
    ghiChu: '',
  }));

  const [clearTarget, setClearTarget] = useState(null);
  const [clearForm, setClearForm] = useState(emptyClearance);
  const [busy, setBusy] = useState(false);
  const [piiResult, setPiiResult] = useState(null);
  const [piiChecking, setPiiChecking] = useState(false);
  const [piiError, setPiiError] = useState('');
  const piiSeqRef = useRef(0);

  const [overdueSearch, setOverdueSearch] = useState('');
  const [overduePage, setOverduePage] = useState(1);
  const [clearanceSearch, setClearanceSearch] = useState('');
  const [clearancePage, setClearancePage] = useState(1);

  const loadStatic = useCallback(async (force = false) => {
    try {
      const [cl, curShift] = await Promise.all([
        api.get('/overdue/clearances', { forceRefresh: force }),
        api.get('/shifts/current', { forceRefresh: force }),
      ]);
      setClearances(Array.isArray(cl) ? cl : []);
      setActiveShift(Array.isArray(curShift) ? curShift[0] ?? null : curShift ?? null);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  }, []);

  const loadOverdue = useCallback(
    async (force = false) => {
      const url = `/overdue?filter=${filter}`;
      const cached = !force ? peekGetCacheData(url) : undefined;
      if (Array.isArray(cached)) {
        setOverdue(cached);
        setLoading(false);
      } else {
        setLoading(true);
      }
      try {
        const ov = await api.get(url, { forceRefresh: force });
        setOverdue(Array.isArray(ov) ? ov : []);
      } catch (err) {
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        setLoading(false);
      }
    },
    [filter]
  );

  const loadData = useCallback(
    async (force = false) => {
      await Promise.all([loadOverdue(force), loadStatic(force)]);
    },
    [loadOverdue, loadStatic]
  );

  useEffect(() => {
    loadStatic(false);
  }, [loadStatic]);

  useEffect(() => {
    loadOverdue(false);
  }, [loadOverdue]);

  const openHistory = async (maDonGiat, force = false) => {
    setHistoryError('');
    try {
      const res = await api.get(`/overdue/${maDonGiat}/history`, { forceRefresh: force });
      setHistory(res);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  };

  const handleRecordContact = async (e) => {
    e.preventDefault();
    if (!contactTarget) return;
    setBusy(true);
    setContactError('');
    try {
      await api.post(`/overdue/${contactTarget.MaDonGiat}/contacts`, contactForm);
      const maDon = contactTarget.MaDonGiat;
      setContactTarget(null);
      await Promise.all([
        loadOverdue(true),
        history?.summary?.MaDonGiat === maDon ? openHistory(maDon, true) : Promise.resolve(),
      ]);
      setBanner({ type: 'success', message: 'Đã ghi nhận liên hệ nhắc khách.' });
    } catch (err) {
      setContactError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleExtend = async (e) => {
    e.preventDefault();
    if (!extTarget) return;
    setBusy(true);
    setExtError('');
    try {
      await api.post(`/overdue/${extTarget.MaDonGiat}/extensions`, {
        ...extForm,
        trangThaiThanhToan: 'Đã thanh toán',
        maCaLamViec: activeShift?.MaCaLamViec || null,
      });
      setExtTarget(null);
      await loadData(true);
      window.dispatchEvent(new Event('evo:shift-updated'));
      setBanner({ type: 'success', message: 'Đã gia hạn lưu kho.' });
    } catch (err) {
      setExtError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePayPendingExt = async (maGiaHan, pttt) => {
    setBusy(true);
    setHistoryError('');
    try {
      await api.patch(`/overdue/extensions/${maGiaHan}/pay`, {
        phuongThucThanhToan: pttt,
        maCaLamViec: activeShift?.MaCaLamViec || null,
      });
      await Promise.all([
        loadData(true),
        history?.summary?.MaDonGiat ? openHistory(history.summary.MaDonGiat, true) : Promise.resolve(),
      ]);
      window.dispatchEvent(new Event('evo:shift-updated'));
      setBanner({ type: 'success', message: 'Đã thu phí gia hạn lưu kho.' });
    } catch (err) {
      setHistoryError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const runPiiCheck = useCallback(async (form, maDonGiat) => {
    if (!maDonGiat) return;
    const seq = ++piiSeqRef.current;
    setPiiChecking(true);
    setPiiError('');
    try {
      const res = await api.post('/overdue/2hand/pii-check', {
        maDonGiat,
        tieuDeCongKhai: String(form.tieuDeCongKhai || '').trim(),
        moTaCongKhai: String(form.moTaCongKhai || '').trim(),
        tinhTrangDo: String(form.tinhTrangDo || '').trim(),
        giaNiemYet: Number(form.giaNiemYet) || 0,
      });
      if (seq !== piiSeqRef.current) return;
      setPiiResult(res && typeof res === 'object' ? res : null);
    } catch (err) {
      if (seq !== piiSeqRef.current) return;
      setPiiResult(null);
      setPiiError(getErrorMessage(err));
    } finally {
      if (seq === piiSeqRef.current) setPiiChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!clearTarget || clearForm.hinhThucXuLy !== 'Bán thanh lý') {
      piiSeqRef.current += 1;
      setPiiResult(null);
      setPiiChecking(false);
      setPiiError('');
      return undefined;
    }
    const hasText = [clearForm.tieuDeCongKhai, clearForm.moTaCongKhai, clearForm.tinhTrangDo].some(
      (value) => String(value || '').trim()
    );
    if (!hasText) {
      piiSeqRef.current += 1;
      setPiiResult(null);
      setPiiChecking(false);
      setPiiError('');
      return undefined;
    }
    const timer = window.setTimeout(() => {
      runPiiCheck(clearForm, clearTarget.MaDonGiat);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    clearTarget,
    clearForm.hinhThucXuLy,
    clearForm.tieuDeCongKhai,
    clearForm.moTaCongKhai,
    clearForm.tinhTrangDo,
    clearForm.giaNiemYet,
    runPiiCheck,
  ]);

  const handleClear = async (e) => {
    e.preventDefault();
    if (!clearTarget) return;
    if (
      clearForm.hinhThucXuLy === 'Bán thanh lý' &&
      (piiResult?.safe === false || piiChecking)
    ) {
      setFormError(
        'Vui lòng loại bỏ toàn bộ thông tin cá nhân (PII) và chờ kiểm tra hoàn tất trước khi đăng Kệ 2hand.'
      );
      return;
    }
    setFormError('');
    setBusy(true);
    try {
      await api.post(`/overdue/${clearTarget.MaDonGiat}/clear`, {
        hinhThucXuLy: clearForm.hinhThucXuLy,
        moTaDoTon: clearForm.moTaDoTon,
        giaNiemYet: clearForm.hinhThucXuLy === 'Bán thanh lý' ? Number(clearForm.giaNiemYet) : null,
        tieuDeCongKhai: clearForm.tieuDeCongKhai.trim(),
        moTaCongKhai: clearForm.moTaCongKhai.trim(),
        tinhTrangDo: clearForm.tinhTrangDo.trim(),
        ghiChu: clearForm.ghiChu.trim() || null,
      });
      setClearTarget(null);
      setClearForm(emptyClearance);
      await loadData(true);
      window.dispatchEvent(new Event('evo:shift-updated'));
      setBanner({ type: 'success', message: 'Đã hoàn tất xử lý đồ tồn.' });
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const visibleOverdue = useMemo(() => {
    const byTier = tier === null ? overdue : overdue.filter((row) => tiers[tier][1](row.SoNgayLuuTiem));
    const q = overdueSearch.trim().toLowerCase();
    if (!q) return byTier;
    return byTier.filter((row) =>
      [row.MaDonGiat, row.TenKhachHang, row.SoDienThoai, row.ViTriKe, row.HinhThucXuLy]
        .some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [overdue, tier, overdueSearch]);

  const overdueTotalPages = Math.max(1, Math.ceil(visibleOverdue.length / DEFAULT_PAGE_SIZE));
  const safeOverduePage = Math.min(overduePage, overdueTotalPages);
  const pagedOverdue = useMemo(() => {
    const start = (safeOverduePage - 1) * DEFAULT_PAGE_SIZE;
    return visibleOverdue.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [visibleOverdue, safeOverduePage]);

  const filteredClearances = useMemo(() => {
    const q = clearanceSearch.trim().toLowerCase();
    if (!q) return clearances;
    return clearances.filter((c) =>
      [c.MaThanhLy, c.MaDonGiat, c.HinhThucXuLy, c.TieuDeCongKhai, c.MoTaDoTon, c.TrangThaiKe2Hand]
        .some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [clearances, clearanceSearch]);

  const clearanceTotalPages = Math.max(1, Math.ceil(filteredClearances.length / DEFAULT_PAGE_SIZE));
  const safeClearancePage = Math.min(clearancePage, clearanceTotalPages);
  const pagedClearances = useMemo(() => {
    const start = (safeClearancePage - 1) * DEFAULT_PAGE_SIZE;
    return filteredClearances.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [filteredClearances, safeClearancePage]);

  useEffect(() => {
    setOverduePage(1);
  }, [overdueSearch, tier, filter]);

  useEffect(() => {
    setClearancePage(1);
  }, [clearanceSearch]);

  async function copyReminder(row) {
    try {
      await navigator.clipboard.writeText(
        'EVO Laundry nhắc quý khách nhận đơn ' +
          row.MaDonGiat +
          ' đã lưu tại tiệm ' +
          row.SoNgayLuuTiem +
          ' ngày. Vui lòng ghé 42 Lê Lợi, TP. Huế hoặc liên hệ tiệm để hẹn nhận đồ.'
      );
      setBanner({ type: 'success', message: 'Đã sao chép tin nhắn nhắc khách.' });
    } catch {
      setBanner({ type: 'error', message: 'Không sao chép được tin nhắn trên trình duyệt này.' });
    }
  }

  function openLot(kind, lot) {
    setFormError('');
    setLotSellPrice(String(lot.GiaNiemYet || ''));
    setLotAction({ kind, lot });
  }

  async function saveLot(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const root = '/overdue/clearances/' + lotAction.lot.MaThanhLy;
    setBusy(true);
    setFormError('');
    try {
      if (lotAction.kind === 'sell') {
        const cash = values.phuongThucThanhToan === 'Tiền mặt';
        const shifts = cash ? await api.get('/shifts/current', { forceRefresh: true }) : [];
        const shift = shifts?.find((item) => item.TrangThaiChotCa === 'Đang mở');
        if (cash && !shift) throw new Error('Cần mở ca thu ngân để ghi nhận tiền mặt.');
        await api.post(root + '/sell', {
          ...values,
          giaThanhLy: Number(lotSellPrice || 0),
          maCaLamViec: shift?.MaCaLamViec || null,
        });
      } else {
        await api.patch(root + '/withdraw', values);
      }
      setLotAction(null);
      await loadData(true);
      window.dispatchEvent(new Event('evo:shift-updated'));
      setBanner({ type: 'success', message: 'Đã cập nhật lô thanh lý.' });
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const piiBlocked =
    clearForm.hinhThucXuLy === 'Bán thanh lý' && (piiResult?.safe === false || piiChecking);
  const piiViolations = Array.isArray(piiResult?.violations) ? piiResult.violations : [];
  const piiPreviewSource =
    piiResult?.publicPreview && typeof piiResult.publicPreview === 'object'
      ? piiResult.publicPreview
      : piiResult
      ? {
          TieuDeCongKhai: clearForm.tieuDeCongKhai,
          MoTaCongKhai: clearForm.moTaCongKhai,
          TinhTrangDo: clearForm.tinhTrangDo,
          GiaNiemYet: clearForm.giaNiemYet,
        }
      : null;
  const piiPreview = piiPreviewSource
    ? {
        title: String(piiPreviewSource.TieuDeCongKhai ?? '').trim(),
        description: String(piiPreviewSource.MoTaCongKhai ?? '').trim(),
        condition: String(piiPreviewSource.TinhTrangDo ?? '').trim(),
        price: Number(piiPreviewSource.GiaNiemYet) || 0,
      }
    : null;

  return (
    <div className="space-y-4">
      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'info', message: '' })}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Chọn khu vực đồ tồn" className="flex flex-wrap gap-1.5">
          {[
            { id: 'overdue', label: `Đồ quá hạn (${overdue.length})` },
            { id: 'clearances', label: `Kệ 2hand & Biên bản (${clearances.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === t.id
                  ? 'border-primary bg-primary text-white'
                  : 'border-border-subtle bg-white text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {tab === 'overdue' && (
            <div role="group" aria-label="Lọc tình trạng đồ quá hạn" className="flex gap-1.5">
              {[
                { id: 'ACTIVE', label: 'Đang tồn' },
                { id: 'ELIGIBLE', label: 'Đủ ĐK thanh lý' },
                { id: 'ALL', label: 'Tất cả' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    filter === f.id
                      ? 'border-primary bg-sky-50 text-primary'
                      : 'border-border-subtle bg-white text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => loadData(true)}
            className="evo-btn-secondary px-2.5 py-1.5 text-xs"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            Làm mới
          </button>
        </div>
      </div>

      {tab === 'overdue' && (
        <div className="grid gap-2 sm:grid-cols-3">
          {tiers.map(([label, test], index) => (
            <button
              type="button"
              key={label}
              aria-pressed={tier === index}
              className={'evo-card p-3 text-left cursor-pointer transition ' + (tier === index ? 'ring-2 ring-primary' : 'hover:border-primary/40')}
              onClick={() => setTier(tier === index ? null : index)}
            >
              <span className="block text-xl font-extrabold text-ink tabular-nums">
                {loading && overdue.length === 0 ? '—' : overdue.filter((row) => test(row.SoNgayLuuTiem)).length}
              </span>
              <span className="text-xs font-semibold text-slate-600">{label}</span>
            </button>
          ))}
        </div>
      )}

      {loading && overdue.length === 0 && tab === 'overdue' ? (
        <PageLoader label="Đang tải danh sách đồ tồn…" />
      ) : tab === 'overdue' ? (
        <div className="rounded-2xl border border-border-subtle bg-white overflow-hidden">
          <TableSearchBar
            value={overdueSearch}
            onChange={setOverdueSearch}
            placeholder="Tìm mã đơn, khách hàng, SĐT, vị trí kệ…"
            ariaLabel="Tìm đơn đồ quá hạn"
            filteredCount={visibleOverdue.length}
            totalCount={overdue.length}
            unitLabel="đơn quá hạn"
          />
          {visibleOverdue.length === 0 ? (
            <EmptyState title="Không có đơn đồ tồn phù hợp" />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border-soft text-sm">
                <thead className="bg-surface-subtle text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left">Mã đơn</th>
                    <th className="px-4 py-3 text-left">Khách hàng</th>
                    <th className="px-4 py-3 text-right">Lưu tiệm</th>
                    <th className="px-4 py-3 text-right">Phí lưu kho</th>
                    <th className="px-4 py-3 text-center">Liên hệ</th>
                    <th className="px-4 py-3 text-left">Gia hạn đến</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {pagedOverdue.map((row) => {
                  const contactSteps = Math.min(3, Number(row.SoNgayLienHeKhacNhau || 0));
                  const contactDone = contactSteps >= 3 || Boolean(row.DaXacNhanBoDo);
                  const pct = row.DaXacNhanBoDo ? 100 : Math.round((contactSteps / 3) * 100);
                  return (
                    <tr key={row.MaDonGiat} className="hover:bg-canvas/60">
                      <td className="px-4 py-3 font-mono text-xs font-bold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openHistory(row.MaDonGiat)}
                          className="text-primary hover:underline cursor-pointer"
                        >
                          {row.MaDonGiat}
                        </button>
                        <div className="mt-1.5">
                          <ShelfLocationEditor order={row} onSaved={() => loadOverdue(true)} compact />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{row.TenKhachHang}</p>
                        <p className="text-xs text-slate-500 tabular-nums">{row.SoDienThoai || 'Khách vãng lai'}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap">
                        <span className={row.SoNgayLuuTiem > 365 ? 'text-danger-ink' : 'text-amber-ink'}>
                          {row.SoNgayLuuTiem} ngày
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatCurrency(row.PhiLuuKhoDuKien)}
                      </td>
                      <td className="px-4 py-3 text-center tabular-nums">
                        <div className="inline-flex flex-col items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
                              contactDone
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            {row.DaXacNhanBoDo ? 'Bỏ đồ' : `${contactSteps}/3 ngày`}
                          </span>
                          <div
                            role="progressbar"
                            aria-label="Tiến độ liên hệ 3 ngày khác nhau"
                            aria-valuemin={0}
                            aria-valuemax={3}
                            aria-valuenow={row.DaXacNhanBoDo ? 3 : contactSteps}
                            className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"
                          >
                            <div
                              className={`h-full rounded-full transition-all ${contactDone ? 'bg-emerald-500' : 'bg-primary'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">
                        {row.GiaHanDenNgay ? formatDate(row.GiaHanDenNgay) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.MaThanhLy ? (
                          <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            {row.HinhThucXuLy}
                          </span>
                        ) : (
                          <div className="flex flex-col items-end gap-1.5">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                className="evo-btn-secondary py-1 px-2 text-xs"
                                onClick={() => copyReminder(row)}
                              >
                                Tin nhắc
                              </button>
                              {normalizeZaloPhone(row.SoDienThoai) && (
                                <button
                                  type="button"
                                  className="evo-btn-secondary py-1 px-2 text-xs"
                                  onClick={() => setZaloTarget(row)}
                                >
                                  <MessageCircle aria-hidden="true" className="h-3.5 w-3.5" />
                                  Nhắc Zalo
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setContactError('');
                                  setContactTarget(row);
                                }}
                                className="evo-btn-secondary py-1 px-2 text-xs"
                              >
                                <PhoneCall aria-hidden="true" className="h-3.5 w-3.5" />
                                Liên hệ
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setExtError('');
                                  setExtTarget(row);
                                }}
                                className="evo-btn-secondary py-1 px-2 text-xs"
                              >
                                <CalendarClock aria-hidden="true" className="h-3.5 w-3.5" />
                                Gia hạn
                              </button>
                              {isOwner && Boolean(row.DuDieuKienXuLy) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFormError('');
                                    setPiiResult(null);
                                    setPiiChecking(false);
                                    setPiiError('');
                                    piiSeqRef.current += 1;
                                    setClearForm(emptyClearance);
                                    setClearTarget(row);
                                  }}
                                  className="evo-btn-primary py-1 px-2 text-xs"
                                >
                                  <Archive aria-hidden="true" className="h-3.5 w-3.5" />
                                  Thanh lý
                                </button>
                              )}
                            </div>
                            {row.SoNgayLuuTiem > 365 && (
                              <ul className="flex flex-wrap justify-end gap-x-2.5 gap-y-0.5 text-[11px]">
                                {legalChecks(row).map(([label, pass]) => (
                                  <li
                                    key={label}
                                    className={pass ? 'font-semibold text-emerald-ink' : 'text-slate-500'}
                                  >
                                    {pass ? '✓' : '○'} {label}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}
          <TablePagination
            page={safeOverduePage}
            totalPages={overdueTotalPages}
            totalItems={visibleOverdue.length}
            onPageChange={setOverduePage}
            unitLabel="đơn quá hạn"
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-border-subtle bg-white overflow-hidden">
          <TableSearchBar
            value={clearanceSearch}
            onChange={setClearanceSearch}
            placeholder="Tìm mã thanh lý, đơn gốc, mô tả, trạng thái…"
            ariaLabel="Tìm biên bản thanh lý và kệ 2hand"
            filteredCount={filteredClearances.length}
            totalCount={clearances.length}
            unitLabel="lô thanh lý"
          />
          {filteredClearances.length === 0 ? (
            <EmptyState
              title={clearanceSearch.trim() ? 'Không có lô thanh lý phù hợp' : 'Chưa có biên bản thanh lý'}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-border-soft text-sm">
                <thead className="bg-surface-subtle text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left">Mã TL</th>
                    <th className="px-4 py-3 text-left">Đơn gốc</th>
                    <th className="px-4 py-3 text-left">Hình thức</th>
                    <th className="px-4 py-3 text-left">Mô tả</th>
                    <th className="px-4 py-3 text-right">Số tiền thu</th>
                    <th className="px-4 py-3 text-left">Ngày xử lý & Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {pagedClearances.map((c) => (
                  <tr key={c.MaThanhLy} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono text-xs font-bold whitespace-nowrap">{c.MaThanhLy}</td>
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{c.MaDonGiat}</td>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">{c.HinhThucXuLy}</td>
                    <td className="px-4 py-3 text-slate-700">
                      <p className="font-semibold text-ink">{c.TieuDeCongKhai || c.MoTaDoTon}</p>
                      <p className="text-xs text-slate-500">
                        {c.TrangThaiKe2Hand}
                        {c.GiaNiemYet ? ' · Niêm yết ' + formatCurrency(c.GiaNiemYet) : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap">
                      {formatCurrency(c.GiaThanhLy)}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      <div>{formatDateTime(c.ThoiDiemXuLy)}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {c.TrangThaiKe2Hand === 'Đang bán' && (
                          <button
                            type="button"
                            className="evo-btn-primary py-1 px-2.5 text-xs"
                            onClick={() => openLot('sell', c)}
                          >
                            Chốt bán
                          </button>
                        )}
                        {isOwner && c.TrangThaiKe2Hand === 'Đang bán' && (
                          <button
                            type="button"
                            className="evo-btn-secondary py-1 px-2.5 text-xs"
                            onClick={() => openLot('withdraw', c)}
                          >
                            Gỡ niêm yết
                          </button>
                        )}
                        <button
                          type="button"
                          className="evo-btn-secondary py-1 px-2.5 text-xs"
                          onClick={() => openLot('print', c)}
                        >
                          Biên bản
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
          <TablePagination
            page={safeClearancePage}
            totalPages={clearanceTotalPages}
            totalItems={filteredClearances.length}
            onPageChange={setClearancePage}
            unitLabel="lô thanh lý"
          />
        </div>
      )}

      {/* Modal Chi tiết liên hệ & gia hạn */}
      <Modal
        open={Boolean(history)}
        onClose={() => setHistory(null)}
        title={history ? `Hồ sơ quá hạn ${history.summary.MaDonGiat}` : ''}
        error={historyError}
        onClearError={() => setHistoryError('')}
        maxWidth="max-w-2xl"
      >
        {history && (
          <div className="space-y-4 text-xs">
            <div>
              <p className="font-bold uppercase text-slate-600 mb-2">
                Nhật ký liên hệ ({history.contacts.length})
              </p>
              {history.contacts.length === 0 ? (
                <p className="text-slate-500">Chưa có lần liên hệ nào.</p>
              ) : (
                <div className="space-y-1.5">
                  {history.contacts.map((c) => (
                    <div key={c.MaNhatKy} className="rounded-lg bg-surface-subtle p-2.5 flex justify-between gap-2">
                      <span>{c.ChiTietThayDoi}</span>
                      <span className="text-slate-500 whitespace-nowrap tabular-nums">
                        {formatDateTime(c.ThoiDiemThaoTac)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="font-bold uppercase text-slate-600 mb-2">
                Gia hạn lưu kho ({history.extensions.length})
              </p>
              {history.extensions.length === 0 ? (
                <p className="text-slate-500">Chưa có phiếu gia hạn.</p>
              ) : (
                <div className="space-y-1.5">
                  {history.extensions.map((g) => (
                    <div key={g.MaGiaHan} className="rounded-lg bg-surface-subtle p-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold tabular-nums">
                          {formatDate(g.TuNgay)} → {formatDate(g.DenNgay)}
                        </span>{' '}
                        · {formatCurrency(g.PhiLuuKho)} · {g.TrangThaiThanhToan} ({g.KenhYeuCau})
                      </div>
                      {g.TrangThaiThanhToan === 'Chờ thanh toán' && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePayPendingExt(g.MaGiaHan, 'Tiền mặt')}
                            className="evo-btn-primary py-1 px-2 text-xs"
                          >
                            Thu tiền mặt
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePayPendingExt(g.MaGiaHan, 'Chuyển khoản')}
                            className="evo-btn-secondary py-1 px-2 text-xs"
                          >
                            Thu CK
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Ghi nhận liên hệ */}
      <Modal
        open={Boolean(contactTarget)}
        onClose={() => !busy && setContactTarget(null)}
        closeDisabled={busy}
        title={`Ghi nhận liên hệ ${contactTarget?.MaDonGiat || ''}`}
        error={contactError}
        onClearError={() => setContactError('')}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordContact} className="space-y-3">
          <div>
            <label htmlFor="ov-contact-channel" className="mb-1 block text-xs font-bold text-slate-700">
              Kênh liên hệ
            </label>
            <select
              id="ov-contact-channel"
              value={contactForm.kenhLienHe}
              onChange={(e) => setContactForm((f) => ({ ...f, kenhLienHe: e.target.value }))}
              className="evo-input"
            >
              <option value="Gọi điện">Gọi điện</option>
              <option value="Zalo">Zalo</option>
              <option value="SMS">SMS</option>
            </select>
          </div>
          <div>
            <label htmlFor="ov-contact-result" className="mb-1 block text-xs font-bold text-slate-700">
              Kết quả liên hệ
            </label>
            <select
              id="ov-contact-result"
              value={contactForm.ketQuaLienHe}
              onChange={(e) => setContactForm((f) => ({ ...f, ketQuaLienHe: e.target.value }))}
              className="evo-input"
            >
              <option value="Không nghe máy">Không nghe máy</option>
              <option value="Đã hẹn ngày đến lấy">Đã hẹn ngày đến lấy</option>
              <option value="Thuê bao không liên lạc được">Thuê bao không liên lạc được</option>
              <option value="Khách xác nhận bỏ đồ">Khách xác nhận bỏ đồ</option>
            </select>
          </div>
          <div>
            <label htmlFor="ov-contact-note" className="mb-1 block text-xs font-bold text-slate-700">
              Ghi chú
            </label>
            <input
              id="ov-contact-note"
              type="text"
              maxLength={255}
              placeholder="Ghi chú thêm (nếu có)"
              value={contactForm.ghiChu}
              onChange={(e) => setContactForm((f) => ({ ...f, ghiChu: e.target.value }))}
              className="evo-input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setContactTarget(null)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              {busy ? 'Đang lưu…' : 'Lưu liên hệ'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Gia hạn lưu kho */}
      <Modal
        open={Boolean(extTarget)}
        onClose={() => !busy && setExtTarget(null)}
        closeDisabled={busy}
        title={`Gia hạn lưu kho ${extTarget?.MaDonGiat || ''}`}
        error={extError}
        onClearError={() => setExtError('')}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleExtend} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ov-ext-from" className="block text-xs font-bold text-slate-700 mb-1">
                Từ ngày *
              </label>
              <input
                id="ov-ext-from"
                type="date"
                required
                value={extForm.tuNgay}
                onChange={(e) => setExtForm((f) => ({ ...f, tuNgay: e.target.value }))}
                className="evo-input tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ov-ext-to" className="block text-xs font-bold text-slate-700 mb-1">
                Đến ngày *
              </label>
              <input
                id="ov-ext-to"
                type="date"
                required
                min={extForm.tuNgay || undefined}
                value={extForm.denNgay}
                onChange={(e) => setExtForm((f) => ({ ...f, denNgay: e.target.value }))}
                className="evo-input tabular-nums"
              />
            </div>
          </div>
          <div>
            <label htmlFor="ov-ext-method" className="block text-xs font-bold text-slate-700 mb-1">
              Phương thức thanh toán
            </label>
            <select
              id="ov-ext-method"
              value={extForm.phuongThucThanhToan}
              onChange={(e) => setExtForm((f) => ({ ...f, phuongThucThanhToan: e.target.value }))}
              className="evo-input"
            >
              <option value="Tiền mặt">Tiền mặt</option>
              <option value="Chuyển khoản">Chuyển khoản</option>
            </select>
          </div>
          <div>
            <label htmlFor="ov-ext-note" className="block text-xs font-bold text-slate-700 mb-1">
              Ghi chú
            </label>
            <input
              id="ov-ext-note"
              type="text"
              maxLength={255}
              placeholder="Ghi chú gia hạn"
              value={extForm.ghiChu}
              onChange={(e) => setExtForm((f) => ({ ...f, ghiChu: e.target.value }))}
              className="evo-input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={busy} onClick={() => setExtTarget(null)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              {busy ? 'Đang xử lý…' : 'Xác nhận gia hạn'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Thanh lý 1 bước (Chủ tiệm) */}
      <Modal
        open={Boolean(clearTarget)}
        onClose={() => !busy && setClearTarget(null)}
        closeDisabled={busy}
        title={`Xử lý đồ tồn ${clearTarget?.MaDonGiat || ''}`}
        error={formError}
        onClearError={() => setFormError('')}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleClear} className="space-y-3">
          {clearTarget && (
            <ul className="rounded-xl border border-border-subtle bg-surface-subtle p-3 space-y-1 text-xs">
              {legalChecks(clearTarget).map(([label, pass]) => (
                <li key={label} className={pass ? 'font-semibold text-emerald-ink' : 'text-slate-500'}>
                  {pass ? '✓' : '○'} {label}
                </li>
              ))}
            </ul>
          )}
          <div>
            <label htmlFor="ov-clear-type" className="mb-1 block text-xs font-bold text-slate-700">
              Hình thức xử lý *
            </label>
            <select
              id="ov-clear-type"
              value={clearForm.hinhThucXuLy}
              onChange={(e) => setClearForm((f) => ({ ...f, hinhThucXuLy: e.target.value }))}
              className="evo-input"
            >
              <option value="Bán thanh lý">Bán thanh lý</option>
              <option value="Từ thiện">Từ thiện</option>
              <option value="Tiêu hủy">Tiêu hủy</option>
            </select>
          </div>
          <div>
            <label htmlFor="ov-clear-desc" className="mb-1 block text-xs font-bold text-slate-700">
              Mô tả lô đồ / đơn vị tiếp nhận *
            </label>
            <input
              id="ov-clear-desc"
              type="text"
              required
              maxLength={255}
              placeholder="Mô tả nội bộ lô đồ"
              value={clearForm.moTaDoTon}
              onChange={(e) => setClearForm((f) => ({ ...f, moTaDoTon: e.target.value }))}
              className="evo-input"
            />
          </div>
          {clearForm.hinhThucXuLy === 'Bán thanh lý' && (
            <fieldset className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-subtle/60 p-3">
              <legend className="px-1 text-xs font-bold text-slate-700">Lô thanh lý công khai (Zero PII)</legend>
              {[
                ['tieuDeCongKhai', 'Tiêu đề công khai *', 150],
                ['moTaCongKhai', 'Mô tả công khai *', 255],
                ['tinhTrangDo', 'Tình trạng đồ *', 100],
              ].map(([key, label, max]) => (
                <div key={key}>
                  <label htmlFor={`ov-clear-${key}`} className="mb-1 block text-xs font-semibold text-slate-700">
                    {label}
                  </label>
                  <input
                    id={`ov-clear-${key}`}
                    className="evo-input text-base sm:text-sm"
                    required
                    maxLength={max}
                    value={clearForm[key]}
                    onChange={(event) => setClearForm((form) => ({ ...form, [key]: event.target.value }))}
                  />
                </div>
              ))}
              <div>
                <label htmlFor="ov-clear-price" className="mb-1 block text-xs font-semibold text-slate-700">
                  Giá niêm yết (VNĐ) *
                </label>
                <MoneyInput
                  id="ov-clear-price"
                  value={clearForm.giaNiemYet}
                  onChange={(value) => setClearForm((form) => ({ ...form, giaNiemYet: value }))}
                  required
                />
              </div>
            </fieldset>
          )}
          {clearForm.hinhThucXuLy === 'Bán thanh lý' && (
            <div className="space-y-2.5 rounded-xl border border-sky-200 bg-sky-50/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-ink">Kiểm tra Zero-PII &amp; Xem trước Kệ 2hand</p>
                  <p className="text-[11px] text-muted-foreground">
                    Tự động quét sau 400ms khi thay đổi nội dung công khai.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => runPiiCheck(clearForm, clearTarget?.MaDonGiat)}
                  disabled={piiChecking || !clearTarget}
                  className="evo-btn-secondary px-2.5 py-1 text-xs"
                >
                  {piiChecking ? 'Đang kiểm tra…' : 'Kiểm tra ngay'}
                </button>
              </div>

              {piiError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] font-semibold text-danger-ink"
                >
                  {piiError}
                </p>
              )}

              {piiResult?.safe === false && (
                <div role="alert" className="rounded-lg border-2 border-rose-400 bg-rose-50 px-3 py-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-danger-ink">
                    <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
                    Phát hiện thông tin cá nhân (PII) — không thể đăng Kệ 2hand!
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] font-semibold text-danger-ink">
                    {piiViolations.map((violation, index) => (
                      <li key={`${violation?.field ?? 'pii'}-${index}`}>
                        <span className="font-extrabold uppercase">
                          {String(violation?.type || violation?.field || 'PII')}
                        </span>
                        {violation?.match ? ` · “${violation.match}”` : ''}
                        {violation?.message ? ` — ${violation.message}` : ''}
                        {violation?.field ? (
                          <span className="ml-1 font-normal opacity-80">({violation.field})</span>
                        ) : null}
                      </li>
                    ))}
                    {piiViolations.length === 0 && (
                      <li>Nội dung công khai chứa thông tin cá nhân không được phép.</li>
                    )}
                  </ul>
                </div>
              )}

              {piiResult?.safe === true && (
                <p className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] font-bold text-emerald-ink">
                  <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                  An toàn Zero-PII — sẵn sàng đăng lên Kệ 2hand công khai.
                </p>
              )}

              {piiPreview && (
                <div className="rounded-xl border border-border-soft bg-white p-3 shadow-xs">
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-primary">
                    <Eye aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    Khách hàng công khai chỉ thấy đúng khối này, 0 thông tin chủ cũ
                  </p>
                  <div className="space-y-1.5">
                    <p className="text-sm font-extrabold text-ink">
                      {piiPreview.title || '(Chưa có tiêu đề)'}
                    </p>
                    <span className="inline-block rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-primary">
                      Tình trạng: {piiPreview.condition || '—'}
                    </span>
                    <p className="whitespace-pre-line text-xs text-slate-600">
                      {piiPreview.description || '(Chưa có mô tả)'}
                    </p>
                    <p className="text-sm font-extrabold text-emerald-ink tabular-nums">
                      Giá niêm yết: {formatCurrency(piiPreview.price)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
          <div>
            <label htmlFor="ov-clear-note" className="mb-1 block text-xs font-bold text-slate-700">
              Ghi chú
            </label>
            <input
              id="ov-clear-note"
              type="text"
              maxLength={255}
              placeholder="Ghi chú"
              value={clearForm.ghiChu}
              onChange={(e) => setClearForm((f) => ({ ...f, ghiChu: e.target.value }))}
              className="evo-input"
            />
          </div>
          <div className="space-y-1.5 pt-2">
            {piiBlocked && (
              <p className="text-right text-[11px] font-semibold text-danger-ink">
                {piiChecking
                  ? 'Đang kiểm tra Zero-PII…'
                  : 'Không thể chốt xử lý khi còn thông tin PII trong nội dung công khai.'}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setClearTarget(null)} className="evo-btn-secondary">
                Đóng
              </button>
              <button type="submit" disabled={busy || piiBlocked} className="evo-btn-primary">
                {busy ? 'Đang xử lý…' : 'Chốt xử lý'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {lotAction && (
        <Modal
          open
          title={
            lotAction.kind === 'sell'
              ? 'Chốt bán lô thanh lý'
              : lotAction.kind === 'withdraw'
              ? 'Gỡ niêm yết'
              : 'Biên bản xử lý đồ tồn'
          }
          error={lotAction.kind !== 'print' ? formError : ''}
          onClearError={() => setFormError('')}
          onClose={() => !busy && setLotAction(null)}
          closeDisabled={busy}
          headerRight={
            lotAction.kind === 'print' && (
              <button type="button" className="evo-btn-primary px-3 py-1.5 text-xs no-print" onClick={() => window.print()}>
                In biên bản
              </button>
            )
          }
        >
          {lotAction.kind === 'print' ? (
            <div className="print-area space-y-2 text-sm">
              <h3 className="text-xl font-extrabold text-ink">Biên bản xử lý đồ tồn {lotAction.lot.MaThanhLy}</h3>
              <p className="text-slate-600 tabular-nums">
                Đơn gốc {lotAction.lot.MaDonGiat} · {formatDateTime(lotAction.lot.ThoiDiemXuLy)}
              </p>
              <p className="font-semibold">
                {lotAction.lot.HinhThucXuLy} · {lotAction.lot.TrangThaiKe2Hand}
              </p>
              <p>{lotAction.lot.MoTaDoTon}</p>
              <p className="tabular-nums">
                Giá niêm yết {formatCurrency(lotAction.lot.GiaNiemYet)} · Thực thu{' '}
                <strong>{formatCurrency(lotAction.lot.GiaThanhLy)}</strong>
              </p>
              <p>Chủ tiệm: {lotAction.lot.TenChuTiem}</p>
            </div>
          ) : (
            <form className="space-y-3.5" onSubmit={saveLot}>
              <p className="font-bold text-ink">{lotAction.lot.TieuDeCongKhai}</p>
              {lotAction.kind === 'sell' ? (
                <>
                  <div>
                    <label htmlFor="ov-lot-price" className="mb-1 block text-xs font-bold text-slate-700">
                      Giá thực thu (VNĐ) *
                    </label>
                    <MoneyInput
                      id="ov-lot-price"
                      value={lotSellPrice}
                      onChange={setLotSellPrice}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="ov-lot-method" className="mb-1 block text-xs font-bold text-slate-700">
                      Phương thức thanh toán
                    </label>
                    <select id="ov-lot-method" className="evo-select" name="phuongThucThanhToan">
                      <option value="Tiền mặt">Tiền mặt</option>
                      <option value="Chuyển khoản">Chuyển khoản</option>
                    </select>
                  </div>
                </>
              ) : (
                <div>
                  <label htmlFor="ov-lot-withdraw" className="mb-1 block text-xs font-bold text-slate-700">
                    Hình thức xử lý
                  </label>
                  <select id="ov-lot-withdraw" className="evo-select" name="hinhThucXuLy">
                    <option value="Từ thiện">Từ thiện</option>
                    <option value="Tiêu hủy">Tiêu hủy</option>
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setLotAction(null)}
                  className="evo-btn-secondary px-4 py-2 text-sm"
                >
                  Hủy
                </button>
                <button type="submit" className="evo-btn-primary px-4 py-2 text-sm" disabled={busy}>
                  {busy ? 'Đang xử lý…' : 'Xác nhận'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
      <ZaloReminderModal
        open={Boolean(zaloTarget)}
        onClose={() => setZaloTarget(null)}
        order={zaloTarget}
        isOverdue={true}
        onRecorded={() => {
          const maDon = zaloTarget?.MaDonGiat;
          loadOverdue(true);
          if (maDon && history?.summary?.MaDonGiat === maDon) {
            openHistory(maDon, true);
          }
          setBanner({ type: 'success', message: 'Đã nhắc Zalo/SMS và tự động ghi nhận lịch sử liên hệ quá hạn.' });
        }}
      />
    </div>
  );
}
