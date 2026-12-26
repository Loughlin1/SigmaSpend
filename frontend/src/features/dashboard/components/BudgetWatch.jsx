// src/features/dashboard/components/BudgetWatch.jsx
// The month's budgets, closest to (or furthest over) their limit first. State is shown
// with an icon and words as well as colour.
import { Link } from 'react-router';
import { formatGBP } from '../utils/dashboard';

const BUDGET_LIMIT = 5;

const STATUS_TEXT = {
  over: (b) => <><span aria-hidden="true">⚠ </span>{formatGBP(b.spent - b.limit)} over</>,
  near: (b) => <><span aria-hidden="true">● </span>{formatGBP(b.limit - b.spent)} left</>,
  ok: (b) => <>{formatGBP(b.limit - b.spent)} left</>,
};

// A savings budget is a target to reach, so passing it is good news.
const savingText = (b) => (b.spent >= b.limit
  ? <><span aria-hidden="true">✓ </span>Target reached</>
  : <>{formatGBP(b.limit - b.spent)} to go</>);

export default function BudgetWatch({ items }) {
  if (!items.length) {
    return (
      <p className="dash-empty">
        No budgets set yet. <Link to="/budget">Set some on the Budget page</Link> to track them here.
      </p>
    );
  }
  const shown = items.slice(0, BUDGET_LIMIT);
  const overCount = items.filter(b => b.status === 'over' && !b.isSaving).length;

  return (
    <>
      {overCount > 0 && (
        <p className="budget-watch__summary">
          <span aria-hidden="true">⚠ </span>{overCount} of {items.length} budgets over this month
        </p>
      )}
      <ul className="budget-watch">
        {shown.map(b => (
          <li key={b.categoryId} className={`budget-watch__item budget-watch__item--${b.isSaving ? 'ok' : b.status}`}>
            <div className="budget-watch__top">
              <span className="budget-watch__name">
                {b.name}
                {b.period === 'yearly' && <span className="budget-watch__note"> · yearly ÷ 12</span>}
              </span>
              <span className="budget-watch__figures">{formatGBP(b.spent)} of {formatGBP(b.limit)}</span>
            </div>
            <div
              className="budget-watch__track"
              role="progressbar"
              aria-label={b.isSaving ? `${b.name} saved towards target` : `${b.name} budget used`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.max(0, Math.round(b.ratio * 100))}
            >
              <span className="budget-watch__fill" style={{ width: `${Math.max(0, Math.min(100, b.ratio * 100))}%` }} />
            </div>
            <span className="budget-watch__status">{b.isSaving ? savingText(b) : STATUS_TEXT[b.status](b)}</span>
          </li>
        ))}
      </ul>
      {items.length > shown.length && (
        <Link className="dash-card__footer-link" to="/budget">+ {items.length - shown.length} more budgets</Link>
      )}
    </>
  );
}
