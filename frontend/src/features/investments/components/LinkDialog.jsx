// Link a transaction to an investment or savings account: choose the account, then the
// words from the transaction's description to add to it (it starts with the whole
// description; shorten it so it also catches the next ones). The preview shows what the
// account's words would then link.
import { useId, useState } from 'react';
import FormDialog from '../../../components/ui/FormDialog';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { addTerm, dayLabel } from '../investmentMath';
import MatchTermsField from './MatchTermsField';

const KIND_FOR = { investing: 'investments', saving: 'savings' };

export default function LinkDialog({ transaction: t, accounts, onSave, onClose }) {
  const ids = { account: useId() };
  const open = accounts.filter(a => !a.is_closed);
  const first = open.find(a => a.kind === KIND_FOR[t.kind]) ?? open[0];
  const [accountId, setAccountId] = useState(first?.id ?? null);
  const account = open.find(a => a.id === accountId);
  // Words added in this dialog, by account, on top of the words the account already has.
  const [added, setAdded] = useState({});
  const terms = [...(account?.match_terms ?? []), ...(added[accountId] ?? [])];
  const [draft, setDraft] = useState(t.description);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const setTerms = next => {
    const own = account?.match_terms ?? [];
    setAdded(a => ({ ...a, [accountId]: next.filter(x => !own.includes(x)) }));
  };

  const submit = async () => {
    if (!account) { setError('Choose the account it went to.'); return; }
    let final = terms;
    if (draft.trim()) {
      const result = addTerm(terms, draft);
      if (result.problem) { setError(result.problem); return; }
      final = result.terms;
    }
    if (final.length === (account.match_terms ?? []).length) {
      setError('Add the words this transaction mentions, so it links to the account.');
      return;
    }
    setSaving(true);
    const ok = await onSave(account.id, final);
    setSaving(false);
    if (ok) onClose();
    else setError('Couldn’t link it. Try again.');
  };

  return (
    <FormDialog title="Link to an account" onClose={onClose} onSubmit={submit} submitLabel="Link" saving={saving} error={error}>
      <p className="pay-dialog__hint inv-link__tx">
        {dayLabel(t.date)} · <strong>{t.description}</strong> · {formatGBP(t.amount, { decimals: 2 })}
      </p>
      <div className="import-dialog__field">
        <label htmlFor={ids.account} className="import-dialog__label">Account</label>
        <select id={ids.account} className="import-dialog__control" value={accountId ?? ''}
          onChange={e => { setAccountId(Number(e.target.value)); setError(null); }}>
          {open.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>
      <MatchTermsField
        label="Words to link it by"
        terms={terms}
        locked={account?.match_terms ?? []}
        onChange={setTerms}
        accountId={accountId}
        draft={draft}
        onDraftChange={v => { setDraft(v); setError(null); }}
      />
    </FormDialog>
  );
}
