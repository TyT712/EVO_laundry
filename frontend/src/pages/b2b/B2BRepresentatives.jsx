import { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { api, getErrorMessage } from '../../api/client';
import { useApiData } from '../../api/useApiData';
import ConfirmModal from '../../components/ConfirmModal';
import { EmptyState } from '../../components/PageState';
import StatusBanner from '../../components/StatusBanner';
import { formatDateTime } from '../../utils/format';

export default function B2BRepresentatives({ contracts }) {
  const [selected, setSelected] = useState('');
  const [revision, setRevision] = useState(0);
  const [revoke, setRevoke] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dismissedFetchError, setDismissedFetchError] = useState(false);
  const [revokeError, setRevokeError] = useState('');
  const [success, setSuccess] = useState('');

  const contract = contracts.find((item) => item.MaHopDong === selected) || contracts[0];
  const path = contract
    ? '/b2b/contracts/' + encodeURIComponent(contract.MaHopDong) + '/representatives'
    : null;
  const { data, error: fetchError, loading } = useApiData(path, revision);

  useEffect(() => {
    setDismissedFetchError(false);
  }, [path, revision, fetchError]);

  const activeError = error || (!dismissedFetchError ? fetchError : '');

  async function handleGrant(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.post(path, values);
      form.reset();
      setSuccess(`Đã cấp quyền đại diện B2B cho ${values.hoTen} (${values.soDienThoai}).`);
      setRevision((value) => value + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!revoke) return;
    setBusy(true);
    setRevokeError('');
    setSuccess('');
    try {
      await api.delete(revoke.path + '/' + encodeURIComponent(revoke.item.MaDaiDien));
      const revokedName = revoke.item.HoTen;
      setRevoke(null);
      setSuccess(`Đã thu hồi quyền đại diện của ${revokedName}.`);
      setRevision((value) => value + 1);
    } catch (err) {
      setRevokeError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!contract) {
    return (
      <div className="evo-card p-6">
        <EmptyState
          title="Chưa có hợp đồng B2B"
          description="Tạo ít nhất một hợp đồng đối tác B2B trước khi cấp quyền đại diện tra cứu."
        />
      </div>
    );
  }

  return (
    <section className="evo-card space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserCheck aria-hidden="true" className="h-4 w-4 text-primary" />
          <h2 className="text-base font-extrabold text-ink">Đại diện đối tác B2B</h2>
        </div>
        <div className="w-full sm:w-80">
          <label htmlFor="b2b-rep-contract" className="sr-only">
            Chọn hợp đồng B2B
          </label>
          <select
            id="b2b-rep-contract"
            className="evo-select text-base sm:text-xs"
            value={contract.MaHopDong}
            disabled={busy}
            onChange={(event) => {
              setError('');
              setSuccess('');
              setSelected(event.target.value);
            }}
          >
            {contracts.map((item) => (
              <option key={item.MaHopDong} value={item.MaHopDong}>
                {item.SoHopDong} · {item.TenDonVi}
              </option>
            ))}
          </select>
        </div>
      </div>

      <StatusBanner
        type="error"
        message={activeError}
        onClose={() => {
          setError('');
          setDismissedFetchError(true);
        }}
      />
      <StatusBanner type="success" message={success} onClose={() => setSuccess('')} />

      <form
        className="grid grid-cols-1 sm:grid-cols-12 items-end gap-3 rounded-xl border border-border-subtle bg-surface-subtle/60 p-3.5"
        onSubmit={handleGrant}
        key={contract.MaHopDong}
      >
        <div className="sm:col-span-5">
          <label htmlFor="b2b-rep-name" className="mb-1 block text-xs font-bold text-slate-700">
            Họ tên đại diện *
          </label>
          <input
            id="b2b-rep-name"
            className="evo-input bg-white text-base sm:text-sm"
            name="hoTen"
            required
            maxLength={100}
            placeholder="VD: Trần Thị Minh"
          />
        </div>
        <div className="sm:col-span-4">
          <label htmlFor="b2b-rep-phone" className="mb-1 block text-xs font-bold text-slate-700">
            Số điện thoại OTP *
          </label>
          <input
            id="b2b-rep-phone"
            className="evo-input bg-white text-base sm:text-sm tabular-nums"
            type="tel"
            name="soDienThoai"
            required
            maxLength={15}
            pattern="0[0-9]{8,10}"
            placeholder="0905xxxxxx"
          />
        </div>
        <div className="sm:col-span-3">
          <button type="submit" className="evo-btn-primary w-full py-2 text-sm" disabled={busy}>
            {busy ? 'Đang cấp…' : 'Cấp quyền'}
          </button>
        </div>
      </form>

      {loading && !data && (
        <p role="status" className="py-6 text-center text-sm text-slate-500">
          Đang tải danh sách đại diện…
        </p>
      )}
      {!loading && Array.isArray(data) && data.length === 0 && (
        <EmptyState
          title="Chưa có đại diện B2B"
          description="Thêm số điện thoại người đại diện ở trên để đối tác đăng nhập OTP xem công nợ và bảng kê."
        />
      )}
      {Array.isArray(data) && data.length > 0 && (
        <ul className="divide-y divide-border-subtle">
          {data.map((item) => {
            const active = item.TrangThai === 'Đang hoạt động';
            return (
              <li
                className="flex flex-wrap items-center justify-between gap-2 py-3"
                key={item.MaDaiDien}
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-sm text-ink">
                    {item.HoTen} · <span className="font-mono text-xs text-primary">{item.SoDienThoai}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        active
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-ink'
                          : 'border-slate-300 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.TrangThai}
                    </span>
                    <span className="tabular-nums">Cấp lúc {formatDateTime(item.NgayCapQuyen)}</span>
                  </div>
                </div>
                {active && (
                  <button
                    type="button"
                    className="evo-btn-secondary px-3 py-1.5 text-xs text-danger-ink"
                    disabled={busy}
                    onClick={() => {
                      setRevokeError('');
                      setRevoke({ item, path });
                    }}
                  >
                    Thu hồi quyền
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmModal
        open={Boolean(revoke)}
        title="Thu hồi quyền đại diện B2B"
        message={
          revoke
            ? `Thu hồi quyền xem hợp đồng và bảng kê của ${revoke.item.HoTen} (${revoke.item.SoDienThoai})?`
            : ''
        }
        confirmLabel="Xác nhận thu hồi"
        danger
        busy={busy}
        error={revokeError}
        onConfirm={handleConfirmRevoke}
        onClose={() => {
          setRevokeError('');
          setRevoke(null);
        }}
      />
    </section>
  );
}
