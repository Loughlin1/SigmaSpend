// src/pages/BudgetPage.jsx
import PageHeader from '../components/PageHeader';
import BudgetSection from '../features/budget/components/BudgetSection';
import { useAppData } from '../app/appData';
import { useOpenTransactions } from '../app/navigation';

export default function BudgetPage() {
  const { categories, accounts, fetchCategories } = useAppData();
  const openTransactions = useOpenTransactions();

  return (
    <>
      <PageHeader title="Budget" description="Plan spending by category and compare it with what you actually spent." />

      <BudgetSection
        categories={categories}
        accounts={accounts}
        onCategoryUpdated={fetchCategories}
        onDrillDown={openTransactions}
        defaultCollapsed={false}
        className="sectionCard--primary"
      />
    </>
  );
}
