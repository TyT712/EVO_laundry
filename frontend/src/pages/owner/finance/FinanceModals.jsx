import Modal from '../../../components/Modal';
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
  expForm,
  setExpForm,
  saving,
  handleCreateExpense,
}) {
  return (
    <>
      <Modal open={expOpen} onClose={() => !saving && setExpOpen(false)} title="Ghi nhận chi phí" maxWidth="max-w-md">
        <form onSubmit={handleCreateExpense} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Nhóm chi phí *</label>
              <select
                value={expForm.nhomChiPhi}
                onChange={(e) => setExpForm({ ...expForm, nhomChiPhi: e.target.value })}
                className="evo-input text-sm"
              >
                {EXPENSE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Ngày chi *</label>
              <input
                type="date"
                required
                value={expForm.ngayChi}
                onChange={(e) => setExpForm({ ...expForm, ngayChi: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Tên khoản chi *</label>
            <input
              type="text"
              required
              value={expForm.tenKhoanChi}
              onChange={(e) => setExpForm({ ...expForm, tenKhoanChi: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Số tiền *</label>
              <input
                type="number"
                min="1000"
                required
                value={expForm.soTien}
                onChange={(e) => setExpForm({ ...expForm, soTien: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Phương thức</label>
              <select
                value={expForm.phuongThucChi}
                onChange={(e) => setExpForm({ ...expForm, phuongThucChi: e.target.value })}
                className="evo-input text-sm"
              >
                <option value="Chuyển khoản">Chuyển khoản</option>
                <option value="Tiền mặt">Tiền mặt</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Số chứng từ / Ghi chú</label>
            <input
              type="text"
              value={expForm.ghiChu}
              onChange={(e) => setExpForm({ ...expForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExpOpen(false)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Lưu
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function PaySalaryModal({
  payTarget,
  setPayTarget,
  payForm,
  setPayForm,
  saving,
  handlePaySalary,
}) {
  return (
    <>
      <Modal
        open={Boolean(payTarget)}
        onClose={() => !saving && setPayTarget(null)}
        title={payTarget ? `Chi lương ${payTarget.ThangNam} — ${payTarget.HoTen}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePaySalary} className="p-5 space-y-3.5">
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Thưởng thêm</label>
              <input
                type="number"
                min="0"
                value={payForm.thuongThem}
                onChange={(e) => setPayForm({ ...payForm, thuongThem: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Phạt thêm</label>
              <input
                type="number"
                min="0"
                value={payForm.phatThem}
                onChange={(e) => setPayForm({ ...payForm, phatThem: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Phương thức chi</label>
            <select
              value={payForm.phuongThucChi}
              onChange={(e) => setPayForm({ ...payForm, phuongThucChi: e.target.value })}
              className="evo-input text-sm"
            >
              <option value="Chuyển khoản">Chuyển khoản</option>
              <option value="Tiền mặt">Tiền mặt</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Ghi chú</label>
            <input
              type="text"
              value={payForm.ghiChu}
              onChange={(e) => setPayForm({ ...payForm, ghiChu: e.target.value })}
              className="evo-input text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayTarget(null)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Xác nhận chi lương
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function SalaryConfigModal({
  cfgTarget,
  setCfgTarget,
  cfgForm,
  setCfgForm,
  saving,
  handleUpdateSalaryConfig,
}) {
  return (
    <>
      <Modal
        open={Boolean(cfgTarget)}
        onClose={() => !saving && setCfgTarget(null)}
        title={cfgTarget ? `Cấu hình lương — ${cfgTarget.HoTen}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdateSalaryConfig} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Lương cơ bản</label>
              <input
                type="number"
                min="0"
                value={cfgForm.luongCoBan}
                onChange={(e) => setCfgForm({ ...cfgForm, luongCoBan: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Đơn giá mỗi ca</label>
              <input
                type="number"
                min="0"
                value={cfgForm.donGiaMoiCa}
                onChange={(e) => setCfgForm({ ...cfgForm, donGiaMoiCa: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Hoa hồng đơn (%)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={cfgForm.tyLeHoaHongDon}
                onChange={(e) => setCfgForm({ ...cfgForm, tyLeHoaHongDon: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Hoa hồng / lượt ship</label>
              <input
                type="number"
                min="0"
                value={cfgForm.hoaHongMoiLuotShip}
                onChange={(e) => setCfgForm({ ...cfgForm, hoaHongMoiLuotShip: e.target.value })}
                className="evo-input text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCfgTarget(null)} className="evo-btn-secondary px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" disabled={saving} className="evo-btn-primary px-4 py-2 text-sm">
              Lưu
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
