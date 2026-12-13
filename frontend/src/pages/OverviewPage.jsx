// src/pages/OverviewPage.jsx
import { useOutletContext } from 'react-router';
import PageHeader from '../components/PageHeader';
import Dashboard from '../features/dashboard/components/Dashboard';
import AnalyticsSection from '../features/analytics/components/AnalyticsSection';
import { useAppData } from '../app/appData';
import { useOpenTransactions } from '../app/navigation';

export default function OverviewPage() {
  const { accounts, accountNameMap, categories } = useAppData();
  const { openImport, importCount } = useOutletContext();
  const openTransactions = useOpenTransactions();

  return (
    <>
      <PageHeader
        title="Overview"
        description="Your month at a glance."
        actions={<button type="button" className="button" onClick={openImport}>Import statement</button>}
      />

      <Dashboard categories={categories} accountNameMap={accountNameMap} refreshKey={importCount} />

      {/* Detailed, configurable charts. Keyed on importCount so they reload after an import. */}
      <AnalyticsSection
        key={importCount}
        accounts={accounts}
        onDrillDown={openTransactions}
        className="sectionCard--primary"
      />
    </>
  );
}
