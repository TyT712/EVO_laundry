import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ClipboardList,
  Edit3,
  History,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import Modal from '../components/Modal';
import {
  formatCurrency,
  formatDateTime,
  getOrderStatusBadge,
  getPaymentStatusBadge,
} from '../utils/format';

const EMPTY_FORM = {
  maKhachHang: '',
  hoTen: '',
  soDienThoai: '',
  isWalkIn: false,
  diaChi: '',
  ghiChu: '',
};

export default function CustomersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [customers, setCustomers] = useState([]);
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [stats, setStats] = useState({ total: 0, withPhone: 0, walkIn: 0, loyal: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => (searchParams.get('q') || '').trim());
  const [filterType, setFilterType] = useState('ALL'); // ALL | PHONE | WALKIN | LOYAL
  const requestSeqRef = useRef(0);

  // Modal Thêm / Sửa khách hàng
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const hoTenRef = useRef(null);
  const sdtRef = useRef(null);

  // Modal Lịch sử đơn của khách hàng
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState({ customer: null, orders: [] });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [search]);

  const loadCustomers = useCallback(
    async (targetPage = 1) => {
      const seq = ++requestSeqRef.current;
      if (targetPage === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }
      setError('');
      try {
        const res = await api.get(
          `/api/customers?paged=1&page=${targetPage}&limit=25&filter=${filterType}&search=${encodeURIComponent(
            debouncedSearch
          )}`
        );
        if (seq !== requestSeqRef.current) return;

        if (Array.isArray(res)) {
          const all = res;
          const total = all.length;
          const withPhone = all.filter((c) => Boolean(c.SoDienThoai)).length;
          const walkIn = total - withPhone;
          const loyal = all.filter((c) => Number(c.SoDonDaGui || 0) >= 25).length;
          const kw = debouncedSearch.toLowerCase();
          const filtered = all.filter((c) => {
            if (filterType === 'PHONE' && !c.SoDienThoai) return false;
            if (filterType === 'WALKIN' && c.SoDienThoai) return false;
            if (filterType === 'LOYAL' && Number(c.SoDonDaGui || 0) < 25) return false;
            if (!kw) return true;
            return (
              String(c.MaKhachHang || '').toLowerCase().includes(kw) ||
              String(c.HoTen || '').toLowerCase().includes(kw) ||
              String(c.SoDienThoai || '').toLowerCase().includes(kw) ||
              String(c.DiaChi || '').toLowerCase().includes(kw) ||
              String(c.GhiChu || '').toLowerCase().includes(kw)
            );
          });
          const start = (targetPage - 1) * 25;
          const slice = filtered.slice(start, start + 25);
          setStats({ total, withPhone, walkIn, loyal });
          setTotalCustomers(filtered.length);
          setPage(targetPage);
          setHasMore(start + slice.length < filtered.length);
          setCustomers((prev) =>
            targetPage === 1 ? slice : [...prev, ...slice]
          );
          return;
        }

        const items = Array.isArray(res?.items) ? res.items : [];
        const total = Number(res?.total ?? items.length);
        const nextHasMore = Boolean(res?.hasMore);
        if (res?.stats) {
          setStats({
            total: Number(res.stats.total ?? 0),
            withPhone: Number(res.stats.withPhone ?? 0),
            walkIn: Number(res.stats.walkIn ?? 0),
            loyal: Number(res.stats.loyal ?? 0),
          });
        }
        setTotalCustomers(total);
        setPage(targetPage);
        setHasMore(nextHasMore);
        setCustomers((prev) => {
          if (targetPage === 1) return items;
          const seen = new Set(prev.map((item) => item.MaKhachHang));
          return [...prev, ...items.filter((item) => !seen.has(item.MaKhachHang))];
        });
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(err.message || 'Không thể tải danh sách khách hàng.');
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [filterType, debouncedSearch]
  );

  useEffect(() => {
    loadCustomers(1);
  }, [loadCustomers]);

  useEffect(() => {
    const trimmed = search.trim();
    const current = searchParams.get('q') || '';
    if (trimmed === current) return;
    const next = new URLSearchParams(searchParams);
    if (trimmed) {
      next.set('q', trimmed);
    } else {
      next.delete('q');
    }
    setSearchParams(next, { replace: true });
  }, [search, searchParams, setSearchParams]);

  const openCreateModal = () => {
    setEditingCustomer(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEditModal = (customer) => {
    setEditingCustomer(customer);
    setForm({
      maKhachHang: customer.MaKhachHang,
      hoTen: customer.HoTen || '',
      soDienThoai: customer.SoDienThoai || '',
      isWalkIn: !customer.SoDienThoai,
      diaChi: customer.DiaChi || '',
      ghiChu: customer.GhiChu || '',
    });
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});

    const nextErrs = {};
    if (!form.hoTen.trim()) {
      nextErrs.hoTen = 'Vui lòng nhập họ tên khách hàng.';
    }
    if (!form.isWalkIn && !form.soDienThoai.trim()) {
      nextErrs.soDienThoai = 'Vui lòng nhập số điện thoại hoặc chọn Khách vãng lai.';
    }
    if (Object.keys(nextErrs).length > 0) {
      setFieldErrors(nextErrs);
      setFormError('Vui lòng kiểm tra các trường bắt buộc.');
      if (nextErrs.hoTen) hoTenRef.current?.focus();
      else if (nextErrs.soDienThoai) sdtRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      const payload = {
        maKhachHang: form.maKhachHang.trim() || undefined,
        hoTen: form.hoTen.trim(),
        soDienThoai: form.isWalkIn ? null : form.soDienThoai.trim(),
        diaChi: form.diaChi.trim() || null,
        ghiChu: form.ghiChu.trim() || null,
      };

      if (editingCustomer) {
        await api.put(`/api/customers/${editingCustomer.MaKhachHang}`, payload);
      } else {
        await api.post('/api/customers', payload);
      }

      setModalOpen(false);
      await loadCustomers(1);
    } catch (err) {
      setFormError(err.message || 'Không thể lưu thông tin khách hàng.');
    } finally {
      setSaving(false);
    }
  };

  const openHistoryModal = async (customer) => {
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryData({ customer, orders: [] });
    try {
      const res = await api.get(`/api/customers/${customer.MaKhachHang}/orders`);
      setHistoryData({
        customer: res?.customer || customer,
        orders: Array.isArray(res?.orders) ? res.orders : [],
      });
    } catch (err) {
      setError(err.message || 'Không thể tải lịch sử đơn của khách hàng.');
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Quản lý Khách hàng</h1>
          <p className="text-sm text-slate-600">
            Tra cứu đối soát theo SĐT, cập nhật địa chỉ giao nhận tại TP. Huế và theo dõi lịch sử gửi đồ của khách.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadCustomers(1)}
            className="evo-btn-secondary px-3.5 py-2 text-sm"
          >
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="evo-btn-primary px-4 py-2 text-sm"
          >
            <UserPlus aria-hidden="true" className="h-4 w-4" />
            Thêm khách hàng
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-danger-ink"
        >
          {error}
        </div>
      )}

      {/* Thẻ thống kê nhanh */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="evo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Tổng khách hàng</span>
            <Users aria-hidden="true" className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">{stats.total}</p>
        </div>
        <div className="evo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Khách có SĐT</span>
            <Phone aria-hidden="true" className="h-4 w-4 text-emerald-ink" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-ink tabular-nums">{stats.withPhone}</p>
        </div>
        <div className="evo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Khách vãng lai</span>
            <UserCheck aria-hidden="true" className="h-4 w-4 text-amber-ink" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-ink tabular-nums">{stats.walkIn}</p>
        </div>
        <div className="evo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Khách thân thiết (&ge;25 đơn)</span>
            <ClipboardList aria-hidden="true" className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-primary tabular-nums">{stats.loyal}</p>
        </div>
      </div>

      {/* Bộ lọc & Tìm kiếm */}
      <div className="evo-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-border-subtle bg-surface-subtle">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'PHONE', label: 'Có SĐT' },
              { id: 'LOYAL', label: 'Thân thiết (>= 25 đơn)' },
              { id: 'WALKIN', label: 'Khách vãng lai' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filterType === tab.id}
                onClick={() => setFilterType(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  filterType === tab.id
                    ? 'bg-primary text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-border-subtle hover:bg-sky-50 hover:text-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-80">
            <label htmlFor="cust-search" className="sr-only">
              Tìm kiếm khách hàng theo tên, SĐT, mã khách hàng hoặc địa chỉ
            </label>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              id="cust-search"
              type="search"
              name="customerSearch"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, SĐT, mã KH, địa chỉ Huế…"
              className="evo-input pl-9 pr-3"
            />
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-border-soft">
          {customers.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-600">
              {loading ? 'Đang tải danh sách khách hàng…' : 'Không tìm thấy khách hàng phù hợp.'}
            </div>
          ) : (
            customers.map((c) => (
              <div key={c.MaKhachHang} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-bold text-ink leading-snug">{c.HoTen}</p>
                    <p className="font-mono text-xs font-semibold text-slate-500 mt-0.5">
                      {c.MaKhachHang}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-bold font-data text-primary">
                      {formatCurrency(c.TongChiTieu || 0)}
                    </p>
                    <span className="mt-0.5 inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-bold text-primary">
                      {c.SoDonDaGui || 0} đơn
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {c.SoDienThoai ? (
                    <a
                      href={`tel:${c.SoDienThoai}`}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-primary tabular-nums hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Phone aria-hidden="true" className="h-3.5 w-3.5" />
                      {c.SoDienThoai}
                    </a>
                  ) : (
                    <span className="inline-flex min-h-[36px] items-center rounded-full border border-border-subtle bg-surface-subtle px-3 py-1 text-xs font-medium text-slate-600">
                      Khách vãng lai
                    </span>
                  )}
                </div>

                {c.DiaChi && (
                  <p className="flex items-start gap-1.5 text-xs text-slate-700">
                    <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-500" />
                    <span>{c.DiaChi}</span>
                  </p>
                )}

                {c.GhiChu && (
                  <p className="text-xs text-slate-600 line-clamp-2">Ghi chú: {c.GhiChu}</p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openHistoryModal(c)}
                    className="evo-btn-secondary min-h-[36px] flex-1 px-3 py-1.5 text-xs"
                  >
                    <History aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                    Đơn hàng
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(c)}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-sky-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
                    Sửa
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng danh sách khách hàng"
          className="hidden md:block max-h-[70vh] overflow-auto"
        >
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mã KH</th>
                <th scope="col" className="px-4 py-3 font-semibold">Họ tên</th>
                <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Số điện thoại</th>
                <th scope="col" className="px-4 py-3 font-semibold">Địa chỉ</th>
                <th scope="col" className="px-4 py-3 font-semibold">Ghi chú</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Số đơn</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Tổng đã chi</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-600">
                    {loading ? 'Đang tải danh sách khách hàng…' : 'Không tìm thấy khách hàng phù hợp.'}
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.MaKhachHang} className="hover:bg-surface-subtle">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
                      {c.MaKhachHang}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-ink whitespace-nowrap">
                      {c.HoTen}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {c.SoDienThoai ? (
                        <a
                          href={`tel:${c.SoDienThoai}`}
                          className="inline-flex min-h-[32px] py-1 px-1.5 -mx-1.5 items-center gap-1 font-medium text-primary hover:underline tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
                        >
                          <Phone aria-hidden="true" className="h-3.5 w-3.5" />
                          {c.SoDienThoai}
                        </a>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-slate-600">
                          Khách vãng lai
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-xs">
                      {c.DiaChi ? (
                        <span className="inline-flex items-start gap-1">
                          <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-500" />
                          <span>{c.DiaChi}</span>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-[180px] truncate">
                      {c.GhiChu || '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                      <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-primary">
                        {c.SoDonDaGui || 0} đơn
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                      {formatCurrency(c.TongChiTieu || 0)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openHistoryModal(c)}
                          className="evo-btn-secondary px-2.5 py-1.5 text-xs"
                          title="Xem lịch sử đơn giặt"
                        >
                          <History aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                          Đơn hàng
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-sky-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          title="Chỉnh sửa thông tin khách"
                        >
                          <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="border-t border-border-soft bg-surface-subtle px-4 py-3 flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => loadCustomers(page + 1)}
              className="evo-btn-secondary px-4 py-2 text-xs sm:text-sm"
            >
              {loadingMore
                ? 'Đang tải thêm…'
                : `Xem thêm khách hàng (${customers.length} / ${totalCustomers})`}
            </button>
          </div>
        )}
      </div>

      {/* Modal Thêm / Sửa Khách hàng */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingCustomer
            ? `Cập nhật khách hàng (${editingCustomer.MaKhachHang})`
            : 'Thêm khách hàng mới'
        }
        maxWidth="max-w-lg"
      >
        <form noValidate onSubmit={handleSaveCustomer} className="p-5 space-y-4">
          {formError && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-danger-ink"
            >
              {formError}
            </div>
          )}

          {!editingCustomer && (
            <div>
              <label htmlFor="cust-ma" className="block text-xs font-semibold text-slate-700 mb-1">
                Mã khách hàng (tuỳ chọn)
              </label>
              <input
                id="cust-ma"
                name="maKhachHang"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={form.maKhachHang}
                onChange={(e) => setForm((p) => ({ ...p, maKhachHang: e.target.value }))}
                placeholder="Để trống để hệ thống tự sinh (VD: KH…)"
                className="evo-input"
              />
            </div>
          )}

          <div>
            <label htmlFor="cust-hoten" className="block text-xs font-semibold text-slate-700 mb-1">
              Họ và tên <span className="text-danger-ink">*</span>
            </label>
            <input
              ref={hoTenRef}
              id="cust-hoten"
              name="hoTen"
              type="text"
              autoComplete="off"
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.hoTen)}
              aria-describedby={fieldErrors.hoTen ? 'err-cust-hoten' : undefined}
              value={form.hoTen}
              onChange={(e) => {
                setForm((p) => ({ ...p, hoTen: e.target.value }));
                if (fieldErrors.hoTen) setFieldErrors((p) => ({ ...p, hoTen: undefined }));
              }}
              placeholder="VD: Nguyễn Thị Thanh Tâm"
              className="evo-input aria-[invalid=true]:border-danger-ink"
            />
            {fieldErrors.hoTen && (
              <p id="err-cust-hoten" className="mt-1 text-xs font-medium text-danger-ink">
                {fieldErrors.hoTen}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="cust-sdt" className="block text-xs font-semibold text-slate-700">
                Số điện thoại {!form.isWalkIn && <span className="text-danger-ink">*</span>}
              </label>
              <label htmlFor="cust-walkin" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                <input
                  id="cust-walkin"
                  name="isWalkIn"
                  type="checkbox"
                  checked={form.isWalkIn}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((p) => ({
                      ...p,
                      isWalkIn: checked,
                      soDienThoai: checked ? '' : p.soDienThoai,
                    }));
                    if (checked) setFieldErrors((p) => ({ ...p, soDienThoai: undefined }));
                  }}
                  className="rounded border-slate-300 text-primary focus-visible:ring-2 focus-visible:ring-primary"
                />
                Khách vãng lai (không SĐT)
              </label>
            </div>
            <input
              ref={sdtRef}
              id="cust-sdt"
              name="soDienThoai"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              disabled={form.isWalkIn}
              required={!form.isWalkIn}
              aria-required={!form.isWalkIn ? 'true' : undefined}
              aria-invalid={Boolean(fieldErrors.soDienThoai)}
              aria-describedby={fieldErrors.soDienThoai ? 'err-cust-sdt' : undefined}
              value={form.soDienThoai}
              onChange={(e) => {
                setForm((p) => ({ ...p, soDienThoai: e.target.value }));
                if (fieldErrors.soDienThoai) {
                  setFieldErrors((p) => ({ ...p, soDienThoai: undefined }));
                }
              }}
              placeholder={form.isWalkIn ? 'Không cung cấp SĐT' : 'VD: 0914123456'}
              className="evo-input disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-danger-ink"
            />
            {fieldErrors.soDienThoai && (
              <p id="err-cust-sdt" className="mt-1 text-xs font-medium text-danger-ink">
                {fieldErrors.soDienThoai}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="cust-diachi" className="block text-xs font-semibold text-slate-700 mb-1">
              Địa chỉ (TP. Huế)
            </label>
            <input
              id="cust-diachi"
              name="diaChi"
              type="text"
              autoComplete="off"
              value={form.diaChi}
              onChange={(e) => setForm((p) => ({ ...p, diaChi: e.target.value }))}
              placeholder="VD: 12 Lê Lợi, Vĩnh Ninh, TP. Huế"
              className="evo-input"
            />
          </div>

          <div>
            <label htmlFor="cust-ghichu" className="block text-xs font-semibold text-slate-700 mb-1">
              Ghi chú
            </label>
            <textarea
              id="cust-ghichu"
              name="ghiChu"
              rows={2}
              value={form.ghiChu}
              onChange={(e) => setForm((p) => ({ ...p, ghiChu: e.target.value }))}
              placeholder="VD: Khách quen, hay giặt riêng đồ trắng…"
              className="evo-input"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border-soft">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="evo-btn-primary px-4 py-2 text-sm"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              {saving ? 'Đang lưu…' : editingCustomer ? 'Lưu thay đổi' : 'Tạo khách hàng'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Lịch sử đơn hàng của khách */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={`Lịch sử Đơn giặt — ${historyData.customer?.HoTen || ''}`}
        subtitle={
          historyData.customer
            ? `Mã: ${historyData.customer.MaKhachHang} | SĐT: ${
                historyData.customer.SoDienThoai || 'Khách vãng lai (chưa có SĐT)'
              } | Địa chỉ: ${historyData.customer.DiaChi || '—'}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {historyLoading ? (
          <p className="py-10 text-center text-sm text-slate-600">Đang tải lịch sử đơn…</p>
        ) : historyData.orders.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-600">
            Khách hàng này chưa có đơn giặt nào.
          </p>
        ) : (
          <div className="space-y-2.5">
            {historyData.orders.map((ord) => (
              <div
                key={ord.MaDonGiat}
                className="rounded-xl border border-border-subtle p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {ord.MaDonGiat}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
                        ord.TrangThaiDon
                      )}`}
                    >
                      {ord.TrangThaiDon}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getPaymentStatusBadge(
                        ord.TrangThaiThanhToan
                      )}`}
                    >
                      {ord.TrangThaiThanhToan}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 tabular-nums">
                    Tạo lúc: {formatDateTime(ord.ThoiDiemTao)} | NV lập: {ord.TenNhanVienLap}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-base font-extrabold text-primary tabular-nums">
                    {formatCurrency(ord.TongTienThanhToan)}
                  </p>
                  {Number(ord.TongPhiGiaoNhan) > 0 && (
                    <p className="text-[11px] text-slate-600 tabular-nums">
                      (Gồm ship {formatCurrency(ord.TongPhiGiaoNhan)})
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
