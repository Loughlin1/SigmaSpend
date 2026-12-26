// "Transactions mentioning": the words that link transactions to an account. Type a word
// and press Enter (or Add); remove one with its ×. Below, how many transactions in your
// investing and saving categories the words link, with a few of them, and any that a
// longer word on another account takes instead.
import { useEffect, useId, useState } from 'react';
import { investmentsApi } from '../../../api/client';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { addTerm, dayLabel } from '../investmentMath';

function usePreview(terms, accountId) {
  const [preview, setPreview] = useState(null);
  const key = terms.join('\u0000');
  useEffect(() => {
    if (!key) return undefined;
    let current = true;
    const timer = setTimeout(() => {
      investmentsApi.matchPreview(key.split('\u0000'), accountId)
        .then(res => { if (current) setPreview(res); })
        .catch(() => { if (current) setPreview({ failed: true }); });
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [key, accountId]);
  return terms.length ? preview : null;
}

// `draft` and `onDraftChange` are optional: pass them to hold the typed word yourself.
// Words in `locked` are shown without a ×.
export default function MatchTermsField({
  terms, onChange, accountId, label = 'Transactions mentioning (optional)', draft: heldDraft, onDraftChange,
  locked = [],
}) {
  const id = useId();
  const [ownDraft, setOwnDraft] = useState('');
  const draft = heldDraft ?? ownDraft;
  const setDraft = onDraftChange ?? setOwnDraft;
  const [problem, setProblem] = useState(null);
  const preview = usePreview(terms, accountId);

  const add = () => {
    const result = addTerm(terms, draft);
    setProblem(result.problem ?? null);
    if (!result.problem) {
      onChange(result.terms);
      setDraft('');
    }
  };

  return (
    <div className="import-dialog__field">
      <label htmlFor={id} className="import-dialog__label">{label}</label>
      {terms.length > 0 && (
        <ul className="inv-terms" aria-label="Words to look for">
          {terms.map(t => (
            <li key={t} className="inv-term">
              {t}
              {!locked.includes(t) && (
                <button type="button" className="inv-term__remove" aria-label={`Remove ${t}`}
                  onClick={() => onChange(terms.filter(x => x !== t))}>×</button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="inv-terms__add">
        <input
          id={id}
          className={`import-dialog__control${problem ? ' import-dialog__control--invalid' : ''}`}
          type="text"
          maxLength={60}
          autoComplete="off"
          value={draft}
          placeholder="e.g. VANGUARD"
          aria-invalid={problem ? true : undefined}
          onChange={e => { setDraft(e.target.value); setProblem(null); }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
        <button type="button" className="inlineButton" onClick={add} disabled={!draft.trim()}>Add</button>
      </div>
      {problem && <p className="pc-error" role="alert">{problem}</p>}
      <p className="pay-dialog__hint">
        Words from the descriptions of this account’s transactions, e.g. the provider’s name or a payment reference.
        Transactions in your investing and saving categories that mention one are linked to this account.
        Capitals don’t matter.
      </p>
      {preview && !preview.failed && (
        <div className="inv-terms__preview" aria-live="polite">
          <p>
            {preview.count === 0
              ? 'No transactions mention these yet.'
              : `Links ${preview.count} transaction${preview.count === 1 ? '' : 's'}${preview.count > preview.examples.length ? ', the latest:' : ':'}`}
          </p>
          {preview.examples.length > 0 && (
            <ul className="inv-terms__examples">
              {preview.examples.map((e, i) => (
                <li key={`${e.date}-${i}`}>
                  <span>{dayLabel(e.date)}</span>
                  <span className="inv-terms__desc">{e.description}</span>
                  <span className={e.is_income ? 'pay-down' : undefined}>
                    {e.is_income ? '−' : ''}{formatGBP(e.amount, { decimals: 2 })}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {preview.taken > 0 && (
            <p className="inv-terms__taken">
              {preview.taken} more mention{preview.taken === 1 ? 's' : ''} these but go{preview.taken === 1 ? 'es' : ''} to {preview.taken_by.join(', ')}, whose words match more closely.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
