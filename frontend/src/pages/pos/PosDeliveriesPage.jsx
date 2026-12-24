import DeliveryTimeline from '../../components/DeliveryTimeline';
import { useWorkspaceTab } from '../../components/WorkspaceNav';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  Edit3,
  Phone,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import {
  formatCurrency,
  formatDateTime,
  getDeliveryStatusBadge,
} from '../../utils/format';

const TABS = [
  { id: 'pending', label: 'Chờ giao' },
  { id: 'pendingCod', label: 'Chờ quy COD' },
  { id: 'done', label: 'Hoàn thành' },
  { id: 'failed', label: 'Giao thất bại' },
  { id: 'all', label: 'Tất cả' },
];

const DELIVERY_STATUSES = [
  'Chờ điều phối',
  'Đã nhận lượt',
  'Đang thực hiện',
  'Đã lấy đồ',
  'Giao thành công',
  'Giao thất bại',
  'Đã hủy',
];

export default function PosDeliveriesPage() {
  const [tab, select] = useWorkspaceTab(TABS.map(({ id, label }) => [id, label]));
  const [timeline, setTimeline] = useState(null);
  const [batch, setBatch] = useState([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [editError, setEditError] = useState('');
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({
    pending: 0,
    pendingCod: 0,
    pendingCodAmount: 0,
    done: 0,
    all: 0,
  });
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [shippers, setShippers] = useState([]);
  const [currentShift, setCurrentShift] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [editTarget, setEditTarget] = useState(null);
  const [editStatus, setEditStatus] = useState('');
  const [editShipper, setEditShipper] = useState('');
  const [editNote, setEditNote] = useState('');

  const shippersLoadedRef = useRef(false);
  const reqSeqRef = useRef(0);

  const loadData = useCallback(
    async (targetPage = 1, append = false) => {
      const seq = ++reqSeqRef.current;
      setLoading(true);
      try {
        const params = {
          paged: 1,
          page: targetPage,
          limit: 25,
          ...(tab === 'pendingCod' ? { pendingCod: 1 } : tab === 'failed' ? { status: 'Giao thất bại' } : { group: tab }),
        };
        const [dRes, shRes, shiftRes] = await Promise.allSettled([
          api.get('/deliveries', { params, forceRefresh: true }),
          shippersLoadedRef.current ? Promise.resolve(null) : api.get('/deliveries/shippers'),
          append ? Promise.resolve(null) : api.get('/shifts/current', { forceRefresh: true }),
        ]);
        if (seq !== reqSeqRef.current) return;
        if (shRes.status === 'fulfilled' && shRes.value !== null) {
          shippersLoadedRef.current = true;
          setShippers(shRes.value || []);
        }
        if (!append) {
          setCurrentShift(
            shiftRes.status === 'fulfilled'
              ? Array.isArray(shiftRes.value)
                ? shiftRes.value[0] || null
                : shiftRes.value || null
              : null
          );
        }
        if (dRes.status === 'rejected') throw dRes.reason;
        const d = dRes.value || {};
        setItems((prev) => (append ? [...prev, ...(d.items || [])] : d.items || []));
        setPage(Number(d.page || targetPage));
        setHasMore(Boolean(d.hasMore));
        if (d.counts) setCounts(d.counts);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [tab]
  );

  const loadDataRef = useRef(loadData);
  useEffect(() => {
    loadDataRef.current = loadData;
  }, [loadData]);

  useEffect(() => {
    setBatch([]);
    loadData(1, false);
  }, [loadData]);

  const openEdit = (item) => {
    setEditError('');
    setEditTarget(item);
    setEditStatus(({ 'Chờ điều phối': 'Đã nhận lượt', 'Đã nhận lượt': 'Đang thực hiện', 'Đã lấy đồ': 'Giao thành công' })[item.TrangThaiGiaoNhan] ||
      (item.LoaiLuot === 'Lấy đồ tận nơi' ? 'Đã lấy đồ' : 'Giao thành công'));
    setEditShipper(item.MaNhanVienGiaoHang || '');
    setEditNote(item.GhiChu || '');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    const details = Object.fromEntries(new FormData(e.currentTarget));
    setEditError('');
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.patch(`/deliveries/${editTarget.MaYeuCauGiaoNhan}/status`, {
        trangThaiMoi: editStatus,
        maNhanVienShipper: editShipper && editShipper !== editTarget.MaNhanVienGiaoHang ? editShipper : null,
        ghiChu: editNote.trim() || null,
        lyDoThatBai: details.lyDoThatBai || null,
        thoiGianHenLaiDeXuat: details.thoiGianHenLaiDeXuat || null,
        soTuiNhan: details.soTuiNhan ? Number(details.soTuiNhan) : null,
        ghiChuBanGiao: details.ghiChuBanGiao || null,
        xacNhanDaThuCOD: details.xacNhanDaThuCOD === 'on',
      });
      setEditTarget(null);
      setBanner({
        type: 'success',
        message: `Đã cập nhật ${editTarget.MaYeuCauGiaoNhan} → ${editStatus}.`,
      });
      await loadDataRef.current(1, false);
    } catch (err) {
      setEditError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSettleCod = async (item) => {
    if (!currentShift?.MaCaLamViec) {
      setBanner({ type: 'error', message: 'Cần mở ca thu ngân trước khi quy tiền COD.' });
      return;
    }
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/deliveries/${item.MaYeuCauGiaoNhan}/settle-cod`, {
        maCaLamViec: currentShift.MaCaLamViec,
      });
      setBanner({
        type: 'success',
        message: `Đã quy COD ${formatCurrency((item.SoTienThuHo ?? item.SoTienCanThuHo))} (${item.MaDonGiat}) vào ${currentShift.TenCa}.`,
      });
      setBatch([]);
      await loadDataRef.current(1, false);
      window.dispatchEvent(new Event('evo:shift-updated'));
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  async function settleBatch() {
    if (!currentShift || batch.length < 2) return;
    setBusy(true);
    setEditError('');
    try {
      await api.post('/deliveries/settle-cod-batch', {
        maYeuCauGiaoNhans: batch.map((item) => item.MaYeuCauGiaoNhan),
        maCaLamViec: currentShift.MaCaLamViec,
        phuongThucThanhToan: 'Tiền mặt',
      });
      setBanner({ type: 'success', message: 'Đã thu hồi COD ' + batch.length + ' lượt.' });
      setBatch([]);
      setBatchOpen(false);
      await loadDataRef.current(1, false);
    } catch (error) { setEditError(error.message); }
    finally { setBusy(false); }
  }

  const tabCount = (id) => {
    if (id === 'pending') return counts.pending;
    if (id === 'pendingCod') return counts.pendingCod;
    if (id === 'done') return counts.done;
    if (id === 'failed') return null;
    return counts.all;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Truck aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Giao nhận & COD</h1>
        </div>
        <button
          type="button"
          onClick={() => loadData(1, false)}
          className="evo-btn-secondary px-3 py-2 text-xs"
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Làm mới
        </button>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />
      {tab === 'pendingCod' && <div className="flex flex-wrap items-center gap-2">
        <p>Chọn từ hai lượt của cùng một Shipper để thu hồi gộp.</p>
        <button className="evo-btn-primary" disabled={busy || batch.length < 2 || !currentShift} onClick={() => { setEditError(''); setBatchOpen(true); }}>Thu hồi COD gộp ({batch.length})</button>
      </div>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Đang chờ / đi giao</p>
          <p className="mt-1 text-2xl font-extrabold text-primary tabular-nums">{counts.pending}</p>
        </div>
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Lượt chờ quy COD</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-ink tabular-nums">
            {counts.pendingCod}
          </p>
        </div>
        <div className="evo-card col-span-2 p-3.5 sm:col-span-1">
          <p className="text-xs font-semibold text-slate-500">Tổng COD chờ nộp quầy</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-ink tabular-nums">
            {formatCurrency(counts.pendingCodAmount)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => select(t.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              tab === t.id
                ? 'bg-primary text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t.label}{tabCount(t.id) != null ? ' (' + tabCount(t.id) + ')' : ''}
          </button>
        ))}
      </div>

      <div className="evo-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Đơn / Loại lượt</th>
              <th className="px-3 py-2.5">Khách hàng & Địa chỉ</th>
              <th className="px-3 py-2.5">Shipper</th>
              <th className="px-3 py-2.5">Hẹn giờ</th>
              <th className="px-3 py-2.5 text-right">COD</th>
              <th className="px-3 py-2.5">Trạng thái</th>
              <th className="px-3 py-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {items.map((item) => {
              const cod = Number((item.SoTienThuHo ?? item.SoTienCanThuHo) || 0);
              const canSettleCod =
                item.TrangThaiGiaoNhan === 'Giao thành công' &&
                !item.MaCaThuHoiCOD &&
                cod > 0;
              const isTerminal =
                item.TrangThaiGiaoNhan === 'Giao thành công' ||
                ['Đã hủy', 'Giao thất bại'].includes(item.TrangThaiGiaoNhan);

              return (
                <tr
                  key={item.MaYeuCauGiaoNhan}
                  className={
                    item.LaUuTienKhungGioB2B
                      ? 'bg-amber-50/60 hover:bg-amber-50'
                      : 'hover:bg-surface-subtle/60'
                  }
                >
                  <td className="px-3 py-2.5">
                    <div className="font-mono text-xs font-bold text-primary">
                      {item.MaDonGiat}
                    </div>
                    <div className="text-xs text-slate-600">{item.LoaiLuot}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {item.LaUuTienKhungGioB2B && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-ink">
                          <Clock aria-hidden="true" className="h-3 w-3" />
                          Ưu tiên khung giờ B2B
                        </span>
                      )}
                      {item.LaDonB2B && (
                        <span className="inline-flex items-center rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-primary">
                          B2B
                        </span>
                      )}
                      {item.LaDonB2B && item.KhungGioCoDinh && (
                        <span className="inline-flex items-center rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
                          {item.KhungGioCoDinh}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-ink">{item.TenKhachHang}</div>
                    <a
                      href={`tel:${item.SoDienThoaiNhan}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline tabular-nums"
                    >
                      <Phone aria-hidden="true" className="h-3 w-3" />
                      {item.SoDienThoaiNhan}
                    </a>
                    <div className="text-xs text-slate-500 max-w-xs truncate">
                      {item.DiaChiLayGiao}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs font-semibold text-ink">
                    {item.TenNhanVienGiaoHang || (
                      <span className="text-amber-ink">Chưa phân công</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600 whitespace-nowrap">
                    {formatDateTime(item.ThoiGianHen)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                    {cod > 0 ? (
                      <span className="text-amber-ink">{formatCurrency(cod)}</span>
                    ) : (
                      <span className="text-emerald-ink">0đ</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${getDeliveryStatusBadge(
                        item.TrangThaiGiaoNhan
                      )}`}
                    >
                      {item.TrangThaiGiaoNhan}
                    </span>
                    {item.LyDoThatBai && <p className="mt-1 text-xs">{item.LyDoThatBai}</p>}
                    {item.ThoiGianHenLaiDeXuat && <p className="text-xs">Hẹn lại {formatDateTime(item.ThoiGianHenLaiDeXuat)}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" className="evo-btn-secondary px-2 py-1 text-xs" onClick={() => setTimeline(item.MaYeuCauGiaoNhan)}>Lịch sử</button>
                      {tab === 'pendingCod' && canSettleCod && item.MaNhanVienGiaoHang && <label className="flex items-center gap-1 text-xs">
                        <input type="checkbox" checked={batch.some((row) => row.MaYeuCauGiaoNhan === item.MaYeuCauGiaoNhan)}
                          disabled={busy || (batch.length > 0 && batch[0].MaNhanVienGiaoHang !== item.MaNhanVienGiaoHang)}
                          onChange={(event) => setBatch((current) => event.target.checked ? [...current, item] : current.filter((row) => row.MaYeuCauGiaoNhan !== item.MaYeuCauGiaoNhan))} />
                        Chọn gộp
                      </label>}
                      {canSettleCod && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSettleCod(item)}
                          className="evo-btn-primary px-2.5 py-1 text-xs"
                        >
                          <Coins aria-hidden="true" className="h-3.5 w-3.5" />
                          Quy COD
                        </button>
                      )}
                      {!isTerminal && (
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="evo-btn-secondary px-2.5 py-1 text-xs"
                        >
                          <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
                          Điều phối
                        </button>
                      )}
                      {isTerminal && !canSettleCod && (
                        <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-ink" />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                  Không có lượt giao nhận.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loading}
            onClick={() => loadData(page + 1, true)}
            className="evo-btn-secondary px-4 py-2 text-xs"
          >
            Tải thêm
          </button>
        </div>
      )}

      <Modal open={Boolean(timeline)} title="Lịch sử giao nhận" onClose={() => setTimeline(null)}>
        {timeline && <div className="p-4"><DeliveryTimeline id={timeline} /></div>}
      </Modal>
      <Modal open={batchOpen} title="Xác nhận thu hồi COD gộp" onClose={() => setBatchOpen(false)} closeDisabled={busy}>
        <div className="space-y-3 p-4">
          <StatusBanner type="error" message={editError} />
          <p>{batch[0]?.TenNhanVienGiaoHang} · {batch.length} lượt · {formatCurrency(batch.reduce((sum, row) => sum + Number(row.SoTienThuHo), 0))}</p>
          <p>Tiền mặt · {currentShift?.MaCaLamViec}</p>
          <button className="evo-btn-primary" disabled={busy} onClick={settleBatch}>Xác nhận đã nhận tiền</button>
        </div>
      </Modal>
      <Modal
        open={Boolean(editTarget)}
        onClose={() => !busy && setEditTarget(null)}
        title={editTarget ? `Điều phối ${editTarget.MaYeuCauGiaoNhan}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveEdit} className="p-5 space-y-3.5">
          <StatusBanner type="error" message={editError} />
          {editStatus === 'Giao thất bại' && <>
            <label className="block">Lý do thất bại<input className="evo-input" name="lyDoThatBai" required maxLength={255} /></label>
            <label className="block">Giờ hẹn lại<input className="evo-input" type="datetime-local" name="thoiGianHenLaiDeXuat" /></label>
          </>}
          {editStatus === 'Đã lấy đồ' && <>
            <label className="block">Số túi nhận<input className="evo-input" name="soTuiNhan" type="number" min="1" required /></label>
            <label className="block">Tình trạng bàn giao<input className="evo-input" name="ghiChuBanGiao" maxLength={255} /></label>
          </>}
          {editStatus === 'Giao thành công' && editTarget?.SoTienThuHo > 0 && <label className="block"><input type="checkbox" name="xacNhanDaThuCOD" required /> Đã thu đủ COD</label>}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Shipper</label>
            <select
              value={editShipper}
              onChange={(e) => setEditShipper(e.target.value)}
              className="evo-input text-sm"
            >
              <option value="">Chưa phân công</option>
              {shippers.map((sh) => (
                <option key={sh.MaNhanVien} value={sh.MaNhanVien}>
                  {sh.HoTen} ({sh.SoDienThoai})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Trạng thái</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
              className="evo-input text-sm"
            >
              {DELIVERY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="evo-input text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditTarget(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={busy} className="evo-btn-primary px-4 py-2 text-sm">
              {busy ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
