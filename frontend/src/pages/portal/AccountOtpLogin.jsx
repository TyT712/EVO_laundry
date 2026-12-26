import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Building2, CalendarClock, Gift, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { api } from '../../api/client';
import StatusBanner from '../../components/StatusBanner';

const benefits = [
  [Gift, 'Tích điểm tự động', '1.000đ = 1 điểm. Đổi theo bội số 100 điểm = 1.000đ.'],
  [MapPin, 'Sổ địa chỉ TP. Huế', 'Lưu nhiều địa chỉ nhận và trả đồ để đặt lịch một chạm.'],
  [CalendarClock, 'Theo dõi & đặt lại nhanh', 'Quản lý lịch đặt online, xem tiến độ giặt sấy và đặt lại đơn cũ.'],
  [Building2, 'Cổng Đối tác B2B', 'Xem hợp đồng, công nợ và in bảng kê A4 dành cho đại diện doanh nghiệp.'],
];

const emptyCode = () => Array(6).fill('');

function normalizePhone(raw) {
  const stripped = String(raw || '').replace(/[\s.()-]+/g, '');
  if (stripped.startsWith('+84')) return '0' + stripped.slice(3);
  if (stripped.startsWith('84') && stripped.length >= 10) return '0' + stripped.slice(2);
  return stripped;
}

export default function AccountOtpLogin({ onVerified }) {
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState(false);
  const [digits, setDigits] = useState(emptyCode);
  const [demo, setDemo] = useState('');
  const [resendAt, setResendAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const boxes = useRef([]);
  const phoneInput = useRef(null);
  const otp = digits.join('');

  useEffect(() => {
    if (!resendAt) return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [resendAt]);

  useEffect(() => {
    if (sent) boxes.current[0]?.focus();
  }, [sent, resendAt]);

  async function submit(event) {
    event.preventDefault();
    if (busy || (sent && otp.length !== 6)) return;
    if (!sent) {
      await requestCode();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const cleanPhone = normalizePhone(phone);
      const data = await api.post('/portal/otp/verify', { soDienThoai: cleanPhone, otp });
      onVerified(data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function requestCode() {
    if (busy || (sent && Date.now() < resendAt)) return;
    setBusy(true);
    setError('');
    try {
      const cleanPhone = normalizePhone(phone);
      setPhone(cleanPhone);
      const data = await api.post('/portal/otp/request', { soDienThoai: cleanPhone });
      setDigits(emptyCode());
      setDemo(String(data.demoOtp || ''));
      setRemaining(60);
      setResendAt(Date.now() + 60000);
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function fillCode(raw) {
    const digitsOnly = String(raw || '').replace(/\D/g, '').slice(0, 6);
    setDigits(Array.from({ length: 6 }, (_, i) => digitsOnly[i] || ''));
    return digitsOnly.length;
  }

  function distributeFrom(startIndex, numeric) {
    const start = Math.max(0, Math.min(5, startIndex));
    const slice = numeric.slice(0, 6 - start);
    setDigits((previous) => {
      const next = Array.from({ length: 6 }, (_, i) => previous[i] || '');
      for (let offset = 0; offset < slice.length; offset += 1) {
        next[start + offset] = slice[offset];
      }
      return next;
    });
    boxes.current[Math.min(5, start + slice.length - 1)]?.focus();
  }

  function changeDigit(index, value) {
    const numeric = String(value || '').replace(/\D/g, '');
    if (numeric.length > 1) {
      distributeFrom(index, numeric);
      return;
    }
    if (value && !numeric) return;
    setDigits((previous) => Array.from({ length: 6 }, (_, position) => (position === index ? numeric : previous[position] || '')));
    if (numeric && index < 5) boxes.current[index + 1]?.focus();
  }

  function navigateDigits(event, index) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      boxes.current[index + (event.key === 'ArrowLeft' ? -1 : 1)]?.focus();
    }
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      changeDigit(index - 1, '');
      boxes.current[index - 1]?.focus();
    }
  }

  function pasteCode(event) {
    const numeric = event.clipboardData.getData('text').replace(/\D/g, '');
    if (numeric.length < 1) return;
    event.preventDefault();
    if (numeric.length >= 6) {
      fillCode(numeric);
      boxes.current[5]?.focus();
      return;
    }
    const focusedIndex = boxes.current.indexOf(event.target);
    distributeFrom(focusedIndex >= 0 ? focusedIndex : 0, numeric);
  }

  return <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
    <aside className="order-last rounded-3xl bg-linear-to-br from-primary via-primary-hover to-cyan-ink p-5 text-white shadow-sm sm:p-8 lg:order-first lg:col-span-5">
      <h2 className="text-xl font-extrabold">Quyền lợi thành viên</h2>
      <ul className="mt-5 space-y-4">
        {benefits.map(([Icon, title, description]) => <li key={title} className="flex gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/25 bg-white/10"><Icon size={19} aria-hidden="true" /></span>
          <div><h3 className="text-sm font-bold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-sky-50">{description}</p></div>
        </li>)}
      </ul>
    </aside>
    <section className="evo-card min-w-0 rounded-3xl p-5 sm:p-8 lg:col-span-7">
      <div className="mx-auto max-w-md">
        <ShieldCheck className="mb-4 size-11 rounded-xl bg-primary-soft p-2.5 text-primary" aria-hidden="true" />
        <h1 className="text-2xl font-extrabold">Đăng nhập bằng OTP</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Dùng số điện thoại khách hàng hoặc số của đại diện doanh nghiệp đã được cấp quyền.</p>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <StatusBanner type="error" message={error} />
          <div hidden={sent}>
            <label className="text-sm font-semibold" htmlFor="account-phone">Số điện thoại</label>
            <div className="relative mt-1.5">
              <Phone className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-primary" size={17} aria-hidden="true" />
              <input id="account-phone" ref={phoneInput} className="evo-input pl-10 font-data" type="tel" placeholder="VD: 0905123456" title="Số điện thoại Việt Nam bắt đầu bằng 0 (9–11 chữ số)" required={!sent} pattern="0[0-9]{8,10}" autoComplete="tel" disabled={sent} readOnly={busy} value={phone} onChange={(event) => setPhone(normalizePhone(event.target.value))} />
            </div>
          </div>
          {sent && <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-subtle p-3 text-sm">
              <p>Đã gửi mã đến <strong className="font-data">{phone}</strong></p>
              <button type="button" className="evo-btn-secondary" disabled={busy} onClick={() => {
                setSent(false);
                setDemo('');
                setDigits(emptyCode());
                setResendAt(0);
                setRemaining(0);
                setError('');
                window.requestAnimationFrame(() => phoneInput.current?.focus());
              }}>Đổi số điện thoại</button>
            </div>
            <fieldset disabled={busy}>
              <legend className="mb-2 text-sm font-semibold">Nhập mã OTP gồm 6 chữ số</legend>
              <div className="grid max-w-sm grid-cols-6 gap-1.5 sm:gap-2" onPaste={pasteCode}>
                {digits.map((digit, index) => <input key={index} ref={(element) => { boxes.current[index] = element; }}
                  className="evo-input aspect-square min-h-11 min-w-0 p-0 text-center font-data text-xl font-bold sm:text-xl"
                  aria-label={`Chữ số ${index + 1}`} inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  value={digit} onFocus={(event) => event.target.select()} onChange={(event) => changeDigit(index, event.target.value)} onKeyDown={(event) => navigateDigits(event, index)} />)}
              </div>
            </fieldset>
            {demo && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-primary-hover">
              <p>Mã OTP demo: <strong className="font-data">{demo}</strong></p>
              <button type="button" className="evo-btn-secondary" disabled={busy} onClick={() => {
                const filled = fillCode(demo);
                boxes.current[Math.min(5, Math.max(0, filled - 1))]?.focus();
              }}>Điền nhanh</button>
            </div>}
            {remaining > 0
              ? <p className="text-sm text-muted-foreground">Gửi lại mã sau <span className="font-data tabular-nums">{remaining}s</span></p>
              : <button type="button" className="evo-btn-secondary" disabled={busy} onClick={requestCode}>Gửi lại mã OTP</button>}
          </>}
          <button className="evo-btn-primary min-h-11 w-full" disabled={busy || (sent && otp.length !== 6)}>
            {sent ? 'Xác minh & Đăng nhập' : 'Gửi mã OTP'} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      </div>
    </section>
  </div>;
}
