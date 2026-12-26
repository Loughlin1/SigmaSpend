// Add or edit a pay change: the pay from a month until the next change.
import { useId, useState } from 'react';
import FormDialog from '../../../components/ui/FormDialog';
import { isMonthKey, monthLabel } from '../../dashboard/utils/dashboard';

const MONEY = /^\d*\.?\d{0,2}$/;
const toText = (v) => (v === null || v === undefined ? '' : String(v));

function validate(form, { editing, existingMonths }) {
  if (!isMonthKey(form.month)) return 'Choose the month this pay starts.';
  if (form.net.trim() === '' || !MONEY.test(form.net.trim())) return 'Enter your take-home pay, e.g. 3000.';
  if (form.gross.trim() !== '' && !MONEY.test(form.gross.trim())) return 'Pay before tax should be an amount, e.g. 4200.';
  const hours = form.hours.trim();
  if (hours !== '' && (!/^\d*\.?\d*$/.test(hours) || Number(hours) <= 0 || Number(hours) > 744)) {
    return 'Hours a month should be between 0 and 744.';
  }
  if (!editing && existingMonths.includes(form.month)) {
    return `You already have a pay change from ${monthLabel(form.month)}. Edit that one instead.`;
  }
  return null;
}

export default function PayChangeDialog({ period, initial, defaultMonth, existingMonths = [], onSave, onClose }) {
  const editing = Boolean(period);
  const start = period ?? initial ?? {};
  const [form, setForm] = useState({
    month: period?.month ?? defaultMonth,
    net: toText(start.monthly_net_income),
    gross: toText(start.monthly_gross_income),
    hours: toText(start.monthly_hours),
  });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const ids = { month: useId(), net: useId(), gross: useId(), hours: useId() };
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  const submit = async () => {
    const problem = validate(form, { editing, existingMonths });
    if (problem) { setError(problem); return; }
    setSaving(true);
    const ok = await onSave({
      monthly_net_income: Number(form.net),
      monthly_gross_income: form.gross.trim() === '' ? null : Number(form.gross),
      monthly_hours: form.hours.trim() === '' ? null : Number(form.hours),
    }, form.month);
    setSaving(false);
    if (ok) onClose();
    else setError('Couldn’t save this pay change. Try again.');
  };

  return (
    <FormDialog
      title={editing ? `Pay from ${monthLabel(period.month)}` : 'Add a pay change'}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={editing ? 'Save' : 'Add pay change'}
      saving={saving}
      error={error}
    >
      <p className="pay-dialog__intro">
        This pay applies from the month you choose until your next pay change. Earlier months keep their pay.
      </p>
      <div className="import-dialog__field">
        <label htmlFor={ids.month} className="import-dialog__label">Starts in</label>
        <input id={ids.month} className="import-dialog__control" type="month" value={form.month} onChange={set('month')} disabled={editing} />
      </div>
      <div className="import-dialog__field">
        <label htmlFor={ids.net} className="import-dialog__label">Take-home pay a month (£)</label>
        <input id={ids.net} className="import-dialog__control" type="text" inputMode="decimal" autoComplete="off" value={form.net} onChange={set('net')} placeholder="e.g. 3000" aria-describedby={`${ids.net}-hint`} />
        <p id={`${ids.net}-hint`} className="pay-dialog__hint">
          After tax. With more than one job, add them together. Leave out interest, rent and other
          income that doesn’t depend on your hours, so hourly pay on Purchase check stays right.
        </p>
      </div>
      <div className="import-dialog__field">
        <label htmlFor={ids.gross} className="import-dialog__label">Pay before tax a month (£, optional)</label>
        <input id={ids.gross} className="import-dialog__control" type="text" inputMode="decimal" autoComplete="off" value={form.gross} onChange={set('gross')} placeholder="e.g. 4200" />
      </div>
      <div className="import-dialog__field">
        <label htmlFor={ids.hours} className="import-dialog__label">Hours worked a month (optional)</label>
        <input id={ids.hours} className="import-dialog__control" type="text" inputMode="decimal" autoComplete="off" value={form.hours} onChange={set('hours')} placeholder="e.g. 162" />
      </div>
    </FormDialog>
  );
}
