import { useEffect, useRef, useState } from 'react';
import { Check, Clock, Copy, MapPin, Navigation, Package, Phone, Truck } from 'lucide-react';
import { api } from '../../api/client';
import { useApiData } from '../../api/useApiData';
import DeliveryTimeline from '../../components/DeliveryTimeline';
import Modal from '../../components/Modal';
import StatusBanner from '../../components/StatusBanner';
import { formatCurrency, formatDateTime } from '../../utils/format';

const PICKUP = 'Lấy đồ tận nơi';
const tabs = [['all', 'Tất cả'], [PICKUP, 'Lấy đồ'], ['Giao trả tận nơi', 'Giao trả'], ['pool', 'Chờ nhận']];
const reasons = ['Khách không nghe máy', 'Khách vắng mặt', 'Sai địa chỉ', 'Khách đổi lịch', 'Lý do khác'];

export default function ShipperTasksPage() {
  const [tab, select] = useState('all');
  const [revision, setRevision] = useState(0);
  const [timeline, setTimeline] = useState(null);
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const copyTimerRef = useRef(null);

  const pool = tab === 'pool';
  const query = new URLSearchParams({ scope: pool ? 'pool' : 'mine', group: 'pending', limit: '500' });
  if (tab !== 'all' && !pool) query.set('loaiLuot', tab);
  const { data, loading, error } = useApiData('/deliveries?' + query, revision);
  const mineSummary = useApiData(tab === 'all' ? null : '/deliveries?scope=mine&group=pending&limit=500', revision);
  const poolSummary = useApiData(tab === 'pool' ? null : '/deliveries?scope=pool&group=pending&limit=500', revision);
  const codSummary = useApiData('/deliveries?scope=mine&codStatus=pending&paged=1&limit=25&page=1', revision);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const waitingCount = tab === 'all' ? data?.length : mineSummary.data?.length;
  const poolCount = tab === 'pool' ? data?.length : poolSummary.data?.length;
  const codAmount = codSummary.data?.counts?.pendingCodAmount;

  async function copyAddress(id, address) {
    if (!address) return;
    try {
      await navigator.clipboard?.writeText(address);
      setCopiedId(id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  }

  async function update(item, status, details = {}) {
    setBusy(true);
    setMessage('');
    try {
      const path = '/deliveries/' + item.MaYeuCauGiaoNhan;
      if (status === 'claim') await api.post(path + '/claim');
      else await api.patch(path + '/status', { trangThaiMoi: status, ...details });
      setAction(null);
      setRevision((value) => value + 1);
      if (status === 'claim') select('all');
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold text-ink">Nhiệm vụ giao nhận</h1>
        <span className="inline-flex items-center rounded-full border border-sky-200 bg-white/85 px-3 py-1 text-xs font-bold text-[#0369a1] tabular-nums">
          {Array.isArray(data) ? `${data.length} lượt` : '—'}
        </span>
      </div>

      <section
        aria-label="Tổng quan nhiệm vụ"
        className="glass-card grid grid-cols-3 divide-x divide-sky-200/80 rounded-3xl p-3.5 text-center"
      >
        <div className="px-2">
          <p className="text-[11px] font-semibold text-slate-600">Chờ làm</p>
          <p className="mt-0.5 text-lg font-extrabold text-sky-700 tabular-nums">
            {waitingCount ?? '—'}
          </p>
        </div>
        <div className="px-2">
          <p className="text-[11px] font-semibold text-slate-600">Chờ nhận</p>
          <p className="mt-0.5 text-lg font-extrabold text-amber-600 tabular-nums">
            {poolCount ?? '—'}
          </p>
        </div>
        <div className="px-2">
          <p className="text-[11px] font-semibold text-slate-600">COD giữ</p>
          <p className="mt-0.5 truncate text-base sm:text-lg font-extrabold text-emerald-600 tabular-nums">
            {codAmount !== undefined ? formatCurrency(codAmount) : '—'}
          </p>
        </div>
      </section>

      <div
        role="group"
        aria-label="Lọc nhiệm vụ"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {tabs.map(([id, label]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => select(id)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#0369a1] to-[#0ea5e9] text-white shadow-sm shadow-sky-900/15'
                  : 'glass-card text-slate-700 hover:bg-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <StatusBanner type="error" message={error || (!action && message)} />
      {loading && (
        <p role="status" className="py-6 text-center text-sm font-medium text-slate-600">
          Đang tải nhiệm vụ…
        </p>
      )}
      {data?.length === 0 && (
        <div className="glass-card rounded-3xl p-8 text-center text-sm font-medium text-slate-600">
          Chưa có lượt trong nhóm này.
        </div>
      )}

      <div className="space-y-3">
        {data?.map((item) => {
          const pickup = item.LoaiLuot === PICKUP;
          const stage = item.TrangThaiGiaoNhan;
          const copied = copiedId === item.MaYeuCauGiaoNhan;

          return (
            <article
              key={item.MaYeuCauGiaoNhan}
              className="glass-card rounded-3xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                      pickup
                        ? 'border-sky-200 bg-sky-50 text-[#0369a1]'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {pickup ? (
                      <Package aria-hidden="true" className="size-3.5" />
                    ) : (
                      <Truck aria-hidden="true" className="size-3.5" />
                    )}
                    {item.LoaiLuot}
                  </span>
                  {pool ? (
                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                      Chờ nhận
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {stage}
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs font-bold text-slate-600">
                  {item.MaDonGiat || item.MaYeuCauGiaoNhan}
                </span>
              </div>

              <div className="space-y-1.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-ink tabular-nums">
                    {formatDateTime(item.ThoiGianHen)}
                  </span>
                  {item.KhungGioCoDinh && (
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 font-mono text-xs font-semibold text-[#0369a1]">
                      {item.KhungGioCoDinh}
                    </span>
                  )}
                  {item.LaUuTienKhungGioB2B && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">
                      Ưu tiên khung giờ B2B
                    </span>
                  )}
                </div>

                {pool ? (
                  <p className="flex items-start gap-1.5 text-slate-700">
                    <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-sky-700" />
                    <span>{item.KhuVuc || 'Khu vực TP. Huế'}</span>
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-ink">{item.TenKhachHang}</span>
                      {item.SoDienThoaiNhan && (
                        <a
                          href={'tel:' + item.SoDienThoaiNhan}
                          className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-extrabold text-[#0369a1] hover:bg-sky-100"
                        >
                          <Phone aria-hidden="true" className="size-3.5" />
                          {item.SoDienThoaiNhan}
                        </a>
                      )}
                    </div>

                    {item.DiaChiLayGiao && (
                      <p className="flex items-start gap-1.5 break-words text-slate-700">
                        <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-500" />
                        <span>{item.DiaChiLayGiao}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {item.SoTuiNhan != null && (
                        <span className="rounded-full border border-sky-200 bg-sky-50/70 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                          {item.SoTuiNhan} túi đồ
                        </span>
                      )}
                      {item.SoTienThuHo > 0 && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700 tabular-nums">
                          COD {formatCurrency(item.SoTienThuHo)}
                        </span>
                      )}
                    </div>

                    {item.GhiChu && (
                      <p className="rounded-xl bg-sky-50/60 px-3 py-1.5 text-xs text-slate-600">
                        {item.GhiChu}
                      </p>
                    )}
                  </>
                )}
              </div>

              {pool ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => update(item, 'claim')}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#0369a1] to-[#0ea5e9] px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-sky-900/15 hover:brightness-105 disabled:opacity-60 cursor-pointer transition-all"
                >
                  Nhận lượt
                </button>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {item.DiaChiLayGiao ? (
                      <a
                        target="_blank"
                        rel="noreferrer"
                        href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(item.DiaChiLayGiao)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-sky-200/80 bg-white/80 px-2 py-2 text-xs font-bold text-slate-700 hover:bg-sky-50 hover:text-[#0369a1] transition-colors"
                      >
                        <Navigation aria-hidden="true" className="size-3.5 text-[#0369a1]" />
                        Chỉ đường
                      </a>
                    ) : (
                      <span className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-2 text-xs font-semibold text-slate-400">
                        <Navigation aria-hidden="true" className="size-3.5" />
                        Chỉ đường
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={!item.DiaChiLayGiao}
                      onClick={() => copyAddress(item.MaYeuCauGiaoNhan, item.DiaChiLayGiao)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-sky-200/80 bg-white/80 px-2 py-2 text-xs font-bold text-slate-700 hover:bg-sky-50 hover:text-[#0369a1] disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      {copied ? (
                        <Check aria-hidden="true" className="size-3.5 text-emerald-600" />
                      ) : (
                        <Copy aria-hidden="true" className="size-3.5 text-slate-600" />
                      )}
                      {copied ? 'Đã chép' : 'Chép Đ/C'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setTimeline(item.MaYeuCauGiaoNhan)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-sky-200/80 bg-white/80 px-2 py-2 text-xs font-bold text-slate-700 hover:bg-sky-50 hover:text-[#0369a1] cursor-pointer transition-colors"
                    >
                      <Clock aria-hidden="true" className="size-3.5 text-slate-600" />
                      Lịch sử lượt
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {stage === 'Đã nhận lượt' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => update(item, 'Đang thực hiện')}
                        className={`flex min-h-[44px] flex-1 items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-60 cursor-pointer transition-all hover:brightness-105 ${
                          pickup
                            ? 'bg-gradient-to-r from-[#0369a1] to-[#0ea5e9] shadow-sky-900/15'
                            : 'bg-gradient-to-r from-[#059669] to-[#10b981] shadow-emerald-900/15'
                        }`}
                      >
                        {pickup ? 'Bắt đầu đi lấy' : 'Bắt đầu giao trả'}
                      </button>
                    )}

                    {stage === 'Đang thực hiện' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const status = pickup ? 'Đã lấy đồ' : 'Giao thành công';
                          if (pickup || item.SoTienThuHo > 0) {
                            setMessage('');
                            setAction({ item, status });
                          } else {
                            update(item, status);
                          }
                        }}
                        className={`flex min-h-[44px] flex-1 items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-60 cursor-pointer transition-all hover:brightness-105 ${
                          pickup
                            ? 'bg-gradient-to-r from-[#0369a1] to-[#0ea5e9] shadow-sky-900/15'
                            : 'bg-gradient-to-r from-[#059669] to-[#10b981] shadow-emerald-900/15'
                        }`}
                      >
                        {pickup
                          ? 'Xác nhận đã lấy'
                          : item.SoTienThuHo > 0
                            ? 'Đã giao · Thu COD'
                            : 'Giao thành công'}
                      </button>
                    )}

                    {stage === 'Đã lấy đồ' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => update(item, 'Giao thành công')}
                        className="flex min-h-[44px] flex-1 items-center justify-center rounded-2xl bg-gradient-to-r from-[#059669] to-[#10b981] px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-emerald-900/15 hover:brightness-105 disabled:opacity-60 cursor-pointer transition-all"
                      >
                        Đã bàn giao về quầy
                      </button>
                    )}

                    {['Đã nhận lượt', 'Đang thực hiện'].includes(stage) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setMessage('');
                          setAction({ item, status: 'Giao thất bại' });
                        }}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-[#e11d48] hover:bg-rose-100 disabled:opacity-60 cursor-pointer transition-colors"
                      >
                        {pickup ? 'Lấy thất bại' : 'Giao thất bại'}
                      </button>
                    )}
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>

      {timeline && (
        <Modal open title="Lịch sử giao nhận" onClose={() => setTimeline(null)}>
          <div className="p-4">
            <DeliveryTimeline id={timeline} />
          </div>
        </Modal>
      )}

      {action && (
        <Modal
          open
          title={action.status}
          onClose={() => { if (!busy) setAction(null); }}
          bottomSheet={action.status !== 'Giao thành công'}
          closeDisabled={busy}
        >
          <form
            className="space-y-3 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              const fields = Object.fromEntries(new FormData(event.currentTarget));
              if (fields.soTuiNhan) {
                fields.soTuiNhan = Number(fields.soTuiNhan);
                fields.ghiChuBanGiao = [fields.tinhTrang, fields.ghiChuBanGiao?.trim()].filter(Boolean).join(' · ').slice(0, 255);
                delete fields.tinhTrang;
              }
              if (fields.xacNhanDaThuCOD) fields.xacNhanDaThuCOD = true;
              update(action.item, action.status, fields);
            }}
          >
            <StatusBanner type="error" message={message} />
            {action.status === 'Đã lấy đồ' && (
              <>
                <label className="block space-y-1 text-xs font-bold text-slate-700">
                  <span>Số túi đã nhận</span>
                  <input className="evo-input" name="soTuiNhan" type="number" min="1" max="2147483647" required />
                </label>
                <label className="block space-y-1 text-xs font-bold text-slate-700">
                  <span>Tình trạng đồ</span>
                  <select className="evo-select" name="tinhTrang">
                    <option>Nguyên vẹn</option>
                    <option>Đồ ẩm</option>
                    <option>Túi hở hoặc rách</option>
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-bold text-slate-700">
                  <span>Ghi chú bàn giao</span>
                  <textarea className="evo-input" name="ghiChuBanGiao" maxLength={255} />
                </label>
              </>
            )}
            {action.status === 'Giao thất bại' && (
              <>
                <label className="block space-y-1 text-xs font-bold text-slate-700">
                  <span>Lý do</span>
                  <select className="evo-select" name="lyDoThatBai" required defaultValue="">
                    <option value="">Chọn lý do</option>
                    {reasons.map((reason) => <option key={reason}>{reason}</option>)}
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-bold text-slate-700">
                  <span>Đề xuất hẹn lại</span>
                  <input className="evo-input" name="thoiGianHenLaiDeXuat" type="datetime-local" />
                </label>
                <label className="block space-y-1 text-xs font-bold text-slate-700">
                  <span>Ghi chú</span>
                  <textarea className="evo-input" name="ghiChu" maxLength={255} />
                </label>
              </>
            )}
            {action.status === 'Giao thành công' && (
              <label className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
                <input type="checkbox" name="xacNhanDaThuCOD" required className="h-4 w-4 accent-emerald-600" />
                <span>Tôi đã thu đủ {formatCurrency(action.item.SoTienThuHo)}</span>
              </label>
            )}
            <button type="submit" className="evo-btn-primary w-full py-2.5" disabled={busy}>
              Xác nhận
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
