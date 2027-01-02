// src/features/ledger/components/TransferMatch.jsx
//
// In the transaction panel: the other side of a transfer between your accounts, or what it might
// be. Also shown for an uncategorised transaction that looks like a transfer's missing side.
// Render with the transaction's id as `key`.
import { useEffect, useState } from 'react';
import { transfersApi } from '../../../api/client';
import { formatLedgerDate, formatMoney } from '../utils/ledgerFormat';
import { isTransfer } from '../utils/transfers';

const where = (side) => [formatLedgerDate(side.date).short, side.account_name].filter(Boolean).join(', ');

export default function TransferMatch({
  expense,
  onOpen,  // (id) => open the other side
  onFile,  // async (fileId, categoryId) => void; files a transaction so the two match; throws on failure
}) {
  const [match, setMatch] = useState(null); // { status, other, options }
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const wanted = !expense.splits?.length && (isTransfer(expense) || expense.category_id == null);

  useEffect(() => {
    if (!wanted) return undefined;
    let cancelled = false;
    transfersApi.match(expense.id)
      .then(found => { if (!cancelled) setMatch(found); })
      .catch(err => { if (!cancelled) { setMatch(null); console.error('Failed loading the other side', err); } });
    return () => { cancelled = true; };
  }, [wanted, expense.id, expense.category_id, expense.amount, expense.date, version]);

  if (!wanted || !match || (!match.status && !match.options?.length)) return null;

  const file = async (option) => {
    setBusy(true);
    setFailed(false);
    try {
      await onFile(option.file_id, option.category_id);
      setVersion(v => v + 1);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const openButton = (side) => (
    <button type="button" className="tx-link-btn" onClick={() => onOpen?.(side.id)}>{side.description}</button>
  );

  if (match.status === 'matched') {
    return (
      <section className="tx-transfer" aria-label="Transfer">
        <p>
          <strong>⇄ Transfer between your accounts.</strong> Matched with {openButton(match.other)} ({where(match.other)}),
          so neither counts as income or spending.
        </p>
      </section>
    );
  }

  return (
    <section className="tx-transfer tx-transfer--open" aria-label="Transfer">
      <p>
        {match.status === 'unmatched' ? (
          <>
            <strong>⇄ The other side of this transfer isn’t here,</strong> so it counts
            as {expense.is_income ? 'income' : 'spending'}.{match.options.length > 0 && ' It could be:'}
          </>
        ) : <strong>⇄ This could be the other side of a transfer:</strong>}
      </p>
      {match.options.length > 0 && (
        <ul>
          {match.options.map(o => (
            <li key={o.id}>
              <span>
                {openButton(o)} {formatMoney(o.amount)}
                <span className="tx-transfer__meta">{where(o)} · {o.category_name ?? 'Uncategorised'}</span>
              </span>
              <button
                type="button"
                className="inlineButton"
                disabled={busy}
                aria-label={`Match with ${o.description}`}
                title={match.status === 'unmatched' ? 'Files that transaction as a transfer' : 'Files this transaction as a transfer'}
                onClick={() => file(o)}
              >
                Match
              </button>
            </li>
          ))}
        </ul>
      )}
      {failed && <p className="tx-field__error" role="alert">Couldn’t save that. Check the backend is running.</p>}
    </section>
  );
}
