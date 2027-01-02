import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Edit3,
  History,
  Plus,
  RefreshCw,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../api/client';
import Modal from '../components/Modal';
import StatusBanner from '../components/StatusBanner';
import {
  formatCurrency,
  formatDateTime,
  getOrderStatusBadge,
  getPaymentStatusBadge,
} from '../utils/format';

const FILTERS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PHONE', label: 'Có SĐT' },
  { key: 'WALKIN', label: 'Vãng lai' },
  { key: 'LOYAL', label: 'Khách quen' },
];

const EMPTY_FORM = {
  hoTen: '',
  soDienThoai: '',
  loaiKhachHang: 'Cá nhân',
  maSoThue: '',
  email: '',
  diaChi: '',
  ghiChu: '',
};

function buildCustomerParams(page, filter, search) {
  return {
    paged: 1,
    page,
    limit: 25,
    filter,
    search: search.trim() || undefined,
  };
}

export default function CustomersPage() {
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || '';
  const initialCache = peekGetCacheData('/customers', {
    params: buildCustomerParams(1, 'ALL', urlSearch),
  });

  const [items, setItems] = useState(() =>
    Array.isArray(initialCache?.items) ? initialCache.items : []
  );
  const [stats, setStats] = useState(() =>
    initialCache?.stats && typeof initialCache.stats === 'object' ? initialCache.stats : null
  );
  const [total, setTotal] = useState(() => Number(initialCache?.total || 0));
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(() => Boolean(initialCache?.hasMore));
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState(urlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(urlSearch);

  useEffect(() => {
    if (urlSearch && urlSearch !== search) {
      setSearch(urlSearch);
      setDebouncedSearch(urlSearch);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSearch]);
  const [loading, setLoading] = useState(() => !Array.isArray(initialCache?.items));
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [historyData, setHistoryData] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const reqSeqRef = useRef(0);
  const isFirstSearchRef = useRef(true);

  useEffect(() => {
    if (isFirstSearchRef.current) {
      isFirstSearchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      setDebouncedSearch(search);
    }, 180);
    return () => clearTimeout(t);
  }, [search]);

  const loadCustomers = useCallback(
    async (targetPage = 1, append = false, signal = undefined, force = false) => {
      const seq = ++reqSeqRef.current;
      const params = buildCustomerParams(targetPage, filter, debouncedSearch);
      const cached = !append && !force ? peekGetCacheData('/customers', { params }) : undefined;
      if (cached && Array.isArray(cached.items)) {
        setItems(cached.items);
        setTotal(Number(cached.total || 0));
        setPage(Number(cached.page || targetPage));
        setHasMore(Boolean(cached.hasMore));
        if (cached.stats) setStats(cached.stats);
        setLoading(false);
      } else {
        setLoading(true);
      }
      try {
        const data =
          (await api.get('/customers', {
            params,
            forceRefresh: force,
            signal,
          })) || {};
        if (seq !== reqSeqRef.current) return;
        setItems((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []));
        setTotal(Number(data.total || 0));
        setPage(Number(data.page || targetPage));
        setHasMore(Boolean(data.hasMore));
        if (data.stats) setStats(data.stats);
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== reqSeqRef.current) return;
        setBanner({ type: 'error', message: getErrorMessage(err) });
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [filter, debouncedSearch]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadCustomers(1, false, controller.signal, false);
    return () => controller.abort();
  }, [loadCustomers]);

  const openCreate = () => {
    setFormError('');
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (c) => {
    setFormError('');
    setEditing(c);
    setForm({
      hoTen: c.HoTen || '',
      soDienThoai: c.SoDienThoai || '',
      loaiKhachHang: c.LoaiKhachHang || 'Cá nhân',
      maSoThue: c.MaSoThue || '',
      email: c.Email || '',
      diaChi: c.DiaChi || '',
      ghiChu: c.GhiChu || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.hoTen.trim()) {
      setFormError('Vui lòng nhập họ tên khách hàng.');
      return;
    }
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      const payload = {
        hoTen: form.hoTen.trim(),
        soDienThoai: form.soDienThoai.trim() || null,
        loaiKhachHang: form.loaiKhachHang,
        maSoThue: form.maSoThue.trim() || null,
        email: form.email.trim() || null,
        diaChi: form.diaChi.trim() || null,
        ghiChu: form.ghiChu.trim() || null,
      };
      if (editing) {
        await api.put(`/customers/${editing.MaKhachHang}`, payload);
        setBanner({ type: 'success', message: `Đã cập nhật khách hàng ${editing.MaKhachHang}.` });
      } else {
        await api.post('/customers', payload);
        setBanner({ type: 'success', message: 'Đã thêm khách hàng mới.' });
      }
      setFormOpen(false);
      await loadCustomers(1, false, undefined, true);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async (maKhachHang) => {
    const url = `/customers/${maKhachHang}/orders`;
    const cached = peekGetCacheData(url);
    if (cached && typeof cached === 'object') {
      setHistoryData(cached);
      setHistoryLoading(false);
    } else {
      setHistoryLoading(true);
      setHistoryData({ customer: null, orders: [] });
    }
    try {
      const data = await api.get(url);
      setHistoryData(data);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
      if (!cached) setHistoryData(null);
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Khách hàng</h1>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
            {stats ? stats.total : '—'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => loadCustomers(1, false, undefined, true)}
            className="evo-btn-secondary px-3 py-2 text-xs"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
          <button type="button" onClick={openCreate} className="evo-btn-primary px-3.5 py-2 text-xs">
            <UserPlus aria-hidden="true" className="h-4 w-4" />
            Thêm khách hàng
          </button>
        </div>
      </div>

      <StatusBanner
        type={banner.type}
        message={banner.message}
        onClose={() => setBanner({ type: '', message: '' })}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Tổng khách</p>
          <p className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
            {stats ? stats.total : '—'}
          </p>
        </div>
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Có SĐT</p>
          <p className="mt-1 text-2xl font-extrabold text-primary tabular-nums">
            {stats ? stats.withPhone : '—'}
          </p>
        </div>
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Vãng lai</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-700 tabular-nums">
            {stats ? stats.walkIn : '—'}
          </p>
        </div>
        <div className="evo-card p-3.5">
          <p className="text-xs font-semibold text-slate-500">Khách quen (≥25 đơn)</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-ink tabular-nums">
            {stats ? stats.loyal : '—'}
          </p>
        </div>
      </div>

      <div className="evo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Lọc nhóm khách hàng" className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  filter === f.key
                    ? 'bg-primary text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              aria-label="Tìm khách hàng theo tên, số điện thoại, mã khách hàng hoặc địa chỉ"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, SĐT, mã KH, địa chỉ..."
              className="evo-input pl-9 text-base sm:text-sm"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã KH</th>
                <th className="px-3 py-2.5">Khách hàng</th>
                <th className="px-3 py-2.5">Số điện thoại</th>
                <th className="px-3 py-2.5">Loại</th>
                <th className="px-3 py-2.5 text-right">Điểm</th>
                <th className="px-3 py-2.5 text-right">Số đơn</th>
                <th className="px-3 py-2.5 text-right">Tổng chi tiêu</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading && items.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">
                    Đang tải danh sách khách hàng…
                  </td>
                </tr>
              )}
              {items.map((c) => (
                <tr key={c.MaKhachHang} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
                    {c.MaKhachHang}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-ink">{c.HoTen}</div>
                    {c.DiaChi && (
                      <div className="text-xs text-slate-500 truncate max-w-xs" title={c.DiaChi}>
                        {c.DiaChi}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                    {c.SoDienThoai ? (
                      <span className="font-medium text-ink">{c.SoDienThoai}</span>
                    ) : (
                      <span className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                        Vãng lai
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {c.LoaiKhachHang === 'Doanh nghiệp' ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-800">
                        <Building2 aria-hidden="true" className="h-3 w-3" />
                        Doanh nghiệp
                      </span>
                    ) : (
                      <span className="text-xs text-slate-600">Cá nhân</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-primary tabular-nums whitespace-nowrap">
                    {Number(c.DiemTichLuy || 0).toLocaleString('vi-VN')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums whitespace-nowrap">
                    {c.SoDonDaGui || 0}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                    {formatCurrency(c.TongChiTieu)}
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openHistory(c.MaKhachHang)}
                        className="evo-btn-secondary px-2.5 py-1 text-xs"
                      >
                        <History aria-hidden="true" className="h-3.5 w-3.5" />
                        Đơn
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="evo-btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
                        Sửa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">
                    Không có dữ liệu khách hàng.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
          <span className="tabular-nums">
            Hiển thị {items.length} / {total} khách hàng
          </span>
          {hasMore && (
            <button
              type="button"
              disabled={loading}
              onClick={() => loadCustomers(page + 1, true, undefined, false)}
              className="evo-btn-secondary px-3 py-1.5 text-xs"
            >
              <Plus aria-hidden="true" className="h-3.5 w-3.5" />
              Tải thêm
            </button>
          )}
        </div>
      </div>

      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        closeDisabled={saving}
        title={editing ? `Cập nhật ${editing.MaKhachHang}` : 'Thêm khách hàng'}
        error={formError}
        onClearError={() => setFormError('')}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label htmlFor="cust-name" className="mb-1 block text-xs font-bold text-slate-700">
              Họ tên *
            </label>
            <input
              id="cust-name"
              type="text"
              required
              maxLength={100}
              autoFocus
              value={form.hoTen}
              onChange={(e) => setForm({ ...form, hoTen: e.target.value })}
              className="evo-input text-base sm:text-sm"
              placeholder="Nguyễn Văn A"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cust-phone" className="mb-1 block text-xs font-bold text-slate-700">
                Số điện thoại
              </label>
              <input
                id="cust-phone"
                type="tel"
                maxLength={15}
                value={form.soDienThoai}
                onChange={(e) => setForm({ ...form, soDienThoai: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
                placeholder="Để trống nếu vãng lai"
              />
            </div>
            <div>
              <label htmlFor="cust-type" className="mb-1 block text-xs font-bold text-slate-700">
                Loại khách hàng
              </label>
              <select
                id="cust-type"
                value={form.loaiKhachHang}
                disabled={Boolean(editing)}
                onChange={(e) => setForm({ ...form, loaiKhachHang: e.target.value })}
                className="evo-input text-base sm:text-sm"
              >
                <option value="Cá nhân">Cá nhân</option>
                <option value="Doanh nghiệp">Doanh nghiệp</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cust-tax" className="mb-1 block text-xs font-bold text-slate-700">
                Mã số thuế
              </label>
              <input
                id="cust-tax"
                type="text"
                maxLength={30}
                value={form.maSoThue}
                onChange={(e) => setForm({ ...form, maSoThue: e.target.value })}
                className="evo-input text-base sm:text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cust-email" className="mb-1 block text-xs font-bold text-slate-700">
                Email
              </label>
              <input
                id="cust-email"
                type="email"
                maxLength={120}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="evo-input text-base sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cust-addr" className="mb-1 block text-xs font-bold text-slate-700">
              Địa chỉ
            </label>
            <input
              id="cust-addr"
              type="text"
              maxLength={255}
              value={form.diaChi}
              onChange={(e) => setForm({ ...form, diaChi: e.target.value })}
              className="evo-input text-base sm:text-sm"
              placeholder="TP. Huế"
            />
          </div>

          <div>
            <label htmlFor="cust-note" className="mb-1 block text-xs font-bold text-slate-700">
              Ghi chú
            </label>
            <input
              id="cust-note"
              type="text"
              maxLength={255}
              value={form.ghiChu}
              onChange={(e) => setForm({ ...form, ghiChu: e.target.value })}
              className="evo-input text-base sm:text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setFormOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu…' : 'Lưu'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(historyData)}
        onClose={() => setHistoryData(null)}
        title={
          historyData?.customer
            ? `Lịch sử đơn — ${historyData.customer.HoTen}`
            : 'Lịch sử đơn hàng'
        }
        maxWidth="max-w-3xl"
      >
        {historyLoading ? (
          <p className="py-8 text-center text-sm text-slate-500">Đang tải…</p>
        ) : (
          <div className="space-y-3">
            {historyData?.customer && (
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border-subtle bg-surface-subtle px-4 py-2.5 text-xs">
                <span>
                  Mã: <strong className="font-mono">{historyData.customer.MaKhachHang}</strong>
                </span>
                <span>
                  SĐT: <strong className="tabular-nums">{historyData.customer.SoDienThoai || 'Vãng lai'}</strong>
                </span>
                <span>
                  Điểm tích lũy:{' '}
                  <strong className="text-primary tabular-nums">
                    {Number(historyData.customer.DiemTichLuy || 0).toLocaleString('vi-VN')} điểm
                  </strong>
                </span>
                <span>
                  Quy đổi tối đa{' '}
                  <strong>
                    {formatCurrency(Math.floor(Number(historyData.customer.DiemTichLuy || 0) / 100) * 1000)}
                  </strong>
                </span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-subtle font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-2.5 py-2 whitespace-nowrap">Mã đơn</th>
                    <th className="px-2.5 py-2 whitespace-nowrap">Ngày tạo</th>
                    <th className="px-2.5 py-2 whitespace-nowrap">Trạng thái</th>
                    <th className="px-2.5 py-2 whitespace-nowrap">Thanh toán</th>
                    <th className="px-2.5 py-2 text-right whitespace-nowrap">Đổi điểm</th>
                    <th className="px-2.5 py-2 text-right whitespace-nowrap">Tổng tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {(historyData?.orders || []).map((o) => (
                    <tr key={o.MaDonGiat}>
                      <td className="px-2.5 py-2 font-mono font-semibold text-ink whitespace-nowrap">{o.MaDonGiat}</td>
                      <td className="px-2.5 py-2 tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateTime(o.ThoiDiemTao)}
                      </td>
                      <td className="px-2.5 py-2 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getOrderStatusBadge(
                            o.TrangThaiDon
                          )}`}
                        >
                          {o.TrangThaiDon}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getPaymentStatusBadge(
                            o.TrangThaiThanhToan
                          )}`}
                        >
                          {o.TrangThaiThanhToan}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                        {o.DiemSuDung > 0 ? o.DiemSuDung + ' điểm' : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right font-bold tabular-nums text-ink whitespace-nowrap">
                        {formatCurrency(o.TongTienThanhToan)}
                      </td>
                    </tr>
                  ))}
                  {(historyData?.orders || []).length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                        Chưa có đơn hàng.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
