import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HeartHandshake,
  Lock,
  PhoneCall,
  Recycle,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import ConfirmDialog from './ConfirmDialog';
import Modal from './Modal';
import MoneyInput from './MoneyInput';
import StatusBanner from './StatusBanner';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getOrderStatusBadge,
} from '../utils/format';

const OVERDUE_MILESTONES = [
  { key: 'all', label: 'Tất cả' },
  { key: '10d', label: '10 ngày' },
  { key: '1m', label: '1 tháng' },
  { key: '3m', label: '3 tháng' },
  { key: '5-6m', label: '5–6 tháng' },
  { key: '1y', label: 'Quá 1 năm (>=365d)' },
  { key: 'eligible', label: 'Đủ ĐK xử lý' },
];

const CONTACT_CHANNELS = ['Gọi điện', 'Zalo', 'SMS', 'Email'];
const CONTACT_RESULTS = [
  'Khách hẹn lấy',
  'Khách xin gia hạn',
  'Không nghe máy',
  'Thuê bao/Sai số',
  'Khách xác nhận bỏ đồ',
];

const DISPOSAL_TYPES = [
  { value: 'Bán thanh lý 2hand', label: 'Bán thanh lý 2hand (Kệ 2hand)' },
  { value: 'Bán tái chế vải', label: 'Bán tái chế vải / giẻ lau cân ký' },
  { value: 'Từ thiện', label: 'Từ thiện (ghi rõ đơn vị nhận)' },
  { value: 'Tiêu hủy', label: 'Tiêu hủy (đồ mốc / hỏng nặng)' },
];

const ITEM_CATEGORIES = ['Áo quần', 'Áo khoác', 'Chăn ga', 'Phụ kiện/Khác'];
const PRESET_2HAND_PRICES = [20000, 35000, 50000, 80000];
const CLEARANCE_STATUS_TABS = [
  { key: 'Đang bán', label: 'Đang bán (Kệ 2hand)' },
  { key: 'Chờ duyệt', label: 'Chờ duyệt' },
  { key: 'Đã bán', label: 'Đã bán' },
  { key: 'Đã xử lý', label: 'Từ thiện / Tiêu hủy' },
  { key: 'all', label: 'Tất cả' },
];

function getClearanceBadge(status) {
  switch (status) {
    case 'Đang bán':
      return 'bg-emerald-50 text-emerald-ink border-emerald-300';
    case 'Chờ duyệt':
      return 'bg-amber-50 text-amber-ink border-amber-300';
    case 'Đã bán':
      return 'bg-sky-50 text-primary border-sky-300';
    case 'Đã xử lý':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    default:
      return 'bg-rose-50 text-danger-ink border-rose-300';
  }
}

function getOutputTypeIcon(type) {
  switch (type) {
    case 'Bán thanh lý 2hand':
      return ShoppingBag;
    case 'Bán tái chế vải':
      return Recycle;
    case 'Từ thiện':
      return HeartHandshake;
    default:
      return Trash2;
  }
}

export default function OverdueClearanceWorkspace({
  mode = 'overdue', // 'overdue' | 'clearance'
  isOwner = false,
  onCountChange,
}) {
  // Dữ liệu chung
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [openShifts, setOpenShifts] = useState([]);

  // Tab Đồ tồn quá hạn
  const [overdueOrders, setOverdueOrders] = useState([]);
  const [overdueSummary, setOverdueSummary] = useState({
    totalOverdue: 0,
    over1Year: 0,
    eligibleCount: 0,
    totalExpectedStorageFee: 0,
    totalCollectedStorageFee: 0,
  });
  const [milestoneFilter, setMilestoneFilter] = useState('all');
  const [overdueSearch, setOverdueSearch] = useState('');

  // Modal Chi tiết hồ sơ đồ tồn (Nhật ký 3 lần liên hệ + Gia hạn lưu kho)
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Form ghi nhận liên hệ
  const [contactChannel, setContactChannel] = useState('Gọi điện');
  const [contactResult, setContactResult] = useState('Không nghe máy');
  const [contactNote, setContactNote] = useState('');
  const [contactEvidence, setContactEvidence] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  // Form gia hạn lưu kho
  const [extDays, setExtDays] = useState('30');
  const [extFee, setExtFee] = useState('');
  const [extMethod, setExtMethod] = useState('Tiền mặt');
  const [extChannel, setExtChannel] = useState('Tại quầy');
  const [extShiftId, setExtShiftId] = useState('');
  const [extNote, setExtNote] = useState('');
  const [savingExt, setSavingExt] = useState(false);

  // Modal Lập đợt xử lý đồ tồn (Chủ tiệm)
  const [disposalTarget, setDisposalTarget] = useState(null);
  const [dispType, setDispType] = useState('Bán thanh lý 2hand');
  const [dispName, setDispName] = useState('');
  const [dispCategory, setDispCategory] = useState('Áo quần');
  const [dispPrice, setDispPrice] = useState('35000');
  const [dispWeight, setDispWeight] = useState('');
  const [dispCharityOrg, setDispCharityOrg] = useState('');
  const [dispBatchNote, setDispBatchNote] = useState('');
  const [savingBatch, setSavingBatch] = useState(false);

  // Tab Kệ Thanh lý 2hand & Đợt xử lý
  const [clearanceItems, setClearanceItems] = useState([]);
  const [clearanceSummary, setClearanceSummary] = useState({
    pendingCount: 0,
    onSaleCount: 0,
    soldCount: 0,
    processedCount: 0,
    totalSales: 0,
    totalOffsetOldFee: 0,
    totalExtraRevenue: 0,
  });
  const [batches, setBatches] = useState([]);
  const [clearanceStatus, setClearanceStatus] = useState('Đang bán');
  const [clearanceSearch, setClearanceSearch] = useState('');

  // Duyệt / Hủy đợt xử lý
  const [confirmBatchReview, setConfirmBatchReview] = useState(null);
  const [reviewingBatchId, setReviewingBatchId] = useState('');

  // Modal Bán món 2hand
  const [sellTarget, setSellTarget] = useState(null);
  const [sellBuyerName, setSellBuyerName] = useState('Khách mua kệ 2hand');
  const [sellAmount, setSellAmount] = useState('');
  const [sellMethod, setSellMethod] = useState('Tiền mặt');
  const [sellShiftId, setSellShiftId] = useState('');
  const [sellNote, setSellNote] = useState('');
  const [selling, setSelling] = useState(false);

  const loadOpenShifts = useCallback(async () => {
    try {
      const data = await api.get('/api/shifts/current', { skipCache: true });
      const list = Array.isArray(data) ? data : data ? [data] : [];
      setOpenShifts(list);
      const todayShift = list.find((s) => !s.LaCaQuaNgay) || list[0];
      if (todayShift?.MaCaLamViec) {
        setExtShiftId((prev) => prev || todayShift.MaCaLamViec);
        setSellShiftId((prev) => prev || todayShift.MaCaLamViec);
      }
    } catch {
      // Không chặn hiển thị danh sách chính nếu lỗi tải ca mở
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (mode === 'overdue') {
        const res = await api.get('/api/overdue?limit=300', { skipCache: true });
        const items = Array.isArray(res?.items) ? res.items : [];
        setOverdueOrders(items);
        if (res?.summary) {
          setOverdueSummary(res.summary);
          onCountChange?.({ overdueCount: res.summary.totalOverdue });
        }
      } else {
        const [clrRes, batchRes] = await Promise.all([
          api.get('/api/overdue/clearance?status=all', { skipCache: true }),
          api.get('/api/overdue/batches', { skipCache: true }),
        ]);
        const items = Array.isArray(clrRes?.items) ? clrRes.items : [];
        setClearanceItems(items);
        if (clrRes?.summary) {
          setClearanceSummary(clrRes.summary);
          onCountChange?.({ clearanceOnSaleCount: clrRes.summary.onSaleCount });
        }
        setBatches(Array.isArray(batchRes) ? batchRes : []);
      }
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu đồ tồn quá hạn và kệ 2hand.');
    } finally {
      setLoading(false);
    }
  }, [mode, onCountChange]);

  useEffect(() => {
    loadData();
    loadOpenShifts();
  }, [loadData, loadOpenShifts]);

  const openOrderHistory = async (order) => {
    setSelectedOrder(order);
    setHistoryLoading(true);
    setHistoryData(null);
    setContactNote('');
    setContactEvidence('');
    setExtDays('30');
    const suggestedFee = Number(order.PhiLuuKhoDuKien || 0) + Math.ceil(30 / 7) * 5000;
    setExtFee(String(suggestedFee));
    setExtNote('');
    try {
      const data = await api.get(`/api/overdue/${encodeURIComponent(order.MaDonGiat)}/history`, {
        skipCache: true,
      });
      setHistoryData(data);
    } catch (err) {
      setError(err.message || 'Không thể tải lịch sử liên hệ và lưu kho.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleRecordContact = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSavingContact(true);
    setError('');
    setSuccess('');
    try {
      await api.post(`/api/overdue/${encodeURIComponent(selectedOrder.MaDonGiat)}/contacts`, {
        kenhLienHe: contactChannel,
        ketQuaLienHe: contactResult,
        ghiChu: contactNote.trim() || undefined,
        duongDanBangChung: contactEvidence.trim() || undefined,
      });
      setSuccess(
        `Đã ghi nhận lần liên hệ qua ${contactChannel} (${contactResult}) cho đơn ${selectedOrder.MaDonGiat}.`
      );
      setContactNote('');
      setContactEvidence('');
      await Promise.all([loadData(), openOrderHistory(selectedOrder)]);
    } catch (err) {
      setError(err.message || 'Không thể ghi nhận nhật ký liên hệ.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleExtendStorage = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSavingExt(true);
    setError('');
    setSuccess('');
    try {
      const feeNum = Number(extFee || 0);
      await api.post(`/api/overdue/${encodeURIComponent(selectedOrder.MaDonGiat)}/extensions`, {
        soNgayGiaHan: Number(extDays),
        phiLuuKho: feeNum,
        phuongThucThanhToan: feeNum > 0 ? extMethod : undefined,
        kenhYeuCau: extChannel,
        maCaLamViec: feeNum > 0 ? extShiftId : undefined,
        ghiChu: extNote.trim() || undefined,
      });
      setSuccess(
        `Đã gia hạn lưu kho thêm ${extDays} ngày cho đơn ${selectedOrder.MaDonGiat} (Phí: ${formatCurrency(
          feeNum
        )}).`
      );
      setExtNote('');
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await Promise.all([loadData(), openOrderHistory(selectedOrder)]);
    } catch (err) {
      setError(err.message || 'Không thể gia hạn lưu kho.');
    } finally {
      setSavingExt(false);
    }
  };

  const openDisposalModal = (order) => {
    setDisposalTarget(order);
    setDispType('Bán thanh lý 2hand');
    setDispName(`Đồ giặt tồn đơn ${order.MaDonGiat} (${order.TenKhachHang})`);
    setDispCategory('Áo quần');
    setDispPrice('35000');
    setDispWeight('');
    setDispCharityOrg('');
    setDispBatchNote('');
  };

  const handleCreateDisposalBatch = async (e) => {
    e.preventDefault();
    if (!disposalTarget) return;
    setSavingBatch(true);
    setError('');
    setSuccess('');
    try {
      const needsPrice = dispType === 'Bán thanh lý 2hand' || dispType === 'Bán tái chế vải';
      const res = await api.post('/api/overdue/batches', {
        ghiChu: dispBatchNote.trim() || `Xử lý đơn quá 1 năm ${disposalTarget.MaDonGiat}`,
        items: [
          {
            maDonGiat: disposalTarget.MaDonGiat,
            hinhThucXuLy: dispType,
            tenMoTaMonDo: dispName.trim(),
            phanLoaiDo: dispCategory,
            giaNiemYetTL: needsPrice ? Number(dispPrice || 0) : 0,
            khoiLuongKg: dispWeight ? Number(dispWeight) : null,
            donViNhanTuThien: dispType === 'Từ thiện' ? dispCharityOrg.trim() : null,
          },
        ],
      });
      setSuccess(
        `Đã lập đợt xử lý ${res?.maDotXuLy || ''} cho đơn ${disposalTarget.MaDonGiat} (${dispType}) — chuyển sang tab Kệ 2hand để duyệt mở bán/hoàn tất.`
      );
      setDisposalTarget(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Không thể lập đợt xử lý đồ tồn.');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleReviewBatch = async (batch, trangThaiMoi) => {
    setReviewingBatchId(batch.MaDotXuLy);
    setError('');
    setSuccess('');
    try {
      await api.patch(`/api/overdue/batches/${encodeURIComponent(batch.MaDotXuLy)}`, {
        trangThaiMoi,
      });
      setSuccess(`Đã chuyển đợt xử lý ${batch.MaDotXuLy} sang trạng thái "${trangThaiMoi}".`);
      setConfirmBatchReview(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Không thể duyệt đợt xử lý.');
    } finally {
      setReviewingBatchId('');
    }
  };

  const openSellModal = (item) => {
    setSellTarget(item);
    setSellBuyerName('Khách mua kệ 2hand');
    setSellAmount(String(item.GiaNiemYetTL ?? 0));
    setSellMethod('Tiền mặt');
    setSellNote('');
  };

  const handleSellItem = async (e) => {
    e.preventDefault();
    if (!sellTarget) return;
    setSelling(true);
    setError('');
    setSuccess('');
    try {
      const sold = await api.post(
        `/api/overdue/clearance/${encodeURIComponent(sellTarget.MaSanPhamTL)}/sell`,
        {
          soTienThu: Number(sellAmount || sellTarget.GiaNiemYetTL || 0),
          phuongThucThanhToan: sellMethod,
          tenKhachMua: sellBuyerName.trim() || 'Khách mua kệ 2hand',
          maCaLamViec: sellShiftId,
          ghiChu: sellNote.trim() || undefined,
        }
      );
      setSuccess(
        `Đã bán ${sellTarget.MaSanPhamTL} (${formatCurrency(
          sold?.SoTienThu ?? sellAmount
        )}) — Bù phí cũ: ${formatCurrency(sold?.SoTienBuPhiGiatCu ?? 0)}, DT phụ: ${formatCurrency(
          sold?.SoTienDoanhThuPhu ?? 0
        )}.`
      );
      setSellTarget(null);
      window.dispatchEvent(new CustomEvent('evo:shift-updated'));
      await loadData();
    } catch (err) {
      setError(err.message || 'Không thể ghi nhận bán sản phẩm thanh lý.');
    } finally {
      setSelling(false);
    }
  };

  const filteredOverdue = useMemo(() => {
    const kw = overdueSearch.trim().toLowerCase();
    return overdueOrders.filter((o) => {
      const days = Number(o.SoNgayLuuTiem || 0);
      if (milestoneFilter === '10d' && !(days >= 10 && days < 30)) return false;
      if (milestoneFilter === '1m' && !(days >= 30 && days < 90)) return false;
      if (milestoneFilter === '3m' && !(days >= 90 && days < 150)) return false;
      if (milestoneFilter === '5-6m' && !(days >= 150 && days < 365)) return false;
      if (milestoneFilter === '1y' && !(days >= 365)) return false;
      if (milestoneFilter === 'eligible' && !o.DuDieuKienXuLy) return false;
      if (kw) {
        const hay = `${o.MaDonGiat} ${o.TenKhachHang || ''} ${o.SoDienThoai || ''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [overdueOrders, milestoneFilter, overdueSearch]);

  const filteredClearance = useMemo(() => {
    const kw = clearanceSearch.trim().toLowerCase();
    return clearanceItems.filter((it) => {
      if (clearanceStatus !== 'all' && it.TrangThaiBan !== clearanceStatus) return false;
      if (kw) {
        const hay = `${it.MaSanPhamTL} ${it.MaDonGiat} ${it.TenMoTaMonDo || ''} ${
          it.TenKhachHangCu || ''
        }`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [clearanceItems, clearanceStatus, clearanceSearch]);

  const pendingBatches = useMemo(
    () => batches.filter((b) => b.TrangThaiDuyet === 'Chờ duyệt'),
    [batches]
  );

  return (
    <div className="space-y-5">
      <StatusBanner type="error" message={error} autoFocus />
      <StatusBanner type="success" message={success} />

      {/* ==================================================================== */}
      {/* CHẾ ĐỘ 1: ĐỒ TỒN QUÁ HẠN, PHÍ LƯU KHO & NHẬT KÝ 3 LẦN LIÊN HỆ      */}
      {/* ==================================================================== */}
      {mode === 'overdue' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="evo-card p-3.5 sm:p-4">
              <p className="text-[11px] sm:text-xs font-semibold uppercase text-slate-600">
                Đơn tồn (&ge; 10 ngày)
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
                {overdueSummary.totalOverdue}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 sm:p-4">
              <p className="text-[11px] sm:text-xs font-semibold uppercase text-danger-ink">
                Quá 1 năm (&ge; 365 ngày)
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-extrabold text-danger-ink tabular-nums">
                {overdueSummary.over1Year}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 sm:p-4">
              <p className="text-[11px] sm:text-xs font-semibold uppercase text-emerald-ink">
                Đủ ĐK mở khóa (3 ngày LH)
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-extrabold text-emerald-ink tabular-nums">
                {overdueSummary.eligibleCount}
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 sm:p-4">
              <p className="text-[11px] sm:text-xs font-semibold uppercase text-primary">
                Phí lưu kho dự kiến
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-extrabold text-primary tabular-nums">
                {formatCurrency(overdueSummary.totalExpectedStorageFee)}
              </p>
            </div>
          </div>

          <div className="evo-card p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {OVERDUE_MILESTONES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    aria-pressed={milestoneFilter === m.key}
                    onClick={() => setMilestoneFilter(m.key)}
                    className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs sm:text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      milestoneFilter === m.key
                        ? 'bg-primary text-white shadow-xs'
                        : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  />
                  <input
                    type="search"
                    value={overdueSearch}
                    onChange={(e) => setOverdueSearch(e.target.value)}
                    placeholder="Tìm mã đơn, tên, SĐT…"
                    className="evo-input min-h-[38px] pl-9 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={loadData}
                  className="evo-btn-secondary min-h-[38px] px-3 py-1.5 text-xs shrink-0"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Làm mới
                </button>
              </div>
            </div>
          </div>

          <div className="evo-card overflow-hidden">
            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-border-soft">
              {filteredOverdue.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-slate-600">
                  {loading
                    ? 'Đang tải danh sách đồ tồn quá hạn…'
                    : 'Không có đơn tồn quá hạn nào phù hợp bộ lọc.'}
                </div>
              ) : (
                filteredOverdue.map((o) => {
                  const days = Number(o.SoNgayLuuTiem || 0);
                  const contactDays = Number(o.SoNgayLienHeKhacNhau || 0);
                  return (
                    <div key={o.MaDonGiat} className="p-4 space-y-3 bg-white">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-bold text-primary">{o.MaDonGiat}</p>
                          <p className="text-sm font-bold text-ink">{o.TenKhachHang}</p>
                          <p className="text-xs text-slate-600 font-data">
                            {o.SoDienThoai || 'Khách vãng lai'}
                          </p>
                        </div>
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-extrabold text-danger-ink tabular-nums">
                          {days} ngày
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-border-subtle bg-surface-subtle p-2.5 text-xs">
                        <div>
                          <p className="text-[11px] text-slate-500">Tiền đơn</p>
                          <p className="font-bold text-ink tabular-nums">
                            {formatCurrency(o.TongTienDon)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Lưu kho DK</p>
                          <p className="font-bold text-primary tabular-nums">
                            {formatCurrency(o.PhiLuuKhoDuKien)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Liên hệ</p>
                          <p className="font-bold text-slate-800 tabular-nums">
                            {contactDays}/3 ngày
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openOrderHistory(o)}
                          className="evo-btn-secondary flex-1 min-h-[42px] px-3 py-2 text-xs"
                        >
                          <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                          Liên hệ &amp; Gia hạn
                        </button>
                        {isOwner && o.DuDieuKienXuLy && (
                          <button
                            type="button"
                            onClick={() => openDisposalModal(o)}
                            className="evo-btn-primary flex-1 min-h-[42px] px-3 py-2 text-xs"
                          >
                            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            Xử lý đồ tồn
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop table */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Bảng theo dõi đồ tồn quá hạn v2"
              className="hidden md:block evo-table-scroll"
            >
              <table className="w-full min-w-[1060px] text-left text-sm">
                <caption className="sr-only">Đồ tồn quá hạn, phí lưu kho và tiến độ liên hệ</caption>
                <thead className="sticky top-0 z-10 bg-surface-subtle text-xs uppercase text-slate-600 border-b border-border-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mã đơn</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Khách hàng</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Lưu tiệm</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Phí lưu kho DK</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Bằng chứng liên hệ</th>
                    <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">Mở khóa xử lý</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {filteredOverdue.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-600">
                        {loading
                          ? 'Đang tải danh sách đồ tồn quá hạn…'
                          : 'Không có đơn tồn quá hạn nào phù hợp bộ lọc.'}
                      </td>
                    </tr>
                  ) : (
                    filteredOverdue.map((o) => {
                      const days = Number(o.SoNgayLuuTiem || 0);
                      const contactDays = Number(o.SoNgayLienHeKhacNhau || 0);
                      const contactTotal = Number(o.SoLanLienHe || 0);
                      const isOverYear = days >= 365;
                      const isUnlocked = Boolean(o.DuDieuKienXuLy);

                      return (
                        <tr
                          key={o.MaDonGiat}
                          className={
                            isOverYear
                              ? 'bg-rose-50/50 hover:bg-rose-50/80'
                              : days >= 150
                              ? 'bg-amber-50/40 hover:bg-amber-50/70'
                              : 'hover:bg-surface-subtle'
                          }
                        >
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-mono text-xs font-bold text-primary">{o.MaDonGiat}</p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {formatDate(o.ThoiDiemTao)}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-900">{o.TenKhachHang}</p>
                            <p className="text-xs text-slate-600 font-data">
                              {o.SoDienThoai || 'Khách vãng lai (chưa có SĐT)'}
                            </p>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getOrderStatusBadge(
                                o.TrangThaiDon
                              )}`}
                            >
                              {o.TrangThaiDon}
                            </span>
                            <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                              Đơn: {formatCurrency(o.TongTienDon)} ({o.TrangThaiThanhToan})
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <p className="font-extrabold text-danger-ink tabular-nums">{days} ngày</p>
                            {o.GiaHanDenNgay && (
                              <p className="text-[11px] font-semibold text-emerald-ink tabular-nums">
                                Gia hạn đến {formatDate(o.GiaHanDenNgay)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <p className="font-bold text-primary tabular-nums">
                              {formatCurrency(o.PhiLuuKhoDuKien)}
                            </p>
                            {Number(o.TongPhiGiaHanDaThu || 0) > 0 && (
                              <p className="text-[11px] text-slate-600 tabular-nums">
                                Đã thu: {formatCurrency(o.TongPhiGiaHanDaThu)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                                contactDays >= 3 || o.DaXacNhanBoDo
                                  ? 'bg-emerald-50 text-emerald-ink border-emerald-200'
                                  : 'bg-amber-50 text-amber-ink border-amber-200'
                              }`}
                            >
                              {o.DaXacNhanBoDo
                                ? 'Khách xác nhận bỏ đồ'
                                : `${contactDays}/3 ngày (${contactTotal} lần)`}
                            </span>
                            {o.LanLienHeGanNhat && (
                              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                Gần nhất: {formatDateTime(o.LanLienHeGanNhat)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {o.MaDotXuLyGanNhat ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-primary">
                                {o.HinhThucXuLyGanNhat} ({o.TrangThaiXuLyDoTon})
                              </span>
                            ) : isUnlocked ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-ink">
                                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                                Đã mở khóa
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                {!isOverYear
                                  ? `Còn ${365 - days} ngày`
                                  : `Thiếu ${Math.max(0, 3 - contactDays)} ngày LH`}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openOrderHistory(o)}
                                className="evo-btn-secondary min-h-[34px] px-2.5 py-1.5 text-xs"
                              >
                                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                                Liên hệ / Gia hạn
                              </button>
                              {isOwner && isUnlocked && (
                                <button
                                  type="button"
                                  onClick={() => openDisposalModal(o)}
                                  className="evo-btn-primary min-h-[34px] px-2.5 py-1.5 text-xs"
                                >
                                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                                  Lập xử lý
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ==================================================================== */}
      {/* CHẾ ĐỘ 2: KỆ THANH LÝ 2HAND & DUYỆT ĐỢT XỬ LÝ ĐỒ TỒN                */}
      {/* ==================================================================== */}
      {mode === 'clearance' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 sm:p-4">
              <p className="text-[11px] sm:text-xs font-semibold uppercase text-emerald-ink">
                Đang bán Kệ 2hand
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-extrabold text-emerald-ink tabular-nums">
                {clearanceSummary.onSaleCount} món
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 sm:p-4">
              <p className="text-[11px] sm:text-xs font-semibold uppercase text-primary">
                Đã bán thanh lý
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-extrabold text-primary tabular-nums">
                {clearanceSummary.soldCount} món
              </p>
            </div>
            <div className="evo-card p-3.5 sm:p-4">
              <p className="text-[11px] sm:text-xs font-semibold uppercase text-slate-600">
                Bù phí đơn tồn cũ
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
                {formatCurrency(clearanceSummary.totalOffsetOldFee)}
              </p>
            </div>
            <div className="evo-card p-3.5 sm:p-4">
              <p className="text-[11px] sm:text-xs font-semibold uppercase text-slate-600">
                Doanh thu phụ (P&amp;L)
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-extrabold text-emerald-ink tabular-nums">
                {formatCurrency(clearanceSummary.totalExtraRevenue)}
              </p>
            </div>
          </div>

          {/* Danh sách đợt xử lý chờ Chủ tiệm duyệt */}
          {pendingBatches.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-amber-ink flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  Đợt xử lý đồ tồn chờ duyệt ({pendingBatches.length})
                </h2>
              </div>
              <div className="space-y-2.5">
                {pendingBatches.map((b) => (
                  <div
                    key={b.MaDotXuLy}
                    className="rounded-xl border border-amber-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-0.5 text-xs">
                      <p className="font-mono text-sm font-extrabold text-primary">
                        {b.MaDotXuLy}
                      </p>
                      <p className="text-slate-700">
                        Lập bởi <strong>{b.TenNhanVienLap}</strong> lúc {formatDateTime(b.NgayLap)} •{' '}
                        <strong>{b.SoHangMuc}</strong> hạng mục (2hand: {b.SoMon2Hand}, Tái chế:{' '}
                        {b.SoMonTaiChe}, Từ thiện: {b.SoMonTuThien}, Tiêu hủy: {b.SoMonTieuHuy})
                      </p>
                      {b.GhiChu && <p className="text-slate-500">Ghi chú: {b.GhiChu}</p>}
                    </div>
                    {isOwner && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={reviewingBatchId === b.MaDotXuLy}
                          onClick={() =>
                            setConfirmBatchReview({ batch: b, trangThaiMoi: 'Đã hủy' })
                          }
                          className="evo-btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Hủy đợt
                        </button>
                        <button
                          type="button"
                          disabled={reviewingBatchId === b.MaDotXuLy}
                          onClick={() =>
                            setConfirmBatchReview({ batch: b, trangThaiMoi: 'Đã duyệt' })
                          }
                          className="evo-btn-primary min-h-[38px] px-3.5 py-1.5 text-xs"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Duyệt mở bán / Xử lý
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Thanh lọc Kệ 2hand */}
          <div className="evo-card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {CLEARANCE_STATUS_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  aria-pressed={clearanceStatus === t.key}
                  onClick={() => setClearanceStatus(t.key)}
                  className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs sm:text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    clearanceStatus === t.key
                      ? 'bg-primary text-white shadow-xs'
                      : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                />
                <input
                  type="search"
                  value={clearanceSearch}
                  onChange={(e) => setClearanceSearch(e.target.value)}
                  placeholder="Tìm mã món, tên, đơn cũ…"
                  className="evo-input min-h-[38px] pl-9 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={loadData}
                className="evo-btn-secondary min-h-[38px] px-3 py-1.5 text-xs shrink-0"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                Làm mới
              </button>
            </div>
          </div>

          {/* Danh sách thẻ Kệ 2hand */}
          {filteredClearance.length === 0 ? (
            <div className="evo-card p-10 text-center text-sm text-slate-600">
              {loading
                ? 'Đang tải danh sách kệ thanh lý 2hand…'
                : 'Chưa có sản phẩm nào trong mục lọc này. Sau khi đơn quá 1 năm có đủ 3 ngày liên hệ, Chủ tiệm có thể lập & duyệt đợt xử lý để đưa lên Kệ 2hand.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredClearance.map((item) => {
                const TypeIcon = getOutputTypeIcon(item.HinhThucXuLy);
                const canSell = item.TrangThaiBan === 'Đang bán';
                return (
                  <div key={item.MaSanPhamTL} className="evo-card p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-0.5 text-xs font-bold text-slate-700">
                          <TypeIcon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          {item.HinhThucXuLy}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${getClearanceBadge(
                            item.TrangThaiBan
                          )}`}
                        >
                          {item.TrangThaiBan}
                        </span>
                      </div>

                      <div>
                        <p className="font-mono text-xs font-bold text-primary">
                          {item.MaSanPhamTL} • Đợt {item.MaDotXuLy}
                        </p>
                        <h3 className="text-base font-extrabold text-ink mt-0.5">
                          {item.TenMoTaMonDo}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Phân loại: <strong>{item.PhanLoaiDo}</strong> • Từ đơn tồn{' '}
                          <span className="font-mono font-semibold text-slate-800">
                            {item.MaDonGiat}
                          </span>
                        </p>
                      </div>

                      <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3 text-xs space-y-1">
                        {item.HinhThucXuLy === 'Từ thiện' ? (
                          <p className="text-slate-700">
                            Đơn vị tiếp nhận: <strong>{item.DonViNhanTuThien || '—'}</strong>
                          </p>
                        ) : item.HinhThucXuLy === 'Tiêu hủy' ? (
                          <p className="text-slate-700">Biên bản tiêu hủy đồ hỏng/mốc đã xác nhận.</p>
                        ) : (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-600">Giá niêm yết thanh lý</span>
                            <span className="text-base font-extrabold text-primary tabular-nums">
                              {formatCurrency(item.GiaNiemYetTL)}
                            </span>
                          </div>
                        )}
                        {item.KhoiLuongKg && (
                          <p className="text-slate-600 tabular-nums">
                            Khối lượng: <strong>{item.KhoiLuongKg} kg</strong>
                          </p>
                        )}
                        {item.MaDonTL && (
                          <div className="pt-1.5 mt-1.5 border-t border-border-subtle space-y-0.5">
                            <p className="text-emerald-ink font-bold tabular-nums">
                              Đã bán {formatCurrency(item.SoTienThu)} ({item.PhuongThucBan}) —{' '}
                              {item.TenKhachMua}
                            </p>
                            <p className="text-slate-600 tabular-nums">
                              Bù phí cũ: {formatCurrency(item.SoTienBuPhiGiatCu)} • DT phụ:{' '}
                              {formatCurrency(item.SoTienDoanhThuPhu)}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {canSell && (
                      <button
                        type="button"
                        onClick={() => openSellModal(item)}
                        className="evo-btn-primary w-full min-h-[42px] py-2 text-sm"
                      >
                        <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                        Bán món này ({formatCurrency(item.GiaNiemYetTL)})
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: HỒ SƠ LIÊN HỆ 3 LẦN & GIA HẠN LƯU KHO                      */}
      {/* ==================================================================== */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        maxWidth="max-w-4xl"
        title={
          selectedOrder
            ? `Hồ sơ Đồ tồn ${selectedOrder.MaDonGiat} — ${selectedOrder.TenKhachHang}`
            : 'Hồ sơ đồ tồn'
        }
        subtitle={
          selectedOrder
            ? `Lưu tiệm ${selectedOrder.SoNgayLuuTiem} ngày • SĐT: ${
                selectedOrder.SoDienThoai || 'Khách vãng lai'
              } • Phí lưu kho DK: ${formatCurrency(selectedOrder.PhiLuuKhoDuKien)}`
            : undefined
        }
      >
        {selectedOrder && (
          <div className="p-5 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Form Ghi nhận nhật ký liên hệ */}
              <form
                onSubmit={handleRecordContact}
                className="rounded-2xl border border-border-subtle bg-surface-subtle p-4 space-y-3"
              >
                <h3 className="text-sm font-extrabold text-ink flex items-center gap-2">
                  <PhoneCall className="h-4 w-4 text-primary" aria-hidden="true" />
                  Ghi nhận Bằng chứng Liên hệ (Khóa 3 ngày)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kênh liên hệ
                    </label>
                    <select
                      value={contactChannel}
                      onChange={(e) => setContactChannel(e.target.value)}
                      className="evo-input min-h-[38px] text-sm"
                    >
                      {CONTACT_CHANNELS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kết quả liên hệ
                    </label>
                    <select
                      value={contactResult}
                      onChange={(e) => setContactResult(e.target.value)}
                      className="evo-input min-h-[38px] text-sm"
                    >
                      {CONTACT_RESULTS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ghi chú cuộc gọi / tin nhắn
                  </label>
                  <input
                    type="text"
                    value={contactNote}
                    onChange={(e) => setContactNote(e.target.value)}
                    placeholder="VD: Đã nhắn Zalo + gọi 2 hồi chuông không nghe máy…"
                    className="evo-input min-h-[38px] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đường dẫn ảnh chụp bằng chứng (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={contactEvidence}
                    onChange={(e) => setContactEvidence(e.target.value)}
                    placeholder="https://… hoặc tên ảnh chụp tin nhắn"
                    className="evo-input min-h-[38px] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingContact}
                  className="evo-btn-primary w-full min-h-[40px] py-2 text-xs"
                >
                  {savingContact ? 'Đang lưu nhật ký…' : 'Lưu bằng chứng liên hệ'}
                </button>
              </form>

              {/* Form Gia hạn lưu kho */}
              <form
                onSubmit={handleExtendStorage}
                className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 space-y-3"
              >
                <h3 className="text-sm font-extrabold text-primary flex items-center gap-2">
                  <CalendarClock className="h-4 w-4" aria-hidden="true" />
                  Gia hạn lưu kho &amp; Thu phí giữ đồ
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {[30, 60, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setExtDays(String(d));
                        const calc =
                          Number(selectedOrder.PhiLuuKhoDuKien || 0) + Math.ceil(d / 7) * 5000;
                        setExtFee(String(calc));
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                        Number(extDays) === d
                          ? 'bg-primary text-white'
                          : 'border border-sky-200 bg-white text-primary hover:bg-sky-50'
                      }`}
                    >
                      +{d} ngày
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Số ngày gia hạn (7–365)
                    </label>
                    <input
                      type="number"
                      min={7}
                      max={365}
                      required
                      value={extDays}
                      onChange={(e) => setExtDays(e.target.value)}
                      className="evo-input min-h-[38px] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Phí lưu kho thu (VNĐ)
                    </label>
                    <MoneyInput
                      value={extFee}
                      onChange={setExtFee}
                      placeholder="0"
                      className="evo-input min-h-[38px] text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Thanh toán &amp; Kênh
                    </label>
                    <select
                      value={extMethod}
                      onChange={(e) => setExtMethod(e.target.value)}
                      className="evo-input min-h-[38px] text-sm"
                    >
                      <option value="Tiền mặt">Tiền mặt</option>
                      <option value="Chuyển khoản">Chuyển khoản</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ca làm việc nhận tiền
                    </label>
                    <select
                      value={extShiftId}
                      onChange={(e) => setExtShiftId(e.target.value)}
                      required={Number(extFee || 0) > 0}
                      className="evo-input min-h-[38px] text-sm"
                    >
                      <option value="">-- Chọn ca đang mở --</option>
                      {openShifts.map((s) => (
                        <option key={s.MaCaLamViec} value={s.MaCaLamViec}>
                          {s.TenCa} ({s.MaCaLamViec})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kênh yêu cầu
                    </label>
                    <select
                      value={extChannel}
                      onChange={(e) => setExtChannel(e.target.value)}
                      className="evo-input min-h-[38px] text-sm"
                    >
                      <option value="Tại quầy">Tại quầy</option>
                      <option value="Điện thoại/Zalo">Điện thoại/Zalo</option>
                      <option value="Cổng khách hàng">Cổng khách hàng</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ghi chú
                    </label>
                    <input
                      type="text"
                      value={extNote}
                      onChange={(e) => setExtNote(e.target.value)}
                      placeholder="Khách đi công tác, xin giữ thêm…"
                      className="evo-input min-h-[38px] text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingExt}
                  className="evo-btn-primary w-full min-h-[40px] py-2 text-xs"
                >
                  {savingExt ? 'Đang ghi nhận…' : 'Xác nhận gia hạn lưu kho'}
                </button>
              </form>
            </div>

            {/* Lịch sử liên hệ & gia hạn */}
            {historyLoading ? (
              <p className="text-center text-sm text-slate-500 py-4">Đang tải lịch sử chi tiết…</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Lịch sử đã liên hệ ({historyData?.contacts?.length || 0} lần)
                  </h4>
                  {(historyData?.contacts || []).length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border-subtle p-4 text-xs text-slate-500">
                      Chưa có bản ghi liên hệ nào.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {historyData.contacts.map((c) => (
                        <div
                          key={c.MaLienHe}
                          className="rounded-xl border border-border-subtle bg-white p-3 text-xs space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-ink">
                              Lần {c.LanThu} • {c.KenhLienHe} → {c.KetQuaLienHe}
                            </span>
                            <span className="text-slate-500 tabular-nums">
                              {formatDateTime(c.ThoiDiemLienHe)}
                            </span>
                          </div>
                          <p className="text-slate-600">NV: {c.TenNhanVienLienHe}</p>
                          {c.GhiChu && <p className="text-slate-600">{c.GhiChu}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Lịch sử gia hạn lưu kho ({historyData?.extensions?.length || 0})
                  </h4>
                  {(historyData?.extensions || []).length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border-subtle p-4 text-xs text-slate-500">
                      Chưa có lượt gia hạn lưu kho nào.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {historyData.extensions.map((g) => (
                        <div
                          key={g.MaGiaHan}
                          className="rounded-xl border border-border-subtle bg-white p-3 text-xs space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-primary tabular-nums">
                              {formatDate(g.TuNgay)} → {formatDate(g.DenNgay)}
                            </span>
                            <span className="font-extrabold text-emerald-ink tabular-nums">
                              {formatCurrency(g.PhiLuuKho)}
                            </span>
                          </div>
                          <p className="text-slate-600">
                            {g.KenhYeuCau} • {g.PhuongThucThanhToan || 'Miễn phí'} •{' '}
                            {g.TenNhanVienThucHien || 'Hệ thống'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ==================================================================== */}
      {/* MODAL 2: LẬP ĐỢT XỬ LÝ ĐỒ TỒN 4 ĐẦU RA (CHỦ TIỆM)                    */}
      {/* ==================================================================== */}
      <Modal
        open={Boolean(disposalTarget)}
        onClose={() => setDisposalTarget(null)}
        maxWidth="max-w-xl"
        title={
          disposalTarget
            ? `Đưa đơn ${disposalTarget.MaDonGiat} vào Đợt xử lý đồ tồn`
            : 'Lập đợt xử lý đồ tồn'
        }
        subtitle="Đơn đã đủ >= 365 ngày lưu tiệm và đủ bằng chứng liên hệ theo quy định."
      >
        {disposalTarget && (
          <form onSubmit={handleCreateDisposalBatch} className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hình thức xử lý (4 đầu ra)
              </label>
              <select
                value={dispType}
                onChange={(e) => setDispType(e.target.value)}
                className="evo-input min-h-[40px] text-sm"
              >
                {DISPOSAL_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên / Mô tả món đồ *
                </label>
                <input
                  type="text"
                  required
                  value={dispName}
                  onChange={(e) => setDispName(e.target.value)}
                  className="evo-input min-h-[40px] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phân loại đồ
                </label>
                <select
                  value={dispCategory}
                  onChange={(e) => setDispCategory(e.target.value)}
                  className="evo-input min-h-[40px] text-sm"
                >
                  {ITEM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(dispType === 'Bán thanh lý 2hand' || dispType === 'Bán tái chế vải') && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Giá niêm yết thanh lý (VNĐ) *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_2HAND_PRICES.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setDispPrice(String(p))}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                        Number(dispPrice) === p
                          ? 'bg-primary text-white'
                          : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
                      }`}
                    >
                      {formatCurrency(p)}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <MoneyInput
                    value={dispPrice}
                    onChange={setDispPrice}
                    placeholder="35000"
                    className="evo-input min-h-[40px] text-sm"
                  />
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={dispWeight}
                    onChange={(e) => setDispWeight(e.target.value)}
                    placeholder="Khối lượng kg (tùy chọn)"
                    className="evo-input min-h-[40px] text-sm"
                  />
                </div>
              </div>
            )}

            {dispType === 'Từ thiện' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Đơn vị / Đoàn thiện nguyện tiếp nhận (tại Huế) *
                </label>
                <input
                  type="text"
                  required
                  value={dispCharityOrg}
                  onChange={(e) => setDispCharityOrg(e.target.value)}
                  placeholder="VD: CLB Thiện nguyện Cố Đô Huế"
                  className="evo-input min-h-[40px] text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ghi chú biên bản đợt xử lý
              </label>
              <input
                type="text"
                value={dispBatchNote}
                onChange={(e) => setDispBatchNote(e.target.value)}
                placeholder="Đã kiểm tra đồ sạch nguyên vẹn trước khi phân loại…"
                className="evo-input min-h-[40px] text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDisposalTarget(null)}
                className="evo-btn-secondary min-h-[40px] px-4 py-2 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingBatch}
                className="evo-btn-primary min-h-[40px] px-4 py-2 text-sm"
              >
                {savingBatch ? 'Đang lập đợt…' : 'Lập đợt xử lý (Chờ duyệt)'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ==================================================================== */}
      {/* MODAL 3: BÁN MÓN TRÊN KỆ 2HAND VÀO CA MỞ                            */}
      {/* ==================================================================== */}
      <Modal
        open={Boolean(sellTarget)}
        onClose={() => setSellTarget(null)}
        maxWidth="max-w-lg"
        title={sellTarget ? `Bán thanh lý ${sellTarget.MaSanPhamTL}` : 'Bán sản phẩm 2hand'}
        subtitle={sellTarget ? `${sellTarget.TenMoTaMonDo} • Từ đơn cũ ${sellTarget.MaDonGiat}` : undefined}
      >
        {sellTarget && (
          <form onSubmit={handleSellItem} className="p-5 space-y-4">
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs space-y-1 text-slate-700">
              <p>
                Giá niêm yết: <strong className="text-primary">{formatCurrency(sellTarget.GiaNiemYetTL)}</strong>
              </p>
              <p>
                Hệ thống sẽ tự động đối trừ phí giặt/lưu kho chưa thu của đơn cũ{' '}
                <strong>{sellTarget.MaDonGiat}</strong> và hạch toán phần dư vào doanh thu phụ P&amp;L.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số tiền thu thực tế (VNĐ) *
                </label>
                <MoneyInput
                  value={sellAmount}
                  onChange={setSellAmount}
                  className="evo-input min-h-[40px] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phương thức thanh toán
                </label>
                <select
                  value={sellMethod}
                  onChange={(e) => setSellMethod(e.target.value)}
                  className="evo-input min-h-[40px] text-sm"
                >
                  <option value="Tiền mặt">Tiền mặt (cộng két ca)</option>
                  <option value="Chuyển khoản">Chuyển khoản</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên khách mua *
                </label>
                <input
                  type="text"
                  required
                  value={sellBuyerName}
                  onChange={(e) => setSellBuyerName(e.target.value)}
                  className="evo-input min-h-[40px] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ca làm việc đang mở *
                </label>
                <select
                  required
                  value={sellShiftId}
                  onChange={(e) => setSellShiftId(e.target.value)}
                  className="evo-input min-h-[40px] text-sm"
                >
                  <option value="">-- Chọn ca mở hôm nay --</option>
                  {openShifts.map((s) => (
                    <option key={s.MaCaLamViec} value={s.MaCaLamViec}>
                      {s.TenCa} ({s.MaCaLamViec})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                value={sellNote}
                onChange={(e) => setSellNote(e.target.value)}
                placeholder="Bán trực tiếp tại quầy…"
                className="evo-input min-h-[40px] text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSellTarget(null)}
                className="evo-btn-secondary min-h-[40px] px-4 py-2 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={selling || !sellShiftId}
                className="evo-btn-primary min-h-[40px] px-4 py-2 text-sm"
              >
                {selling ? 'Đang chốt đơn…' : 'Xác nhận bán & thu tiền'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Xác nhận Duyệt / Hủy đợt xử lý */}
      <ConfirmDialog
        open={Boolean(confirmBatchReview)}
        onClose={() => setConfirmBatchReview(null)}
        onConfirm={() =>
          confirmBatchReview &&
          handleReviewBatch(confirmBatchReview.batch, confirmBatchReview.trangThaiMoi)
        }
        title={
          confirmBatchReview?.trangThaiMoi === 'Đã duyệt'
            ? 'Xác nhận Duyệt đợt xử lý đồ tồn'
            : 'Xác nhận Hủy đợt xử lý đồ tồn'
        }
        description={
          confirmBatchReview?.trangThaiMoi === 'Đã duyệt'
            ? 'Các món 2hand/tái chế sẽ lập tức mở bán trên Kệ 2hand; các món Từ thiện/Tiêu hủy sẽ chốt hoàn tất biên bản.'
            : 'Đợt xử lý sẽ bị hủy và các đơn giặt gốc sẽ quay lại danh sách chờ xử lý.'
        }
        variant={confirmBatchReview?.trangThaiMoi === 'Đã duyệt' ? 'primary' : 'danger'}
        confirmLabel={
          confirmBatchReview?.trangThaiMoi === 'Đã duyệt' ? 'Duyệt đợt xử lý' : 'Hủy đợt'
        }
        loading={Boolean(
          confirmBatchReview && reviewingBatchId === confirmBatchReview.batch.MaDotXuLy
        )}
      />
    </div>
  );
}
