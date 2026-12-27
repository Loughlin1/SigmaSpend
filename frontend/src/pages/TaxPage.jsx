// src/pages/TaxPage.jsx
import PageHeader from '../components/PageHeader';
import TaxOverview from '../features/tax/components/TaxOverview';
import { useAppData } from '../app/appData';

export default function TaxPage() {
  const { categories } = useAppData();
  return (
    <>
      <PageHeader
        title="Tax"
        description="The figures for your tax return, one tax year at a time, and an estimate of what you owe or are due back."
      />
      <TaxOverview categories={categories} />
    </>
  );
}
