// src/features/ledger/components/PurchasePicker.jsx
//
// Finds the purchase a payback is for. Starts with the spending nearest the payback's date,
// including the week after it, as a card payment can reach the statement later than the
// money for it. Purchases of exactly the same amount, or twice it, are marked and come
// first. Searching looks through everything, in the same order.
import { useEffect, useId, useState } from 'react';
import { expenseApi } from '../../../api/client';
import { addDays, formatLedgerDate, formatMoney } from '../utils/ledgerFormat';
import { categoryLabel, likeliestFirst, MATCH_DAYS, MATCH_LABELS, paybackChoices, toPence, withMatches } from '../utils/splits';

const LIMIT = 20;
const DAYS_AFTER = 7;

/**
 * The requests that fill the list: the nearest purchases before and after the date, and any
 * of a matching amount. Without a search term, only the week after is worth offering.
 */
function searchesFor(date, pence, term) {
  const q = term ? { q: term } : {};
  if (!date) return [{ ...q, sort_date: 'desc' }];
  const end_date = addDays(date, term ? MATCH_DAYS : DAYS_AFTER);
  const costing = (amount) => ({
    ...q, start_date: addDays(date, -MATCH_DAYS), end_date, sort_date: 'desc',
    min_amount: (amount - 0.5) / 100, max_amount: (amount + 0.5) / 100, // amounts are stored as floats
  });
  return [
    { ...q, end_date: date, sort_date: 'desc' },
    { ...q, start_date: addDays(date, 1), ...(term ? {} : { end_date }), sort_date: 'asc' },
    ...(pence > 0 ? [costing(pence), costing(pence * 2)] : []),
  ];
}

export default function PurchasePicker({ date, amount, expenseId, parts, partKey, onPick, onCancel }) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState(null); // { key, items, error }
  const term = query.trim();
  const pence = toPence(amount);
  const key = `${term}|${date}|${pence}`;

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      Promise.all(searchesFor(date, pence, term).map(s => expenseApi.getAll({ is_income: false, limit: LIMIT, skip: 0, ...s })))
        .then(pages => {
          if (cancelled) return;
          const byId = new Map(pages.flatMap(p => p.items ?? []).map(e => [e.id, e]));
          setResult({ key, items: [...byId.values()] });
        })
        .catch(() => { if (!cancelled) setResult({ key, items: [], error: true }); });
    }, term ? 250 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [term, date, pence, key]);

  const ready = result?.key === key;
  const choices = ready
    ? likeliestFirst(withMatches(paybackChoices(result.items, { expenseId, parts, key: partKey }), pence), date)
    : [];

  return (
    <div
      className="tx-payback"
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.nativeEvent.stopImmediatePropagation(); onCancel(); }
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); // don't save the form
      }}
    >
      <div className="tx-payback__head">
        <label className="tx-field__label" htmlFor={id}>Which purchase is this for?</label>
        <button type="button" className="tx-link-btn" onClick={onCancel}>Cancel</button>
      </div>
      <input id={id} type="text" autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Search your spending" />
      {!ready && <p className="tx-field__hint">Looking…</p>}
      {ready && result.error && <p className="tx-field__error" role="alert">Couldn’t load your purchases.</p>}
      {ready && !result.error && !choices.length && (
        <p className="tx-field__hint">{term ? `Nothing left to pay back matches “${term}”.` : 'No purchases around this date.'}</p>
      )}
      {choices.length > 0 && (
        <ul className="tx-payback__list" aria-label="Purchases">
          {choices.map(c => (
            <li key={c.id}>
              <button type="button" className={`tx-payback__item${c.match ? ' tx-payback__item--match' : ''}`} onClick={() => onPick(c)}>
                <span className="tx-payback__name">{c.purchase.description}</span>
                <span className="tx-payback__amount">{formatMoney(c.amount)}</span>
                <span className="tx-payback__meta">
                  {formatLedgerDate(c.purchase.date).short} · {categoryLabel(c.categoryPath)}
                  {c.match && <span className="tx-match">{MATCH_LABELS[c.match]}</span>}
                </span>
                {c.leftPence < Math.round(c.amount * 100) && (
                  <span className="tx-payback__left">{formatMoney(c.leftPence / 100)} left</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
