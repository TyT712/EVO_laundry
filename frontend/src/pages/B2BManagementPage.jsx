import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  PlusCircle,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { api } from '../api/client';
import Modal from '../components/Modal';
import MoneyInput from '../components/MoneyInput';
import StatusBanner from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate, formatDateTime } from '../utils/format';

const PARTNER_TYPES = ['Khách sạn', 'Homestay', 'Spa', 'Nhà hàng', 'Khác'];
const BILLING_CYCLES = ['Tuần', '2 tuần', 'Tháng'];

function getStatementBadge(status) {
  if (status === 'Đã thanh toán') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (status === 'Thanh toán một phần') {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-rose-50 text-rose-700 border-rose-200';
}

function getContractBadge(status) {
  if (status === 'Đang hiệu lực') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (status === 'Tạm ngưng') {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

function toInputDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function B2BManagementPage() {
  const { user } = useAuth();
  const isOwner = user?.VaiTro === 'Chủ tiệm';

  const [activeTab, setActiveTab] = useState('contracts'); // 'contracts' | 'batchOrder' | 'statements'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [summary, setSummary] = useState({
    totalContracts: 0,
    activeContracts: 0,
    totalUnbilledOrders: 0,
    totalUnbilledAmount: 0,
    totalStatementDue: 0,
    totalCreditExposure: 0,
  });
  const [contracts, setContracts] = useState([]);
  const [statements, setStatements] = useState([]);
  const [openShifts, setOpenShifts] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [partnerFilter, setPartnerFilter] = useState('all');
  const [statementFilter, setStatementFilter] = useState('all');

  // Modal: Tạo hợp đồng B2B
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [cSoHopDong, setCSoHopDong] = useState('');
  const [cTenDonVi, setCTenDonVi] = useState('');
  const [cLoaiDoiTac, setCLoaiDoiTac] = useState('Khách sạn');
  const [cNguoiDaiDien, setCNguoiDaiDien] = useState('');
  const [cSoDienThoai, setCSoDienThoai] = useState('');
  const [cDiaChi, setCDiaChi] = useState('');
  const [cMaSoThue, setCMaSoThue] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cChuKy, setCChuKy] = useState('Tháng');
  const [cNgayChot, setCNgayChot] = useState('28');
  const [cHanMuc, setCHanMuc] = useState('15000000');
  const [cNgayBatDau, setCNgayBatDau] = useState(() => toInputDate(new Date()));
  const [cNgayKetThuc, setCNgayKetThuc] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return toInputDate(d);
  });
  const [cGhiChu, setCGhiChu] = useState('');
  const [creatingContract, setCreatingContract] = useState(false);

  // Modal: Cấu hình bảng giá B2B
  const [priceTarget, setPriceTarget] = useState(null);
  const [priceRows, setPriceRows] = useState([]);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [savingPrices, setSavingPrices] = useState(false);

  // Modal: Chốt bảng kê công nợ
  const [closeTarget, setCloseTarget] = useState(null);
  const [stmtTuNgay, setStmtTuNgay] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return toInputDate(d);
  });
  const [stmtDenNgay, setStmtDenNgay] = useState(() => toInputDate(new Date()));
  const [stmtHanTT, setStmtHanTT] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return toInputDate(d);
  });
  const [stmtGhiChu, setStmtGhiChu] = useState('');
  const [closingStmt, setClosingStmt] = useState(false);

  // Tab 2: Lập đơn lô B2B
  const [selectedContractId, setSelectedContractId] = useState('');
  const [contractDetail, setContractDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [qtyMap, setQtyMap] = useState({});
  const [batchDueDate, setBatchDueDate] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [batchNote, setBatchNote] = useState('');
  const [ownerOverrideLimit, setOwnerOverrideLimit] = useState(false);
  const [submittingBatch, setSubmittingBatch] = useState(false);

  // Modal: Thu tiền bảng kê
  const [payTarget, setPayTarget] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Chuyển khoản');
  const [payShiftId, setPayShiftId] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payingStmt, setPayingStmt] = useState(false);

  // Modal: Chi tiết & In bảng kê đối soát
  const [viewStmtDetail, setViewStmtDetail] = useState(null);
  const [loadingStmtDetail, setLoadingStmtDetail] = useState(false);

  const loadSupport = useCallback(async () => {
    try {
      const shiftsData = await api.get('/api/shifts/current', { skipCache: true });
      const list = Array.isArray(shiftsData) ? shiftsData : shiftsData ? [shiftsData] : [];
      setOpenShifts(list);
      const todayShift = list.find((s) => !s.LaCaQuaNgay) || list[0];
      if (todayShift?.MaCaLamViec) {
        setPayShiftId((prev) => prev || todayShift.MaCaLamViec);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (partnerFilter !== 'all') params.set('partnerType', partnerFilter);

      const stmtParams = new URLSearchParams();
      if (statementFilter !== 'all') stmtParams.set('status', statementFilter);

      const [contractsData, stmtsData] = await Promise.all([
        api.get(`/api/b2b/contracts${params.toString() ? `?${params.toString()}` : ''}`, {
          skipCache: true,
        }),
        api.get(`/api/b2b/statements${stmtParams.toString() ? `?${stmtParams.toString()}` : ''}`, {
          skipCache: true,
        }),
      ]);

      const nextContracts = contractsData?.contracts ?? [];
      setContracts(nextContracts);
      if (contractsData?.summary) {
        setSummary(contractsData.summary);
      }
      setStatements(Array.isArray(stmtsData) ? stmtsData : []);

      const activeFirst = nextContracts.find((c) => c.TrangThaiHopDong === 'Đang hiệu lực');
      if (activeFirst && !selectedContractId) {
        setSelectedContractId(activeFirst.MaHopDong);
      }
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu hợp đồng B2B.');
    } finally {
      setLoading(false);
    }
  }, [partnerFilter, searchQuery, selectedContractId, statementFilter]);

  useEffect(() => {
    loadSupport();
  }, [loadSupport]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadContractDetailForBatch = useCallback(async (maHopDong) => {
    if (!maHopDong) {
      setContractDetail(null);
      return;
    }
    setLoadingDetail(true);
    try {
      const data = await api.get(`/api/b2b/contracts/${maHopDong}`, { skipCache: true });
      setContractDetail(data);
      setQtyMap({});
      setOwnerOverrideLimit(false);
    } catch (err) {
      setError(err.message || 'Không thể tải chi tiết bảng giá hợp đồng.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'batchOrder' && selectedContractId) {
      loadContractDetailForBatch(selectedContractId);
    }
  }, [activeTab, selectedContractId, loadContractDetailForBatch]);

  const activeContracts = useMemo(
    () => contracts.filter((c) => c.TrangThaiHopDong === 'Đang hiệu lực'),
    [contracts]
  );

  const batchPreview = useMemo(() => {
    const prices = contractDetail?.prices ?? [];
    const lines = [];
    let total = 0;

    for (const p of prices) {
      const raw = qtyMap[p.MaDichVu];
      if (raw === undefined || raw === '') continue;
      const qty = Number(raw);
      if (Number.isNaN(qty) || qty < 0) continue;

      const unitPrice = Number(p.DonGiaApDungThucTe || p.DonGiaNiemYet || 0);
      const minPrice = Number(p.MucGiaToiThieuThucTe ?? p.MucGiaToiThieu ?? 0);
      let lineTotal = 0;
      if (qty > 0) {
        const calc = Math.round(qty * unitPrice);
        lineTotal = p.DonViTinh === 'Kg' && calc < minPrice ? minPrice : calc;
      }
      total += lineTotal;
      lines.push({
        MaDichVu: p.MaDichVu,
        TenDichVu: p.TenDichVu,
        DonViTinh: p.DonViTinh,
        SoLuong: qty,
        DonGia: unitPrice,
        ThanhTien: lineTotal,
      });
    }
    return { lines, total };
  }, [contractDetail, qtyMap]);

  const handleCreateContract = async (e) => {
    e.preventDefault();
    setCreatingContract(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/b2b/contracts', {
        soHopDong: cSoHopDong,
        tenDonVi: cTenDonVi,
        loaiDoiTac: cLoaiDoiTac,
        nguoiDaiDien: cNguoiDaiDien,
        soDienThoaiLienHe: cSoDienThoai,
        diaChi: cDiaChi,
        maSoThue: cMaSoThue,
        email: cEmail,
        chuKyDoiSoat: cChuKy,
        ngayChotSo: Number(cNgayChot || 28),
        hanMucCongNo: Number(cHanMuc || 0),
        ngayBatDau: cNgayBatDau,
        ngayKetThuc: cNgayKetThuc,
        ghiChu: cGhiChu,
      });
      setShowCreateModal(false);
      setCSoHopDong('');
      setCTenDonVi('');
      setCNguoiDaiDien('');
      setCSoDienThoai('');
      setCDiaChi('');
      setCMaSoThue('');
      setCEmail('');
      setCGhiChu('');
      setSuccess('Đã tạo hợp đồng đối tác B2B mới.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể tạo hợp đồng B2B.');
    } finally {
      setCreatingContract(false);
    }
  };

  const openPriceConfigModal = async (contract) => {
    setPriceTarget(contract);
    setLoadingPrices(true);
    setError('');
    try {
      const data = await api.get(`/api/b2b/contracts/${contract.MaHopDong}`, { skipCache: true });
      const rows = (data?.prices ?? []).map((p) => ({
        ...p,
        editPrice: p.DonGiaHopDong != null ? String(p.DonGiaHopDong) : '',
        editMinPrice:
          p.MucGiaToiThieuHopDong != null ? String(p.MucGiaToiThieuHopDong) : '0',
      }));
      setPriceRows(rows);
    } catch (err) {
      setError(err.message || 'Không thể tải bảng giá hợp đồng.');
      setPriceTarget(null);
    } finally {
      setLoadingPrices(false);
    }
  };

  const handleSavePrices = async (e) => {
    e.preventDefault();
    if (!priceTarget) return;

    const changedItems = priceRows
      .filter((r) => r.editPrice !== '' && Number(r.editPrice) > 0)
      .map((r) => ({
        maDichVu: r.MaDichVu,
        donGiaHopDong: Number(r.editPrice),
        mucGiaToiThieuHopDong: Number(r.editMinPrice || 0),
      }));

    if (changedItems.length === 0) {
      setError('Vui lòng nhập đơn giá hợp đồng (> 0) cho ít nhất một dịch vụ.');
      return;
    }

    setSavingPrices(true);
    setError('');
    setSuccess('');
    try {
      await api.put(`/api/b2b/contracts/${priceTarget.MaHopDong}/prices`, {
        items: changedItems,
      });
      setSuccess(
        `Đã cập nhật ${changedItems.length} dòng bảng giá riêng cho ${priceTarget.TenDonVi}. Đơn cũ giữ nguyên đơn giá và giá sàn đã chốt.`
      );
      setPriceTarget(null);
      if (selectedContractId === priceTarget.MaHopDong && activeTab === 'batchOrder') {
        await loadContractDetailForBatch(priceTarget.MaHopDong);
      }
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể lưu bảng giá riêng.');
    } finally {
      setSavingPrices(false);
    }
  };

  const handleToggleContractStatus = async (contract) => {
    const nextStatus =
      contract.TrangThaiHopDong === 'Đang hiệu lực' ? 'Tạm ngưng' : 'Đang hiệu lực';
    setError('');
    setSuccess('');
    try {
      await api.patch(`/api/b2b/contracts/${contract.MaHopDong}`, {
        trangThaiHopDong: nextStatus,
      });
      setSuccess(`Đã chuyển hợp đồng ${contract.SoHopDong} sang trạng thái "${nextStatus}".`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể cập nhật trạng thái hợp đồng.');
    }
  };

  const handleSubmitBatchOrder = async (e) => {
    e.preventDefault();
    if (!selectedContractId) {
      setError('Vui lòng chọn hợp đồng B2B.');
      return;
    }
    if (batchPreview.lines.length === 0) {
      setError('Vui lòng nhập số lượng (>= 0) cho ít nhất một dịch vụ.');
      return;
    }

    setSubmittingBatch(true);
    setError('');
    setSuccess('');
    try {
      const created = await api.post('/api/b2b/orders', {
        maHopDong: selectedContractId,
        thoiGianHenTra: batchDueDate,
        ghiChuDon: batchNote,
        vuotHanMucChuTiem: isOwner && ownerOverrideLimit,
        chiTietDichVu: batchPreview.lines.map((l) => ({
          MaDichVu: l.MaDichVu,
          SoLuong: l.SoLuong,
        })),
      });
      setQtyMap({});
      setBatchNote('');
      setOwnerOverrideLimit(false);
      setSuccess(
        `Đã lập đơn giặt lô B2B ${created?.MaDonGiat || ''} (Ghi nợ B2B — tổng tạm tính ${formatCurrency(
          created?.TongTienThanhToan ?? batchPreview.total
        )}).`
      );
      await Promise.all([loadAll(), loadContractDetailForBatch(selectedContractId)]);
    } catch (err) {
      setError(err.message || 'Không thể lập đơn giặt lô B2B.');
    } finally {
      setSubmittingBatch(false);
    }
  };

  const handleCloseStatement = async (e) => {
    e.preventDefault();
    if (!closeTarget) return;
    setClosingStmt(true);
    setError('');
    setSuccess('');
    try {
      const created = await api.post(`/api/b2b/contracts/${closeTarget.MaHopDong}/statements`, {
        tuNgay: stmtTuNgay,
        denNgay: stmtDenNgay,
        hanThanhToan: stmtHanTT,
        ghiChu: stmtGhiChu,
      });
      setCloseTarget(null);
      setStmtGhiChu('');
      setSuccess(
        `Đã chốt bảng kê ${created?.MaBangKe || ''} (${created?.SoDonTrongKy || 0} đơn — ${formatCurrency(
          created?.TongPhaiThu || 0
        )}).`
      );
      setActiveTab('statements');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể chốt bảng kê công nợ.');
    } finally {
      setClosingStmt(false);
    }
  };

  const openPayStatementModal = (stmt) => {
    setPayTarget(stmt);
    const remain = Number(stmt.ConPhaiThu ?? Number(stmt.TongPhaiThu) - Number(stmt.DaThanhToan));
    setPayAmount(String(Math.max(0, remain)));
    setPayMethod('Chuyển khoản');
    setPayNote('');
  };

  const handlePayStatement = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setPayingStmt(true);
    setError('');
    setSuccess('');
    try {
      const updated = await api.post(`/api/b2b/statements/${payTarget.MaBangKe}/pay`, {
        soTienThanhToan: Number(payAmount),
        phuongThucThanhToan: payMethod,
        maCaLamViec: payShiftId,
        ghiChu: payNote,
      });
      setPayTarget(null);
      setSuccess(
        `Đã thu ${formatCurrency(payAmount)} cho bảng kê ${payTarget.MaBangKe} — Trạng thái: ${
          updated?.TrangThaiThanhToan || ''
        }.`
      );
      await loadAll();
    } catch (err) {
      setError(err.message || 'Không thể ghi nhận thanh toán bảng kê.');
    } finally {
      setPayingStmt(false);
    }
  };

  const openStatementPrintModal = async (maBangKe) => {
    setLoadingStmtDetail(true);
    setError('');
    try {
      const detail = await api.get(`/api/b2b/statements/${maBangKe}`, { skipCache: true });
      setViewStmtDetail(detail);
    } catch (err) {
      setError(err.message || 'Không thể tải chi tiết bảng kê.');
    } finally {
      setLoadingStmtDetail(false);
    }
  };

  const selectedContractObj = contractDetail?.contract;
  const projectedDebt = selectedContractObj
    ? Number(selectedContractObj.TongCongNoHienTai || 0) + batchPreview.total
    : 0;
  const willExceedLimit =
    selectedContractObj && projectedDebt > Number(selectedContractObj.HanMucCongNo || 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-sky-50 border border-sky-200 px-3 py-1 text-xs font-semibold text-sky-800 mb-2">
            <Building2 className="h-3.5 w-3.5" />
            <span>Giặt hợp đồng B2B · Đối tác TP. Huế</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Quản lý Hợp đồng & Công nợ B2B
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Khách sạn, Homestay, Spa tại Huế — Bảng giá riêng, hạn mức công nợ & đối soát kỳ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-sky-700"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Tạo hợp đồng B2B</span>
            </button>
          )}
        </div>
      </div>

      {error && <StatusBanner type="error" message={error} onDismiss={() => setError('')} />}
      {success && <StatusBanner type="success" message={success} onDismiss={() => setSuccess('')} />}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Hợp đồng hiệu lực
          </p>
          <p className="mt-2 text-2xl font-extrabold text-ink tabular-nums">
            {summary.activeContracts}{' '}
            <span className="text-sm font-medium text-slate-400">/ {summary.totalContracts}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Đối tác B2B đang phục vụ</p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Đơn B2B chưa chốt kỳ
          </p>
          <p className="mt-2 text-2xl font-extrabold text-sky-700 tabular-nums">
            {summary.totalUnbilledOrders} đơn
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tạm tính: {formatCurrency(summary.totalUnbilledAmount)}
          </p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Bảng kê chờ thanh toán
          </p>
          <p className="mt-2 text-2xl font-extrabold text-amber-700 tabular-nums">
            {formatCurrency(summary.totalStatementDue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Công nợ đã chốt kỳ cần thu</p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Tổng dư nợ B2B hiện tại
          </p>
          <p className="mt-2 text-2xl font-extrabold text-rose-700 tabular-nums">
            {formatCurrency(summary.totalCreditExposure)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Chưa chốt kỳ + Bảng kê còn nợ</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3">
        {[
          { id: 'contracts', label: 'Hợp đồng & Công nợ', icon: Building2, count: contracts.length },
          { id: 'batchOrder', label: 'Lập Đơn lô B2B', icon: PlusCircle },
          {
            id: 'statements',
            label: 'Bảng kê & Thu công nợ',
            icon: FileSpreadsheet,
            count: statements.length,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-primary text-white shadow-xs'
                  : 'bg-white border border-border-subtle text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: HỢP ĐỒNG & CÔNG NỢ */}
      {activeTab === 'contracts' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên đơn vị, số hợp đồng, SĐT, mã số thuế..."
                className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-4 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <select
              value={partnerFilter}
              onChange={(e) => setPartnerFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700"
            >
              <option value="all">Tất cả loại đối tác</option>
              {PARTNER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {contracts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Building2 className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-base font-bold text-slate-700">
                Chưa có hợp đồng B2B nào
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {isOwner
                  ? 'Bấm "Tạo hợp đồng B2B" để thiết lập đối tác Khách sạn, Homestay, Spa tại TP. Huế.'
                  : 'Liên hệ Chủ tiệm để tạo hợp đồng đối tác B2B mới.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {contracts.map((c) => {
                const limit = Number(c.HanMucCongNo || 0);
                const exposure = Number(c.TongCongNoHienTai || 0);
                const pct = limit > 0 ? Math.min(100, Math.round((exposure / limit) * 100)) : 0;
                const overLimit = limit > 0 && exposure > limit;

                return (
                  <div
                    key={c.MaHopDong}
                    className="rounded-2xl border border-border-subtle bg-white p-5 shadow-xs flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-lg bg-sky-50 border border-sky-200 px-2 py-0.5 text-xs font-bold text-sky-800">
                              {c.LoaiDoiTac}
                            </span>
                            <span className="text-xs font-mono font-semibold text-slate-500">
                              {c.SoHopDong}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getContractBadge(
                                c.TrangThaiHopDong
                              )}`}
                            >
                              {c.TrangThaiHopDong}
                            </span>
                          </div>
                          <h3 className="mt-2 text-lg font-extrabold text-ink truncate">
                            {c.TenDonVi}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Đại diện: {c.NguoiDaiDien || '—'} · SĐT: {c.SoDienThoaiLienHe}
                            {c.MaSoThue ? ` · MST: ${c.MaSoThue}` : ''}
                          </p>
                          {c.DiaChi && (
                            <p className="text-xs text-slate-500 mt-0.5 truncate">{c.DiaChi}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs text-slate-500">Chu kỳ chốt</p>
                          <p className="text-sm font-bold text-ink">
                            {c.ChuKyDoiSoat} (Ngày {c.NgayChotSo})
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Hiệu lực đến {formatDate(c.NgayKetThuc)}
                          </p>
                        </div>
                      </div>

                      {/* Credit Limit Meter */}
                      <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-slate-700">
                            Sử dụng hạn mức công nợ
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              overLimit
                                ? 'text-rose-700'
                                : pct >= 80
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                            }`}
                          >
                            {formatCurrency(exposure)} / {formatCurrency(limit)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              overLimit
                                ? 'bg-rose-600'
                                : pct >= 80
                                  ? 'bg-amber-500'
                                  : 'bg-primary'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <p className="text-slate-500">Chưa chốt ({c.SoDonChuaChotKy} đơn)</p>
                            <p className="font-bold text-ink tabular-nums">
                              {formatCurrency(c.CongNoChuaChotKy)}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Bảng kê nợ</p>
                            <p className="font-bold text-amber-700 tabular-nums">
                              {formatCurrency(c.CongNoBangKeChuaThu)}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Hạn mức còn</p>
                            <p
                              className={`font-bold tabular-nums ${
                                Number(c.HanMucConLai) < 0 ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {formatCurrency(c.HanMucConLai)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={c.TrangThaiHopDong !== 'Đang hiệu lực'}
                        onClick={() => {
                          setSelectedContractId(c.MaHopDong);
                          setActiveTab('batchOrder');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-40"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        <span>Lập đơn lô</span>
                      </button>

                      {isOwner && (
                        <>
                          <button
                            type="button"
                            onClick={() => openPriceConfigModal(c)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            <span>Bảng giá riêng ({c.SoDichVuGiaRieng || 0})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setCloseTarget(c)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            <span>Chốt bảng kê</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleContractStatus(c)}
                            className="ml-auto text-xs font-semibold text-slate-500 hover:text-slate-900 underline"
                          >
                            {c.TrangThaiHopDong === 'Đang hiệu lực' ? 'Tạm ngưng' : 'Kích hoạt lại'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LẬP ĐƠN LÔ B2B */}
      {activeTab === 'batchOrder' && (
        <form onSubmit={handleSubmitBatchOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-2xl border border-border-subtle bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-ink">
                    1. Chọn Hợp đồng Đối tác B2B
                  </h2>
                  <p className="text-xs text-slate-500">
                    Đơn giá ưu đãi theo hợp đồng sẽ tự động sao chép vào chi tiết đơn.
                  </p>
                </div>
                <select
                  value={selectedContractId}
                  onChange={(e) => setSelectedContractId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-ink min-w-[260px]"
                >
                  <option value="">-- Chọn đối tác B2B đang hiệu lực --</option>
                  {activeContracts.map((c) => (
                    <option key={c.MaHopDong} value={c.MaHopDong}>
                      {c.TenDonVi} ({c.SoHopDong})
                    </option>
                  ))}
                </select>
              </div>

              {selectedContractObj && (
                <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-bold text-sky-900">{selectedContractObj.TenDonVi}</span>
                    <span className="text-sky-700"> · {selectedContractObj.LoaiDoiTac}</span>
                    <p className="text-slate-600 mt-0.5">
                      Công nợ hiện tại:{' '}
                      <strong>{formatCurrency(selectedContractObj.TongCongNoHienTai)}</strong> / Hạn
                      mức: <strong>{formatCurrency(selectedContractObj.HanMucCongNo)}</strong>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500">Hạn mức khả dụng</span>
                    <p className="text-sm font-extrabold text-emerald-700 tabular-nums">
                      {formatCurrency(selectedContractObj.HanMucConLai)}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-border-subtle bg-white p-5 shadow-xs">
              <h2 className="text-base font-extrabold text-ink mb-3">
                2. Danh mục Dịch vụ & Bảng giá Áp dụng
              </h2>

              {!selectedContractId ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  Vui lòng chọn hợp đồng B2B phía trên để hiển thị bảng giá ưu đãi.
                </p>
              ) : loadingDetail ? (
                <p className="text-sm text-slate-500 py-6 text-center">Đang tải bảng giá…</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs font-bold uppercase text-slate-500">
                        <th className="py-2.5 pr-3">Dịch vụ</th>
                        <th className="py-2.5 px-2">ĐVT</th>
                        <th className="py-2.5 px-2 text-right">Đơn giá áp dụng</th>
                        <th className="py-2.5 pl-3 w-36 text-right">Số lượng (Kg/Chiếc)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(contractDetail?.prices ?? []).map((p) => {
                        const hasCustom = p.DonGiaHopDong != null;
                        return (
                          <tr key={p.MaDichVu} className="hover:bg-slate-50/70">
                            <td className="py-2.5 pr-3">
                              <p className="font-semibold text-ink">{p.TenDichVu}</p>
                              <p className="text-xs text-slate-500">{p.NhomDichVu}</p>
                            </td>
                            <td className="py-2.5 px-2 text-xs text-slate-600">{p.DonViTinh}</td>
                            <td className="py-2.5 px-2 text-right tabular-nums">
                              {hasCustom ? (
                                <div>
                                  <span className="font-bold text-emerald-700">
                                    {formatCurrency(p.DonGiaHopDong)}
                                  </span>
                                  <span className="ml-1.5 text-xs text-slate-400 line-through">
                                    {formatCurrency(p.DonGiaNiemYet)}
                                  </span>
                                  <span className="block text-[11px] text-emerald-600 font-semibold">
                                    Giá hợp đồng (Sàn:{' '}
                                    {formatCurrency(p.MucGiaToiThieuHopDong ?? 0)})
                                  </span>
                                </div>
                              ) : (
                                <div>
                                  <span className="font-semibold text-slate-700">
                                    {formatCurrency(p.DonGiaNiemYet)}
                                  </span>
                                  <span className="block text-[11px] text-slate-400">
                                    Giá niêm yết (Sàn: {formatCurrency(p.MucGiaToiThieu)})
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 pl-3 text-right">
                              <input
                                type="number"
                                min="0"
                                step={p.DonViTinh === 'Kg' ? '0.1' : '1'}
                                placeholder={p.DonViTinh === 'Kg' ? '0 = chờ cân' : '0'}
                                value={qtyMap[p.MaDichVu] ?? ''}
                                onChange={(e) =>
                                  setQtyMap((prev) => ({
                                    ...prev,
                                    [p.MaDichVu]: e.target.value,
                                  }))
                                }
                                className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-right text-sm font-semibold tabular-nums focus:border-primary focus:outline-none"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Summary Sidebar */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-border-subtle bg-white p-5 shadow-xs space-y-4 sticky top-24">
              <h2 className="text-base font-extrabold text-ink">Tóm tắt Đơn lô B2B</h2>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Thời gian hẹn trả
                </label>
                <input
                  type="datetime-local"
                  value={batchDueDate}
                  onChange={(e) => setBatchDueDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ghi chú lô đồ (VD: 40 vỏ gối + 15 ga giường tầng 3)
                </label>
                <textarea
                  rows={3}
                  value={batchNote}
                  onChange={(e) => setBatchNote(e.target.value)}
                  placeholder="Ghi chú kiểm đếm, yêu cầu riêng của đối tác..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Số dòng dịch vụ đã chọn</span>
                  <span className="font-bold text-ink">{batchPreview.lines.length}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Hình thức thanh toán</span>
                  <span className="font-bold text-sky-700">Ghi nợ B2B theo kỳ</span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between items-baseline">
                  <span className="text-sm font-bold text-slate-700">Tạm tính đơn lô</span>
                  <span className="text-xl font-extrabold text-primary tabular-nums">
                    {formatCurrency(batchPreview.total)}
                  </span>
                </div>
              </div>

              {willExceedLimit && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                    <div>
                      <p className="font-bold">Cảnh báo vượt hạn mức công nợ!</p>
                      <p className="mt-0.5">
                        Tổng công nợ sau đơn này ({formatCurrency(projectedDebt)}) vượt hạn mức{' '}
                        {formatCurrency(selectedContractObj.HanMucCongNo)}.
                      </p>
                    </div>
                  </div>
                  {isOwner && (
                    <label className="flex items-center gap-2 font-semibold text-rose-900 pt-1">
                      <input
                        type="checkbox"
                        checked={ownerOverrideLimit}
                        onChange={(e) => setOwnerOverrideLimit(e.target.checked)}
                        className="rounded border-rose-400"
                      />
                      <span>Chủ tiệm xác nhận duyệt vượt hạn mức cho đơn này</span>
                    </label>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingBatch || !selectedContractId || batchPreview.lines.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{submittingBatch ? 'Đang tạo đơn lô…' : 'Xác nhận Lập đơn lô B2B'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: BẢNG KÊ CÔNG NỢ & THU TIỀN */}
      {activeTab === 'statements' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {['all', 'Chưa thanh toán', 'Thanh toán một phần', 'Đã thanh toán'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatementFilter(st)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors ${
                    statementFilter === st
                      ? 'bg-sky-50 border-sky-300 text-sky-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {st === 'all' ? 'Tất cả bảng kê' : st}
                </button>
              ))}
            </div>
          </div>

          {statements.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <FileSpreadsheet className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-base font-bold text-slate-700">Chưa có bảng kê công nợ</p>
              <p className="mt-1 text-sm text-slate-500">
                Chủ tiệm có thể chốt bảng kê định kỳ từ thẻ Hợp đồng ở tab đầu tiên.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-border-subtle bg-white shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-bold uppercase text-slate-500">
                      <th className="py-3 px-4">Mã bảng kê / Đối tác</th>
                      <th className="py-3 px-3">Kỳ đối soát</th>
                      <th className="py-3 px-3 text-right">Số đơn</th>
                      <th className="py-3 px-3 text-right">Tổng phải thu</th>
                      <th className="py-3 px-3 text-right">Đã thu / Còn nợ</th>
                      <th className="py-3 px-3">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {statements.map((bk) => {
                      const remain = Number(
                        bk.ConPhaiThu ?? Number(bk.TongPhaiThu) - Number(bk.DaThanhToan)
                      );
                      return (
                        <tr key={bk.MaBangKe} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-mono text-xs font-bold text-primary">
                              {bk.MaBangKe}
                            </p>
                            <p className="font-bold text-ink">{bk.TenDonVi}</p>
                            <p className="text-xs text-slate-500">HĐ: {bk.SoHopDong}</p>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-700">
                            <p className="font-semibold">
                              {formatDate(bk.TuNgay)} – {formatDate(bk.DenNgay)}
                            </p>
                            <p className="text-slate-500">Hạn TT: {formatDate(bk.HanThanhToan)}</p>
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums">
                            {bk.SoDonTrongKy}
                          </td>
                          <td className="py-3 px-3 text-right font-extrabold text-ink tabular-nums">
                            {formatCurrency(bk.TongPhaiThu)}
                          </td>
                          <td className="py-3 px-3 text-right text-xs tabular-nums">
                            <p className="text-emerald-700 font-semibold">
                              Đã thu: {formatCurrency(bk.DaThanhToan)}
                            </p>
                            {remain > 0 && (
                              <p className="text-rose-700 font-bold">
                                Còn nợ: {formatCurrency(remain)}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatementBadge(
                                bk.TrangThaiThanhToan
                              )}`}
                            >
                              {bk.TrangThaiThanhToan}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openStatementPrintModal(bk.MaBangKe)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>Xem & In</span>
                              </button>
                              {bk.TrangThaiThanhToan !== 'Đã thanh toán' && (
                                <button
                                  type="button"
                                  onClick={() => openPayStatementModal(bk)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                  <Wallet className="h-3.5 w-3.5" />
                                  <span>Thu tiền</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: TẠO HỢP ĐỒNG B2B */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Tạo Hợp đồng Đối tác B2B mới"
        size="lg"
      >
        <form onSubmit={handleCreateContract} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Số hợp đồng *</label>
              <input
                type="text"
                required
                value={cSoHopDong}
                onChange={(e) => setCSoHopDong(e.target.value)}
                placeholder="VD: HD-B2B-2026-01"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Loại đối tác</label>
              <select
                value={cLoaiDoiTac}
                onChange={(e) => setCLoaiDoiTac(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {PARTNER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tên đơn vị / Khách sạn / Spa *
              </label>
              <input
                type="text"
                required
                value={cTenDonVi}
                onChange={(e) => setCTenDonVi(e.target.value)}
                placeholder="VD: Khách sạn Hương Giang Boutique Huế"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Người đại diện</label>
              <input
                type="text"
                value={cNguoiDaiDien}
                onChange={(e) => setCNguoiDaiDien(e.target.value)}
                placeholder="VD: Nguyễn Văn Nam"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Số điện thoại liên hệ *
              </label>
              <input
                type="tel"
                required
                value={cSoDienThoai}
                onChange={(e) => setCSoDienThoai(e.target.value)}
                placeholder="0912xxxxxx"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Địa chỉ tại TP. Huế
              </label>
              <input
                type="text"
                value={cDiaChi}
                onChange={(e) => setCDiaChi(e.target.value)}
                placeholder="VD: 51 Lê Lợi, phường Phú Hội, TP. Huế"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mã số thuế</label>
              <input
                type="text"
                value={cMaSoThue}
                onChange={(e) => setCMaSoThue(e.target.value)}
                placeholder="330xxxxxxx"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Email nhận bảng kê
              </label>
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="ketoan@doitachue.vn"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Chu kỳ đối soát</label>
              <select
                value={cChuKy}
                onChange={(e) => setCChuKy(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {BILLING_CYCLES.map((ck) => (
                  <option key={ck} value={ck}>
                    {ck}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ngày chốt sổ (1–28)
              </label>
              <input
                type="number"
                min="1"
                max="28"
                value={cNgayChot}
                onChange={(e) => setCNgayChot(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Hạn mức công nợ tối đa (VNĐ)
              </label>
              <MoneyInput value={cHanMuc} onChange={setCHanMuc} placeholder="15.000.000" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Ngày bắt đầu *</label>
              <input
                type="date"
                required
                value={cNgayBatDau}
                onChange={(e) => setCNgayBatDau(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ngày kết thúc *
              </label>
              <input
                type="date"
                required
                value={cNgayKetThuc}
                onChange={(e) => setCNgayKetThuc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                value={cGhiChu}
                onChange={(e) => setCGhiChu(e.target.value)}
                placeholder="Điều khoản giao nhận định kỳ, phân loại khăn/ga..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={creatingContract}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {creatingContract ? 'Đang lưu…' : 'Lưu Hợp đồng B2B'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: CẤU HÌNH BẢNG GIÁ RIÊNG B2B */}
      <Modal
        open={Boolean(priceTarget)}
        onClose={() => setPriceTarget(null)}
        title={`Bảng giá riêng — ${priceTarget?.TenDonVi || ''}`}
        size="lg"
      >
        <form onSubmit={handleSavePrices} className="space-y-4">
          <p className="text-xs text-slate-600">
            Nhập đơn giá ưu đãi cho những dịch vụ cần áp giá riêng. Dịch vụ để trống sẽ tự động áp
            dụng giá niêm yết chuẩn của cửa hàng.
          </p>

          {loadingPrices ? (
            <p className="text-sm text-slate-500 py-4">Đang tải danh mục dịch vụ…</p>
          ) : (
            <div className="max-h-[420px] overflow-y-auto border border-slate-200 rounded-xl">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                  <tr>
                    <th className="py-2 px-3 text-left">Dịch vụ</th>
                    <th className="py-2 px-2 text-right">Niêm yết</th>
                    <th className="py-2 px-2 text-right">Giá hợp đồng (đ)</th>
                    <th className="py-2 px-3 text-right">Giá sàn B2B (đ)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {priceRows.map((row, idx) => (
                    <tr key={row.MaDichVu}>
                      <td className="py-2 px-3">
                        <p className="font-semibold text-ink">{row.TenDichVu}</p>
                        <p className="text-xs text-slate-500">
                          {row.NhomDichVu} · {row.DonViTinh}
                        </p>
                      </td>
                      <td className="py-2 px-2 text-right text-xs text-slate-500 tabular-nums">
                        {formatCurrency(row.DonGiaNiemYet)}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          min="0"
                          step="500"
                          placeholder={String(row.DonGiaNiemYet)}
                          value={row.editPrice}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPriceRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, editPrice: val } : item
                              )
                            );
                          }}
                          className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-right text-sm font-semibold tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          value={row.editMinPrice}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPriceRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, editMinPrice: val } : item
                              )
                            );
                          }}
                          className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-right text-sm tabular-nums"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPriceTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={savingPrices}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {savingPrices ? 'Đang lưu…' : 'Lưu Bảng giá B2B'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: CHỐT BẢNG KÊ CÔNG NỢ */}
      <Modal
        open={Boolean(closeTarget)}
        onClose={() => setCloseTarget(null)}
        title={`Chốt Bảng kê Công nợ — ${closeTarget?.TenDonVi || ''}`}
      >
        <form onSubmit={handleCloseStatement} className="space-y-4">
          <p className="text-xs text-slate-600">
            Hệ thống sẽ gom toàn bộ đơn B2B chưa chốt kỳ trong khoảng ngày đã chọn và khóa vào một
            mã bảng kê duy nhất (yêu cầu tất cả đơn đều đã cân đủ khối lượng).
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Từ ngày *</label>
              <input
                type="date"
                required
                value={stmtTuNgay}
                onChange={(e) => setStmtTuNgay(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Đến ngày *</label>
              <input
                type="date"
                required
                value={stmtDenNgay}
                onChange={(e) => setStmtDenNgay(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Hạn thanh toán</label>
            <input
              type="date"
              value={stmtHanTT}
              onChange={(e) => setStmtHanTT(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú kỳ chốt</label>
            <input
              type="text"
              value={stmtGhiChu}
              onChange={(e) => setStmtGhiChu(e.target.value)}
              placeholder="VD: Đối soát công nợ tháng 12/2026"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCloseTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={closingStmt}
              className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {closingStmt ? 'Đang chốt…' : 'Chốt Bảng kê Công nợ'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 4: THU TIỀN BẢNG KÊ */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Thu tiền Công nợ — ${payTarget?.MaBangKe || ''}`}
      >
        {payTarget && (
          <form onSubmit={handlePayStatement} className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
              <p className="font-bold text-sm text-ink">{payTarget.TenDonVi}</p>
              <p className="text-slate-600">
                Tổng phải thu: <strong>{formatCurrency(payTarget.TongPhaiThu)}</strong> · Đã thu:{' '}
                <strong>{formatCurrency(payTarget.DaThanhToan)}</strong>
              </p>
              <p className="text-rose-700 font-bold">
                Còn phải thu:{' '}
                {formatCurrency(
                  payTarget.ConPhaiThu ??
                    Number(payTarget.TongPhaiThu) - Number(payTarget.DaThanhToan)
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Số tiền thu đợt này (có thể thu một phần hoặc tất toán đủ) *
              </label>
              <MoneyInput value={payAmount} onChange={setPayAmount} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phương thức</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="Chuyển khoản">Chuyển khoản</option>
                  <option value="Tiền mặt">Tiền mặt</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ca làm việc đang mở *
                </label>
                <select
                  required
                  value={payShiftId}
                  onChange={(e) => setPayShiftId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Chọn ca --</option>
                  {openShifts.map((s) => (
                    <option key={s.MaCaLamViec} value={s.MaCaLamViec}>
                      {s.TenCa} ({s.MaCaLamViec})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ghi chú giao dịch / Mã UNC ngân hàng
              </label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="VD: UNC Vietcombank đợt 1"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={payingStmt || !payShiftId}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {payingStmt ? 'Đang ghi nhận…' : 'Xác nhận Thu tiền'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL 5: XEM & IN BẢNG KÊ ĐỐI SOÁT A4 */}
      <Modal
        open={Boolean(viewStmtDetail) || loadingStmtDetail}
        onClose={() => setViewStmtDetail(null)}
        title={`Bảng kê Đối soát Công nợ B2B — ${viewStmtDetail?.statement?.MaBangKe || ''}`}
        size="xl"
      >
        {loadingStmtDetail ? (
          <p className="py-8 text-center text-sm text-slate-500">Đang tải chi tiết bảng kê…</p>
        ) : (
          viewStmtDetail?.statement && (
            <div className="space-y-5">
              <div className="flex justify-end print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
                >
                  <Printer className="h-4 w-4" />
                  <span>In Bảng kê Đối soát (A4)</span>
                </button>
              </div>

              {/* Printable A4 Sheet */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 print:border-0 print:p-0">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-lg font-extrabold text-ink">EVO LAUNDRY — TP. HUẾ</p>
                    <p className="text-xs text-slate-600">
                      Dịch vụ Giặt sấy Công nghiệp & Hợp đồng B2B · TP. Huế
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-base font-extrabold uppercase text-primary">
                      BẢNG KÊ ĐỐI SOÁT CÔNG NỢ
                    </p>
                    <p className="text-xs font-mono text-slate-600">
                      Mã BK: {viewStmtDetail.statement.MaBangKe}
                    </p>
                    <p className="text-xs text-slate-500">
                      Kỳ: {formatDate(viewStmtDetail.statement.TuNgay)} –{' '}
                      {formatDate(viewStmtDetail.statement.DenNgay)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <p>
                      <span className="text-slate-500">Đơn vị đối tác:</span>{' '}
                      <strong className="text-ink">{viewStmtDetail.statement.TenDonVi}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Số hợp đồng:</span>{' '}
                      <strong>{viewStmtDetail.statement.SoHopDong}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Mã số thuế:</span>{' '}
                      <strong>{viewStmtDetail.statement.MaSoThue || '—'}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Địa chỉ:</span>{' '}
                      {viewStmtDetail.statement.DiaChiDoiTac || 'TP. Huế'}
                    </p>
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <p>
                      <span className="text-slate-500">Ngày chốt sổ:</span>{' '}
                      <strong>{formatDateTime(viewStmtDetail.statement.ThoiDiemChot)}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Hạn thanh toán:</span>{' '}
                      <strong>{formatDate(viewStmtDetail.statement.HanThanhToan)}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Trạng thái:</span>{' '}
                      <strong>{viewStmtDetail.statement.TrangThaiThanhToan}</strong>
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                    Chi tiết các đơn lô trong kỳ ({viewStmtDetail.orders?.length || 0} đơn)
                  </h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2 px-3 text-left">Mã đơn</th>
                          <th className="py-2 px-3 text-left">Ngày nhận</th>
                          <th className="py-2 px-3 text-left">Ghi chú</th>
                          <th className="py-2 px-3 text-right">Tiền dịch vụ</th>
                          <th className="py-2 px-3 text-right">Phí ship</th>
                          <th className="py-2 px-3 text-right">Thành tiền</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(viewStmtDetail.orders ?? []).map((o) => (
                          <tr key={o.MaDonGiat}>
                            <td className="py-2 px-3 font-mono font-bold text-ink">
                              {o.MaDonGiat}
                            </td>
                            <td className="py-2 px-3">{formatDateTime(o.ThoiDiemTao)}</td>
                            <td className="py-2 px-3 text-slate-600">{o.GhiChu || '—'}</td>
                            <td className="py-2 px-3 text-right tabular-nums">
                              {formatCurrency(o.TongTienDichVu)}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">
                              {formatCurrency(o.TongPhiGiaoNhan)}
                            </td>
                            <td className="py-2 px-3 text-right font-bold tabular-nums">
                              {formatCurrency(o.TongTienThanhToan)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row justify-between gap-4 border-t border-slate-200 pt-4 text-sm">
                  <div className="text-xs text-slate-600 space-y-1">
                    <p className="font-bold text-slate-800">Lịch sử đợt thanh toán:</p>
                    {(viewStmtDetail.payments ?? []).length === 0 ? (
                      <p>Chưa có giao dịch thanh toán nào.</p>
                    ) : (
                      viewStmtDetail.payments.map((p) => (
                        <p key={p.MaThanhToanBK}>
                          • {formatDateTime(p.ThoiDiemThu)} —{' '}
                          <strong>{formatCurrency(p.SoTienThanhToan)}</strong> (
                          {p.PhuongThucThanhToan}) {p.GhiChu ? `— ${p.GhiChu}` : ''}
                        </p>
                      ))
                    )}
                  </div>
                  <div className="sm:text-right space-y-1 tabular-nums">
                    <p className="text-xs text-slate-600">
                      Tổng phải thu:{' '}
                      <strong className="text-base text-ink">
                        {formatCurrency(viewStmtDetail.statement.TongPhaiThu)}
                      </strong>
                    </p>
                    <p className="text-xs text-emerald-700">
                      Đã thanh toán:{' '}
                      <strong>{formatCurrency(viewStmtDetail.statement.DaThanhToan)}</strong>
                    </p>
                    <p className="text-sm font-extrabold text-rose-700">
                      Còn phải thanh toán:{' '}
                      {formatCurrency(viewStmtDetail.statement.ConPhaiThu ?? 0)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
