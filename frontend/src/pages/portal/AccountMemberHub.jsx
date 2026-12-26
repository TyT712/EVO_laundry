import { Link } from 'react-router-dom';
import { Building2, CalendarPlus, Gift, LogOut, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { formatCurrency } from '../../utils/format';

const GENERATIONAL_SUFFIXES = new Set(['I', 'II', 'III', 'IV', 'JR', 'JR.', 'SR', 'SR.']);
const graphemeSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('vi', { granularity: 'grapheme' })
  : null;

function getGraphemes(text) {
  if (!text) return [];
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

function getInitials(rawName) {
  const clean = (rawName || '').trim();
  if (!clean) return 'KH';
  const words = clean.split(/\s+/);
  const filtered = words.filter((word) => !GENERATIONAL_SUFFIXES.has(word.toUpperCase()));
  const usable = filtered.length ? filtered : words;
  const rawInitials = usable.length > 1
    ? (getGraphemes(usable[0])[0] || '') + (getGraphemes(usable.at(-1))[0] || '')
    : getGraphemes(usable[0]).slice(0, 2).join('');
  return (rawInitials || 'KH').toLocaleUpperCase('vi-VN');
}

export function AccountMemberBanner({ profile, onEditName, onLogout }) {
  const logout = <button type="button" className="evo-btn-secondary min-h-11" onClick={onLogout}>
    <LogOut size={16} aria-hidden="true" />Đăng xuất
  </button>;

  if (!profile) return <header className="evo-card flex flex-wrap items-center justify-between gap-3 p-5">
    <div className="flex items-center gap-3">
      <Building2 className="size-11 shrink-0 rounded-xl bg-primary-soft p-2.5 text-primary" aria-hidden="true" />
      <h1 className="text-xl font-extrabold">Đại diện doanh nghiệp B2B</h1>
    </div>
    {logout}
  </header>;

  const initials = getInitials(profile.HoTen);
  const points = Math.max(0, Number(profile.DiemTichLuy) || 0);
  const progress = points % 100;
  const maxRedeemValue = Math.max(0, Number(profile.GiaTriDoiToiDa) || 0);

  return <header className="grid gap-5 rounded-3xl bg-linear-to-br from-primary to-cyan-ink p-5 text-white shadow-sm sm:p-6 md:grid-cols-2">
    <div className="flex min-w-0 flex-col justify-between gap-5">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full border border-white/30 bg-white/15 text-lg font-extrabold" aria-hidden="true">{initials}</span>
        <div className="min-w-0">
          <h1 dir="auto" className="text-xl font-extrabold wrap-break-word sm:text-2xl">{profile.HoTen}</h1>
          <p className="mt-1 font-data text-sm text-sky-50">{profile.SoDienThoai}</p>
          <button type="button" className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-white" onClick={onEditName}>
            <Pencil size={14} aria-hidden="true" />Sửa tên
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link className="evo-btn-secondary min-h-11 text-primary" to="/book"><CalendarPlus size={16} aria-hidden="true" />Đặt lịch mới</Link>
        {logout}
      </div>
    </div>
    <div className="min-w-0 rounded-2xl border border-white/25 bg-white/10 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-sky-50"><Gift size={17} aria-hidden="true" />Điểm tích lũy</p>
      <p className="mt-1 font-data text-3xl font-bold">{points.toLocaleString('vi-VN')} <span className="text-base">điểm</span></p>
      <p className="mt-2 text-sm leading-relaxed">Quy đổi tối đa <strong className="font-data">{formatCurrency(maxRedeemValue)}</strong> · 100 điểm = 1.000đ</p>
      <progress aria-label="Tiến độ tới mốc 100 điểm tiếp theo" className="mt-3 block h-2 w-full appearance-none overflow-hidden rounded-full bg-white/25 [&::-moz-progress-bar]:bg-white [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-white" value={progress} max={100} />
      <p className="mt-2 text-xs text-sky-50">Còn <strong className="font-data">{100 - progress}</strong> điểm để mở thêm 1.000đ ưu đãi</p>
    </div>
  </header>;
}

export function AccountAddressBook({ addresses, busy, onEdit, onDelete, onSetDefault }) {
  return <section className="space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-extrabold">Sổ địa chỉ TP. Huế</h2>
      <button type="button" className="evo-btn-primary min-h-11" onClick={() => onEdit()}><Plus size={16} aria-hidden="true" />Thêm địa chỉ mới</button>
    </header>
    {!addresses.length && <p className="evo-card p-5 text-sm text-muted-foreground">Chưa có địa chỉ đã lưu.</p>}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {addresses.map((item) => <article className="evo-card flex min-w-0 flex-col p-4" key={item.MaDiaChi}>
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <MapPin className="size-9 shrink-0 rounded-lg bg-cyan-50 p-2 text-cyan-ink" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h3 dir="auto" className="min-w-0 font-bold wrap-break-word">{item.NhanDiaChi}</h3>
              {item.LaMacDinh && <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-ink">Mặc định</span>}
            </div>
            <p dir="auto" className="min-w-0 text-sm leading-relaxed wrap-break-word">{item.DiaChiChiTiet}</p>
            {item.GhiChuDiaChi && <p dir="auto" className="min-w-0 text-sm text-muted-foreground wrap-break-word">{item.GhiChuDiaChi}</p>}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-border-soft pt-3">
          <button type="button" className="evo-btn-secondary min-h-11" onClick={() => onEdit(item)}><Pencil size={15} aria-hidden="true" />Sửa</button>
          {!item.LaMacDinh && <button type="button" className="evo-btn-secondary min-h-11" disabled={busy} onClick={() => onSetDefault(item)}>Đặt mặc định</button>}
          <button type="button" className="evo-btn-secondary min-h-11 border-rose-200 bg-rose-50 text-danger-ink hover:bg-rose-100 hover:text-danger-ink focus-visible:ring-danger-ink/50" onClick={() => onDelete(item)}>
            <Trash2 size={15} aria-hidden="true" />Xóa
          </button>
        </div>
      </article>)}
    </div>
  </section>;
}
