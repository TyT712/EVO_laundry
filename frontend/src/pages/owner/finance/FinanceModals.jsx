import Modal from '../../../components/Modal';
import MoneyInput from '../../../components/MoneyInput';
import { formatCurrency } from '../../../utils/format';

const EXPENSE_GROUPS = [
  'Tiền mặt bằng',
  'Tiền điện',
  'Tiền nước',
  'Bảo trì máy móc',
  'Marketing',
  'Chi phí khác',
];

export function CreateExpenseModal({
  expOpen,
  setExpOpen,
  expError = '',
  onClearExpError,
  expForm,
  setExpForm,
  saving,
  handleCreateExpense,
}) {
  return (
    <Modal
      open={expOpen}
      onClose={() => !saving && setExpOpen(false)}
      closeDisabled={saving}
      title="Ghi nhận chi phí"
      error={expError}
      onClearError={onClearExpError}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleCreateExpense} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="fin-exp-group" className="mb-1 block text-xs font-bold text-slate-700">
              Nhóm chi phí *
            </label>
            <select
              id="fin-exp-group"
              value={expForm.nhomChiPhi}
              onChange={(e) => setExpForm({ ...expForm, nhomChiPhi: e.target.value })}
              className="evo-input text-base sm:text-sm"
            >
              {EXPENSE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fin-exp-date" className="mb-1 block text-xs font-bold text-slate-700">
              Ngày chi *
            </label>
            <input
              id="fin-exp-date"
              type="date"
              required
              value={expForm.ngayChi}
              onChange={(e) => setExpForm({ ...expForm, ngayChi: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
        </div>
        <div>
          <label htmlFor="fin-exp-name" className="mb-1 block text-xs font-bold text-slate-700">
            Tên khoản chi *
          </label>
          <input
            id="fin-exp-name"
            type="text"
            required
            maxLength={150}
            value={expForm.tenKhoanChi}
            onChange={(e) => setExpForm({ ...expForm, tenKhoanChi: e.target.value })}
            className="evo-input text-base sm:text-sm"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="fin-exp-amount" className="mb-1 block text-xs font-bold text-slate-700">
              Số tiền (VNĐ) *
            </label>
            <MoneyInput
              id="fin-exp-amount"
              required
              value={expForm.soTien}
              onChange={(val) => setExpForm({ ...expForm, soTien: val })}
              className="evo-input text-base sm:text-sm tabular-nums font-semibold"
            />
          </div>
          <div>
            <label htmlFor="fin-exp-method" className="mb-1 block text-xs font-bold text-slate-700">
              Phương thức
            </label>
            <select
              id="fin-exp-method"
              value={expForm.phuongThucChi}
              onChange={(e) => setExpForm({ ...expForm, phuongThucChi: e.target.value })}
              className="evo-input text-base sm:text-sm"
            >
              <option value="Chuyển khoản">Chuyển khoản</option>
              <option value="Tiền mặt">Tiền mặt</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="fin-exp-doc" className="mb-1 block text-xs font-bold text-slate-700">
              Số chứng từ
            </label>
            <input
              id="fin-exp-doc"
              type="text"
              maxLength={50}
              placeholder="VD: HD-00123"
              value={expForm.soChungTu}
              onChange={(e) => setExpForm({ ...expForm, soChungTu: e.target.value })}
              className="evo-input text-base sm:text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="fin-exp-note" className="mb-1 block text-xs font-bold text-slate-700">
              Ghi chú
            </label>
            <input
              id="fin-exp-note"
              type="text"
              maxLength={255}
              placeholder="Ghi chú thêm (nếu có)"
              value={expForm.ghiChu}
              onChange={(e) => setExpForm({ ...expForm, ghiChu: e.target.value })}
              className="evo-input text-base sm:text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setExpOpen(false)}
            className="evo-btn-secondary px-4 py-2 text-sm"
          >
            Hủy
          </button>
          <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function PaySalaryModal({
  payTarget,
  setPayTarget,
  payError = '',
  onClearPayError,
  payForm,
  setPayForm,
  saving,
  handlePaySalary,
}) {
  return (
    <Modal
      open={Boolean(payTarget)}
      onClose={() => !saving && setPayTarget(null)}
      closeDisabled={saving}
      title={payTarget ? `Chi lương ${payTarget.ThangNam} — ${payTarget.HoTen}` : ''}
      error={payError}
      onClearError={onClearPayError}
      maxWidth="max-w-md"
    >
      <form onSubmit={handlePaySalary} className="space-y-3.5">
        {payTarget && (
          <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3.5 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-600">Lương tính toán</span>
              <span className="font-bold">{formatCurrency(payTarget.TongThucLinh)}</span>
            </div>
            <div className="mt-1 flex justify-between text-base font-extrabold text-primary">
              <span>Thực chi</span>
              <span>
                {formatCurrency(
                  Math.max(
                    0,
                    Number(payTarget.TongThucLinh || 0) +
                      Number(payForm.thuongThem || 0) -
                      Number(payForm.phatThem || 0)
                  )
                )}
              </span>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="fin-pay-bonus" className="mb-1 block text-xs font-bold text-slate-700">
              Thưởng thêm (VNĐ)
            </label>
            <MoneyInput
              id="fin-pay-bonus"
              value={payForm.thuongThem}
              onChange={(val) => setPayForm({ ...payForm, thuongThem: val })}
              className="evo-input text-base sm:text-sm tabular-nums font-semibold"
            />
          </div>
          <div>
            <label htmlFor="fin-pay-fine" className="mb-1 block text-xs font-bold text-slate-700">
              Phạt thêm (VNĐ)
            </label>
            <MoneyInput
              id="fin-pay-fine"
              value={payForm.phatThem}
              onChange={(val) => setPayForm({ ...payForm, phatThem: val })}
              className="evo-input text-base sm:text-sm tabular-nums font-semibold"
            />
          </div>
        </div>
        <div>
          <label htmlFor="fin-pay-method" className="mb-1 block text-xs font-bold text-slate-700">
            Phương thức chi
          </label>
          <select
            id="fin-pay-method"
            value={payForm.phuongThucChi}
            onChange={(e) => setPayForm({ ...payForm, phuongThucChi: e.target.value })}
            className="evo-input text-base sm:text-sm"
          >
            <option value="Chuyển khoản">Chuyển khoản</option>
            <option value="Tiền mặt">Tiền mặt</option>
          </select>
        </div>
        <div>
          <label htmlFor="fin-pay-note" className="mb-1 block text-xs font-bold text-slate-700">
            Ghi chú
          </label>
          <input
            id="fin-pay-note"
            type="text"
            maxLength={255}
            value={payForm.ghiChu}
            onChange={(e) => setPayForm({ ...payForm, ghiChu: e.target.value })}
            className="evo-input text-base sm:text-sm"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setPayTarget(null)}
            className="evo-btn-secondary px-4 py-2 text-sm"
          >
            Hủy
          </button>
          <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
            {saving ? 'Đang xử lý…' : 'Xác nhận chi lương'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function SalaryConfigModal({
  cfgTarget,
  setCfgTarget,
  cfgError = '',
  onClearCfgError,
  cfgForm,
  setCfgForm,
  saving,
  handleUpdateSalaryConfig,
}) {
  return (
    <Modal
      open={Boolean(cfgTarget)}
      onClose={() => !saving && setCfgTarget(null)}
      closeDisabled={saving}
      title={cfgTarget ? `Cấu hình lương — ${cfgTarget.HoTen}` : ''}
      error={cfgError}
      onClearError={onClearCfgError}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleUpdateSalaryConfig} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="fin-cfg-base" className="mb-1 block text-xs font-bold text-slate-700">
              Lương cơ bản (VNĐ)
            </label>
            <MoneyInput
              id="fin-cfg-base"
              value={cfgForm.luongCoBan}
              onChange={(val) => setCfgForm({ ...cfgForm, luongCoBan: val })}
              className="evo-input text-base sm:text-sm tabular-nums font-semibold"
            />
          </div>
          <div>
            <label htmlFor="fin-cfg-shift" className="mb-1 block text-xs font-bold text-slate-700">
              Đơn giá mỗi ca (VNĐ)
            </label>
            <MoneyInput
              id="fin-cfg-shift"
              value={cfgForm.donGiaMoiCa}
              onChange={(val) => setCfgForm({ ...cfgForm, donGiaMoiCa: val })}
              className="evo-input text-base sm:text-sm tabular-nums font-semibold"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="fin-cfg-pct" className="mb-1 block text-xs font-bold text-slate-700">
              Hoa hồng đơn (%)
            </label>
            <input
              id="fin-cfg-pct"
              type="number"
              step="0.5"
              min="0"
              max="100"
              value={cfgForm.tyLeHoaHongDon}
              onChange={(e) => setCfgForm({ ...cfgForm, tyLeHoaHongDon: e.target.value })}
              className="evo-input text-base sm:text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="fin-cfg-ship" className="mb-1 block text-xs font-bold text-slate-700">
              Hoa hồng / lượt ship (VNĐ)
            </label>
            <MoneyInput
              id="fin-cfg-ship"
              value={cfgForm.hoaHongMoiLuotShip}
              onChange={(val) => setCfgForm({ ...cfgForm, hoaHongMoiLuotShip: val })}
              className="evo-input text-base sm:text-sm tabular-nums font-semibold"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setCfgTarget(null)}
            className="evo-btn-secondary px-4 py-2 text-sm"
          >
            Hủy
          </button>
          <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
