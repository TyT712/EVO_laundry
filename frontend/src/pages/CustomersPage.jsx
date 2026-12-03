import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [filterType, setFilterType] = useState('ALL'); // ALL | PHONE | WALKIN | LOYAL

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
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">Quản lý Khách hàng</h1>
          <p className="text-sm text-slate-600">
            Tra cứu đối soát theo SĐT, cập nhật địa chỉ giao nhận tại TP. Huế và theo dõi lịch sử gửi đồ của khách.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadCustomers}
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
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-[#BE123C]"
        >
          {error}
        </div>
      )}

      {/* Thẻ thống kê nhanh */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="evo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Tổng khách hàng</span>
            <Users aria-hidden="true" className="h-4 w-4 text-[#0369A1]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">{stats.total}</p>
        </div>
        <div className="evo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Khách có SĐT</span>
            <Phone aria-hidden="true" className="h-4 w-4 text-[#047857]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#047857] tabular-nums">{stats.withPhone}</p>
        </div>
        <div className="evo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Khách vãng lai</span>
            <UserCheck aria-hidden="true" className="h-4 w-4 text-[#B45309]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#B45309] tabular-nums">{stats.walkIn}</p>
        </div>
        <div className="evo-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-600">Khách thân thiết (&ge;3 đơn)</span>
            <ClipboardList aria-hidden="true" className="h-4 w-4 text-[#0369A1]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#0369A1] tabular-nums">{stats.loyal}</p>
        </div>
      </div>

      {/* Bộ lọc & Tìm kiếm */}
      <div className="evo-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#D8E4F0] bg-[#F7FAFE]">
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
                aria-pressed={filterType === tab.id}
                onClick={() => setFilterType(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] ${
                  filterType === tab.id
                    ? 'bg-[#0369A1] text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-[#D8E4F0] hover:bg-sky-50 hover:text-[#0369A1]'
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

        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng danh sách khách hàng"
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="bg-[#F7FAFE] text-xs uppercase text-slate-600 border-b border-[#D8E4F0]">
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
            <tbody className="divide-y divide-[#E6EFF8]">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-600">
                    {loading ? 'Đang tải danh sách khách hàng…' : 'Không tìm thấy khách hàng phù hợp.'}
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => (
                  <tr key={c.MaKhachHang} className="hover:bg-[#F7FAFE]">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
                      {c.MaKhachHang}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{c.HoTen}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {c.SoDienThoai ? (
                        <a
                          href={`tel:${c.SoDienThoai}`}
                          className="inline-flex items-center gap-1 font-medium text-[#0369A1] hover:underline tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] rounded-sm"
                        >
                          <Phone aria-hidden="true" className="h-3.5 w-3.5" />
                          {c.SoDienThoai}
                        </a>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-[#D8E4F0] bg-[#F7FAFE] px-2.5 py-0.5 text-xs font-medium text-slate-600">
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
                      <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-[#0369A1]">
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
                          <History aria-hidden="true" className="h-3.5 w-3.5 text-[#0369A1]" />
                          Đơn hàng
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-[#0369A1] hover:bg-sky-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1]"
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
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-[#BE123C]"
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
              Họ và tên <span className="text-[#BE123C]">*</span>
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
              className="evo-input aria-[invalid=true]:border-[#BE123C]"
            />
            {fieldErrors.hoTen && (
              <p id="err-cust-hoten" className="mt-1 text-xs font-medium text-[#BE123C]">
                {fieldErrors.hoTen}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="cust-sdt" className="block text-xs font-semibold text-slate-700">
                Số điện thoại {!form.isWalkIn && <span className="text-[#BE123C]">*</span>}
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
                  className="rounded border-slate-300 text-[#0369A1] focus-visible:ring-2 focus-visible:ring-[#0369A1]"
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
              className="evo-input disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-[#BE123C]"
            />
            {fieldErrors.soDienThoai && (
              <p id="err-cust-sdt" className="mt-1 text-xs font-medium text-[#BE123C]">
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

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E6EFF8]">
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
                className="rounded-xl border border-[#D8E4F0] p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F7FAFE]"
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
                  <p className="text-base font-extrabold text-[#0369A1] tabular-nums">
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
