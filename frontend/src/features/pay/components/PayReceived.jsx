// The "Pay received" card: choose which categories count as pay, then see what came in.
// Once chosen, the choice folds into one line ("Categories that count as pay: Salary ·
// Change"), so the chart comes first; with nothing chosen, the picker is shown open.
import { useState } from 'react';
import CategoryPicker from '../../../components/ui/CategoryPicker/CategoryPicker';
import PayReceivedChart from './PayReceivedChart';
import usePayReceived from '../hooks/usePayReceived';
import { payReceivedMonths, payReceivedSeries } from '../payUtils';

export default function PayReceived({ categories, payPeriods, currentMonth, categoryIds, onCategoryIdsChange, onOpenTransactions }) {
  const months = payReceivedMonths(payPeriods, currentMonth);
  const { bySource, sources, names, hasChoice, loading, error } = usePayReceived(categories, categoryIds, months);
  const [editing, setEditing] = useState(false);
  const showPicker = editing || !hasChoice;
  const data = payReceivedSeries(months, bySource, payPeriods, sources);
  const openMonth = onOpenTransactions
    ? (range, sourceNames = names) => onOpenTransactions({ category: sourceNames.join(','), is_income: true, ...range })
    : undefined;

  return (
    <section className="dash-card" aria-labelledby="pay-received-title">
      <header className="dash-card__header pay-received__header">
        <div>
          <h2 id="pay-received-title" className="dash-card__title">Pay received</h2>
          <p className="dash-card__subtitle">
            Money in to the categories you count as pay. The dashed line is the take-home your pay history expects, stepping up or down at each pay change.
          </p>
        </div>
        <div className="pay-received__choose">
          {hasChoice && (
            <p className="pay-received__chosen">
              <span className="pay-received__chosen-label">Categories that count as pay:</span>{' '}
              <span>{names.join(', ')}</span>
              <button
                type="button"
                className="link-button"
                aria-expanded={showPicker}
                aria-controls="pay-categories-panel"
                onClick={() => setEditing(e => !e)}
              >
                {editing ? 'Done' : 'Change'}
              </button>
            </p>
          )}
          {showPicker && (
            <div id="pay-categories-panel" className="pay-received__picker">
              <label htmlFor="pay-categories" className={hasChoice ? 'pay-sr-only' : 'pc-field__label'}>Categories that count as pay</label>
              <CategoryPicker
                id="pay-categories"
                categories={categories}
                multiple
                value={(categoryIds ?? []).join(',')}
                onChange={v => onCategoryIdsChange(v ? v.split(',').map(Number).filter(Boolean) : [])}
                uncategorizedValue={null}
                placeholder="Choose categories…"
                ariaLabel="Categories that count as pay"
              />
            </div>
          )}
        </div>
      </header>

      {error && <p className="pc-error" role="alert">{error}</p>}
      {!hasChoice ? (
        <p className="pay-empty">
          Choose the category or subcategory your pay goes into (for example Income › Salary) to see what you received each month.
        </p>
      ) : (
        <div className={loading ? 'budget-page__loading' : undefined} aria-busy={loading}>
          <PayReceivedChart data={data} sources={sources} onOpenMonth={openMonth} />
        </div>
      )}
    </section>
  );
}
