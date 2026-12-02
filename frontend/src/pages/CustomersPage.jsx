import { useCallback, useEffect, useMemo, useState } from 'react';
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
  X,
} from 'lucide-react';
import { api } from '../api/client';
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
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('ALL'); // ALL | PHONE | WALKIN | LOYAL

  // Modal Thêm / Sửa khách hàng
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Modal Lịch sử đơn của khách hàng
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState({ customer: null, orders: [] });

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get('/api/customers');
      setCustomers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách khách hàng.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    if (!modalOpen && !historyOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
        setHistoryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, historyOpen]);

  const stats = useMemo(() => {
    const total = customers.length;
    const withPhone = customers.filter((c) => Boolean(c.SoDienThoai)).length;
    const walkIn = total - withPhone;
    const loyal = customers.filter((c) => Number(c.SoDonDaGui || 0) >= 3).length;
    return { total, withPhone, walkIn, loyal };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filterType === 'PHONE' && !c.SoDienThoai) return false;
      if (filterType === 'WALKIN' && c.SoDienThoai) return false;
      if (filterType === 'LOYAL' && Number(c.SoDonDaGui || 0) < 3) return false;

      if (!kw) return true;
      return (
        String(c.MaKhachHang || '').toLowerCase().includes(kw) ||
        String(c.HoTen || '').toLowerCase().includes(kw) ||
        String(c.SoDienThoai || '').toLowerCase().includes(kw) ||
        String(c.DiaChi || '').toLowerCase().includes(kw) ||
        String(c.GhiChu || '').toLowerCase().includes(kw)
      );
    });
  }, [customers, search, filterType]);

  const openCreateModal = () => {
    setEditingCustomer(null);
    setForm(EMPTY_FORM);
    setFormError('');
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
    setModalOpen(true);
  };

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.hoTen.trim()) {
      setFormError('Vui lòng nhập họ tên khách hàng.');
      return;
    }
    if (!form.isWalkIn && !form.soDienThoai.trim()) {
      setFormError('Vui lòng nhập số điện thoại hoặc chọn Khách vãng lai.');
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
      await loadCustomers();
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
          <h1 className="text-2xl font-bold text-slate-900">Quản lý Khách hàng</h1>
          <p className="text-sm text-slate-500">
            Tra cứu đối soát theo SĐT, cập nhật địa chỉ giao nhận tại TP. Huế và theo dõi lịch sử gửi đồ của khách.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadCustomers}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 cursor-pointer"
          >
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-sky-700 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Thêm khách hàng
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Thẻ thống kê nhanh */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Tổng khách hàng</span>
            <Users className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Khách có SĐT</span>
            <Phone className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">{stats.withPhone}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Khách vãng lai</span>
            <UserCheck className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-700">{stats.walkIn}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Khách thân thiết (&ge;3 đơn)</span>
            <ClipboardList className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-blue-700">{stats.loyal}</p>
        </div>
      </div>

      {/* Bộ lọc & Tìm kiếm */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'PHONE', label: 'Có SĐT' },
              { id: 'LOYAL', label: 'Thân thiết (>= 3 đơn)' },
              { id: 'WALKIN', label: 'Khách vãng lai' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  filterType === tab.id
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-80">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              name="customerSearch"
              autoComplete="off"
              aria-label="Tìm kiếm khách hàng theo tên, SĐT, mã khách hàng hoặc địa chỉ"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, SĐT, mã KH, địa chỉ Huế…"
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/25"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã KH</th>
                <th className="px-4 py-3 font-semibold">Họ tên</th>
                <th className="px-4 py-3 font-semibold">Số điện thoại</th>
                <th className="px-4 py-3 font-semibold">Địa chỉ</th>
                <th className="px-4 py-3 font-semibold">Ghi chú</th>
                <th className="px-4 py-3 font-semibold text-right">Số đơn</th>
                <th className="px-4 py-3 font-semibold text-right">Tổng đã chi</th>
                <th className="px-4 py-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    {loading ? 'Đang tải danh sách khách hàng…' : 'Không tìm thấy khách hàng phù hợp.'}
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => (
                  <tr key={c.MaKhachHang} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600">
                      {c.MaKhachHang}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{c.HoTen}</td>
                    <td className="px-4 py-3">
                      {c.SoDienThoai ? (
                        <a
                          href={`tel:${c.SoDienThoai}`}
                          className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline tabular-nums"
                        >
                          <Phone aria-hidden="true" className="h-3.5 w-3.5" />
                          {c.SoDienThoai}
                        </a>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                          Khách vãng lai
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs">
                      {c.DiaChi ? (
                        <span className="inline-flex items-start gap-1">
                          <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" />
                          <span>{c.DiaChi}</span>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 max-w-[180px] truncate">
                      {c.GhiChu || '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-sky-700">
                        {c.SoDonDaGui || 0} đơn
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800 tabular-nums">
                      {formatCurrency(c.TongChiTieu || 0)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openHistoryModal(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          title="Xem lịch sử đơn giặt"
                        >
                          <History className="h-3.5 w-3.5 text-sky-600" />
                          Đơn hàng
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 cursor-pointer"
                          title="Chỉnh sửa thông tin khách"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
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
      </div>

      {/* Modal Thêm / Sửa Khách hàng */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overscroll-contain"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 id="customer-modal-title" className="text-lg font-bold text-slate-900">
                {editingCustomer
                  ? `Cập nhật khách hàng (${editingCustomer.MaKhachHang})`
                  : 'Thêm khách hàng mới'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 cursor-pointer"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="p-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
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
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/25"
                  />
                </div>
              )}

              <div>
                <label htmlFor="cust-hoten" className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên <span className="text-rose-500">*</span>
                </label>
                <input
                  id="cust-hoten"
                  name="hoTen"
                  type="text"
                  autoComplete="off"
                  required
                  value={form.hoTen}
                  onChange={(e) => setForm((p) => ({ ...p, hoTen: e.target.value }))}
                  placeholder="VD: Nguyễn Thị Thanh Tâm"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/25"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="cust-sdt" className="block text-xs font-semibold text-slate-700">
                    Số điện thoại {!form.isWalkIn && <span className="text-rose-500">*</span>}
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isWalkIn}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          isWalkIn: e.target.checked,
                          soDienThoai: e.target.checked ? '' : p.soDienThoai,
                        }))
                      }
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Khách vãng lai (không SĐT)
                  </label>
                </div>
                <input
                  id="cust-sdt"
                  name="soDienThoai"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  disabled={form.isWalkIn}
                  value={form.soDienThoai}
                  onChange={(e) => setForm((p) => ({ ...p, soDienThoai: e.target.value }))}
                  placeholder={form.isWalkIn ? 'Không cung cấp SĐT' : 'VD: 0914123456'}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-400 focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/25"
                />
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
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/25"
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
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/25"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  {saving ? 'Đang lưu…' : editingCustomer ? 'Lưu thay đổi' : 'Tạo khách hàng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Lịch sử đơn hàng của khách */}
      {historyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overscroll-contain"
        >
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h3 id="history-modal-title" className="text-lg font-bold text-slate-900">
                  Lịch sử Đơn giặt — {historyData.customer?.HoTen}
                </h3>
                <p className="text-xs text-slate-500">
                  Mã: {historyData.customer?.MaKhachHang} | SĐT:{' '}
                  {historyData.customer?.SoDienThoai || 'Khách vãng lai'} | Địa chỉ:{' '}
                  {historyData.customer?.DiaChi || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 cursor-pointer"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-5">
              {historyLoading ? (
                <p className="py-10 text-center text-sm text-slate-500">Đang tải lịch sử đơn…</p>
              ) : historyData.orders.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  Khách hàng này chưa có đơn giặt nào.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {historyData.orders.map((ord) => (
                    <div
                      key={ord.MaDonGiat}
                      className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {ord.MaDonGiat}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
                              ord.TrangThaiDon
                            )}`}
                          >
                            {ord.TrangThaiDon}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${getPaymentStatusBadge(
                              ord.TrangThaiThanhToan
                            )}`}
                          >
                            {ord.TrangThaiThanhToan}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Tạo lúc: {formatDateTime(ord.ThoiDiemTao)} | NV lập: {ord.TenNhanVienLap}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-base font-extrabold text-blue-700">
                          {formatCurrency(ord.TongTienThanhToan)}
                        </p>
                        {Number(ord.TongPhiGiaoNhan) > 0 && (
                          <p className="text-[11px] text-slate-500">
                            (Gồm ship {formatCurrency(ord.TongPhiGiaoNhan)})
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
