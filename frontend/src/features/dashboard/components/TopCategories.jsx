// src/features/dashboard/components/TopCategories.jsx
// Where the month's money went: the biggest parent categories, each linking to its
// transactions for that month.
import { Link } from 'react-router';
import { transactionsUrl } from '../../../app/navigation';
import { formatGBP } from '../utils/dashboard';

export default function TopCategories({ breakdown, range, monthName, iconFor }) {
  const { items, other } = breakdown;
  if (!items.length) {
    return <p className="dash-empty">No spending in {monthName}.</p>;
  }
  const max = items[0].amount;

  return (
    <>
      <ul className="top-cats">
        {items.map(c => (
          <li key={c.name}>
            <Link className="top-cats__row" to={transactionsUrl({ category: c.name, ...range, is_income: false })}>
              <span className="top-cats__name">
                <span aria-hidden="true">{iconFor(c.name)} </span>{c.name}
              </span>
              <span className="top-cats__amount">{formatGBP(c.amount)}</span>
              <span className="top-cats__bar" aria-hidden="true">
                <span className="top-cats__fill" style={{ width: `${Math.max(2, (c.amount / max) * 100)}%` }} />
              </span>
              <span className="top-cats__share">{Math.round(c.share * 100)}%</span>
            </Link>
          </li>
        ))}
      </ul>
      {other.count > 0 && (
        <Link className="dash-card__footer-link" to={transactionsUrl({ ...range, is_income: false })}>
          + {other.count} more {other.count === 1 ? 'category' : 'categories'} ({formatGBP(other.amount)})
        </Link>
      )}
    </>
  );
}
