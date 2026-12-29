// src/features/ledger/components/TransactionFlags.jsx
import { useState } from 'react';
import { flagLabel } from '../utils/flags';

/** What's worth checking about a transaction, with ways to put it right or say it's fine.
    Render with the transaction's id as `key`: it remembers what was just answered, for Undo. */
export default function TransactionFlags({
  expense,
  suggestedName,   // (categoryId) => name
  onOpenLinked,    // (id) => open the transaction it looks the same as
  onAnswer,        // async (flag, fine) => void; throws on failure
  onMove,          // async (expense, categoryId) => void; throws on failure
}) {
  const [fine, setFine] = useState([]); // flags just marked as fine
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const fineIds = new Set(fine.map(f => f.id));
  const open = (expense.flags ?? []).filter(f => !fineIds.has(f.id));
  if (!open.length && !fine.length) return null;

  const run = async (action, then) => {
    setBusy(true);
    setFailed(false);
    try {
      await action();
      then?.();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tx-flags" aria-label="Worth checking">
      {open.map(flag => (
        <div key={flag.id} className="tx-flags__item">
          <p className="tx-flags__reason"><strong>{flagLabel(flag.kind)}.</strong> {flag.reason}.</p>
          <div className="tx-flags__actions">
            {flag.kind === 'duplicate' && flag.other_id && onOpenLinked && (
              <button type="button" className="tx-link-btn" onClick={() => onOpenLinked(flag.other_id)}>See the other one</button>
            )}
            {flag.kind === 'category' && flag.suggested_category_id && (
              <button
                type="button"
                className="tx-link-btn"
                disabled={busy}
                onClick={() => run(() => onMove(expense, flag.suggested_category_id))}
              >
                Move to {suggestedName(flag.suggested_category_id)}
              </button>
            )}
            <button
              type="button"
              className="tx-link-btn"
              disabled={busy}
              aria-label={`${flagLabel(flag.kind)}: looks fine`}
              onClick={() => run(() => onAnswer(flag, true), () => setFine(list => [...list, flag]))}
            >
              Looks fine
            </button>
          </div>
        </div>
      ))}
      {fine.map(flag => (
        <p key={flag.id} className="tx-flags__done" role="status">
          ✓ {flagLabel(flag.kind)}: marked as fine.{' '}
          <button
            type="button"
            className="tx-link-btn"
            disabled={busy}
            onClick={() => run(() => onAnswer(flag, false), () => setFine(list => list.filter(f => f.id !== flag.id)))}
          >
            Undo
          </button>
        </p>
      ))}
      {failed && <p className="tx-field__error" role="alert">Couldn’t save that. Check the backend is running.</p>}
    </section>
  );
}
