// Update balances: one date, and a balance for each open account (like a row in a
// spreadsheet). New entries start from each account's latest balance; editing a date shows
// what was entered that day. Leave an account blank to skip it; its last balance carries on.
import { useId, useState } from 'react';
import FormDialog from '../../../components/ui/FormDialog';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { dayLabel, KIND_LABELS } from '../investmentMath';

const MONEY = /^\d*\.?\d{0,2}$/;
// "10727.3" → "10727.30"; whole pounds stay "9000".
const toText = (v) => {
  if (v === null || v === undefined) return '';
  const n = Number(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};
const clean = (v) => v.trim().replace(/[£,\s]/g, '');

export default function BalanceDialog({ accounts, entry, today, existingDates = [], onSave, onClose }) {
  const editing = Boolean(entry);
  // Editing shows every account entered that day, closed or not; a new entry, the open ones.
  const shown = editing
    ? accounts.filter(a => !a.is_closed || entry.entered[a.id] !== undefined)
    : accounts.filter(a => !a.is_closed);
  const [date, setDate] = useState(entry?.date ?? today);
  const [values, setValues] = useState(() => Object.fromEntries(shown.map(a => [
    a.id, toText(editing ? entry.entered[a.id] : a.balance),
  ])));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const dateId = useId();
  const baseId = useId();

  const total = shown.reduce((s, a) => {
    const v = clean(values[a.id] ?? '');
    return s + (v !== '' && MONEY.test(v) ? Number(v) : 0);
  }, 0);

  const submit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError('Choose the date of these balances.'); return; }
    if (date > today) { setError('Balances can’t be dated in the future.'); return; }
    if (!editing && existingDates.includes(date)) {
      setError(`You already have balances for ${dayLabel(date)}. Edit that date instead.`); return;
    }
    const bad = shown.find(a => { const v = clean(values[a.id] ?? ''); return v !== '' && !MONEY.test(v); });
    if (bad) { setError(`${bad.name}: enter an amount, e.g. 12500.`); return; }
    const balances = shown
      .map(a => ({ account_id: a.id, value: clean(values[a.id] ?? '') }))
      // A new entry sends only the filled-in accounts; an edit also clears ones emptied.
      .filter(b => b.value !== '' || (editing && entry.entered[b.account_id] !== undefined))
      .map(b => ({ account_id: b.account_id, balance: b.value === '' ? null : Number(b.value) }));
    if (balances.length === 0) { setError('Enter a balance for at least one account.'); return; }
    setSaving(true);
    const ok = await onSave(date, balances);
    setSaving(false);
    if (ok) onClose();
    else setError('Couldn’t save these balances. Try again.');
  };

  return (
    <FormDialog
      title={editing ? `Balances on ${dayLabel(entry.date)}` : 'Update balances'}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={editing ? 'Save' : 'Save balances'}
      saving={saving}
      error={error}
      className="inv-balance-dialog"
    >
      <p className="pay-dialog__intro">
        {editing
          ? 'The balances entered on this date. Clear one to remove it; that account then keeps its balance from before.'
          : 'What each account is worth today. Each starts at its last balance: change the ones that moved, and clear any you didn’t check.'}
      </p>
      <div className="import-dialog__field">
        <label htmlFor={dateId} className="import-dialog__label">Date</label>
        <input id={dateId} className="import-dialog__control" type="date" value={date} max={today} onChange={e => setDate(e.target.value)} disabled={editing} />
      </div>
      <div className="inv-balance-list">
        {shown.map((a, i) => (
          <div key={a.id} className="inv-balance-row">
            <label htmlFor={`${baseId}-${i}`} className="inv-balance-row__label">
              {a.name}
              <span className="inv-note">{[a.provider, KIND_LABELS[a.kind]].filter(Boolean).join(' · ')}</span>
            </label>
            <span className="money-input inv-balance-row__input">
              <span className="money-input__prefix" aria-hidden="true">£</span>
              <input
                id={`${baseId}-${i}`}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={values[a.id] ?? ''}
                onChange={e => setValues(v => ({ ...v, [a.id]: e.target.value }))}
                placeholder="Not checked"
              />
            </span>
          </div>
        ))}
        <div className="inv-balance-row inv-balance-row--total">
          <span>Total entered</span>
          <strong>{formatGBP(total, { decimals: 2 })}</strong>
        </div>
      </div>
    </FormDialog>
  );
}
