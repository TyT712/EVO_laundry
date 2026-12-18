import OverdueClearanceWorkspace from '../../components/OverdueClearanceWorkspace';
import { useAuth } from '../../context/AuthContext';

export default function PosClearancePage() {
  const { user } = useAuth();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold tracking-tight text-ink">Đồ quá hạn</h1>
      <OverdueClearanceWorkspace isOwner={user?.VaiTro === 'Chủ tiệm'} />
    </div>
  );
}
