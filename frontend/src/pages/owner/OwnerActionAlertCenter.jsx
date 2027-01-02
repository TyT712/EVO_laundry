import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  Clock,
  Handshake,
  Package,
  ReceiptText,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import { targetPath } from '../../config/appTarget';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format';

const num = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const clean = (value) => (value == null ? '' : String(value).trim());
const firstText = (item, keys) => {
  for (const key of keys) {
    const value = clean(item?.[key]);
    if (value) return value;
  }
  return '';
};

const TILES = [
  {
    key: 'slaUrgent',
    label: 'Đơn trễ / sắp đến hạn',
    hint: 'Đơn mở sắp/quá hẹn trả',
    icon: Clock,
    path: '/app/orders',
    border: 'border-rose-200 hover:border-rose-300',
    tileBg: 'bg-rose-50/70',
    iconWrap: 'bg-rose-100 text-danger-ink',
    countTone: 'text-danger-ink',
    active: 'ring-2 ring-rose-400',
    bar: 'bg-rose-500',
  },
  {
    key: 'lowStock',
    label: 'Vật tư sắp cạn kho',
    hint: 'Tồn dưới mức tối thiểu',
    icon: Package,
    path: '/app/inventory',
    border: 'border-amber-200 hover:border-amber-300',
    tileBg: 'bg-amber-50/70',
    iconWrap: 'bg-amber-100 text-amber-ink',
    countTone: 'text-amber-ink',
    active: 'ring-2 ring-amber-400',
    bar: 'bg-amber-500',
  },
  {
    key: 'b2bAlerts',
    label: 'B2B sắp hết hạn / >80% hạn mức',
    hint: 'Hợp đồng & công nợ cần chú ý',
    icon: Handshake,
    path: '/app/b2b',
    border: 'border-indigo-200 hover:border-indigo-300',
    tileBg: 'bg-indigo-50/70',
    iconWrap: 'bg-indigo-100 text-indigo-700',
    countTone: 'text-indigo-700',
    active: 'ring-2 ring-indigo-400',
    bar: 'bg-indigo-500',
  },
  {
    key: 'shiftVariance',
    label: 'Ca lệch két 14 ngày',
    hint: 'Ca đã chốt có chênh lệch két',
    icon: Wallet,
    path: '/app/shifts',
    border: 'border-orange-200 hover:border-orange-300',
    tileBg: 'bg-orange-50/70',
    iconWrap: 'bg-orange-100 text-orange-700',
    countTone: 'text-orange-700',
    active: 'ring-2 ring-orange-400',
    bar: 'bg-orange-500',
  },
  {
    key: 'pendingImports',
    label: 'Phiếu nhập chờ duyệt',
    hint: 'Phiếu nhập kho đang chờ Chủ tiệm',
    icon: ReceiptText,
    path: '/app/inventory?tab=imports&status=pending',
    border: 'border-sky-200 hover:border-sky-300',
    tileBg: 'bg-sky-50/70',
    iconWrap: 'bg-sky-100 text-primary',
    countTone: 'text-primary',
    active: 'ring-2 ring-sky-400',
    bar: 'bg-sky-500',
  },
];

function detailParts(parts) {
  return parts.filter(Boolean).join(' · ');
}

function formatAlertItem(kind, item, fallbackPath) {
  if (!item || typeof item !== 'object') {
    return { title: clean(item) || 'Mục cần xử lý', detail: '', to: fallbackPath };
  }
  if (clean(item.title) || clean(item.label)) {
    return {
      title: clean(item.title) || clean(item.label),
      detail: clean(item.detail) || clean(item.message) || clean(item.moTa),
      to: clean(item.link) || clean(item.to) || fallbackPath,
    };
  }

  if (kind === 'slaUrgent') {
    const hoursLate = item.SoGioTreHen;
    const hoursLeft = item.SoGioConLai;
    return {
      title: firstText(item, ['MaDonGiat', 'MaDon']) || 'Đơn giặt',
      detail: detailParts([
        firstText(item, ['TenKhachHang', 'HoTen']),
        firstText(item, ['TrangThaiDon', 'TrangThai']),
        hoursLate != null ? `Trễ ${num(hoursLate).toFixed(1)} giờ` : '',
        hoursLate == null && hoursLeft != null ? `Còn ${num(hoursLeft).toFixed(1)} giờ` : '',
        firstText(item, ['HanTraDuKien', 'NgayHenTra']) ? `Hẹn ${formatDateTime(item.HanTraDuKien || item.NgayHenTra)}` : '',
      ]),
      to: fallbackPath,
    };
  }

  if (kind === 'lowStock') {
    const ton = item.SoLuongTon ?? item.SoLuongHienTai;
    const min = item.MucTonToiThieu;
    return {
      title: firstText(item, ['TenVatTu', 'MaVatTu']) || 'Vật tư',
      detail: detailParts([
        ton != null ? `Tồn ${num(ton)} ${clean(item.DonViTinh)}` : '',
        min != null ? `Tối thiểu ${num(min)}` : '',
        item.SoLuongCanNhap != null ? `Cần nhập ${num(item.SoLuongCanNhap)}` : '',
      ]),
      to: fallbackPath,
    };
  }

  if (kind === 'b2bAlerts') {
    const typeText = clean(item.LoaiCanhBao) || clean(item.LyDo);
    return {
      title: firstText(item, ['TenDonVi', 'SoHopDong', 'MaHopDong']) || 'Đối tác B2B',
      detail: detailParts([
        typeText,
        item.SoHopDong && firstText(item, ['TenDonVi']) ? clean(item.SoHopDong) : '',
        item.TyLeDungHanMucPct != null ? `Đã dùng ${num(item.TyLeDungHanMucPct).toFixed(0)}% hạn mức` : '',
        item.NgayHetHan ? `Hết hạn ${formatDate(item.NgayHetHan)}` : '',
        item.TongCongNoHienTai != null ? `Công nợ ${formatCurrency(item.TongCongNoHienTai)}` : '',
      ]),
      to: fallbackPath,
    };
  }

  if (kind === 'shiftVariance') {
    const diff = item.TongChenhLechKet ?? item.ChenhLechKet ?? item.SoTienChenhLech;
    return {
      title: firstText(item, ['TenCa', 'MaCa', 'MaCaLamViec']) || 'Ca làm việc',
      detail: detailParts([
        item.NgayLamViec ? formatDate(item.NgayLamViec) : '',
        firstText(item, ['TenNhanVien', 'HoTen']),
        diff != null ? `Lệch ${formatCurrency(diff)}` : '',
      ]),
      to: fallbackPath,
    };
  }

  if (kind === 'pendingImports') {
    return {
      title: firstText(item, ['MaPhieuNhap']) || 'Phiếu nhập kho',
      detail: detailParts([
        firstText(item, ['TenNhaCungCap']),
        item.ThoiDiemNhap ? formatDateTime(item.ThoiDiemNhap) : '',
        item.TongTienPhieuNhap != null ? formatCurrency(item.TongTienPhieuNhap) : '',
      ]),
      to: fallbackPath,
    };
  }

  return {
    title: firstText(item, ['TenDonVi', 'TenVatTu', 'TenKhachHang', 'TenCa', 'MaDonGiat', 'MaPhieuNhap', 'SoHopDong']) || 'Mục cần xử lý',
    detail: detailParts([
      firstText(item, ['TenKhachHang', 'TenNhaCungCap', 'TrangThai', 'TrangThaiDon']),
      firstText(item, ['message', 'moTa']),
    ]),
    to: fallbackPath,
  };
}

export default function OwnerActionAlertCenter() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openKey, setOpenKey] = useState(null);
  const requestSeqRef = useRef(0);

  const load = useCallback(async (force = false) => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/action-alerts', { forceRefresh: force });
      if (seq !== requestSeqRef.current) return;
      setData(res && typeof res === 'object' && !Array.isArray(res) ? res : null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(getErrorMessage(err));
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
    const force = () => load(true);
    window.addEventListener('evo:owner-badges-updated', force);
    return () => {
      requestSeqRef.current += 1;
      window.removeEventListener('evo:owner-badges-updated', force);
    };
  }, [load]);

  const counts = data?.counts && typeof data.counts === 'object' ? data.counts : {};
  const activeTile = TILES.find((tile) => tile.key === openKey) || null;
  const activeItems = activeTile ? (Array.isArray(data?.[activeTile.key]) ? data[activeTile.key] : []) : [];
  const totalCount = num(counts.total ?? TILES.reduce((sum, tile) => sum + (Array.isArray(data?.[tile.key]) ? data[tile.key].length : 0), 0));

  return (
    <section className="evo-card min-w-0 space-y-3 p-4" aria-labelledby="owner-action-alerts-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle aria-hidden="true" className="h-4 w-4 text-amber-ink" />
          <h2 id="owner-action-alerts-heading" className="text-sm font-extrabold text-ink">
            Trung tâm cảnh báo hành động
          </h2>
          <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-xs font-bold text-ink tabular-nums">
            {loading && !data ? '…' : totalCount}
          </span>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading}
          className="evo-btn-secondary px-2.5 py-1 text-xs"
          aria-label="Làm mới cảnh báo hành động"
        >
          <RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-danger-ink">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {TILES.map((tile) => {
          const Icon = tile.icon;
          const list = Array.isArray(data?.[tile.key]) ? data[tile.key] : [];
          const count = counts[tile.key] != null ? num(counts[tile.key]) : list.length;
          const expanded = openKey === tile.key;
          const hasItems = count > 0;
          return (
            <button
              key={tile.key}
              type="button"
              aria-expanded={expanded}
              aria-controls={`action-alert-panel-${tile.key}`}
              title={tile.label}
              onClick={() => setOpenKey(expanded ? null : tile.key)}
              className={`group cursor-pointer rounded-xl border p-3 text-left transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${tile.border} ${tile.tileBg} ${expanded ? tile.active : ''}`}
            >
              <span className="flex items-start justify-between gap-2">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${tile.iconWrap}`}>
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`}
                />
              </span>
              <span className="mt-2 block text-[11px] font-bold leading-snug text-ink">{tile.label}</span>
              <span className="mt-1.5 flex items-baseline gap-1.5">
                <span className={`text-2xl font-extrabold tabular-nums ${hasItems ? tile.countTone : 'text-muted-foreground'}`}>
                  {loading && !data ? '—' : count}
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">{tile.hint}</span>
              </span>
              <span className={`mt-2 block h-1 w-full overflow-hidden rounded-full bg-white/70`}>
                <span
                  className={`block h-full rounded-full ${tile.bar}`}
                  style={{ width: hasItems ? '100%' : '0%' }}
                />
              </span>
            </button>
          );
        })}
      </div>

      {activeTile && (
        <div
          id={`action-alert-panel-${activeTile.key}`}
          className="rounded-xl border border-border-soft bg-surface-subtle/60 p-3"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-ink">
              {activeTile.label}
              <span className="ml-1.5 font-semibold text-muted-foreground tabular-nums">({activeItems.length})</span>
            </h3>
            <Link
              to={targetPath(activeTile.path)}
              className="text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              Xem tất cả <span aria-hidden="true">→</span>
            </Link>
          </div>
          {activeItems.length === 0 ? (
            <p className="py-2 text-xs text-muted-foreground">
              {loading ? 'Đang tải…' : 'Không có mục nào cần xử lý.'}
            </p>
          ) : (
            <ul className="divide-y divide-border-soft overflow-hidden rounded-lg border border-border-soft bg-white">
              {activeItems.slice(0, 5).map((item, index) => {
                const row = formatAlertItem(activeTile.key, item, activeTile.path);
                return (
                  <li key={`${row.title}-${index}`}>
                    <Link
                      to={targetPath(row.to)}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-bold text-ink">{row.title}</span>
                        {row.detail && (
                          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{row.detail}</span>
                        )}
                      </span>
                      <span aria-hidden="true" className="shrink-0 text-sm font-bold text-primary">→</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {activeItems.length > 5 && (
            <p className="mt-2 text-[11px] text-muted-foreground tabular-nums">
              Hiển thị 5 / {activeItems.length} mục đầu tiên — nhấn “Xem tất cả” để xử lý toàn bộ.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
