// Make or edit a group: a name and the accounts in it, with their total as you tick them.
import { useId, useState } from 'react';
import FormDialog from '../../../components/ui/FormDialog';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { KIND_LABELS } from '../investmentMath';

export default function GroupDialog({ group, accounts, existingNames = [], onSave, onClose }) {
  const editing = Boolean(group);
  const [name, setName] = useState(group?.name ?? '');
  const [chosen, setChosen] = useState(() => new Set(group?.account_ids ?? []));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const nameId = useId();
  const baseId = useId();
  const total = accounts.filter(a => chosen.has(a.id)).reduce((s, a) => s + (a.balance ?? 0), 0);

  const toggle = (id) => setChosen(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) { setError('Give the group a name, e.g. Retirement.'); return; }
    if (existingNames.some(n => n.toLowerCase() === trimmed.toLowerCase() && n !== group?.name)) {
      setError(`You already have a group called ${trimmed}.`); return;
    }
    if (chosen.size === 0) { setError('Tick at least one account.'); return; }
    setSaving(true);
    // Keep the accounts in the order they're listed.
    const ok = await onSave({ name: trimmed, account_ids: accounts.filter(a => chosen.has(a.id)).map(a => a.id) });
    setSaving(false);
    if (ok) onClose();
    else setError('Couldn’t save this group. Try again.');
  };

  return (
    <FormDialog
      title={editing ? `Edit ${group.name}` : 'New group'}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={editing ? 'Save' : 'Make group'}
      saving={saving}
      error={error}
    >
      <div className="import-dialog__field">
        <label htmlFor={nameId} className="import-dialog__label">Name</label>
        <input id={nameId} className="import-dialog__control" type="text" maxLength={80} autoComplete="off" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Retirement" />
      </div>
      <fieldset className="inv-group-pick">
        <legend className="import-dialog__label">Accounts in this group</legend>
        {accounts.map((a, i) => (
          <div key={a.id} className="inv-group-pick__row">
            <input id={`${baseId}-${i}`} type="checkbox" checked={chosen.has(a.id)} onChange={() => toggle(a.id)} />
            <label htmlFor={`${baseId}-${i}`}>
              {a.name}
              <span className="inv-note">
                {[a.provider, KIND_LABELS[a.kind], a.is_closed ? 'Closed' : null].filter(Boolean).join(' · ')}
              </span>
            </label>
            <span className="inv-group-pick__balance">{a.balance === null ? '—' : formatGBP(a.balance)}</span>
          </div>
        ))}
        <div className="inv-balance-row inv-balance-row--total">
          <span>Group total</span>
          <strong>{formatGBP(total)}</strong>
        </div>
      </fieldset>
    </FormDialog>
  );
}
