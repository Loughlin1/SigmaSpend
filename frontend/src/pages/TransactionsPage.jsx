// src/pages/TransactionsPage.jsx
// Filters, sort and page live in the URL (?holiday_id=3&page=2…): see useExpenseFilters.
import { useOutletContext } from 'react-router';
import PageHeader from '../components/PageHeader';
import LedgerSection from '../features/ledger/components/LedgerSection';
import { useAppData } from '../app/appData';

export default function TransactionsPage() {
  const { accountNameMap, categories, holidays, fetchHolidays } = useAppData();
  const { importCount } = useOutletContext();

  return (
    <>
      <PageHeader title="Transactions" description="Search, filter, categorise and tidy up your transactions." />

      {/* Keyed on importCount so the ledger reloads after an import. */}
      <LedgerSection
        key={importCount}
        accountNameMap={accountNameMap}
        categories={categories}
        holidays={holidays}
        // Ledger edits can change holiday totals (e.g. bulk "assign holiday").
        triggerGlobalRefresh={fetchHolidays}
        className="sectionCard--primary"
      />
    </>
  );
}
