// src/pages/InvestmentsPage.jsx
import { useState } from 'react';
import PageHeader from '../components/PageHeader';
import InvestmentsOverview from '../features/investments/components/InvestmentsOverview';
import { useAppData } from '../app/appData';
import { useOpenTransactions } from '../app/navigation';

export default function InvestmentsPage() {
  const [adding, setAdding] = useState(false);
  const { categories } = useAppData();
  const openTransactions = useOpenTransactions();
  return (
    <>
      <PageHeader
        title="Investments & savings"
        description="What your investments and cash savings are worth over time, how much of that is money you put in, and what they could grow to."
        actions={<button type="button" className="button" onClick={() => setAdding(true)}>Update balances</button>}
      />
      <InvestmentsOverview categories={categories} onOpenTransactions={openTransactions} adding={adding} onAddingChange={setAdding} />
    </>
  );
}
