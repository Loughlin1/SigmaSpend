// src/pages/PropertyPage.jsx
import PageHeader from '../components/PageHeader';
import PropertyPlanner from '../features/property/components/PropertyPlanner';

export default function PropertyPage() {
  return (
    <>
      <PageHeader
        title="Property"
        description="What home you could afford, and what one costs to buy, own and look after."
      />
      <PropertyPlanner />
    </>
  );
}
