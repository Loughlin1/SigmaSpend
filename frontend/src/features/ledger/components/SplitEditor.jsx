// src/features/ledger/components/SplitEditor.jsx
//
// The parts of a transaction in the edit form: an amount, category and holiday each, or a
// link to the purchase that part pays back. Before there are any parts it is just the two
// buttons that start one.
import { useState } from 'react';
import CategoryPicker from '../../../components/ui/CategoryPicker/CategoryPicker';
import PurchasePicker from './PurchasePicker';
import { formatLedgerDate, formatMoney, parseLedgerDate } from '../utils/ledgerFormat';
import {
  categoryLabel, splitProblem, startSplit, withNewPart, withPartAmount, withParts, withPayback,
} from '../utils/splits';

const WHOLE = 'whole';

const monthOf = (date) => parseLedgerDate(date)?.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export default function SplitEditor({ form, onChange, categories, holidays, expenseId = null, showErrors = false }) {
  const [picking, setPicking] = useState(null); // the key of the part being linked, or WHOLE
  const parts = form.splits;
  const single = parts.length === 1;
  const problem = splitProblem(form.amount, parts, formatMoney);
  const update = (key, fields) => onChange(withParts(form, parts.map(p => (p.key === key ? { ...p, ...fields } : p))));

  const picker = (key) => (
    <PurchasePicker
      date={form.date}
      amount={key === null ? form.amount : parts.find(p => p.key === key)?.amount}
      expenseId={expenseId}
      parts={parts}
      partKey={key}
      onCancel={() => setPicking(null)}
      onPick={(choice) => { setPicking(null); onChange(withPayback(form, key, choice)); }}
    />
  );

  if (!parts.length) {
    if (picking === WHOLE && form.is_income) return picker(null);
    return (
      <div className="tx-split__start">
        <button type="button" className="tx-link-btn" onClick={() => onChange(startSplit(form))}>
          Split across categories
        </button>
        {form.is_income && (
          <button type="button" className="tx-link-btn" onClick={() => setPicking(WHOLE)}>
            Link to what it pays back
          </button>
        )}
      </div>
    );
  }

  return (
    <fieldset className="tx-field tx-split">
      <legend className="tx-field__label">{single ? 'Pays back' : 'Split into'}</legend>
      {parts.map((p, i) => {
        const n = i + 1;
        return (
          <div key={p.key} className="tx-split__part" role="group" aria-label={single ? 'Payback' : `Part ${n}`}>
            {!single && (
              <div className="tx-split__top">
                <span className="tx-split__pound" aria-hidden="true">£</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={p.amount}
                  aria-label={`Part ${n} amount (£)`}
                  onChange={e => onChange(withPartAmount(form, p.key, e.target.value))}
                />
                <button
                  type="button"
                  className="tx-split__remove"
                  aria-label={`Remove part ${n}`}
                  title="Remove this part"
                  onClick={() => onChange(withParts(form, parts.filter(x => x.key !== p.key)))}
                >×</button>
              </div>
            )}
            {p.repays ? (
              <div className="tx-split__link">
                <div>
                  <strong>{single ? '' : 'Pays back '}{p.repays.description}</strong>
                  <span className="tx-field__hint">
                    {formatMoney(p.repays.amount)} on {formatLedgerDate(p.repays.date).short}. Counts
                    in {monthOf(p.repays.date)} under {categoryLabel(p.categoryPath)}.
                  </span>
                </div>
                <button type="button" className="tx-link-btn" onClick={() => update(p.key, { repays: null })}>Unlink</button>
              </div>
            ) : picking === p.key && form.is_income ? picker(p.key) : (
              <>
                <CategoryPicker
                  categories={categories}
                  value={p.category_id}
                  onChange={(v) => update(p.key, { category_id: v })}
                  ariaLabel={`Part ${n} category`}
                  placeholder="Uncategorised"
                  className="tx-picker"
                />
                {holidays.length > 0 && (
                  <select
                    value={p.holiday_id}
                    aria-label={`Part ${n} holiday`}
                    onChange={e => update(p.key, { holiday_id: e.target.value })}
                  >
                    <option value="">No holiday</option>
                    {holidays.map(h => <option key={h.id} value={h.id}>{h.flag || '✈️'} {h.name}</option>)}
                  </select>
                )}
                {form.is_income && (
                  <button type="button" className="tx-link-btn tx-split__link-btn" onClick={() => setPicking(p.key)}>
                    Link to what it pays back
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
      <div className="tx-split__foot">
        <button type="button" className="tx-link-btn" onClick={() => onChange(withNewPart(form))}>
          {single ? 'Split it' : 'Add a part'}
        </button>
        {!single && (
          <span className={problem && showErrors ? 'tx-field__error' : 'tx-field__hint'} role="status">
            {problem || `Adds up to ${formatMoney(form.amount)}`}
          </span>
        )}
      </div>
    </fieldset>
  );
}
