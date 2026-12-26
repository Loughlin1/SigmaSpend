// src/features/ledger/components/PurchasePicker.jsx
//
// Finds the purchase a payback is for. Starts with the latest spending before the payback;
// searching looks through everything.
import { useEffect, useId, useState } from 'react';
import { expenseApi } from '../../../api/client';
import { formatLedgerDate, formatMoney } from '../utils/ledgerFormat';
import { categoryLabel, paybackChoices } from '../utils/splits';

const LIMIT = 20;

export default function PurchasePicker({ date, expenseId, parts, partKey, onPick, onCancel }) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState(null); // { key, items, error }
  const term = query.trim();
  const key = `${term}|${date}`;

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      expenseApi.getAll({
        is_income: false, limit: LIMIT, skip: 0, sort_date: 'desc',
        ...(term ? { q: term } : date ? { end_date: date } : {}),
      })
        .then(res => { if (!cancelled) setResult({ key, items: res.items ?? [] }); })
        .catch(() => { if (!cancelled) setResult({ key, items: [], error: true }); });
    }, term ? 250 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [term, date, key]);

  const ready = result?.key === key;
  const choices = ready ? paybackChoices(result.items, { expenseId, parts, key: partKey }) : [];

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
        <p className="tx-field__hint">{term ? `Nothing left to pay back matches “${term}”.` : 'No purchases before this date.'}</p>
      )}
      {choices.length > 0 && (
        <ul className="tx-payback__list" aria-label="Purchases">
          {choices.map(c => (
            <li key={c.id}>
              <button type="button" className="tx-payback__item" onClick={() => onPick(c)}>
                <span className="tx-payback__name">{c.purchase.description}</span>
                <span className="tx-payback__amount">{formatMoney(c.amount)}</span>
                <span className="tx-payback__meta">
                  {formatLedgerDate(c.purchase.date).short} · {categoryLabel(c.categoryPath)}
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
