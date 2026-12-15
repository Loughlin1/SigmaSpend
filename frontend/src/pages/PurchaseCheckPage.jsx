// src/pages/PurchaseCheckPage.jsx
import PageHeader from '../components/PageHeader';
import PurchaseCheck from '../features/purchase-check/components/PurchaseCheck';

export default function PurchaseCheckPage() {
  return (
    <>
      <PageHeader
        title="Purchase check"
        description="Before you buy, see what it really costs: in hours of work, in investment growth you give up, and per use."
      />
      <PurchaseCheck />
    </>
  );
}
