// src/features/ledger/components/SplitDetails.jsx
//
// In the transaction panel's view: the parts a transaction is split into and what they pay
// back, and for a purchase, how much of it has been paid back. Links open the other end.
import { formatLedgerDate, formatMoney } from '../utils/ledgerFormat';
import { categoryLabel, paidBackPence, toPence } from '../utils/splits';

function OpenLink({ expense, onOpen }) {
  const text = `${expense.description}, ${formatLedgerDate(expense.date).short}`;
  return onOpen
    ? <button type="button" className="tx-link-btn" onClick={() => onOpen(expense.id)}>{text}</button>
    : <span>{text}</span>;
}

export function SplitParts({ expense, onOpen }) {
  const single = expense.splits.length === 1;
  return (
    <div className="tx-facts__row">
      <dt>{single ? 'Pays back' : 'Split into'}</dt>
      <dd>
        <ul className="tx-parts">
          {expense.splits.map(s => (
            <li key={s.id}>
              {!single && <span className="tx-parts__amount">{formatMoney(s.amount)}</span>}
              <span>
                {!single && categoryLabel(s.category_path)}
                {!single && s.holiday_name && <span className="tx-facts__muted"> · {s.holiday_name}</span>}
                {s.repays && (
                  <span className="tx-parts__link">{!single && 'Pays back '}<OpenLink expense={s.repays} onOpen={onOpen} /></span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}

export function PaidBack({ expense, onOpen }) {
  const paid = paidBackPence(expense);
  if (!paid) return null;
  const left = toPence(expense.amount) - paid;
  return (
    <div className="tx-facts__row">
      <dt>Paid back</dt>
      <dd>
        {left > 0
          ? <>{formatMoney(paid / 100)} of {formatMoney(expense.amount)}<span className="tx-facts__muted"> · cost you {formatMoney(left / 100)}</span></>
          : 'All of it'}
        <ul className="tx-parts">
          {expense.paid_back_by.map((b, i) => (
            <li key={`${b.expense.id}-${i}`}>
              <span className="tx-parts__amount">{formatMoney(b.amount)}</span>
              <OpenLink expense={b.expense} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}
