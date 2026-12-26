// Add a bank account, or edit one: its name, bank, how its statements are laid out
// and which columns hold what.
import { useId, useState } from 'react';
import FormDialog, { DialogField } from '../../../components/ui/FormDialog';
import { controlProps } from '../../../components/ui/dialogControl';
import useBanks from '../hooks/useBanks';
import { accountsApi } from '../../../api/client';
import { LAYOUTS } from '../accountLayouts';

const fromAccount = (a) => {
  const m = a?.mappings ?? {};
  return {
    account_name: a?.account_name ?? '',
    bank_name: a?.bank_name ?? '',
    amount_style: a?.amount_style ?? 'single_column',
    invert_amounts: !!a?.invert_amounts,
    is_savings: !!a?.is_savings,
    date_column: m.date_column ?? 'Date',
    description_column: m.description_column ?? 'Description',
    amount_column: m.amount_column ?? 'Amount',
    amount_out_column: m.amount_out_column ?? 'Debit',
    amount_in_column: m.amount_in_column ?? 'Credit',
    pdf_regex: m.pdf_regex ?? '',
    pdf_header_bypass: m.pdf_header_bypass ?? '',
  };
};

const detailOf = (err, fallback) => {
  const detail = err?.response?.data?.detail;
  if (Array.isArray(detail)) return detail.map(e => `${e.loc?.slice(-1)[0]}: ${e.msg}`).join(' · ');
  return detail || fallback;
};

export default function AccountDialog({ account, onSaved, onClose }) {
  const editing = !!account;
  const { banks, loading: banksLoading } = useBanks();
  const [form, setForm] = useState(() => fromAccount(account));
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [advancedOpen] = useState(() => !!(account?.mappings?.pdf_regex || account?.mappings?.pdf_header_bypass));
  const id = useId();
  const ids = (name) => `${id}-${name}`;

  const set = (field, value) => setForm(f => ({ ...f, [field]: value }));

  // Picking a bank fills in its usual layout and column names, where we know them.
  const pickBank = (name) => {
    const profile = banks.find(b => b.name === name);
    setForm(f => {
      const next = { ...f, bank_name: name };
      if (!profile) return next;
      if (profile.default_amount_style) next.amount_style = profile.default_amount_style;
      if (profile.default_invert_amounts != null) next.invert_amounts = profile.default_invert_amounts;
      Object.entries(profile.default_mappings ?? {}).forEach(([k, v]) => { if (k in next && v) next[k] = v; });
      return next;
    });
  };

  const split = form.amount_style === 'split_columns';
  const blank = (field) => !form[field].trim();
  const errors = {
    account_name: blank('account_name') && 'Give the account a name',
    bank_name: !form.bank_name && 'Choose the bank',
    date_column: blank('date_column') && 'Enter the date column’s heading',
    description_column: blank('description_column') && 'Enter the description column’s heading',
    amount_column: !split && blank('amount_column') && 'Enter the amount column’s heading',
    amount_out_column: split && blank('amount_out_column') && 'Enter the money out column’s heading',
    amount_in_column: split && blank('amount_in_column') && 'Enter the money in column’s heading',
  };
  const shown = (field) => (touched && errors[field]) || null;

  const save = async () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;

    // Keep any mapping keys this dialog doesn't show; replace the ones it does.
    const mappings = { ...(account?.mappings ?? {}) };
    ['amount_column', 'amount_in_column', 'amount_out_column', 'pdf_regex', 'pdf_header_bypass'].forEach(k => delete mappings[k]);
    mappings.date_column = form.date_column.trim();
    mappings.description_column = form.description_column.trim();
    if (split) {
      mappings.amount_out_column = form.amount_out_column.trim();
      mappings.amount_in_column = form.amount_in_column.trim();
    } else {
      mappings.amount_column = form.amount_column.trim();
    }
    if (form.pdf_regex.trim()) mappings.pdf_regex = form.pdf_regex.trim();
    if (form.pdf_header_bypass.trim()) mappings.pdf_header_bypass = form.pdf_header_bypass.trim();

    const payload = {
      account_name: form.account_name.trim(),
      bank_name: form.bank_name,
      amount_style: form.amount_style,
      invert_amounts: form.invert_amounts,
      is_savings: form.is_savings,
      mappings,
    };

    setSaving(true);
    setSaveError(null);
    try {
      if (editing) await accountsApi.updateAccount(account.account_id, payload);
      else await accountsApi.createAccount(payload);
      await onSaved(payload);
    } catch (err) {
      setSaveError(detailOf(err, 'Couldn’t save the account. Check the backend is running, then try again.'));
      setSaving(false);
    }
  };

  const textField = (field, label, placeholder) => (
    <DialogField id={ids(field)} label={label} error={shown(field)}>
      <input
        {...controlProps(ids(field), shown(field))}
        value={form[field]}
        onChange={e => set(field, e.target.value)}
        placeholder={placeholder}
      />
    </DialogField>
  );

  // Keep the account's current bank selectable even if it isn't in the bank list.
  const bankOptions = form.bank_name && !banks.some(b => b.name === form.bank_name)
    ? [{ name: form.bank_name }, ...banks]
    : banks;

  return (
    <FormDialog
      title={editing ? `Edit ${account.account_name}` : 'Add a bank account'}
      onClose={onClose}
      onSubmit={save}
      submitLabel={editing ? 'Save changes' : 'Add account'}
      saving={saving}
      error={saveError}
      className="account-dialog"
    >
      <div className="import-dialog__row">
        {textField('account_name', 'Account name', 'e.g. Joint current account')}
        <DialogField id={ids('bank_name')} label="Bank" error={shown('bank_name')}>
          <select
            {...controlProps(ids('bank_name'), shown('bank_name'))}
            value={form.bank_name}
            onChange={e => pickBank(e.target.value)}
            disabled={banksLoading}
          >
            <option value="" disabled>{banksLoading ? 'Loading banks…' : 'Choose a bank'}</option>
            {bankOptions.map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
          </select>
        </DialogField>
      </div>

      <div className="import-dialog__field">
        <span className="import-dialog__label" id={ids('layout')}>Statement layout</span>
        <div className="segmented" role="group" aria-labelledby={ids('layout')}>
          {LAYOUTS.map(l => (
            <button
              key={l.key}
              type="button"
              className="segmented__option"
              aria-pressed={form.amount_style === l.key}
              onClick={() => set('amount_style', l.key)}
            >
              {l.label}
            </button>
          ))}
        </div>
        <span className="import-dialog__hint">{LAYOUTS.find(l => l.key === form.amount_style)?.hint}</span>
      </div>

      <label className="import-dialog__check">
        <input type="checkbox" checked={form.invert_amounts} onChange={e => set('invert_amounts', e.target.checked)} />
        <span>
          It’s a credit card
          <span className="import-dialog__hint" style={{ display: 'block' }}>
            Flips the signs, for statements where purchases are positive and repayments are negative.
          </span>
        </span>
      </label>

      <label className="import-dialog__check">
        <input type="checkbox" checked={form.is_savings} onChange={e => set('is_savings', e.target.checked)} />
        <span>
          It’s a savings account
          <span className="import-dialog__hint" style={{ display: 'block' }}>
            Money leaving it, filed in a savings category, counts as taken out of your savings.
          </span>
        </span>
      </label>

      <p className="dialog-section-label">Column headings in the statement file</p>
      <div className="import-dialog__row">
        {textField('date_column', 'Date', 'e.g. Date')}
        {textField('description_column', 'Description', 'e.g. Description')}
        {split ? (
          <>
            {textField('amount_out_column', 'Money out', 'e.g. Debit')}
            {textField('amount_in_column', 'Money in', 'e.g. Credit')}
          </>
        ) : textField('amount_column', 'Amount', 'e.g. Amount')}
      </div>

      <details className="dialog-advanced" open={advancedOpen}>
        <summary>PDF statements (advanced)</summary>
        <DialogField id={ids('pdf_regex')} label="Line pattern" hint="A regular expression that picks transaction lines out of a PDF statement.">
          <textarea
            {...controlProps(ids('pdf_regex'))}
            className="import-dialog__control mono-control"
            rows={3}
            value={form.pdf_regex}
            onChange={e => set('pdf_regex', e.target.value)}
            placeholder="^(?:\d+\s+)?…"
          />
        </DialogField>
        <DialogField id={ids('pdf_header_bypass')} label="Lines to skip" hint="Comma-separated text that marks header lines to ignore.">
          <input
            {...controlProps(ids('pdf_header_bypass'))}
            value={form.pdf_header_bypass}
            onChange={e => set('pdf_header_bypass', e.target.value)}
            placeholder="date of transaction,page"
          />
        </DialogField>
      </details>
    </FormDialog>
  );
}
