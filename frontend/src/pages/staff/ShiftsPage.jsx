import { WorkspaceTabs, useWorkspaceTab } from '../../components/WorkspaceNav';
import { useAuth } from '../../context/AuthContext';
import ShiftRegisterPanel from './ShiftRegisterPanel';
import ShiftHistoryPanel from './ShiftHistoryPanel';

export default function ShiftsPage() {
  const { user } = useAuth();
  const tabs = [['current', 'Ca hiện tại'], ['history', 'Lịch sử ca']];
  if (user.VaiTro === 'Chủ tiệm') tabs.push(['reconcile', 'Đối soát ca & Két tiền']);
  const [tab, select] = useWorkspaceTab(tabs);
  return <div className="space-y-4">
    <h1 className="text-xl font-extrabold">Ca làm việc & Két tiền</h1>
    <WorkspaceTabs {...{ tabs, tab, select }} />
    {tab === 'current' ? <ShiftRegisterPanel /> : <ShiftHistoryPanel key={tab} reconcile={tab === 'reconcile'} />}
  </div>;
}
