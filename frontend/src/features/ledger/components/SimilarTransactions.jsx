// src/features/ledger/components/SimilarTransactions.jsx
//
// "More like “tesco”" in the transaction panel: the last 12 months' total and monthly
// average, the newest matching transactions (click one to open it), and a link to see
// them all on the Transactions page.
import useSimilarTransactions from '../hooks/useSimilarTransactions';
import { buildLedgerSearch } from '../hooks/useExpenseFilters';
import { formatLedgerDate, formatMoney } from '../utils/ledgerFormat';
import { similarSearchTerm } from '../utils/ruleKeyword';

export default function SimilarTransactions({ expense, onOpen, onSeeAll, todayIso }) {
  const term = similarSearchTerm(expense.description);
  const similar = useSimilarTransactions(term, expense.id, todayIso);

  if (similar.status === 'none') return null;

  const href = `/transactions${buildLedgerSearch({ q: term })}`;
  const headingId = `similar-${expense.id}`;

  return (
    <section className="tx-similar" aria-labelledby={headingId}>
      <h3 id={headingId} className="tx-similar__title">More like “{term}”</h3>

      {similar.status === 'loading' && <p className="tx-similar__muted">Looking…</p>}
      {similar.status === 'error' && <p className="tx-similar__muted">Couldn’t load similar transactions.</p>}

      {similar.status === 'ready' && (
        similar.recent.length === 0 ? (
          <p className="tx-similar__muted">No others yet.</p>
        ) : (
          <>
            <YearSummary similar={similar} isIncome={expense.is_income} />
            <ul className="tx-similar__list">
              {similar.recent.map(e => (
                <li key={e.id}>
                  <button type="button" className="tx-similar__item" onClick={() => onOpen?.(e)}>
                    <span className="tx-similar__date">{formatLedgerDate(e.date).short}</span>
                    <span className="tx-similar__desc" title={e.description}>{e.description}</span>
                    <span className={`tx-similar__amount${e.is_income ? ' tx-similar__amount--income' : ''}`}>
                      {e.is_income ? '+' : ''}{formatMoney(e.amount)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <a
              className="tx-similar__all"
              href={href}
              onClick={(ev) => {
                if (!onSeeAll || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
                ev.preventDefault();
                onSeeAll(term);
              }}
            >
              See all {similar.totalCount} on the Transactions page →
            </a>
          </>
        )
      )}
    </section>
  );
}

function YearSummary({ similar, isIncome }) {
  const total = isIncome ? similar.yearTotals.income : similar.yearTotals.expenses;
  if (!total && similar.yearTransfers > 0) {
    return <p className="tx-similar__muted">Transfers between your accounts, so not counted.</p>;
  }
  if (!similar.yearCount || !total) {
    return <p className="tx-similar__muted">Nothing in the last 12 months.</p>;
  }
  return (
    <dl className="tx-similar__stats">
      <div>
        <dt>{isIncome ? 'Received' : 'Spent'}, last 12 months</dt>
        <dd>{formatMoney(total)}</dd>
      </div>
      <div>
        <dt>Monthly average</dt>
        <dd>{formatMoney(total / 12)}</dd>
      </div>
      <div>
        <dt>Transactions</dt>
        <dd>{similar.yearCount}</dd>
      </div>
    </dl>
  );
}
