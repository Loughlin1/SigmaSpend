// src/features/dashboard/components/RecentTransactions.jsx
import { getCategoryDisplay } from '../../../utils/formatters';
import { formatGBP } from '../utils/dashboard';

// The API sends dates as "DD/MM/YYYY"; accept ISO "YYYY-MM-DD" too.
function shortDate(value) {
  const s = String(value ?? '');
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  let date = m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
  if (!date && (m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) date = new Date(+m[1], +m[2] - 1, +m[3]);
  return date ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : s;
}

export default function RecentTransactions({ items, categories, accountNameMap, error }) {
  if (error) return <p className="dash-empty">Couldn’t load recent transactions.</p>;
  if (!items.length) return <p className="dash-empty">No transactions yet. Import a statement to get started.</p>;

  return (
    <ul className="recent-tx">
      {items.map(tx => {
        const splits = tx.splits ?? [];
        const cat = splits.length > 1
          ? { icon: '✂️', name: `Split in ${splits.length}` }
          : getCategoryDisplay(splits.length ? splits[0].category_id : tx.category_id, categories);
        const account = accountNameMap?.[tx.account_id];
        return (
          <li key={tx.id} className="recent-tx__row">
            <span className="recent-tx__date">{shortDate(tx.date)}</span>
            <span className="recent-tx__main">
              <span className="recent-tx__desc">{tx.description}</span>
              <span className="recent-tx__meta">
                {cat.icon} {cat.name}{account ? ` · ${account}` : ''}
              </span>
            </span>
            <span className={`recent-tx__amount${tx.is_income ? ' recent-tx__amount--income' : ''}`}>
              {tx.is_income ? '+' : ''}{formatGBP(tx.amount, { decimals: 2 })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
