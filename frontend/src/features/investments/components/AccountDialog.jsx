// Add or edit an investment or savings account: its name, provider, type, the groups it's
// in, the words that link its transactions to it, and (when editing) whether it's closed.
import { useId, useState } from 'react';
import FormDialog from '../../../components/ui/FormDialog';
import { KIND_LABELS } from '../investmentMath';
import MatchTermsField from './MatchTermsField';

export default function AccountDialog({ account, existingNames = [], groups = [], onSave, onClose }) {
  const editing = Boolean(account);
  const [form, setForm] = useState({
    name: account?.name ?? '',
    provider: account?.provider ?? '',
    kind: account?.kind ?? 'investments',
    is_closed: account?.is_closed ?? false,
    match_terms: account?.match_terms ?? [],
    group_ids: account ? groups.filter(g => g.account_ids.includes(account.id)).map(g => g.id) : [],
  });
  const toggleGroup = (id) => setForm(f => ({
    ...f, group_ids: f.group_ids.includes(id) ? f.group_ids.filter(x => x !== id) : [...f.group_ids, id],
  }));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const ids = { name: useId(), provider: useId(), kind: useId(), closed: useId(), groups: useId() };
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async () => {
    const name = form.name.trim();
    if (!name) { setError('Give the account a name, e.g. Stocks & Shares ISA.'); return; }
    const taken = existingNames.some(n => n.toLowerCase() === name.toLowerCase() && n !== account?.name);
    if (taken) { setError(`You already have an account called ${name}.`); return; }
    setSaving(true);
    const data = { name, provider: form.provider.trim() || null, kind: form.kind, match_terms: form.match_terms };
    if (groups.length) data.group_ids = form.group_ids;
    const ok = await onSave(editing ? { ...data, is_closed: form.is_closed } : data);
    setSaving(false);
    if (ok) onClose();
    else setError('Couldn’t save this account. Try again.');
  };

  return (
    <FormDialog
      title={editing ? `Edit ${account.name}` : 'Add an account'}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={editing ? 'Save' : 'Add account'}
      saving={saving}
      error={error}
    >
      <div className="import-dialog__field">
        <label htmlFor={ids.name} className="import-dialog__label">Name</label>
        <input id={ids.name} className="import-dialog__control" type="text" maxLength={80} autoComplete="off" value={form.name} onChange={set('name')} placeholder="e.g. Stocks & Shares ISA" />
      </div>
      <div className="import-dialog__field">
        <label htmlFor={ids.provider} className="import-dialog__label">Provider (optional)</label>
        <input id={ids.provider} className="import-dialog__control" type="text" maxLength={80} autoComplete="off" value={form.provider} onChange={set('provider')} placeholder="e.g. Vanguard" />
      </div>
      <div className="import-dialog__field">
        <label htmlFor={ids.kind} className="import-dialog__label">Type</label>
        <select id={ids.kind} className="import-dialog__control" value={form.kind} onChange={set('kind')}>
          {Object.entries(KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <p className="pay-dialog__hint">Investments grow at your expected return in projections; cash savings at the interest rate you set.</p>
      </div>
      {groups.length > 0 && (
        <fieldset className="import-dialog__field inv-group-pick">
          <legend className="import-dialog__label">Groups (optional)</legend>
          {groups.map((g, i) => (
            <div key={g.id} className="inv-group-pick__row">
              <input id={`${ids.groups}-${i}`} type="checkbox" checked={form.group_ids.includes(g.id)} onChange={() => toggleGroup(g.id)} />
              <label htmlFor={`${ids.groups}-${i}`}>{g.name}</label>
            </div>
          ))}
        </fieldset>
      )}
      <MatchTermsField
        terms={form.match_terms}
        accountId={account?.id}
        onChange={match_terms => setForm(f => ({ ...f, match_terms }))}
      />
      {editing && (
        <div className="import-dialog__field inv-checkbox">
          <input id={ids.closed} type="checkbox" checked={form.is_closed} onChange={set('is_closed')} />
          <label htmlFor={ids.closed}>Closed: keep its history, but stop asking for its balance. Set its balance to £0 first if the money has left it.</label>
        </div>
      )}
    </FormDialog>
  );
}
