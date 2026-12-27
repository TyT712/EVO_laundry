import B2BRepresentatives from './b2b/B2BRepresentatives';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Briefcase, FileSpreadsheet, Plus, RefreshCw, UserCheck } from 'lucide-react';
import { api, getErrorMessage, peekGetCacheData } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBanner from '../components/StatusBanner';
import { getHueDateString, toLocalDateTimeInputValue } from '../utils/format';
import B2BContractsTab from './b2b/B2BContractsTab';
import B2BModals, { B2BContractModal } from './b2b/B2BModals';
import B2BStatementsTab from './b2b/B2BStatementsTab';

const getEmptyContract = () => ({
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
  ngayBatDau: getHueDateString(),
  ngayKetThuc: getHueDateString(365),
  ghiChu: '',
  gioLayCoDinh: '',
  gioGiaoCoDinh: '',
  maShipperMacDinh: '',
});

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

  const cachedContracts = peekGetCacheData('/b2b/contracts');
  const cachedStatements = peekGetCacheData('/b2b/statements');
  const cachedServices = peekGetCacheData('/services');
  const cachedShippers = peekGetCacheData('/deliveries/shippers');
  const cachedShift = peekGetCacheData('/shifts/current');

  const [tab, setTab] = useState('contracts');
  const [loading, setLoading] = useState(() => !(Array.isArray(cachedContracts) && Array.isArray(cachedStatements)));
  const [banner, setBanner] = useState({ type: '', message: '' });

  const [contracts, setContracts] = useState(() => (Array.isArray(cachedContracts) ? cachedContracts : []));
  const [statements, setStatements] = useState(() => (Array.isArray(cachedStatements) ? cachedStatements : []));
  const [customers, setCustomers] = useState(() => {
    const cached = peekGetCacheData('/customers');
    return Array.isArray(cached) ? cached : [];
  });
  const [services, setServices] = useState(() => (Array.isArray(cachedServices) ? cachedServices : []));
  const [shippers, setShippers] = useState(() => (Array.isArray(cachedShippers) ? cachedShippers : []));
  const [currentShift, setCurrentShift] = useState(() => {
    if (Array.isArray(cachedShift)) return cachedShift[0] || null;
    return cachedShift && typeof cachedShift === 'object' ? cachedShift : null;
  });

  const [contractModalOpen, setContractModalOpen] = useState(false);
  const [contractError, setContractError] = useState('');
  const [editingContract, setEditingContract] = useState(null);
  const [contractForm, setContractForm] = useState(getEmptyContract);

  const [orderModalContract, setOrderModalContract] = useState(null);
  const [orderError, setOrderError] = useState('');
  const [orderItems, setOrderItems] = useState([{ maDichVu: '', soLuong: '10' }]);
  const [orderDue, setOrderDue] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [overrideCredit, setOverrideCredit] = useState(false);

  const [closeStmtContract, setCloseStmtContract] = useState(null);
  const [stmtError, setStmtError] = useState('');
  const [stmtForm, setStmtForm] = useState({
    tuNgay: '',
    denNgay: '',
    hanThanhToan: '',
    ghiChu: '',
  });

  const [stmtDetail, setStmtDetail] = useState(null);
  const [payStmt, setPayStmt] = useState(null);
  const [payError, setPayError] = useState('');
  const [payMethod, setPayMethod] = useState('Chuyển khoản');
  const [payNote, setPayNote] = useState('');

  const [saving, setSaving] = useState(false);

  const servicesLoadedRef = useRef(services.length > 0);
  const shippersLoadedRef = useRef(shippers.length > 0);

  const loadData = useCallback(async (force = false) => {
    const warmC = !force ? peekGetCacheData('/b2b/contracts') : undefined;
    const warmS = !force ? peekGetCacheData('/b2b/statements') : undefined;
    if (Array.isArray(warmC) && Array.isArray(warmS)) {
      setContracts(warmC);
      setStatements(warmS);
      setLoading(false);
    } else {
      setLoading(true);
    }

    try {
      const [cRes, sRes, shiftRes, svcRes, shipperRes] = await Promise.allSettled([
        api.get('/b2b/contracts', { forceRefresh: force }),
        api.get('/b2b/statements', { forceRefresh: force }),
        api.get('/shifts/current', { forceRefresh: force }),
        servicesLoadedRef.current && !force ? Promise.resolve(null) : api.get('/services', { forceRefresh: force }),
        shippersLoadedRef.current && !force
          ? Promise.resolve(null)
          : api.get('/deliveries/shippers', { forceRefresh: force }),
      ]);
      if (shiftRes.status === 'fulfilled') {
        setCurrentShift(
          Array.isArray(shiftRes.value)
            ? shiftRes.value[0] || null
            : shiftRes.value || null
        );
      } else {
        setBanner({
          type: 'error',
          message: `Không tải được trạng thái ca: ${getErrorMessage(shiftRes.reason)}`,
        });
      }
      if (svcRes.status === 'fulfilled' && svcRes.value !== null) {
        servicesLoadedRef.current = true;
        setServices(Array.isArray(svcRes.value) ? svcRes.value : []);
      }
      if (shipperRes.status === 'fulfilled' && shipperRes.value !== null) {
        shippersLoadedRef.current = true;
        setShippers(Array.isArray(shipperRes.value) ? shipperRes.value : []);
      }
      if (cRes.status === 'fulfilled') setContracts(Array.isArray(cRes.value) ? cRes.value : []);
      if (sRes.status === 'fulfilled') setStatements(Array.isArray(sRes.value) ? sRes.value : []);
      if (cRes.status === 'rejected') throw cRes.reason;
      if (sRes.status === 'rejected') throw sRes.reason;
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const openCreateContract = async () => {
    setContractError('');
    setEditingContract(null);
    setContractForm(getEmptyContract());
    setContractModalOpen(true);
    if (!customers.length) {
      try {
        const list = await api.get('/customers');
        setCustomers(Array.isArray(list) ? list : Array.isArray(list?.items) ? list.items : []);
      } catch (err) {
        setContractError(`Không tải được danh sách khách hàng: ${getErrorMessage(err)}`);
      }
    }
  };

  const openEditContract = (c) => {
    setContractError('');
    setEditingContract(c);
    setContractForm({
      ...getEmptyContract(),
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
    setContractError('');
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
      await loadData(true);
    } catch (err) {
      setContractError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openCreateOrder = (c) => {
    setOrderError('');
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
    setOrderError('');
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
      const tenDonVi = orderModalContract.TenDonVi;
      setOrderModalContract(null);
      setBanner({
        type: 'success',
        message: `Đã lập đơn B2B ${created?.MaDonGiat || ''} cho ${tenDonVi}.`,
      });
      await loadData(true);
    } catch (err) {
      setOrderError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openCloseStatement = (c) => {
    setStmtError('');
    const today = getHueDateString();
    setCloseStmtContract(c);
    setStmtForm({
      tuNgay: `${today.slice(0, 7)}-01`,
      denNgay: today,
      hanThanhToan: getHueDateString(10),
      ghiChu: '',
    });
  };

  const handleCloseStatement = async (e) => {
    e.preventDefault();
    if (!closeStmtContract) return;
    setSaving(true);
    setStmtError('');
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
      await loadData(true);
    } catch (err) {
      setStmtError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openStatementDetail = async (maBangKe) => {
    try {
      const detail = await api.get(`/b2b/statements/${maBangKe}`);
      setStmtDetail(detail);
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    }
  };

  const handlePayStatement = async (e) => {
    e.preventDefault();
    if (!payStmt) return;
    setSaving(true);
    setPayError('');
    try {
      await api.post(`/b2b/statements/${payStmt.MaBangKe}/pay`, {
        phuongThucThanhToan: payMethod,
        maCaLamViec: currentShift?.MaCaLamViec || null,
        ghiChu: payNote.trim() || null,
      });
      const maBk = payStmt.MaBangKe;
      setPayStmt(null);
      setPayNote('');
      setBanner({ type: 'success', message: `Đã tất toán bảng kê ${maBk}.` });
      await loadData(true);
      window.dispatchEvent(new Event('evo:shift-updated'));
    } catch (err) {
      setPayError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openPayStatement = (statement) => {
    setPayError('');
    setPayStmt(statement);
    setPayMethod('Chuyển khoản');
    setPayNote('');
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
          <button
            type="button"
            disabled={loading}
            onClick={() => loadData(true)}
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

      <div role="group" aria-label="Chọn mục quản lý đối tác B2B" className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2">
        <button
          type="button"
          aria-pressed={tab === 'contracts'}
          onClick={() => setTab('contracts')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            tab === 'contracts' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Briefcase aria-hidden="true" className="h-4 w-4" />
          Hợp đồng ({contracts.length})
        </button>
        <button
          type="button"
          aria-pressed={tab === 'statements'}
          onClick={() => setTab('statements')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            tab === 'statements' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <FileSpreadsheet aria-hidden="true" className="h-4 w-4" />
          Bảng kê công nợ ({statements.length})
        </button>
        {isOwner && (
          <button
            type="button"
            aria-pressed={tab === 'representatives'}
            onClick={() => setTab('representatives')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              tab === 'representatives' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <UserCheck aria-hidden="true" className="h-4 w-4" />
            Đại diện B2B
          </button>
        )}
      </div>

      {isOwner && tab === 'representatives' && <B2BRepresentatives contracts={contracts} />}
      {tab === 'contracts' && (
        <B2BContractsTab
          contracts={contracts}
          loading={loading}
          isOwner={isOwner}
          openEditContract={openEditContract}
          openCreateOrder={openCreateOrder}
          openCloseStatement={openCloseStatement}
        />
      )}

      {tab === 'statements' && (
        <B2BStatementsTab
          statements={statements}
          loading={loading}
          openStatementDetail={openStatementDetail}
          openPayStatement={openPayStatement}
        />
      )}

      <B2BContractModal
        contractModalOpen={contractModalOpen}
        setContractModalOpen={(open) => {
          if (!open) setContractError('');
          setContractModalOpen(open);
        }}
        contractError={contractError}
        onClearContractError={() => setContractError('')}
        editingContract={editingContract}
        contractForm={contractForm}
        setContractForm={setContractForm}
        customers={customers}
        shippers={shippers}
        saving={saving}
        handleSaveContract={handleSaveContract}
      />

      <B2BModals
        orderModalContract={orderModalContract}
        setOrderModalContract={(val) => {
          if (!val) setOrderError('');
          setOrderModalContract(val);
        }}
        orderError={orderError}
        onClearOrderError={() => setOrderError('')}
        orderItems={orderItems}
        setOrderItems={setOrderItems}
        orderDue={orderDue}
        setOrderDue={setOrderDue}
        orderNote={orderNote}
        setOrderNote={setOrderNote}
        overrideCredit={overrideCredit}
        setOverrideCredit={setOverrideCredit}
        isOwner={isOwner}
        services={services}
        handleCreateB2BOrder={handleCreateB2BOrder}
        closeStmtContract={closeStmtContract}
        setCloseStmtContract={(val) => {
          if (!val) setStmtError('');
          setCloseStmtContract(val);
        }}
        stmtError={stmtError}
        onClearStmtError={() => setStmtError('')}
        stmtForm={stmtForm}
        setStmtForm={setStmtForm}
        handleCloseStatement={handleCloseStatement}
        payStmt={payStmt}
        setPayStmt={(val) => {
          if (!val) setPayError('');
          setPayStmt(val);
        }}
        payError={payError}
        onClearPayError={() => setPayError('')}
        payMethod={payMethod}
        setPayMethod={setPayMethod}
        payNote={payNote}
        setPayNote={setPayNote}
        handlePayStatement={handlePayStatement}
        stmtDetail={stmtDetail}
        setStmtDetail={setStmtDetail}
        saving={saving}
        suggestOrderDueFromFixedTime={suggestOrderDueFromFixedTime}
      />
    </div>
  );
}
