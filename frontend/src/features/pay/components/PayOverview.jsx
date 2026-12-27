// The Pay page's content: today's pay, pay received, payslips and the pay history.
import { useState } from 'react';
import ConfirmationModal from '../../../components/ui/ConfirmationModal';
import usePaySettings from '../hooks/usePaySettings';
import PayTiles from './PayTiles';
import PayHistoryTable from './PayHistoryTable';
import PayChangeDialog from './PayChangeDialog';
import PayReceived from './PayReceived';
import Payslips from './Payslips';
import { historyWithChanges } from '../payUtils';
import { monthLabel } from '../../dashboard/utils/dashboard';
import '../../../styles/dashboard.css';
import '../../../styles/budget.css';
import '../../../styles/purchaseCheck.css';
import '../../../styles/pay.css';

export default function PayOverview({ today, categories = [], onOpenTransactions, adding = false, onAddingChange }) {
  const {
    settings, pay, payPeriods, currentMonth, loading, error, saveSettings, savePay, removePay,
  } = usePaySettings(today);
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);

  const change = pay ? historyWithChanges(payPeriods).find(p => p.month === pay.month) : null;
  const closeDialog = () => { setEditing(null); onAddingChange?.(false); };

  return (
    <div className={`pay-page${loading ? ' budget-page__loading' : ''}`}>
      {error && <p className="pc-error" role="alert">{error}</p>}

      <PayTiles pay={pay} change={change} />

      <PayReceived
        categories={categories}
        payPeriods={payPeriods}
        currentMonth={currentMonth}
        categoryIds={settings.pay_category_ids}
        onCategoryIdsChange={ids => saveSettings({ pay_category_ids: ids })}
        onOpenTransactions={onOpenTransactions}
      />

      <Payslips />

      <section className="dash-card" aria-labelledby="pay-history-title">
        <header className="dash-card__header">
          <div>
            <h2 id="pay-history-title" className="dash-card__title">Pay history</h2>
            <p className="dash-card__subtitle">Each pay applies from its month until the next change. The Budget page uses the pay for the month you’re looking at.</p>
          </div>
        </header>
        <PayHistoryTable
          periods={payPeriods}
          currentMonth={currentMonth}
          onEdit={setEditing}
          onRemove={p => setRemoving(p.month)}
        />
      </section>

      {(adding || editing) && (
        <PayChangeDialog
          period={editing}
          initial={pay}
          defaultMonth={currentMonth}
          existingMonths={payPeriods.map(p => p.month)}
          onSave={savePay}
          onClose={closeDialog}
        />
      )}

      <ConfirmationModal
        isOpen={removing !== null}
        title="Remove this pay change?"
        message={removing ? `Months from ${monthLabel(removing)} will use the pay before it instead.` : ''}
        confirmText="Remove"
        onConfirm={async () => { const m = removing; setRemoving(null); await removePay(m); }}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
