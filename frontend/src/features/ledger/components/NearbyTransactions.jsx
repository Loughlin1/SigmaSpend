// src/features/ledger/components/NearbyTransactions.jsx
//
// "Around this date" in the transaction panel: what else happened in the days before and
// after, to help work out what a transaction was. For money in that isn't linked yet,
// spending of the same amount or twice it is marked, as it may be what is being paid back.
import { useId, useState } from 'react';
import useNearbyTransactions from '../hooks/useNearbyTransactions';
import { formatLedgerDate, formatMoney } from '../utils/ledgerFormat';
import { amountMatch, categoryLabel, MATCH_LABELS, paidBackPence, toPence } from '../utils/splits';

const DAY_STEPS = [3, 7, 14];

export default function NearbyTransactions({ expense, accountNameMap = {}, onOpen }) {
  const headingId = useId();
  const [step, setStep] = useState(0);
  const days = DAY_STEPS[step];
  const nearby = useNearbyTransactions(expense.date, days);

  const wanted = expense.is_income && !expense.splits?.length ? toPence(expense.amount) : 0;
  const manyAccounts = Object.keys(accountNameMap).length > 1;
  const byDay = [];
  nearby.items.forEach(e => {
    const last = byDay.at(-1);
    if (last?.date === e.date) last.items.push(e);
    else byDay.push({ date: e.date, items: [e] });
  });

  const details = (e) => {
    const category = (e.splits?.length ?? 0) > 1 ? 'Split' : categoryLabel(e.category_metadata?.full_path);
    const account = manyAccounts && accountNameMap[e.account_id];
    const match = e.is_income ? null : amountMatch(toPence(e.amount), wanted, toPence(e.amount) - paidBackPence(e));
    return (
      <>
        <span className="tx-nearby__desc" title={e.description}>{e.description}</span>
        <span className={`tx-similar__amount${e.is_income ? ' tx-similar__amount--income' : ''}`}>
          {e.is_income ? '+' : ''}{formatMoney(e.amount)}
        </span>
        <span className="tx-nearby__meta">
          {category}{account ? ` · ${account}` : ''}
          {match && <span className="tx-match">{MATCH_LABELS[match]}</span>}
        </span>
      </>
    );
  };

  return (
    <section className="tx-similar" aria-labelledby={headingId}>
      <h3 id={headingId} className="tx-similar__title">Around this date</h3>
      {nearby.error && <p className="tx-similar__muted" role="alert">Couldn’t load the days around this.</p>}
      {nearby.loading && !nearby.items.length && <p className="tx-similar__muted">Looking…</p>}
      {!nearby.loading && !nearby.error && !nearby.items.some(e => e.id !== expense.id) && (
        <p className="tx-similar__muted">Nothing else within {days} days.</p>
      )}
      {byDay.map(({ date, items }) => (
        <div key={date} className="tx-nearby__day">
          <h4 className="tx-nearby__date">{formatLedgerDate(date).short}</h4>
          <ul className="tx-similar__list">
            {items.map(e => (
              <li key={e.id} aria-current={e.id === expense.id ? 'true' : undefined}>
                {onOpen && e.id !== expense.id ? (
                  <button type="button" className="tx-similar__item tx-nearby__item" onClick={() => onOpen(e)}>{details(e)}</button>
                ) : (
                  <div className={`tx-nearby__item${e.id === expense.id ? ' tx-nearby__item--current' : ''}`}>{details(e)}</div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {step < DAY_STEPS.length - 1 && (
        <button type="button" className="tx-link-btn tx-nearby__more" disabled={nearby.loading} onClick={() => setStep(step + 1)}>
          Show {DAY_STEPS[step + 1]} days either side
        </button>
      )}
    </section>
  );
}
