import OverdueClearanceWorkspace from '../../components/OverdueClearanceWorkspace';
import { useAuth } from '../../context/AuthContext';

export default function OverduePage() {
  const { user } = useAuth();
  return <div className="space-y-4">
    <h1 className="text-xl font-extrabold">Vòng đời đồ tồn & Kệ 2hand</h1>
    <OverdueClearanceWorkspace isOwner={user.VaiTro === 'Chủ tiệm'} />
  </div>;
}
