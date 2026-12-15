import { useState } from 'react';
import { Clock, ShoppingBag } from 'lucide-react';
import OverdueClearanceWorkspace from '../../components/OverdueClearanceWorkspace';
import { useAuth } from '../../context/AuthContext';

export default function PosClearancePage() {
  const { user } = useAuth();
  const isOwner = user?.VaiTro === 'Chủ tiệm';
  const [activeTab, setActiveTab] = useState('clearance');

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-primary">
          EVO Laundry v2 • Quầy POS
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          Kệ Thanh lý 2hand &amp; Nhắc đồ tồn quá hạn
        </h1>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3">
        <button
          type="button"
          aria-pressed={activeTab === 'clearance'}
          onClick={() => setActiveTab('clearance')}
          className={`inline-flex items-center gap-2 min-h-[40px] rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            activeTab === 'clearance'
              ? 'bg-primary text-white shadow-xs'
              : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
          }`}
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          Kệ Thanh lý 2hand
        </button>
        <button
          type="button"
          aria-pressed={activeTab === 'overdue'}
          onClick={() => setActiveTab('overdue')}
          className={`inline-flex items-center gap-2 min-h-[40px] rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            activeTab === 'overdue'
              ? 'bg-primary text-white shadow-xs'
              : 'border border-border-subtle bg-white text-slate-700 hover:bg-surface-subtle'
          }`}
        >
          <Clock className="h-4 w-4" aria-hidden="true" />
          Đồ tồn quá hạn (Liên hệ &amp; Gia hạn)
        </button>
      </div>

      <OverdueClearanceWorkspace mode={activeTab} isOwner={isOwner} />
    </div>
  );
}
