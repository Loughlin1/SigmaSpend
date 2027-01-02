// src/features/ledger/components/LedgerTable/ChecksBar.jsx

/** How many transactions are worth checking, with ways to see them or check again. */
export default function ChecksBar({ summary, checking = false, showingOnly = false, onRun, onToggleShow, onCheckTransfers }) {
  if (!summary) return null;
  const { flagged } = summary;

  return (
    <div className={`ledger-suggestions ledger-suggestions--${flagged > 0 ? 'checks' : 'quiet'}`} role="region" aria-label="Transactions worth checking">
      <p className="ledger-suggestions__text">
        <span aria-hidden="true">🔎 </span>
        {flagged > 0
          ? <strong>{flagged.toLocaleString('en-GB')} {flagged === 1 ? 'transaction' : 'transactions'} worth checking</strong>
          : 'Nothing waiting to be checked'}
      </p>
      <div className="ledger-suggestions__actions">
        {(flagged > 0 || showingOnly) && (
          <button type="button" className="inlineButton" onClick={onToggleShow}>
            {showingOnly ? 'Show all transactions' : 'Show only these'}
          </button>
        )}
        <button
          type="button"
          className="inlineButton"
          onClick={onRun}
          disabled={checking}
          title="Looks through the last year for duplicates, unusual amounts and wrong categories, on this computer"
        >
          {checking ? 'Checking…' : flagged > 0 ? 'Check again' : 'Check transactions'}
        </button>
        {onCheckTransfers && (
          <button type="button" className="inlineButton" onClick={onCheckTransfers} title="Finds transfers between your accounts that don’t add up">
            Check transfers
          </button>
        )}
      </div>
    </div>
  );
}
