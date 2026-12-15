// src/pages/PayPage.jsx
import { useState } from 'react';
import PageHeader from '../components/PageHeader';
import PayOverview from '../features/pay/components/PayOverview';
import { useAppData } from '../app/appData';
import { useOpenTransactions } from '../app/navigation';

export default function PayPage() {
  const [adding, setAdding] = useState(false);
  const { categories } = useAppData();
  const openTransactions = useOpenTransactions();
  return (
    <>
      <PageHeader
        title="Pay"
        description="Your pay now and over time, and what you actually received. Past months keep the pay you had then."
        actions={<button type="button" className="button" onClick={() => setAdding(true)}>+ Add pay change</button>}
      />
      <PayOverview categories={categories} onOpenTransactions={openTransactions} adding={adding} onAddingChange={setAdding} />
    </>
  );
}
