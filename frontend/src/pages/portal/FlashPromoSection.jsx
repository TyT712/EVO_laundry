import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, Lock, Moon, Sparkles, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency } from '../../utils/format';
import PortalTabs from './PortalTabs';

function Countdown({ serverNow, nextDrop, onDrop }) {
  const { targetIso } = nextDrop;
  const targetMs = Date.parse(targetIso);
  const duration = targetMs - Date.parse(serverNow);
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil(duration / 1000)));

  useEffect(() => {
    const offsetMs = Date.parse(serverNow) - Date.now();
    const sync = () => {
      const remaining = Math.max(0, Math.ceil((targetMs - (Date.now() + offsetMs)) / 1000));
      setSeconds((previous) => (previous === remaining ? previous : remaining));
      if (remaining === 0) {
        window.clearInterval(interval);
        onDrop(targetIso);
      }
    };
    const interval = window.setInterval(sync, 1000);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [serverNow, targetIso, targetMs, onDrop]);

  const days = Math.floor(seconds / 86400);
  const time = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(' : ');

  return (
    <div className="w-fit max-w-full rounded-2xl border border-white/35 bg-slate-950/25 px-4 py-3">
      <p className="text-sm font-semibold">{nextDrop.label}</p>
      <p role="timer" aria-label="Thời gian còn lại" className="mt-1 font-data text-xl font-bold tabular-nums sm:text-2xl">
        {days > 0 && `${days} ngày `}{time}
      </p>
    </div>
  );
}

function FlashPromoSkeletons() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Đang tải mã giờ vàng…</span>
      <div aria-hidden="true" className="flex flex-wrap gap-2">
        <div className="h-11 w-48 rounded-xl bg-white/80 border border-border-subtle motion-safe:animate-pulse" />
        <div className="h-11 w-48 rounded-xl bg-white/80 border border-border-subtle motion-safe:animate-pulse" />
      </div>
      <div aria-hidden="true" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="evo-card flex flex-col gap-3 p-4 sm:p-5 motion-safe:animate-pulse">
            <div className="flex items-center justify-between gap-2">
              <div className="h-8 w-24 rounded-lg bg-primary-soft" />
              <div className="h-6 w-28 rounded-full bg-slate-200" />
            </div>
            <div className="h-5 w-3/4 rounded bg-slate-200" />
            <div className="h-4 w-2/3 rounded bg-slate-100" />
            <div className="h-12 rounded-xl bg-primary-soft/60" />
            <div className="h-11 rounded-xl bg-primary-soft" />
          </div>
        ))}
      </div>
    </div>
  );
}

function VoucherCard({ item, unlockTime }) {
  const [copyStatus, setCopyStatus] = useState('');
  const resetCopy = useRef();
  useEffect(() => () => window.clearTimeout(resetCopy.current), []);

  const locked = item.status === 'locked' || !item.isUnlocked;
  const available = !locked && item.status === 'available' && Boolean(item.MaCode);
  const discount = item.LoaiGiam === 'Phần trăm' ? `${item.GiaTriGiam}%` : formatCurrency(item.GiaTriGiam);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(item.MaCode);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
    window.clearTimeout(resetCopy.current);
    resetCopy.current = window.setTimeout(() => setCopyStatus(''), 2000);
  }

  return (
    <article className={`evo-card flex min-w-0 flex-col gap-3 p-4 sm:p-5 ${available ? '' : 'bg-surface-subtle/80'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className={`min-w-0 wrap-break-word font-data text-2xl tabular-nums sm:text-3xl ${available ? 'text-primary' : 'text-muted-foreground'}`}>-{discount}</strong>
        {locked ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-1 text-xs font-bold text-primary">
            <Lock aria-hidden="true" className="h-3.5 w-3.5" /> Mở khóa lúc {unlockTime}
          </span>
        ) : !available && (
          <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-muted-foreground">Đã có người săn</span>
        )}
      </div>
      <h3 className="min-w-0 wrap-break-word font-bold text-ink">{item.TenChuongTrinh}</h3>
      <p className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 wrap-break-word text-xs text-muted-foreground">
        <span className="min-w-0">Đơn từ <span className="font-data">{formatCurrency(item.DonToiThieu)}</span></span>
        {Number(item.GiamToiDa) > 0 && <span className="min-w-0">Tối đa <span className="font-data">{formatCurrency(item.GiamToiDa)}</span></span>}
      </p>
      <div className="mt-auto">
        {available ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border-subtle bg-primary-soft/50 p-2">
              <code className="select-all break-all font-data text-sm font-bold text-primary">{item.MaCode}</code>
              <button type="button" onClick={copyCode}
                className="evo-btn-secondary min-h-11 px-3 text-xs duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
                {copyStatus === 'copied' ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
                {copyStatus === 'copied' ? 'Đã chép' : 'Chép mã'}
              </button>
            </div>
            <span role="status" className={copyStatus === 'error' ? 'text-xs text-danger-ink' : 'sr-only'}>
              {copyStatus === 'error' ? 'Không chép được. Bạn có thể chọn và chép mã thủ công.' : copyStatus === 'copied' ? 'Đã chép mã' : ''}
            </span>
          </>
        ) : locked && (
          <div className="rounded-xl border border-dashed border-border-subtle bg-white/60 px-3 py-2 font-data text-muted-foreground">
            <span className="sr-only">Mã đang ẩn</span><span aria-hidden="true">••••••••••</span>
          </div>
        )}
      </div>
      {available ? (
        <Link to="/book" state={{ promoCode: item.MaCode }}
          className="evo-btn-primary min-h-11 w-full duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
          Dùng mã &amp; Đặt lịch <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      ) : (
        <button type="button" disabled className="min-h-11 w-full cursor-not-allowed rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-muted-foreground">
          {locked ? 'Chưa mở' : 'Đã hết mã'}
        </button>
      )}
    </article>
  );
}

export default function FlashPromoSection({ flashPromos, onDrop }) {
  const [selection, setSelection] = useState(null);
  const notifiedTargets = useRef(new Set());
  const notifyDrop = useCallback((targetIso) => {
    if (notifiedTargets.current.has(targetIso)) return;
    notifiedTargets.current.add(targetIso);
    onDrop();
  }, [onDrop]);
  const { data, loading, error } = flashPromos;
  const slots = [...(data?.slots || [])].sort((left, right) => left.slotKey.localeCompare(right.slotKey));
  const defaultSlot = slots.findLast((slot) => slot.isUnlocked && slot.remainingCodes > 0)
    || slots.findLast((slot) => slot.isUnlocked) || slots[0];
  const targetIso = data?.nextDrop?.targetIso;
  const activeSlot = (selection?.targetIso === targetIso && slots.find((slot) => slot.slotKey === selection?.key)) || defaultSlot;
  const tabs = slots.map((slot) => {
    const Icon = slot.slotKey === '00:00' ? Moon : Sun;
    const hasCodes = slot.remainingCodes > 0;
    const totalCodes = slot.totalCodes || slot.items?.length || 5;
    const status = !slot.isUnlocked ? `Sắp mở ${slot.unlockTime}` : hasCodes ? `Còn ${slot.remainingCodes}/${totalCodes} mã` : 'Đã hết';
    return {
      key: slot.slotKey,
      content: <>
        <Icon aria-hidden="true" className="h-5 w-5 text-primary" />
        {slot.title}
        <span className={`rounded-full px-2 py-1 text-xs ${!slot.isUnlocked ? 'bg-amber-50 text-amber-ink' : hasCodes ? 'bg-emerald-50 text-emerald-ink' : 'bg-slate-100 text-muted-foreground'}`}>
          {status}
        </span>
      </>,
    };
  });

  return (
    <section aria-labelledby="flash-promo-title" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-linear-to-r from-primary to-cyan-ink p-5 text-white sm:p-8">
        <div className="space-y-2">
          <h2 id="flash-promo-title" className="flex items-start gap-2 text-2xl font-extrabold sm:text-3xl">
            <Sparkles aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-cyan-100" /> Săn mã giờ vàng mỗi ngày
          </h2>
          <p className="text-sm sm:text-base">Chỉ 5 mã lúc 00:00 đêm &amp; 5 mã lúc 12:00 trưa — mỗi mã 1 lượt duy nhất</p>
        </div>
        {Number.isFinite(Date.parse(targetIso) - Date.parse(data?.serverNow)) && (
          <Countdown key={`${targetIso}/${data.serverNow}`} serverNow={data.serverNow} nextDrop={data.nextDrop} onDrop={notifyDrop} />
        )}
      </header>
      {loading && !activeSlot && <FlashPromoSkeletons />}
      <StatusBanner type="error" message={error} />
      {error && <button type="button" className="evo-btn-secondary min-h-11 motion-reduce:transition-none" onClick={onDrop}>Thử lại</button>}
      {activeSlot && (
        <PortalTabs label="Khung giờ săn mã" tabs={tabs} selected={activeSlot.slotKey}
          onSelect={(key) => setSelection({ targetIso, key })}>
          {activeSlot.items.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activeSlot.items.map((item) => <VoucherCard key={item.MaKhuyenMai} item={item} unlockTime={activeSlot.unlockTime} />)}
            </div>
          ) : <p className="evo-card p-5 text-sm text-muted-foreground">Khung giờ này chưa có mã.</p>}
        </PortalTabs>
      )}
    </section>
  );
}
