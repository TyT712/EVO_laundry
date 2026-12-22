import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Clock,
  CreditCard,
  Edit3,
  FileSpreadsheet,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import StatusBanner from '../components/StatusBanner';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  toLocalDateTimeInputValue,
} from '../utils/format';

const PARTNER_TYPES = ['Khách sạn', 'Homestay', 'Spa', 'Nhà hàng', 'Doanh nghiệp khác'];

const EMPTY_CONTRACT = {
  maKhachHang: '',
  soHopDong: '',
  tenDonVi: '',
  loaiDoiTac: 'Khách sạn',
  nguoiDaiDien: '',
  soDienThoaiLienHe: '',
  tyLeChietKhau: '10',
  chuKyDoiSoat: 'Hàng tháng',
  ngayChotSo: '25',
  hanMucCongNo: '20000000',
  ngayBatDau: new Date().toISOString().slice(0, 10),
  ngayKetThuc: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
  ghiChu: '',
  gioLayCoDinh: '',
  gioGiaoCoDinh: '',
  maShipperMacDinh: '',
};

/**
 * Gợi ý thời gian hẹn trả cho đơn B2B theo giờ giao cố định của hợp đồng:
 * chọn hôm nay nếu còn kịp (đệm 30 phút), nếu không thì ngày mai cùng giờ.
 */
const suggestOrderDueFromFixedTime = (gioGiaoCoDinh) => {
  const hhmm = String(gioGiaoCoDinh || '').trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) {
    return toLocalDateTimeInputValue(new Date(Date.now() + 24 * 3600000));
  }
  const today = toLocalDateTimeInputValue(new Date()).slice(0, 10);
  const tomorrow = toLocalDateTimeInputValue(new Date(Date.now() + 24 * 3600000)).slice(0, 10);
  const nowWithBuffer = toLocalDateTimeInputValue(new Date(Date.now() + 30 * 60000));
  const candidate = `${today}T${hhmm}`;
  return candidate > nowWithBuffer ? candidate : `${tomorrow}T${hhmm}`;
};

export default function B2BManagementPage() {
  const { user } = useAuth();
  const isOwner = user?.VaiTro === 'Chủ tiệm';

  const [tab, setTab] = useState('contracts');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [contracts, setContracts] = useState([]);
  const [statements, setStatements] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [shippers, setShippers] = useState([]);
  const [currentShift, setCurrentShift] = useState(null);

  const [contractModalOpen, setContractModalOpen] = useState(false);
  const [editingContract, setEditingContract] = useState(null);
  const [contractForm, setContractForm] = useState(EMPTY_CONTRACT);

  const [orderModalContract, setOrderModalContract] = useState(null);
  const [orderItems, setOrderItems] = useState([{ maDichVu: '', soLuong: '10' }]);
  const [orderDue, setOrderDue] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [overrideCredit, setOverrideCredit] = useState(false);

  const [closeStmtContract, setCloseStmtContract] = useState(null);
  const [stmtForm, setStmtForm] = useState({
    tuNgay: '',
    denNgay: '',
    hanThanhToan: '',
    ghiChu: '',
  });

  const [stmtDetail, setStmtDetail] = useState(null);
  const [payStmt, setPayStmt] = useState(null);
  const [payMethod, setPayMethod] = useState('Chuyển khoản');
  const [payNote, setPayNote] = useState('');

  const [saving, setSaving] = useState(false);

  const servicesLoadedRef = useRef(false);
  const shippersLoadedRef = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, sRes, shiftRes, svcRes, shipperRes] = await Promise.allSettled([
        api.get('/b2b/contracts', { forceRefresh: true }),
        api.get('/b2b/statements', { forceRefresh: true }),
        api.get('/shifts/current', { forceRefresh: true }),
        servicesLoadedRef.current ? Promise.resolve(null) : api.get('/services'),
        shippersLoadedRef.current ? Promise.resolve(null) : api.get('/deliveries/shippers'),
      ]);
      setCurrentShift(
        shiftRes.status === 'fulfilled'
          ? Array.isArray(shiftRes.value)
            ? shiftRes.value[0] || null
            : shiftRes.value || null
          : null
      );
      if (svcRes.status === 'fulfilled' && svcRes.value !== null) {
        servicesLoadedRef.current = true;
        setServices(svcRes.value || []);
      }
      if (shipperRes.status === 'fulfilled' && shipperRes.value !== null) {
        shippersLoadedRef.current = true;
        setShippers(shipperRes.value || []);
      }
      if (cRes.status === 'fulfilled') setContracts(cRes.value || []);
      if (sRes.status === 'fulfilled') setStatements(sRes.value || []);
      if (cRes.status === 'rejected') throw cRes.reason;
      if (sRes.status === 'rejected') throw sRes.reason;
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateContract = async () => {
    if (!customers.length) {
      try {
        const list = await api.get('/customers');
        setCustomers(list || []);
      } catch {
        // ignore
      }
    }
    setEditingContract(null);
    setContractForm(EMPTY_CONTRACT);
    setContractModalOpen(true);
  };

  const openEditContract = (c) => {
    setEditingContract(c);
    setContractForm({
      ...EMPTY_CONTRACT,
      tenDonVi: c.TenDonVi,
      tyLeChietKhau: String(c.TyLeChietKhau ?? 0),
      hanMucCongNo: String(c.HanMucCongNo ?? 0),
      ngayKetThuc: String(c.NgayKetThuc || '').slice(0, 10),
      trangThaiHopDong: c.TrangThaiHopDong,
      ghiChu: c.GhiChuSach ?? c.GhiChu ?? '',
      gioLayCoDinh: c.GioLayCoDinh || '',
      gioGiaoCoDinh: c.GioGiaoCoDinh || '',
      maShipperMacDinh: c.MaShipperMacDinh || '',
    });
    setContractModalOpen(true);
  };

  const handleSaveContract = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      const schedulePayload = {
        gioLayCoDinh: contractForm.gioLayCoDinh || null,
        gioGiaoCoDinh: contractForm.gioGiaoCoDinh || null,
        maShipperMacDinh: contractForm.maShipperMacDinh || null,
      };
      if (editingContract) {
        await api.patch(`/b2b/contracts/${editingContract.MaHopDong}`, {
          tyLeChietKhau: Number(contractForm.tyLeChietKhau),
          hanMucCongNo: Number(contractForm.hanMucCongNo),
          ngayKetThuc: contractForm.ngayKetThuc,
          trangThaiHopDong: contractForm.trangThaiHopDong,
          ghiChu: contractForm.ghiChu.trim() || null,
          ...schedulePayload,
        });
        setBanner({ type: 'success', message: `Đã cập nhật hợp đồng ${editingContract.SoHopDong}.` });
      } else {
        await api.post('/b2b/contracts', {
          maKhachHang: contractForm.maKhachHang,
          soHopDong: contractForm.soHopDong.trim(),
          tenDonVi: contractForm.tenDonVi.trim(),
          loaiDoiTac: contractForm.loaiDoiTac,
          nguoiDaiDien: contractForm.nguoiDaiDien.trim() || null,
          soDienThoaiLienHe: contractForm.soDienThoaiLienHe.trim() || null,
          tyLeChietKhau: Number(contractForm.tyLeChietKhau),
          chuKyDoiSoat: contractForm.chuKyDoiSoat,
          ngayChotSo: Number(contractForm.ngayChotSo),
          hanMucCongNo: Number(contractForm.hanMucCongNo),
          ngayBatDau: contractForm.ngayBatDau,
          ngayKetThuc: contractForm.ngayKetThuc,
          ghiChu: contractForm.ghiChu.trim() || null,
          ...schedulePayload,
        });
        setBanner({ type: 'success', message: 'Đã tạo hợp đồng B2B mới.' });
      }
      setContractModalOpen(false);
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const openCreateOrder = (c) => {
    setOrderModalContract(c);
    setOrderItems([{ maDichVu: services[0]?.MaDichVu || 'DV_CG_GS', soLuong: '10' }]);
    setOrderDue(
      c?.GioGiaoCoDinh
        ? suggestOrderDueFromFixedTime(c.GioGiaoCoDinh)
        : toLocalDateTimeInputValue(new Date(Date.now() + 24 * 3600000))
    );
    setOrderNote('');
    setOverrideCredit(false);
  };

  const handleCreateB2BOrder = async (e) => {
    e.preventDefault();
    if (!orderModalContract) return;
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      const created = await api.post('/b2b/orders', {
        maHopDong: orderModalContract.MaHopDong,
        thoiGianHenTra: orderDue || undefined,
        ghiChuDon: orderNote.trim() || null,
        duyetVuotHanMuc: overrideCredit,
        chiTietDichVu: orderItems.map((it) => ({
          MaDichVu: it.maDichVu,
          SoLuong: Number(it.soLuong) || 0,
        })),
      });
      setOrderModalContract(null);
      setBanner({
        type: 'success',
        message: `Đã lập đơn B2B ${created?.MaDonGiat || ''} cho ${orderModalContract.TenDonVi}.`,
      });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const openCloseStatement = (c) => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const todayStr = today.toISOString().slice(0, 10);
    const dueStr = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    setCloseStmtContract(c);
    setStmtForm({
      tuNgay: `${y}-${m}-01`,
      denNgay: todayStr,
      hanThanhToan: dueStr,
      ghiChu: '',
    });
  };

  const handleCloseStatement = async (e) => {
    e.preventDefault();
    if (!closeStmtContract) return;
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      const created = await api.post(`/b2b/contracts/${closeStmtContract.MaHopDong}/statements`, {
        tuNgay: stmtForm.tuNgay,
        denNgay: stmtForm.denNgay,
        hanThanhToan: stmtForm.hanThanhToan,
        ghiChu: stmtForm.ghiChu.trim() || null,
      });
      setCloseStmtContract(null);
      setBanner({
        type: 'success',
        message: `Đã chốt bảng kê ${created?.MaBangKe || ''}.`,
      });
      setTab('statements');
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const openStatementDetail = async (maBangKe) => {
    try {
      const detail = await api.get(`/b2b/statements/${maBangKe}`, { forceRefresh: true });
      setStmtDetail(detail);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  };

  const handlePayStatement = async (e) => {
    e.preventDefault();
    if (!payStmt) return;
    setSaving(true);
    setBanner({ type: '', message: '' });
    try {
      await api.post(`/b2b/statements/${payStmt.MaBangKe}/pay`, {
        phuongThucThanhToan: payMethod,
        maCaLamViec: currentShift?.MaCaLamViec || null,
        ghiChu: payNote.trim() || null,
      });
      setPayStmt(null);
      setPayNote('');
      setBanner({ type: 'success', message: `Đã tất toán bảng kê ${payStmt.MaBangKe}.` });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Briefcase aria-hidden="true" className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-extrabold text-ink">Đối tác B2B</h1>
        </div>
        <div className="flex items-center gap-2">
          {isOwner && (
            <button
              type="button"
              onClick={openCreateContract}
              className="evo-btn-primary px-3.5 py-2 text-xs"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Tạo hợp đồng
            </button>
          )}
          <button type="button" onClick={loadData} className="evo-btn-secondary px-3 py-2 text-xs">
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Làm mới
          </button>
        </div>
      </div>

      <StatusBanner type={banner.type} message={banner.message} />

      <div className="flex gap-1.5 border-b border-border-subtle pb-2">
        <button
          type="button"
          onClick={() => setTab('contracts')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            tab === 'contracts' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Briefcase aria-hidden="true" className="h-4 w-4" />
          Hợp đồng ({contracts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('statements')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
            tab === 'statements' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <FileSpreadsheet aria-hidden="true" className="h-4 w-4" />
          Bảng kê công nợ ({statements.length})
        </button>
      </div>

      {tab === 'contracts' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Số HĐ</th>
                <th className="px-3 py-2.5">Đơn vị</th>
                <th className="px-3 py-2.5 text-right">Chiết khấu</th>
                <th className="px-3 py-2.5 text-right">Công nợ hiện tại</th>
                <th className="px-3 py-2.5 text-right">Hạn mức</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {contracts.map((c) => (
                <tr key={c.MaHopDong} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs font-bold text-primary">
                    {c.SoHopDong}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-ink">{c.TenDonVi}</div>
                    <div className="text-xs text-slate-500">
                      {c.LoaiDoiTac} · {c.SoDienThoaiLienHe || '—'}
                    </div>
                    {(c.GioLayCoDinh || c.GioGiaoCoDinh) && (
                      <div
                        className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-ink tabular-nums"
                        title={
                          c.MaShipperMacDinh
                            ? `Shipper phụ trách mặc định: ${c.MaShipperMacDinh}`
                            : undefined
                        }
                      >
                        <Clock aria-hidden="true" className="h-3 w-3 shrink-0" />
                        {[
                          c.GioLayCoDinh ? `Lấy ${c.GioLayCoDinh}` : null,
                          c.GioGiaoCoDinh ? `Giao ${c.GioGiaoCoDinh}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-ink tabular-nums">
                    {Number(c.TyLeChietKhau || 0)}%
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    <div className="font-bold text-ink">{formatCurrency(c.TongCongNoHienTai)}</div>
                    <div className="text-[11px] text-slate-500">
                      {c.SoDonChuaChotKy || 0} đơn chưa chốt
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                    {formatCurrency(c.HanMucCongNo)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        c.TrangThaiHopDong === 'Đang hiệu lực'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                          : 'border-slate-300 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.TrangThaiHopDong}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {c.TrangThaiHopDong === 'Đang hiệu lực' && (
                        <button
                          type="button"
                          onClick={() => openCreateOrder(c)}
                          className="evo-btn-primary px-2.5 py-1 text-xs"
                        >
                          + Đơn B2B
                        </button>
                      )}
                      {isOwner && (
                        <>
                          <button
                            type="button"
                            onClick={() => openCloseStatement(c)}
                            className="evo-btn-secondary px-2.5 py-1 text-xs"
                          >
                            Chốt kỳ
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditContract(c)}
                            className="evo-btn-secondary px-2 py-1 text-xs"
                          >
                            <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && contracts.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có hợp đồng B2B.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'statements' && (
        <div className="evo-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Mã bảng kê</th>
                <th className="px-3 py-2.5">Đối tác</th>
                <th className="px-3 py-2.5">Kỳ đối soát</th>
                <th className="px-3 py-2.5">Hạn TT</th>
                <th className="px-3 py-2.5 text-right">Tổng phải thu</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {statements.map((st) => (
                <tr key={st.MaBangKe} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-2.5 font-mono text-xs font-bold text-primary">
                    {st.MaBangKe}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-ink">{st.TenDonVi}</div>
                    <div className="text-xs text-slate-500">{st.SoHopDong}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">
                    {formatDate(st.TuNgay)} – {formatDate(st.DenNgay)}
                  </td>
                  <td className="px-3 py-2.5 text-xs tabular-nums">
                    <div>{formatDate(st.HanThanhToan)}</div>
                    {Number(st.SoNgayQuaHan) > 0 && (
                      <div className="font-bold text-danger-ink">Quá hạn {st.SoNgayQuaHan} ngày</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ink">
                    {formatCurrency(st.TongPhaiThu)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        st.TrangThaiThanhToan === 'Đã thanh toán'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                          : 'border-amber-300 bg-amber-50 text-amber-ink'
                      }`}
                    >
                      {st.TrangThaiThanhToan}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openStatementDetail(st.MaBangKe)}
                        className="evo-btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Printer aria-hidden="true" className="h-3.5 w-3.5" />
                        Chi tiết / In
                      </button>
                      {st.TrangThaiThanhToan !== 'Đã thanh toán' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayStmt(st);
                            setPayMethod('Chuyển khoản');
                            setPayNote('');
                          }}
                          className="evo-btn-primary px-2.5 py-1 text-xs"
                        >
                          <CreditCard aria-hidden="true" className="h-3.5 w-3.5" />
                          Thu tiền
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && statements.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                    Chưa có bảng kê công nợ.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Tạo / Sửa Hợp đồng */}
      <Modal
        open={contractModalOpen}
        onClose={() => !saving && setContractModalOpen(false)}
        title={editingContract ? `Cập nhật ${editingContract.SoHopDong}` : 'Tạo hợp đồng B2B'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveContract} className="p-5 space-y-3.5">
          {!editingContract && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Khách hàng *</label>
                  <select
                    required
                    value={contractForm.maKhachHang}
                    onChange={(e) => {
                      const kh = customers.find((x) => x.MaKhachHang === e.target.value);
                      setContractForm({
                        ...contractForm,
                        maKhachHang: e.target.value,
                        tenDonVi: contractForm.tenDonVi || kh?.HoTen || '',
                        soDienThoaiLienHe: contractForm.soDienThoaiLienHe || kh?.SoDienThoai || '',
                      });
                    }}
                    className="evo-input text-sm"
                  >
                    <option value="">Chọn khách hàng</option>
                    {customers.map((kh) => (
                      <option key={kh.MaKhachHang} value={kh.MaKhachHang}>
                        {kh.HoTen} ({kh.SoDienThoai || kh.MaKhachHang})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Số hợp đồng *</label>
                  <input
                    type="text"
                    required
                    value={contractForm.soHopDong}
                    onChange={(e) => setContractForm({ ...contractForm, soHopDong: e.target.value })}
                    className="evo-input text-sm font-mono"
                    placeholder="HD-2026-06"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Tên đơn vị *</label>
                  <input
                    type="text"
                    required
                    value={contractForm.tenDonVi}
                    onChange={(e) => setContractForm({ ...contractForm, tenDonVi: e.target.value })}
                    className="evo-input text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Loại đối tác *</label>
                  <select
                    value={contractForm.loaiDoiTac}
                    onChange={(e) => setContractForm({ ...contractForm, loaiDoiTac: e.target.value })}
                    className="evo-input text-sm"
                  >
                    {PARTNER_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Người đại diện</label>
                  <input
                    type="text"
                    value={contractForm.nguoiDaiDien}
                    onChange={(e) => setContractForm({ ...contractForm, nguoiDaiDien: e.target.value })}
                    className="evo-input text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">SĐT liên hệ</label>
                  <input
                    type="tel"
                    value={contractForm.soDienThoaiLienHe}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, soDienThoaiLienHe: e.target.value })
                    }
                    className="evo-input text-sm tabular-nums"
                  />
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Chiết khấu (%) *</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                required
                value={contractForm.tyLeChietKhau}
                onChange={(e) => setContractForm({ ...contractForm, tyLeChietKhau: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Hạn mức nợ (đ) *</label>
              <input
                type="number"
                min="0"
                required
                value={contractForm.hanMucCongNo}
                onChange={(e) => setContractForm({ ...contractForm, hanMucCongNo: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            {editingContract ? (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Trạng thái</label>
                <select
                  value={contractForm.trangThaiHopDong || 'Đang hiệu lực'}
                  onChange={(e) =>
                    setContractForm({ ...contractForm, trangThaiHopDong: e.target.value })
                  }
                  className="evo-input text-sm"
                >
                  <option value="Đang hiệu lực">Đang hiệu lực</option>
                  <option value="Tạm dừng">Tạm dừng</option>
                  <option value="Hết hiệu lực">Hết hiệu lực</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Ngày chốt sổ</label>
                <input
                  type="number"
                  min="1"
                  max="28"
                  value={contractForm.ngayChotSo}
                  onChange={(e) => setContractForm({ ...contractForm, ngayChotSo: e.target.value })}
                  className="evo-input text-sm tabular-nums"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {!editingContract && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Ngày bắt đầu *</label>
                <input
                  type="date"
                  required
                  value={contractForm.ngayBatDau}
                  onChange={(e) => setContractForm({ ...contractForm, ngayBatDau: e.target.value })}
                  className="evo-input text-sm tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ngày kết thúc *</label>
              <input
                type="date"
                required
                value={contractForm.ngayKetThuc}
                onChange={(e) => setContractForm({ ...contractForm, ngayKetThuc: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-subtle p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Clock aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
              Lịch giao nhận cố định (ưu tiên Shipper)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Giờ lấy đồ cố định
                </label>
                <input
                  type="time"
                  value={contractForm.gioLayCoDinh}
                  onChange={(e) =>
                    setContractForm({ ...contractForm, gioLayCoDinh: e.target.value })
                  }
                  className="evo-input text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Giờ giao trả cố định
                </label>
                <input
                  type="time"
                  value={contractForm.gioGiaoCoDinh}
                  onChange={(e) =>
                    setContractForm({ ...contractForm, gioGiaoCoDinh: e.target.value })
                  }
                  className="evo-input text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Shipper phụ trách mặc định
                </label>
                <select
                  value={contractForm.maShipperMacDinh}
                  onChange={(e) =>
                    setContractForm({ ...contractForm, maShipperMacDinh: e.target.value })
                  }
                  className="evo-input text-sm"
                >
                  <option value="">Chưa phân công</option>
                  {contractForm.maShipperMacDinh &&
                    !shippers.some((sh) => sh.MaNhanVien === contractForm.maShipperMacDinh) && (
                      <option value={contractForm.maShipperMacDinh}>
                        {contractForm.maShipperMacDinh} (hiện tại)
                      </option>
                    )}
                  {shippers.map((sh) => (
                    <option key={sh.MaNhanVien} value={sh.MaNhanVien}>
                      {sh.HoTen} ({sh.MaNhanVien})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Tùy chọn. Khung giờ cố định giúp ưu tiên lượt giao nhận B2B trên màn hình Shipper
              trong khoảng ±60 phút quanh giờ hẹn.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={contractForm.ghiChu}
              onChange={(e) => setContractForm({ ...contractForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setContractModalOpen(false)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Lập đơn B2B */}
      <Modal
        open={Boolean(orderModalContract)}
        onClose={() => !saving && setOrderModalContract(null)}
        title={orderModalContract ? `Lập đơn B2B — ${orderModalContract.TenDonVi}` : ''}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateB2BOrder} className="p-5 space-y-3.5">
          {orderModalContract && (
            <div className="flex flex-wrap gap-4 rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-xs">
              <span>
                Chiết khấu: <strong className="text-emerald-ink">{orderModalContract.TyLeChietKhau}%</strong>
              </span>
              <span>
                Hạn mức còn:{' '}
                <strong className="tabular-nums">
                  {formatCurrency(orderModalContract.HanMucConLai)}
                </strong>
              </span>
              {orderModalContract.GioGiaoCoDinh && (
                <span className="font-semibold text-amber-ink tabular-nums">
                  Giờ giao cố định: {orderModalContract.GioGiaoCoDinh}
                </span>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">Dịch vụ</label>
              <button
                type="button"
                onClick={() =>
                  setOrderItems((prev) => [
                    ...prev,
                    { maDichVu: services[0]?.MaDichVu || 'DV_AQ_GS', soLuong: '5' },
                  ])
                }
                className="text-xs font-bold text-primary hover:underline"
              >
                + Thêm dòng
              </button>
            </div>
            {orderItems.map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={row.maDichVu}
                  onChange={(e) =>
                    setOrderItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, maDichVu: e.target.value } : x))
                    )
                  }
                  className="evo-input flex-1 text-sm"
                >
                  {services.map((s) => (
                    <option key={s.MaDichVu} value={s.MaDichVu}>
                      {s.TenDichVu} ({formatCurrency(s.DonGiaNiemYet)}/{s.DonViTinh})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={row.soLuong}
                  onChange={(e) =>
                    setOrderItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, soLuong: e.target.value } : x))
                    )
                  }
                  className="evo-input w-24 text-sm tabular-nums"
                />
                {orderItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setOrderItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="evo-icon-btn text-danger-ink"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Hẹn trả *</label>
              <input
                type="datetime-local"
                required
                value={orderDue}
                onChange={(e) => setOrderDue(e.target.value)}
                className="evo-input text-sm tabular-nums"
              />
              {orderModalContract?.GioGiaoCoDinh && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-amber-ink">
                  <span className="tabular-nums">
                    Gợi ý theo giờ giao cố định {orderModalContract.GioGiaoCoDinh}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOrderDue(suggestOrderDueFromFixedTime(orderModalContract.GioGiaoCoDinh))
                    }
                    className="font-bold underline hover:no-underline"
                  >
                    Áp dụng lại
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
              <input
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                className="evo-input text-sm"
              />
            </div>
          </div>

          {isOwner && (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={overrideCredit}
                onChange={(e) => setOverrideCredit(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Duyệt vượt hạn mức công nợ
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setOrderModalContract(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang tạo...' : 'Tạo đơn B2B'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Chốt bảng kê */}
      <Modal
        open={Boolean(closeStmtContract)}
        onClose={() => !saving && setCloseStmtContract(null)}
        title={closeStmtContract ? `Chốt bảng kê — ${closeStmtContract.TenDonVi}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCloseStatement} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Từ ngày *</label>
              <input
                type="date"
                required
                value={stmtForm.tuNgay}
                onChange={(e) => setStmtForm({ ...stmtForm, tuNgay: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đến ngày *</label>
              <input
                type="date"
                required
                value={stmtForm.denNgay}
                onChange={(e) => setStmtForm({ ...stmtForm, denNgay: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Hạn thanh toán *</label>
            <input
              type="date"
              required
              value={stmtForm.hanThanhToan}
              onChange={(e) => setStmtForm({ ...stmtForm, hanThanhToan: e.target.value })}
              className="evo-input text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={stmtForm.ghiChu}
              onChange={(e) => setStmtForm({ ...stmtForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setCloseStmtContract(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang chốt...' : 'Chốt bảng kê'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Thanh toán bảng kê */}
      <Modal
        open={Boolean(payStmt)}
        onClose={() => !saving && setPayStmt(null)}
        title={payStmt ? `Tất toán ${payStmt.MaBangKe}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePayStatement} className="p-5 space-y-3.5">
          {payStmt && (
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3.5 space-y-1 text-sm">
              <div className="font-bold text-ink">{payStmt.TenDonVi}</div>
              <div className="text-lg font-extrabold text-primary tabular-nums">
                {formatCurrency(payStmt.TongPhaiThu)}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Phương thức</label>
            <div className="grid grid-cols-2 gap-2">
              {['Chuyển khoản', 'Tiền mặt'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`rounded-xl border py-2.5 text-sm font-bold transition ${
                    payMethod === m
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border-subtle bg-white text-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              className="evo-input text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setPayStmt(null)}
              className="evo-btn-secondary px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              {saving ? 'Đang thu...' : 'Xác nhận đã thu'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Chi tiết & In bảng kê A4 */}
      <Modal
        open={Boolean(stmtDetail)}
        onClose={() => setStmtDetail(null)}
        title={stmtDetail ? `Bảng kê ${stmtDetail.statement.MaBangKe}` : ''}
        maxWidth="max-w-3xl"
        headerRight={
          <button
            type="button"
            onClick={() => window.print()}
            className="evo-btn-primary px-3 py-1.5 text-xs no-print"
          >
            <Printer aria-hidden="true" className="h-4 w-4" />
            In A4
          </button>
        }
      >
        {stmtDetail && (
          <div className="print-area p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-border-subtle pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-ink">EVO LAUNDRY — TP. HUẾ</h3>
                <p className="text-xs text-slate-600">BẢNG KÊ ĐỐI SOÁT CÔNG NỢ B2B</p>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="font-mono font-bold text-primary">
                  {stmtDetail.statement.MaBangKe}
                </div>
                <div>Hợp đồng: {stmtDetail.statement.SoHopDong}</div>
                <div>
                  Kỳ: {formatDate(stmtDetail.statement.TuNgay)} –{' '}
                  {formatDate(stmtDetail.statement.DenNgay)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-subtle p-3.5 text-xs">
              <div>
                <span className="text-slate-500">Đơn vị:</span>{' '}
                <strong className="text-ink">{stmtDetail.statement.TenDonVi}</strong>
              </div>
              <div>
                <span className="text-slate-500">Hạn thanh toán:</span>{' '}
                <strong className="tabular-nums">
                  {formatDate(stmtDetail.statement.HanThanhToan)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Trạng thái:</span>{' '}
                <strong>{stmtDetail.statement.TrangThaiThanhToan}</strong>
              </div>
              <div>
                <span className="text-slate-500">Tổng phải thu:</span>{' '}
                <strong className="text-primary tabular-nums">
                  {formatCurrency(stmtDetail.statement.TongPhaiThu)}
                </strong>
              </div>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="border-b border-border-subtle bg-surface-subtle font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-2.5 py-2">Mã đơn</th>
                  <th className="px-2.5 py-2">Ngày lập</th>
                  <th className="px-2.5 py-2 text-right">Dịch vụ</th>
                  <th className="px-2.5 py-2 text-right">Giao nhận</th>
                  <th className="px-2.5 py-2 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {stmtDetail.orders.map((o) => (
                  <tr key={o.MaDonGiat}>
                    <td className="px-2.5 py-2 font-mono font-semibold">{o.MaDonGiat}</td>
                    <td className="px-2.5 py-2 tabular-nums">{formatDateTime(o.ThoiDiemTao)}</td>
                    <td className="px-2.5 py-2 text-right tabular-nums">
                      {formatCurrency(o.TongTienDichVu)}
                    </td>
                    <td className="px-2.5 py-2 text-right tabular-nums">
                      {formatCurrency(o.TongPhiGiaoNhan)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-bold tabular-nums">
                      {formatCurrency(o.TongTienThanhToan)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-300 font-extrabold">
                <tr>
                  <td colSpan={4} className="px-2.5 py-2.5 text-right">
                    TỔNG CỘNG
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-sm text-primary tabular-nums">
                    {formatCurrency(stmtDetail.statement.TongPhaiThu)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
