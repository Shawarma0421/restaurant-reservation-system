import { useSearchParams } from 'react-router-dom';
import { useScope } from '../../layouts/OpsLayout';
import { Tabs } from '../../components/ui';
import BookingRulesTab from './BookingRulesTab';
import HoursTab from './HoursTab';
import TablesTab from './TablesTab';
import ProfileTab from './ProfileTab';

const TABS = [
  { id: 'rules', label: 'Booking rules', Component: BookingRulesTab },
  { id: 'hours', label: 'Opening hours', Component: HoursTab },
  { id: 'tables', label: 'Tables', Component: TablesTab },
  { id: 'profile', label: 'Restaurant profile', Component: ProfileTab },
];

// Restaurant manager · Branch setup (UI pages 10–11, FR-10, US-11/12)
export default function BranchSetupPage() {
  const { branch } = useScope();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get('tab')) || TABS[0];
  const { Component } = tab;

  return (
    <div className="stack-lg">
      <div>
        <h1 className="ops-title">Branch setup</h1>
        <p className="lead">Manage {branch.restaurant.name}’s {branch.name} branch.</p>
      </div>
      <Tabs tabs={TABS} active={tab.id} onChange={(id) => setParams({ tab: id })} label="Branch setup" />
      <Component key={`${tab.id}-${branch.id}`} branchId={branch.id} goTo={(id) => setParams({ tab: id })} />
    </div>
  );
}