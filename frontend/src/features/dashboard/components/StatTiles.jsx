// src/features/dashboard/components/StatTiles.jsx
// The month's headline numbers. Each tile links to the transactions behind it (Saved links to
// the Budget page, which lists each savings category).
import { Link } from 'react-router';
import { transactionsUrl } from '../../../app/navigation';
import { formatGBP, percentChange } from '../utils/dashboard';

function SpendChange({ current, previous, previousLabel }) {
  const change = percentChange(current, previous);
  if (change === null) return <span>Nothing spent in {previousLabel}</span>;
  const rounded = Math.round(Math.abs(change));
  if (rounded === 0) return <span>About the same as {previousLabel}</span>;
  return (
    <span>
      <span aria-hidden="true">{change > 0 ? '▲' : '▼'} </span>
      {rounded}% {change > 0 ? 'more' : 'less'} than {previousLabel}
    </span>
  );
}

export default function StatTiles({ totals, previous, previousLabel, range, month, uncategorisedCount }) {
  const net = totals.net;
  return (
    <div className="stat-tiles">
      <Link className="stat-tile" to={transactionsUrl({ ...range, is_income: false })}>
        <span className="stat-tile__label">Spent</span>
        <span className="stat-tile__value">{formatGBP(totals.expenses)}</span>
        <span className="stat-tile__meta">
          <SpendChange current={totals.expenses} previous={previous.expenses} previousLabel={previousLabel} />
        </span>
      </Link>

      <Link className="stat-tile" to={transactionsUrl({ ...range, is_income: true })}>
        <span className="stat-tile__label">Income</span>
        <span className="stat-tile__value">{formatGBP(totals.income)}</span>
        <span className="stat-tile__meta">{formatGBP(previous.income)} in {previousLabel}</span>
      </Link>

      <Link className="stat-tile" to={`/budget?month=${month}`}>
        <span className="stat-tile__label">Saved</span>
        <span className="stat-tile__value">{formatGBP(totals.saved)}</span>
        <span className="stat-tile__meta">
          {totals.saved < 0 ? 'More taken out than put in' : `${formatGBP(previous.saved)} in ${previousLabel}`}
        </span>
      </Link>

      <Link className="stat-tile" to={transactionsUrl(range)}>
        <span className="stat-tile__label">Net</span>
        <span className="stat-tile__value">{formatGBP(net, { signed: true })}</span>
        <span className="stat-tile__meta">
          {net > 0 ? 'Left after spending' : net < 0 ? 'Spent more than came in' : 'Broke even'}
        </span>
      </Link>

      <Link
        className={`stat-tile${uncategorisedCount ? ' stat-tile--attention' : ''}`}
        to={transactionsUrl({ category: 'Uncategorized' })}
      >
        <span className="stat-tile__label">Uncategorised</span>
        <span className="stat-tile__value">{uncategorisedCount ?? '—'}</span>
        <span className="stat-tile__meta">
          {uncategorisedCount === null
            ? 'Couldn’t check'
            : uncategorisedCount > 0
              ? <><span aria-hidden="true">⚠ </span>Need a category (all time)</>
              : <><span aria-hidden="true">✓ </span>All caught up</>}
        </span>
      </Link>
    </div>
  );
}
