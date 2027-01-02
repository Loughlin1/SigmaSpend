// src/features/ledger/components/LedgerTable/TransfersBar.jsx

/** Transfers missing their other side. Some never have one (an account that isn't imported), so
    it only speaks up when one may be waiting uncategorised, or when you're looking at transfers. */
export default function TransfersBar({ summary, viewingTransfers = false, showingOnly = false, onToggleShow, onCheck }) {
  const { unmatched = 0, likely = 0 } = summary ?? {};
  if (!showingOnly && !likely && !(viewingTransfers && unmatched)) return null;

  return (
    <div className={`ledger-suggestions ledger-suggestions--${likely ? 'checks' : 'quiet'}`} role="region" aria-label="Transfers without their other side">
      <p className="ledger-suggestions__text">
        <span aria-hidden="true">⇄ </span>
        {unmatched
          ? <strong>{unmatched.toLocaleString('en-GB')} {unmatched === 1 ? 'transfer is' : 'transfers are'} missing the other side</strong>
          : 'Every transfer has its other side'}
        {unmatched > 0 && (likely
          ? `. ${likely.toLocaleString('en-GB')} may match an uncategorised transaction.`
          : ', so they count as income or spending.')}
      </p>
      <div className="ledger-suggestions__actions">
        <button type="button" className="inlineButton" onClick={onToggleShow}>
          {showingOnly ? 'Show all transactions' : 'Show only these'}
        </button>
        {unmatched > 0 && onCheck && <button type="button" className="inlineButton" onClick={onCheck}>See why</button>}
      </div>
    </div>
  );
}
