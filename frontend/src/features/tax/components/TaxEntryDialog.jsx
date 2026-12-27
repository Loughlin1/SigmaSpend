// Add or edit a figure typed in by hand: interest, income, or a capital gain.
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import FormDialog, { DialogField } from '../../../components/ui/FormDialog';
import { investmentsApi } from '../../../api/client';
import { errorText } from '../../pay/payslipUtils';
import {
  INCOME_KINDS, RATE_CHANGE_YEAR, canBeTaxFree, entryPayload, hasExpenses, newForm, validateEntry,
} from '../taxUtils';

const WORDS = {
  interest: { thing: 'interest', name: 'Account', example: 'e.g. an account you don’t import' },
  capital_gains: { thing: 'capital gain' },
  income: { thing: 'income', name: 'Where it came from' },
};

export default function TaxEntryDialog({ kind, entry, startYear, taxYear, onSave, onClose }) {
  const id = useId();
  const [form, setForm] = useState(() => newForm(kind, entry));
  const [accounts, setAccounts] = useState(null);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const gain = form.kind === 'capital_gains';
  const words = WORDS[form.kind] ?? WORDS.income;
  const income = INCOME_KINDS.find(k => k.key === form.kind);

  useEffect(() => {
    if (!gain) return undefined;
    let current = true;
    investmentsApi.accounts()
      .then(rows => { if (current) setAccounts(rows.filter(a => a.kind === 'investments')); })
      .catch(() => { if (current) setError('Couldn’t load your investment accounts. Close this and try again.'); });
    return () => { current = false; };
  }, [gain]);

  const change = (key, value) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };

  const submit = async () => {
    const found = validateEntry(form);
    setErrors(found);
    if (Object.keys(found).length) { setError('Check the highlighted fields.'); return; }
    setSaving(true);
    setError(null);
    try {
      await onSave(entryPayload(form), entry?.id);
      onClose();
    } catch (err) {
      setError(errorText(err, 'Couldn’t save this. Try again.'));
      setSaving(false);
    }
  };

  const control = (key) => ({
    id: `${id}-${key}`,
    className: `import-dialog__control${errors[key] ? ' import-dialog__control--invalid' : ''}`,
    value: form[key],
    onChange: e => change(key, e.target.value),
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': errors[key] ? `${id}-${key}-err` : undefined,
  });
  const check = (key, label) => (
    <label className="import-dialog__check">
      <input type="checkbox" checked={form[key]} onChange={e => change(key, e.target.checked)} />
      <span>{label}</span>
    </label>
  );

  return (
    <FormDialog title={`${entry ? 'Edit' : 'Add'} ${words.thing}, ${taxYear}`} onClose={onClose} onSubmit={submit} saving={saving} error={error}>
      {income && (
        <DialogField id={`${id}-kind`} label="Type of income">
          <select {...control('kind')}>
            {INCOME_KINDS.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
        </DialogField>
      )}
      {gain ? (
        <DialogField id={`${id}-account_id`} label="Investment account" error={errors.account_id}>
          <select {...control('account_id')} disabled={!accounts?.length}>
            <option value="">Choose an account…</option>
            {(accounts ?? []).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          {accounts?.length === 0 && (
            <span className="import-dialog__hint">Add your investment account on the <Link to="/investments">Investments page</Link> first.</span>
          )}
        </DialogField>
      ) : (
        <DialogField id={`${id}-name`} label={words.name} error={errors.name}>
          <input type="text" autoComplete="off" maxLength={120} placeholder={income?.example ?? words.example} {...control('name')} />
        </DialogField>
      )}
      <DialogField id={`${id}-amount`} label={`${gain ? 'Capital gain' : 'Amount'} (£)`} error={errors.amount}
        hint={gain ? 'Your profit after what they cost and any fees. For a loss, start with a minus.'
          : hasExpenses(form.kind) ? 'Everything you were paid, before expenses.' : 'The total for the tax year, before any tax.'}>
        <input type="text" inputMode="decimal" autoComplete="off" {...control('amount')} />
      </DialogField>
      {hasExpenses(form.kind) && (
        <DialogField id={`${id}-expenses`} label="Expenses (£, optional)" error={errors.expenses}
          hint="The estimate takes off your expenses or the £1,000 allowance, whichever is more.">
          <input type="text" inputMode="decimal" autoComplete="off" {...control('expenses')} />
        </DialogField>
      )}
      {gain && startYear === RATE_CHANGE_YEAR && check('before_rate_change', 'Sold before 30 October 2024, when the tax rates went up')}
      {canBeTaxFree(form.kind) && check('tax_free', 'Tax-free (in an ISA, for example)')}
    </FormDialog>
  );
}
