import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, getErrorMessage } from '../../api/client';
import { useApiData } from '../../api/useApiData';
import { useCustomerAuth } from '../../context/CustomerAuthContext';
import StatusBanner from '../../components/StatusBanner';
import { toLocalDateTimeInputValue } from '../../utils/format';
import PortalBookingTab from './PortalBookingTab';
import { groupServices } from './portalShared';

const EMPTY_CATALOG = [];

const getDefaultBookingForm = () => ({
  hoTenKhach: '',
  soDienThoai: '',
  diaChiLayDo: '',
  thoiGianHenLay: toLocalDateTimeInputValue(new Date(Date.now() + 2 * 3600000)),
  ghiChu: '',
});
const IDLE_PROMO_CHECK = { status: 'idle', data: null, message: '', uocTinhGiam: 0 };

export default function CustomerBookPage() {
  const { state } = useLocation();
  const { meData, refresh } = useCustomerAuth();
  const catalog = useApiData('/portal/services');
  const offers = useApiData('/portal/promos');
  const services = catalog.data ?? EMPTY_CATALOG;
  const promos = offers.data ?? EMPTY_CATALOG;
  const [banner, setBanner] = useState({ type: '', message: '' });
  const [confirmation, setConfirmation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [bookForm, setBookForm] = useState(getDefaultBookingForm);
  // Dịch vụ khách tick chọn: { [MaDichVu]: SoLuong } (Chiếc >= 1, Kg = 0 chờ cân sau giặt)
  const [selectedServices, setSelectedServices] = useState(() => Object.fromEntries((state?.services || []).map((item) => [item.MaDichVu, item.DonViTinh === 'Chiếc' ? Math.max(1, Number(item.SoLuong) || 1) : 0])));
  // Mã giảm giá khách chọn & kết quả kiểm tra từ POST /portal/promos/validate
  const [bookPromoCode, setBookPromoCode] = useState('');
  const [promoCheck, setPromoCheck] = useState(IDLE_PROMO_CHECK);
  const promoCheckSeq = useRef(0);

  useEffect(() => {
    const profile = meData?.profile;
    const address = meData?.addresses?.find((item) => item.LaMacDinh);
    if (!profile) return;
    setBookForm((form) => ({ ...form,
      hoTenKhach: form.hoTenKhach || profile.HoTen,
      soDienThoai: form.soDienThoai || profile.SoDienThoai,
      diaChiLayDo: form.diaChiLayDo || address?.DiaChiChiTiet || profile.DiaChi || '',
    }));
  }, [meData]);
  const serviceGroups = useMemo(() => groupServices(services), [services]);

  const selectedServiceEntries = useMemo(
    () =>
      services
        .filter((s) => Object.hasOwn(selectedServices, s.MaDichVu))
        .map((s) => ({ service: s, soLuong: Number(selectedServices[s.MaDichVu] || 0) })),
    [services, selectedServices]
  );

  // Ước tính tạm tính từ dịch vụ Chiếc (dịch vụ Kg chưa biết khối lượng đến khi cân sau giặt)
  const estimatedTotal = useMemo(
    () =>
      selectedServiceEntries.reduce((sum, { service, soLuong }) => {
        if (service.DonViTinh !== 'Chiếc' || soLuong <= 0) return sum;
        return sum + Math.round(soLuong * Number(service.DonGiaNiemYet || 0));
      }, 0),
    [selectedServiceEntries]
  );

  const toggleService = (svc) => {
    setSelectedServices((prev) => {
      if (Object.hasOwn(prev, svc.MaDichVu)) {
        const next = { ...prev };
        delete next[svc.MaDichVu];
        return next;
      }
      return {
        ...prev,
        [svc.MaDichVu]: svc.DonViTinh === 'Chiếc' ? 1 : 0,
      };
    });
  };

  const changeServiceQty = (maDichVu, delta) => {
    setSelectedServices((prev) => {
      const current = Number(prev[maDichVu] || 0);
      const nextQty = Math.max(1, Math.min(999, current + delta));
      return { ...prev, [maDichVu]: nextQty };
    });
  };

  const validatePromoCode = async (rawCode) => {
    const seq = ++promoCheckSeq.current;
    const code = String(rawCode ?? '').trim().toUpperCase();
    setBookPromoCode(code);
    if (!code) {
      setPromoCheck(IDLE_PROMO_CHECK);
      return;
    }
    setPromoCheck({ status: 'checking', data: null, message: 'Đang kiểm tra mã...', uocTinhGiam: 0 });
    try {
      const res = await api.post('/portal/promos/validate', {
        maCode: code,
        ...(estimatedTotal > 0 ? { tongTienDuKien: estimatedTotal } : {}),
      });
      if (seq !== promoCheckSeq.current) return;
      if (res?.valid) {
        setPromoCheck({
          status: 'valid',
          data: res.promo || null,
          message: res.message || 'Mã giảm giá hợp lệ.',
          uocTinhGiam: Number(res.uocTinhGiam || 0),
        });
      } else {
        setPromoCheck({
          status: 'invalid',
          data: null,
          message: res?.message || 'Mã giảm giá không hợp lệ.',
          uocTinhGiam: 0,
        });
      }
    } catch (err) {
      if (seq !== promoCheckSeq.current) return;
      setPromoCheck({
        status: 'invalid',
        data: null,
        message: getErrorMessage(err),
        uocTinhGiam: 0,
      });
    }
  };

  const clearPromo = () => {
    promoCheckSeq.current += 1;
    setBookPromoCode('');
    setPromoCheck(IDLE_PROMO_CHECK);
  };


  const prefillPromo = useEffectEvent((code) => { void validatePromoCode(code); });
  useEffect(() => {
    if (state?.promoCode) prefillPromo(state.promoCode);
  }, [state]);
  const validPromoCode =
    promoCheck.status === 'valid' ? promoCheck.data?.MaCode || bookPromoCode : null;

  const handleBookingSubmit = async (e) => {
    e.preventDefault();
    if (bookPromoCode.trim() && !validPromoCode) {
      setBanner({ type: 'error', message: 'Kiểm tra hoặc gỡ mã giảm giá trước khi gửi.' });
      return;
    }
    const dichVuChon = selectedServiceEntries.map(({ service, soLuong }) => ({
      maDichVu: service.MaDichVu,
      soLuong: service.DonViTinh === 'Chiếc' ? Math.max(1, soLuong) : 0,
    }));
    if (!dichVuChon.length) {
      setBanner({ type: 'error', message: 'Vui lòng chọn ít nhất 1 dịch vụ.' });
      return;
    }
    setBusy(true);
    setBanner({ type: '', message: '' });
    try {
      const created = await api.post('/portal/bookings', {
        hoTenKhach: bookForm.hoTenKhach.trim(),
        soDienThoai: bookForm.soDienThoai.trim(),
        diaChiLayDo: bookForm.diaChiLayDo.trim(),
        thoiGianHenLay: bookForm.thoiGianHenLay,
        dichVuChon,
        maCodeKhuyenMai: validPromoCode || null,
        ghiChu: bookForm.ghiChu.trim() || null,
      });
      setConfirmation(created?.MaDatLich || true);
      refresh();
      setSelectedServices({});
      clearPromo();
      setBanner({
        type: 'success',
        message: `Đã gửi lịch đặt ${created?.MaDatLich || ''}${
          validPromoCode ? ` (kèm mã ${validPromoCode})` : ''
        }.`,
      });
    } catch (err) {
      setBanner({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const changeBookPromoCode = (code) => {
    promoCheckSeq.current += 1;
    setBookPromoCode(code.toUpperCase());
    if (promoCheck.status !== 'idle') setPromoCheck(IDLE_PROMO_CHECK);
  };


  return <>
    <h1 className="text-2xl font-extrabold">Đặt lịch lấy đồ</h1>
    <StatusBanner type={catalog.error || offers.error ? 'error' : banner.type} message={catalog.error || offers.error || banner.message} />
    {confirmation ? <div className="evo-card flex flex-wrap gap-3 p-4">
      {meData?.profile && <Link className="evo-btn-primary" to="/account?tab=bookings">Theo dõi lịch đặt</Link>}
      <button type="button" className="evo-btn-secondary" onClick={() => { setBanner({}); setConfirmation(null); }}>Đặt lịch khác</button>
    </div> : <PortalBookingTab
            bookForm={bookForm}
            setBookForm={setBookForm}
            servicesLoading={catalog.loading}
            addresses={meData?.addresses || EMPTY_CATALOG}
            serviceGroups={serviceGroups}
            selectedServices={selectedServices}
            selectedServiceEntries={selectedServiceEntries}
            estimatedTotal={estimatedTotal}
            toggleService={toggleService}
            changeServiceQty={changeServiceQty}
            promos={promos}
            bookPromoCode={bookPromoCode}
            changeBookPromoCode={changeBookPromoCode}
            promoCheck={promoCheck}
            validatePromoCode={validatePromoCode}
            clearPromo={clearPromo}
            validPromoCode={validPromoCode}
            handleBookingSubmit={handleBookingSubmit}
            busy={busy}
          />}

  </>;
}
