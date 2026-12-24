import { useOutletContext, useSearchParams } from 'react-router-dom';
import { WorkspaceTabs, useWorkspaceTab } from '../../components/WorkspaceNav';
import LoyaltyManagementPage from '../LoyaltyManagementPage';
import PosOrdersPage from '../pos/PosOrdersPage';

export default function OrdersPage() {
  const { bookings } = useOutletContext();
  const [params] = useSearchParams();
  const tabs = [['orders', 'Đơn giặt'], ['bookings', 'Đặt lịch Online' + (bookings > 0 ? ' (' + bookings + ')' : '')]];
  const [tab, select] = useWorkspaceTab(tabs);
  const selected = params.has('order') ? 'orders' : tab;
  return <div className="space-y-4">
    <WorkspaceTabs tabs={tabs} tab={selected} select={select} />
    {selected === 'bookings' ? <LoyaltyManagementPage bookingsOnly /> : <PosOrdersPage />}
  </div>;
}
