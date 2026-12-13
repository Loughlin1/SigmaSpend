// src/pages/BudgetPage.jsx
import PageHeader from '../components/PageHeader';
import BudgetSection from '../features/budget/components/BudgetSection';
import { useAppData } from '../app/appData';
import { useOpenTransactions } from '../app/navigation';

export default function BudgetPage() {
  const { categories, fetchCategories } = useAppData();
  const openTransactions = useOpenTransactions();

  return (
    <>
      <PageHeader
        title="Budget"
        description="Split your take-home pay into Needs, Wants and Savings, and see how each month measured up."
      />
      <BudgetSection categories={categories} onCategoryUpdated={fetchCategories} onDrillDown={openTransactions} />
    </>
  );
}
