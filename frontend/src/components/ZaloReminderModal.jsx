import { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Loader2, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import Modal from './Modal';
import { api, getErrorMessage } from '../api/client';
import { buildReminderMessage, buildZaloUrl, normalizeZaloPhone } from '../utils/zaloReminder';

function getTrackingOrigin() {
  return typeof window !== 'undefined' && window.location ? window.location.origin : '';
}

async function writeToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!copied) throw new Error('Không thể sao chép tự động.');
}

export default function ZaloReminderModal({
  open,
  onClose,
  order,
  isOverdue = false,
  onRecorded,
}) {
  const textareaId = useId();
  const [message, setMessage] = useState(() => (
    open ? buildReminderMessage({ order, isOverdue, trackingOrigin: getTrackingOrigin() }) : ''
  ));
  const [copied, setCopied] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const copyTimerRef = useRef(null);
  const recordedRef = useRef(false);

  const phone = normalizeZaloPhone(order?.SoDienThoaiKhach || order?.SoDienThoai);
  const zaloUrl = buildZaloUrl(phone);
  const maTraCuu = order?.MaTraCuu ? String(order.MaTraCuu) : '';
  const trackingUrl = maTraCuu ? `${getTrackingOrigin()}/track/${maTraCuu}` : '';

  useEffect(() => {
    window.clearTimeout(copyTimerRef.current);
    setCopied(false);
    setRecorded(false);
    setRecording(false);
    recordedRef.current = false;
    setError('');
    if (open) {
      setMessage(buildReminderMessage({ order, isOverdue, trackingOrigin: getTrackingOrigin() }));
    }
  }, [open, order, isOverdue]);

  useEffect(() => () => window.clearTimeout(copyTimerRef.current), []);

  async function recordOverdueContact() {
    if (!isOverdue || !order?.MaDonGiat) return true;
    if (recorded || recordedRef.current) return true;
    recordedRef.current = true;
    setRecording(true);
    setError('');
    try {
      await api.post(`/overdue/${encodeURIComponent(order.MaDonGiat)}/contacts`, {
        kenhLienHe: 'Zalo',
        ketQuaLienHe: 'Đã gửi tin nhắc',
        ghiChu: 'Nhắc 1 chạm qua Zalo/SMS',
      });
      setRecorded(true);
      onRecorded?.();
      return true;
    } catch (err) {
      recordedRef.current = false;
      setError(getErrorMessage(err));
      return false;
    } finally {
      setRecording(false);
    }
  }

  async function handleCopy() {
    try {
      await writeToClipboard(message);
      setCopied(true);
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Không thể sao chép tự động. Vui lòng chọn và sao chép thủ công.');
    }
    if (isOverdue) await recordOverdueContact();
  }

  async function handleOpenZalo() {
    if (!zaloUrl) return;
    window.open(zaloUrl, '_blank', 'noopener,noreferrer');
    if (isOverdue) await recordOverdueContact();
  }

  const copyLabel = copied
    ? 'Đã sao chép'
    : (isOverdue ? 'Sao chép & tự ghi liên hệ' : 'Sao chép tin nhắn');
  const zaloLabel = isOverdue
    ? 'Mở Zalo & tự ghi liên hệ'
    : `Mở Zalo${phone ? ` (zalo.me/${phone})` : ''}`;

  const footer = (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className="evo-btn-secondary min-h-11"
        onClick={handleCopy}
        disabled={recording || !message.trim()}
      >
        {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
        <span>{recording && isOverdue ? 'Đang ghi nhận…' : copyLabel}</span>
      </button>
      <button
        type="button"
        className="evo-btn-primary min-h-11"
        onClick={handleOpenZalo}
        disabled={!zaloUrl || recording}
      >
        {recording ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <MessageCircle aria-hidden="true" className="h-4 w-4" />}
        <span>{zaloLabel}</span>
      </button>
      <button type="button" className="evo-btn-secondary min-h-11" onClick={onClose}>
        Đóng
      </button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-lg"
      title={isOverdue ? 'Nhắc đồ tồn quá hạn qua Zalo/SMS' : 'Nhắc khách nhận đồ qua Zalo/SMS'}
      subtitle={order?.MaDonGiat ? `Đơn ${order.MaDonGiat}` : undefined}
      error={error}
      footer={footer}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-surface-subtle p-3 text-sm">
          <Phone aria-hidden="true" className="h-4 w-4 text-primary" />
          {phone ? (
            <span className="font-data font-bold tabular-nums text-ink">{phone}</span>
          ) : (
            <span className="font-semibold text-amber-800">Chưa có số điện thoại hợp lệ để mở Zalo</span>
          )}
          {order?.TenKhachHang && <span className="text-slate-600">· {order.TenKhachHang}</span>}
        </div>

        {recorded && (
          <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">
            <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Đã tự động ghi nhận lịch sử liên hệ quá hạn</span>
          </div>
        )}

        <div>
          <label htmlFor={textareaId} className="mb-1.5 block text-sm font-bold text-ink">
            Nội dung tin nhắn (có thể chỉnh sửa)
          </label>
          <textarea
            id={textareaId}
            className="evo-input min-h-36 w-full resize-y leading-relaxed"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={6}
          />
        </div>

        {trackingUrl && (
          <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3 text-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Link tra cứu đơn</p>
            <a
              href={trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-0.5 block break-all font-semibold text-primary underline"
            >
              {trackingUrl}
            </a>
          </div>
        )}
      </div>
    </Modal>
  );
}
