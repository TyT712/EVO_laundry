import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, RefreshCw, X } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../../api/client';
import ConfirmModal from '../../components/ConfirmModal';
import Modal from '../../components/Modal';
import MoneyInput from '../../components/MoneyInput';
import {
  DEFAULT_PAGE_SIZE,
  TablePagination,
  TableSearchBar,
} from '../../components/TableControls';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function IncidentsPage() {
  const { user } = useAuth();
  const owner = user.VaiTro === 'Chủ tiệm';
  const [params, setParams] = useSearchParams();
  const pending = params.get('status') === 'pending';

  const cachedIncidents = peekGetCacheData('/incidents');
  const [incidents, setIncidents] = useState(() => (Array.isArray(cachedIncidents) ? cachedIncidents : []));
  const [loading, setLoading] = useState(() => !Array.isArray(cachedIncidents));
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [create, setCreate] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createAmount, setCreateAmount] = useState('0');

  const [target, setTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('Đã duyệt');
  const [amount, setAmount] = useState('');
  const [updateError, setUpdateError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmAction, setConfirmAction] = useState(null); // { sc, status }
  const [confirmError, setConfirmError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const loadIncidents = useCallback(async (force = false) => {
    const cached = !force ? peekGetCacheData('/incidents') : undefined;
    if (Array.isArray(cached)) {
      setIncidents(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const list = await api.get('/incidents', { forceRefresh: force });
      setIncidents(Array.isArray(list) ? list : []);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIncidents(false);
  }, [loadIncidents]);

  async function createIncident(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setCreateError('');
    try {
      await api.post('/incidents', {
        ...values,
        mucTienBoiThuong: Number(createAmount || 0),
      });
      setCreate(false);
      setCreateAmount('0');
      setBanner({ type: 'success', message: 'Đã lập hồ sơ sự cố mới.' });
      await loadIncidents(true);
      window.dispatchEvent(new Event('evo:owner-badges-updated'));
    } catch (error) {
      setCreateError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    setUpdateError('');
    try {
      await api.patch(`/incidents/${target.MaSuCo}`, {
        trangThaiMoi: nextStatus,
        mucTienBoiThuong: Number(amount || 0),
      });
      const maSuCo = target.MaSuCo;
      setTarget(null);
      setBanner({ type: 'success', message: `Đã cập nhật sự cố ${maSuCo} → ${nextStatus}.` });
      await loadIncidents(true);
      window.dispatchEvent(new Event('evo:owner-badges-updated'));
    } catch (err) {
      setUpdateError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleQuickConfirm = async () => {
    if (!confirmAction) return;
    const { sc, status } = confirmAction;
    setBusyId(sc.MaSuCo);
    setConfirmError('');
    try {
      await api.patch(`/incidents/${sc.MaSuCo}`, {
        trangThaiMoi: status,
        mucTienBoiThuong: Number(sc.MucTienBoiThuong || 0),
      });
      setConfirmAction(null);
      setBanner({
        type: 'success',
        message: `${status === 'Đã duyệt' ? 'Đã duyệt' : 'Đã từ chối'} sự cố ${sc.MaSuCo}.`,
      });
      await loadIncidents(true);
      window.dispatchEvent(new Event('evo:owner-badges-updated'));
    } catch (err) {
      setConfirmError(getErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const statusFiltered = useMemo(
    () => incidents.filter((sc) => !pending || sc.TrangThaiXuLy === 'Chờ duyệt'),
    [incidents, pending]
  );

  const visibleIncidents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return statusFiltered;
    return statusFiltered.filter((sc) =>
      [sc.MaSuCo, sc.MaDonGiat, sc.TenKhachHang, sc.HangMucHuHong, sc.MoTaNguyenNhan, sc.TrangThaiXuLy]
        .some((f) => String(f || '').toLowerCase().includes(q))
    );
  }, [statusFiltered, search]);

  const totalPages = Math.max(1, Math.ceil(visibleIncidents.length / DEFAULT_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedIncidents = useMemo(() => {
    const start = (safePage - 1) * DEFAULT_PAGE_SIZE;
    return visibleIncidents.slice(start, start + DEFAULT_PAGE_SIZE);
  }, [visibleIncidents, safePage]);

  useEffect(() => {
    setPage(1);
  }, [search, pending]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <AlertTriangle aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Sự cố & Bồi thường</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="evo-btn-primary px-3.5 py-2 text-xs"
            onClick={() => {
              setCreateError('');
              setCreateAmount('0');
              setCreate(true);
            }}
          >
            Lập sự cố
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => loadIncidents(true)}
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

      <div role="group" aria-label="Lọc trạng thái sự cố" className="flex gap-2">
        <button
          type="button"
          className={!pending ? 'evo-btn-primary text-xs' : 'evo-btn-secondary text-xs'}
          aria-pressed={!pending}
          onClick={() => setParams({})}
        >
          Tất cả ({incidents.length})
        </button>
        <button
          type="button"
          className={pending ? 'evo-btn-primary text-xs' : 'evo-btn-secondary text-xs'}
          aria-pressed={pending}
          onClick={() => setParams({ tab: 'incidents', status: 'pending' })}
        >
          Chờ duyệt ({incidents.filter((sc) => sc.TrangThaiXuLy === 'Chờ duyệt').length})
        </button>
      </div>

      <div className="evo-card overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Tìm mã sự cố, mã đơn, khách, hạng mục…"
          ariaLabel="Tìm hồ sơ sự cố"
          filteredCount={visibleIncidents.length}
          totalCount={statusFiltered.length}
          unitLabel="hồ sơ sự cố"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã sự cố</th>
                <th className="px-3 py-2.5">Đơn / Khách hàng</th>
                <th className="px-3 py-2.5">Hạng mục & Nguyên nhân</th>
                <th className="px-3 py-2.5 text-right">Bồi thường</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading && incidents.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                    Đang tải hồ sơ sự cố…
                  </td>
                </tr>
              )}
              {pagedIncidents.map((sc) => (
              <tr key={sc.MaSuCo} className="hover:bg-surface-subtle/60">
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <div className="font-mono text-xs font-bold text-primary">{sc.MaSuCo}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {formatDateTime(sc.ThoiDiemGhiNhan)}
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-mono text-xs font-semibold">{sc.MaDonGiat}</div>
                  <div className="text-xs text-slate-600">{sc.TenKhachHang}</div>
                </td>
                <td className="px-3 py-2.5 text-xs">
                  <div className="font-semibold text-ink">{sc.HangMucHuHong}</div>
                  <div className="text-slate-500">{sc.MoTaNguyenNhan}</div>
                </td>
                <td className="px-3 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                  <div>{formatCurrency(sc.MucTienBoiThuong)}</div>
                  <div className="text-[11px] font-normal text-slate-500">
                    Trần: {formatCurrency(Number(sc.TongTienDichVu || 0) * 10)}
                  </div>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                      sc.TrangThaiXuLy === 'Đã bồi thường'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                        : sc.TrangThaiXuLy === 'Đã duyệt'
                        ? 'border-sky-300 bg-sky-50 text-primary'
                        : sc.TrangThaiXuLy === 'Chờ duyệt'
                        ? 'border-amber-300 bg-amber-50 text-amber-ink'
                        : 'border-rose-300 bg-rose-50 text-danger-ink'
                    }`}
                  >
                    {sc.TrangThaiXuLy}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                  {owner && sc.TrangThaiXuLy === 'Chờ duyệt' && (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === sc.MaSuCo}
                        onClick={() => {
                          setConfirmError('');
                          setConfirmAction({ sc, status: 'Đã duyệt' });
                        }}
                        className="evo-btn-primary px-2.5 py-1 text-xs"
                      >
                        <Check aria-hidden="true" className="h-3.5 w-3.5" />
                        Duyệt
                      </button>
                      <button
                        type="button"
                        disabled={busyId === sc.MaSuCo}
                        aria-label={`Từ chối sự cố ${sc.MaSuCo}`}
                        title="Từ chối sự cố"
                        onClick={() => {
                          setConfirmError('');
                          setConfirmAction({ sc, status: 'Từ chối' });
                        }}
                        className="evo-btn-secondary px-2 py-1 text-xs text-danger-ink"
                      >
                        <X aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === sc.MaSuCo}
                        onClick={() => {
                          setUpdateError('');
                          setTarget(sc);
                          setNextStatus('Đã duyệt');
                          setAmount(String(sc.MucTienBoiThuong || 0));
                        }}
                        className="evo-btn-secondary px-2.5 py-1 text-xs"
                      >
                        Sửa mức
                      </button>
                    </div>
                  )}
                  {owner && sc.TrangThaiXuLy === 'Đã duyệt' && (
                    <button
                      type="button"
                      disabled={busyId === sc.MaSuCo}
                      onClick={() => {
                        setUpdateError('');
                        setTarget(sc);
                        setNextStatus('Đã bồi thường');
                        setAmount(String(sc.MucTienBoiThuong || 0));
                      }}
                      className="evo-btn-primary px-2.5 py-1 text-xs"
                    >
                      Xác nhận chi
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!loading && pagedIncidents.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-500">
                  {search.trim()
                    ? 'Không tìm thấy hồ sơ sự cố phù hợp.'
                    : pending
                    ? 'Không có sự cố chờ duyệt.'
                    : 'Chưa có hồ sơ sự cố.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
        <TablePagination
          page={safePage}
          totalPages={totalPages}
          totalItems={visibleIncidents.length}
          onPageChange={setPage}
          unitLabel="hồ sơ sự cố"
        />
      </div>

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.status === 'Đã duyệt' ? 'Xác nhận duyệt sự cố' : 'Xác nhận từ chối sự cố'}
        message={
          confirmAction
            ? confirmAction.status === 'Đã duyệt'
              ? `Duyệt sự cố ${confirmAction.sc.MaSuCo} (đơn ${confirmAction.sc.MaDonGiat}) với mức bồi thường ${formatCurrency(confirmAction.sc.MucTienBoiThuong)}?`
              : `Từ chối yêu cầu bồi thường cho sự cố ${confirmAction.sc.MaSuCo} (đơn ${confirmAction.sc.MaDonGiat})?`
            : ''
        }
        confirmLabel={confirmAction?.status === 'Đã duyệt' ? 'Duyệt sự cố' : 'Từ chối'}
        danger={confirmAction?.status === 'Từ chối'}
        busy={Boolean(busyId)}
        error={confirmError}
        onConfirm={handleQuickConfirm}
        onClose={() => {
          setConfirmError('');
          setConfirmAction(null);
        }}
      />

      <Modal
        open={create}
        title="Lập sự cố"
        error={createError}
        onClearError={() => setCreateError('')}
        closeDisabled={saving}
        onClose={() => !saving && setCreate(false)}
        maxWidth="max-w-md"
      >
        <form className="space-y-3.5" onSubmit={createIncident}>
          <div>
            <label htmlFor="inc-order" className="mb-1 block text-xs font-bold text-slate-700">
              Mã đơn giặt *
            </label>
            <input
              id="inc-order"
              className="evo-input text-base sm:text-sm font-mono"
              name="maDonGiat"
              required
              maxLength={20}
              defaultValue={params.get('order') || ''}
            />
          </div>
          <div>
            <label htmlFor="inc-item" className="mb-1 block text-xs font-bold text-slate-700">
              Hạng mục hư hỏng *
            </label>
            <input id="inc-item" className="evo-input text-base sm:text-sm" name="hangMucHuHong" required maxLength={100} />
          </div>
          <div>
            <label htmlFor="inc-reason" className="mb-1 block text-xs font-bold text-slate-700">
              Nguyên nhân *
            </label>
            <textarea id="inc-reason" rows={2} className="evo-input text-base sm:text-sm" name="moTaNguyenNhan" required maxLength={500} />
          </div>
          <div>
            <label htmlFor="inc-amount" className="mb-1 block text-xs font-bold text-slate-700">
              Bồi thường đề xuất (VNĐ)
            </label>
            <MoneyInput
              id="inc-amount"
              aria-describedby="inc-amount-hint"
              value={createAmount}
              onChange={setCreateAmount}
              placeholder="0"
            />
            <p id="inc-amount-hint" className="mt-1 text-[11px] text-slate-500">
              Mức bồi thường tích lũy tối đa bằng 10 lần tổng tiền dịch vụ của đơn.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setCreate(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" className="evo-btn-primary px-4 py-2 text-sm" disabled={saving}>
              {saving ? 'Đang lưu…' : 'Lưu sự cố'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(target)}
        onClose={() => !saving && setTarget(null)}
        closeDisabled={saving}
        title={target ? `Xử lý sự cố ${target.MaSuCo}` : ''}
        error={updateError}
        onClearError={() => setUpdateError('')}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdate} className="space-y-3.5">
          <div>
            <label htmlFor="inc-next-status" className="mb-1 block text-xs font-bold text-slate-700">
              Trạng thái mới
            </label>
            <select
              id="inc-next-status"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="evo-input text-base sm:text-sm"
            >
              <option value="Đã duyệt">Đã duyệt</option>
              <option value="Đã bồi thường">Đã bồi thường</option>
              <option value="Từ chối">Từ chối</option>
            </select>
          </div>
          <div>
            <label htmlFor="inc-edit-amount" className="mb-1 block text-xs font-bold text-slate-700">
              Mức bồi thường (tối đa {formatCurrency(Number(target?.TongTienDichVu || 0) * 10)})
            </label>
            <MoneyInput
              id="inc-edit-amount"
              value={amount}
              onChange={setAmount}
              placeholder="0"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setTarget(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu…' : 'Xác nhận'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
