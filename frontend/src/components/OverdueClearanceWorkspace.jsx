import ShelfLocationEditor from './ShelfLocationEditor';
import { useCallback, useEffect, useState } from 'react';
import { Archive, CalendarClock, PhoneCall } from 'lucide-react';
import { api } from '../api/client';
import Modal from './Modal';
import MoneyInput from './MoneyInput';
import { EmptyState, PageLoader } from './PageState';
import StatusBanner from './StatusBanner';
import { formatCurrency, formatDate, formatDateTime, getHueDateString } from '../utils/format';

const tiers = [
  ['10–30 ngày', (days) => days >= 10 && days <= 30],
  ['31–365 ngày', (days) => days >= 31 && days <= 365],
  ['Trên 365 ngày', (days) => days > 365],
];
const emptyClearance = { hinhThucXuLy: 'Bán thanh lý', moTaDoTon: '', giaNiemYet: '', tieuDeCongKhai: '', moTaCongKhai: '', tinhTrangDo: '', ghiChu: '' };

function legalChecks(row) {
  return [
    ['Quá 365 ngày', row.SoNgayLuuTiem > 365],
    ['Hết hạn gia hạn', !row.GiaHanDenNgay || String(row.GiaHanDenNgay).slice(0, 10) < getHueDateString()],
    ['Đủ 3 ngày liên hệ hoặc khách xác nhận bỏ đồ', row.SoNgayLienHeKhacNhau >= 3 || row.DaXacNhanBoDo],
  ];
}

export default function OverdueClearanceWorkspace({ isOwner = false }) {
  const [tier, setTier] = useState(null);
  const [lotAction, setLotAction] = useState(null);
  const [formError, setFormError] = useState('');
  const [tab, setTab] = useState('overdue');
  const [filter, setFilter] = useState('ACTIVE');
  const [overdue, setOverdue] = useState([]);
  const [clearances, setClearances] = useState([]);
  const [activeShift, setActiveShift] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: 'info', message: '' });

  const [history, setHistory] = useState(null);
  const [contactTarget, setContactTarget] = useState(null);
  const [contactForm, setContactForm] = useState({ kenhLienHe: 'Gọi điện', ketQuaLienHe: 'Không nghe máy', ghiChu: '' });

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

  const loadStatic = useCallback(async () => {
    try {
      const [cl, curShift] = await Promise.all([
        api.get('/overdue/clearances', { forceRefresh: true }),
        api.get('/shifts/current', { forceRefresh: true }),
      ]);
      setClearances(cl || []);
      setActiveShift(Array.isArray(curShift) ? curShift[0] ?? null : curShift ?? null);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  }, []);

  const loadOverdue = useCallback(async () => {
    setLoading(true);
    try {
      const ov = await api.get(`/overdue?filter=${filter}`, { forceRefresh: true });
      setOverdue(ov || []);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  }, [filter]);

  const loadData = useCallback(async () => {
    await Promise.all([loadOverdue(), loadStatic()]);
  }, [loadOverdue, loadStatic]);

  useEffect(() => {
    loadStatic();
  }, [loadStatic]);

  useEffect(() => {
    loadOverdue();
  }, [loadOverdue]);

  const openHistory = async (maDonGiat) => {
    try {
      const res = await api.get(`/overdue/${maDonGiat}/history`, { forceRefresh: true });
      setHistory(res);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleRecordContact = async (e) => {
    e.preventDefault();
    if (!contactTarget) return;
    setBusy(true);
    try {
      await api.post(`/overdue/${contactTarget.MaDonGiat}/contacts`, contactForm);
      setContactTarget(null);
      await Promise.all([
        loadOverdue(),
        history?.summary?.MaDonGiat === contactTarget.MaDonGiat
          ? openHistory(contactTarget.MaDonGiat)
          : Promise.resolve(),
      ]);
      setBanner({ type: 'success', message: 'Đã ghi nhận liên hệ nhắc khách.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleExtend = async (e) => {
    e.preventDefault();
    if (!extTarget) return;
    setBusy(true);
    try {
      await api.post(`/overdue/${extTarget.MaDonGiat}/extensions`, {
        ...extForm,
        trangThaiThanhToan: 'Đã thanh toán',
        maCaLamViec: activeShift?.MaCaLamViec || null,
      });
      setExtTarget(null);
      await loadData();
      window.dispatchEvent(new Event('evo:shift-updated'));
      setBanner({ type: 'success', message: 'Đã gia hạn lưu kho.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handlePayPendingExt = async (maGiaHan, pttt) => {
    setBusy(true);
    try {
      await api.patch(`/overdue/extensions/${maGiaHan}/pay`, {
        phuongThucThanhToan: pttt,
        maCaLamViec: activeShift?.MaCaLamViec || null,
      });
      await Promise.all([
        loadData(),
        history?.summary?.MaDonGiat ? openHistory(history.summary.MaDonGiat) : Promise.resolve(),
      ]);
      window.dispatchEvent(new Event('evo:shift-updated'));
      setBanner({ type: 'success', message: 'Đã thu phí gia hạn lưu kho.' });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async (e) => {
    e.preventDefault();
    if (!clearTarget) return;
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
      await loadData();
      window.dispatchEvent(new Event('evo:shift-updated'));
      setBanner({ type: 'success', message: 'Đã hoàn tất xử lý đồ tồn.' });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const visibleOverdue = tier === null ? overdue : overdue.filter((row) => tiers[tier][1](row.SoNgayLuuTiem));

  async function copyReminder(row) {
    try {
      await navigator.clipboard.writeText('EVO Laundry nhắc quý khách nhận đơn ' + row.MaDonGiat + ' đã lưu tại tiệm ' + row.SoNgayLuuTiem + ' ngày. Vui lòng ghé 42 Lê Lợi, TP. Huế hoặc liên hệ tiệm để hẹn nhận đồ.');
      setBanner({ type: 'success', message: 'Đã sao chép tin nhắn nhắc khách.' });
    } catch { setBanner({ type: 'error', message: 'Không sao chép được tin nhắn trên trình duyệt này.' }); }
  }

  function openLot(kind, lot) {
    setFormError('');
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
        await api.post(root + '/sell', { ...values, giaThanhLy: Number(values.giaThanhLy), maCaLamViec: shift?.MaCaLamViec || null });
      } else await api.patch(root + '/withdraw', values);
      setLotAction(null);
      await loadData();
      setBanner({ type: 'success', message: 'Đã cập nhật lô thanh lý.' });
    } catch (error) { setFormError(error.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: 'info', message: '' })}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {[
            { id: 'overdue', label: `Đồ quá hạn (${overdue.length})` },
            { id: 'clearances', label: `Kệ 2hand & Biên bản (${clearances.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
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

        {tab === 'overdue' && (
          <div className="flex gap-1.5">
            {[
              { id: 'ACTIVE', label: 'Đang tồn' },
              { id: 'ELIGIBLE', label: 'Đủ ĐK thanh lý' },
              { id: 'ALL', label: 'Tất cả' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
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
      </div>

      {tab === 'overdue' && <div className="grid gap-2 sm:grid-cols-3">
        {tiers.map(([label, test], index) => <button type="button" key={label} aria-pressed={tier === index}
          className={'evo-card p-3 text-left ' + (tier === index ? 'ring-2 ring-primary' : '')}
          onClick={() => setTier(tier === index ? null : index)}>
          <span className="block text-xl font-bold">{overdue.filter((row) => test(row.SoNgayLuuTiem)).length}</span>{label}
        </button>)}
      </div>}
      {loading ? (
        <PageLoader label="Đang tải danh sách đồ tồn…" />
      ) : tab === 'overdue' ? (
        <div className="rounded-2xl border border-border-subtle bg-white overflow-x-auto">
          {visibleOverdue.length === 0 ? (
            <EmptyState title="Không có đơn đồ tồn phù hợp" />
          ) : (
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
                {visibleOverdue.map((row) => (
                  <tr key={row.MaDonGiat} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => openHistory(row.MaDonGiat)}
                        className="text-primary hover:underline cursor-pointer"
                      >
                        {row.MaDonGiat}
                      </button>
                      <div className="mt-2"><ShelfLocationEditor order={row} onSaved={loadOverdue} /></div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{row.TenKhachHang}</p>
                      <p className="text-xs text-slate-500">{row.SoDienThoai || 'Khách vãng lai'}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">
                      <span className={row.SoNgayLuuTiem > 365 ? 'text-danger-ink' : 'text-amber-ink'}>
                        {row.SoNgayLuuTiem} ngày
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {formatCurrency(row.PhiLuuKhoDuKien)}
                    </td>
                    <td className="px-4 py-3 text-center tabular-nums">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                          row.SoNgayLienHeKhacNhau >= 3 || row.DaXacNhanBoDo
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {row.DaXacNhanBoDo ? 'Bỏ đồ' : `${row.SoNgayLienHeKhacNhau}/3 ngày`}
                      </span>
                      <progress className="mt-2 block w-20" aria-label="Tiến độ liên hệ tương ứng ba ngày" max={3} value={Math.min(3, row.SoNgayLienHeKhacNhau || 0)} />
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      {row.GiaHanDenNgay ? formatDate(row.GiaHanDenNgay) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.MaThanhLy ? (
                        <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {row.HinhThucXuLy}
                        </span>
                      ) : (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button type="button" className="evo-btn-secondary py-1 px-2 text-xs" onClick={() => copyReminder(row)}>Sao chép tin nhắc</button>
                          {row.SoNgayLuuTiem > 365 && <ul className="w-full text-left text-xs">
                            {legalChecks(row).map(([label, pass]) => <li key={label}>{pass ? '✓' : '○'} {label}</li>)}
                          </ul>}
                          <button
                            type="button"
                            onClick={() => setContactTarget(row)}
                            className="evo-btn-secondary py-1 px-2.5 text-xs"
                          >
                            <PhoneCall className="h-3.5 w-3.5" />
                            Liên hệ
                          </button>
                          <button
                            type="button"
                            onClick={() => setExtTarget(row)}
                            className="evo-btn-secondary py-1 px-2.5 text-xs"
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            Gia hạn
                          </button>
                          {isOwner && Boolean(row.DuDieuKienXuLy) && (
                            <button
                              type="button"
                              onClick={() => { setFormError(''); setClearForm(emptyClearance); setClearTarget(row); }}
                              className="evo-btn-primary py-1 px-2.5 text-xs"
                            >
                              <Archive className="h-3.5 w-3.5" />
                              Thanh lý
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-border-subtle bg-white overflow-x-auto">
          {clearances.length === 0 ? (
            <EmptyState title="Chưa có biên bản thanh lý" />
          ) : (
            <table className="min-w-full divide-y divide-border-soft text-sm">
              <thead className="bg-surface-subtle text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left">Mã TL</th>
                  <th className="px-4 py-3 text-left">Đơn gốc</th>
                  <th className="px-4 py-3 text-left">Hình thức</th>
                  <th className="px-4 py-3 text-left">Mô tả</th>
                  <th className="px-4 py-3 text-right">Số tiền thu</th>
                  <th className="px-4 py-3 text-left">Ngày xử lý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {clearances.map((c) => (
                  <tr key={c.MaThanhLy}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">{c.MaThanhLy}</td>
                    <td className="px-4 py-3 font-mono text-xs">{c.MaDonGiat}</td>
                    <td className="px-4 py-3 font-semibold">{c.HinhThucXuLy}</td>
                    <td className="px-4 py-3 text-slate-700">
                      <p className="font-semibold">{c.TieuDeCongKhai || c.MoTaDoTon}</p>
                      <p>{c.TrangThaiKe2Hand}{c.GiaNiemYet ? ' · Niêm yết ' + formatCurrency(c.GiaNiemYet) : ''}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">
                      {formatCurrency(c.GiaThanhLy)}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      {formatDateTime(c.ThoiDiemXuLy)}
                      <div className="mt-2 flex flex-wrap gap-2">
                        {c.TrangThaiKe2Hand === 'Đang bán' && <button className="evo-btn-primary" onClick={() => openLot('sell', c)}>Chốt bán</button>}
                        {isOwner && c.TrangThaiKe2Hand === 'Đang bán' && <button className="evo-btn-secondary" onClick={() => openLot('withdraw', c)}>Gỡ niêm yết</button>}
                        <button className="evo-btn-secondary" onClick={() => openLot('print', c)}>Biên bản</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Modal Chi tiết liên hệ & gia hạn */}
      <Modal
        open={Boolean(history)}
        onClose={() => setHistory(null)}
        title={history ? `Hồ sơ quá hạn ${history.summary.MaDonGiat}` : ''}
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
                    <div key={g.MaGiaHan} className="rounded-lg bg-surface-subtle p-2.5 flex items-center justify-between gap-2">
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
        onClose={() => setContactTarget(null)}
        title={`Ghi nhận liên hệ ${contactTarget?.MaDonGiat || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordContact} className="space-y-3">
          <select
            value={contactForm.kenhLienHe}
            onChange={(e) => setContactForm((f) => ({ ...f, kenhLienHe: e.target.value }))}
            className="evo-input"
          >
            <option value="Gọi điện">Gọi điện</option>
            <option value="Zalo">Zalo</option>
            <option value="SMS">SMS</option>
          </select>
          <select
            value={contactForm.ketQuaLienHe}
            onChange={(e) => setContactForm((f) => ({ ...f, ketQuaLienHe: e.target.value }))}
            className="evo-input"
          >
            <option value="Không nghe máy">Không nghe máy</option>
            <option value="Đã hẹn ngày đến lấy">Đã hẹn ngày đến lấy</option>
            <option value="Thuê bao không liên lạc được">Thuê bao không liên lạc được</option>
            <option value="Khách xác nhận bỏ đồ">Khách xác nhận bỏ đồ</option>
          </select>
          <input
            type="text"
            placeholder="Ghi chú"
            value={contactForm.ghiChu}
            onChange={(e) => setContactForm((f) => ({ ...f, ghiChu: e.target.value }))}
            className="evo-input"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setContactTarget(null)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Lưu liên hệ
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Gia hạn lưu kho */}
      <Modal
        open={Boolean(extTarget)}
        onClose={() => setExtTarget(null)}
        title={`Gia hạn lưu kho ${extTarget?.MaDonGiat || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleExtend} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Từ ngày</label>
              <input
                type="date"
                required
                value={extForm.tuNgay}
                onChange={(e) => setExtForm((f) => ({ ...f, tuNgay: e.target.value }))}
                className="evo-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Đến ngày</label>
              <input
                type="date"
                required
                value={extForm.denNgay}
                onChange={(e) => setExtForm((f) => ({ ...f, denNgay: e.target.value }))}
                className="evo-input"
              />
            </div>
          </div>
          <select
            value={extForm.phuongThucThanhToan}
            onChange={(e) => setExtForm((f) => ({ ...f, phuongThucThanhToan: e.target.value }))}
            className="evo-input"
          >
            <option value="Tiền mặt">Tiền mặt</option>
            <option value="Chuyển khoản">Chuyển khoản</option>
          </select>
          <input
            type="text"
            placeholder="Ghi chú"
            value={extForm.ghiChu}
            onChange={(e) => setExtForm((f) => ({ ...f, ghiChu: e.target.value }))}
            className="evo-input"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExtTarget(null)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Xác nhận gia hạn
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Thanh lý 1 bước (Chủ tiệm) */}
      <Modal
        open={Boolean(clearTarget)}
        onClose={() => setClearTarget(null)}
        title={`Xử lý đồ tồn ${clearTarget?.MaDonGiat || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleClear} className="space-y-3 p-5">
          <StatusBanner type="error" message={formError} />
          <ul className="text-sm">{clearTarget && legalChecks(clearTarget).map(([label, pass]) => <li key={label}>{pass ? '✓' : '○'} {label}</li>)}</ul>
          <select
            value={clearForm.hinhThucXuLy}
            onChange={(e) => setClearForm((f) => ({ ...f, hinhThucXuLy: e.target.value }))}
            className="evo-input"
          >
            <option value="Bán thanh lý">Bán thanh lý</option>
            <option value="Từ thiện">Từ thiện</option>
            <option value="Tiêu hủy">Tiêu hủy</option>
          </select>
          <input
            type="text"
            required
            placeholder="Mô tả lô đồ / đơn vị tiếp nhận"
            value={clearForm.moTaDoTon}
            onChange={(e) => setClearForm((f) => ({ ...f, moTaDoTon: e.target.value }))}
            className="evo-input"
          />
          {clearForm.hinhThucXuLy === 'Bán thanh lý' && (
            <fieldset className="space-y-2"><legend className="font-bold">Lô thanh lý công khai</legend>
              {[['tieuDeCongKhai', 'Tiêu đề', 150], ['moTaCongKhai', 'Mô tả công khai', 255], ['tinhTrangDo', 'Tình trạng đồ', 100]].map(([key, label, max]) =>
                <label className="block" key={key}>{label}<input className="evo-input" required maxLength={max} value={clearForm[key]} onChange={(event) => setClearForm((form) => ({ ...form, [key]: event.target.value }))} /></label>
              )}
              <label className="block">Giá niêm yết<MoneyInput value={clearForm.giaNiemYet} onChange={(value) => setClearForm((form) => ({ ...form, giaNiemYet: value }))} required /></label>
            </fieldset>
          )}
          <input
            type="text"
            placeholder="Ghi chú"
            value={clearForm.ghiChu}
            onChange={(e) => setClearForm((f) => ({ ...f, ghiChu: e.target.value }))}
            className="evo-input"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setClearTarget(null)} className="evo-btn-secondary">
              Đóng
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary">
              Chốt xử lý
            </button>
          </div>
        </form>
      </Modal>
      {lotAction && <Modal open title={lotAction.kind === 'sell' ? 'Chốt bán lô thanh lý' : lotAction.kind === 'withdraw' ? 'Gỡ niêm yết' : 'Biên bản xử lý đồ tồn'}
        onClose={() => setLotAction(null)} closeDisabled={busy}
        headerRight={lotAction.kind === 'print' && <button className="evo-btn-primary no-print" onClick={() => window.print()}>In biên bản</button>}>
        {lotAction.kind === 'print' ? <div className="print-area space-y-2 p-5">
          <h2 className="text-xl font-bold">Biên bản xử lý đồ tồn {lotAction.lot.MaThanhLy}</h2>
          <p>Đơn gốc {lotAction.lot.MaDonGiat} · {formatDateTime(lotAction.lot.ThoiDiemXuLy)}</p>
          <p>{lotAction.lot.HinhThucXuLy} · {lotAction.lot.TrangThaiKe2Hand}</p>
          <p>{lotAction.lot.MoTaDoTon}</p>
          <p>Giá niêm yết {formatCurrency(lotAction.lot.GiaNiemYet)} · Thực thu {formatCurrency(lotAction.lot.GiaThanhLy)}</p>
          <p>Chủ tiệm {lotAction.lot.TenChuTiem}</p>
        </div> : <form className="space-y-3 p-5" onSubmit={saveLot}>
          <StatusBanner type="error" message={formError} />
          <p className="font-bold">{lotAction.lot.TieuDeCongKhai}</p>
          {lotAction.kind === 'sell' ? <>
            <label className="block">Giá thực thu<input className="evo-input" type="number" name="giaThanhLy" min="1" max="999999999999" defaultValue={lotAction.lot.GiaNiemYet} required /></label>
            <label className="block">Phương thức thanh toán<select className="evo-select" name="phuongThucThanhToan"><option>Tiền mặt</option><option>Chuyển khoản</option></select></label>
          </> : <label className="block">Hình thức xử lý<select className="evo-select" name="hinhThucXuLy"><option>Từ thiện</option><option>Tiêu hủy</option></select></label>}
          <button className="evo-btn-primary" disabled={busy}>Xác nhận</button>
        </form>}
      </Modal>}
    </div>
  );
}
