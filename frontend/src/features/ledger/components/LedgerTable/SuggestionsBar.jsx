// src/features/ledger/components/LedgerTable/SuggestionsBar.jsx
import { confidencePercent } from '../../utils/suggestions';

const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/** How many categories are suggested, with ways to see them, accept the surest or look again. */
export default function SuggestionsBar({
  summary,
  finding = false,
  busy = false,
  confidentOnPage = 0, // rows on this page sure enough to accept together
  showingOnly = false, // the table is filtered to just the suggestions
  onFind,
  onToggleShow,
  onAcceptConfident,
}) {
  if (!summary || (!summary.uncategorised && !showingOnly)) return null;
  const { pending, uncategorised, confident_from: from } = summary;

  return (
    <div className="ledger-suggestions" role="region" aria-label="Suggested categories">
      <p className="ledger-suggestions__text">
        <span aria-hidden="true">✨ </span>
        {pending > 0
          ? <><strong>{count(pending, 'suggested category', 'suggested categories')}</strong> for {count(uncategorised, 'uncategorised transaction')}</>
          : <>{count(uncategorised, 'uncategorised transaction')}, no suggestions waiting</>}
      </p>
      <div className="ledger-suggestions__actions">
        {confidentOnPage > 0 && (
          <button
            type="button"
            className="button"
            onClick={onAcceptConfident}
            disabled={busy || finding}
            title={`Accept every suggestion on this page that is at least ${confidencePercent(from)} sure`}
          >
            Accept {confidentOnPage} on this page ({confidencePercent(from)}+ sure)
          </button>
        )}
        {(pending > 0 || showingOnly) && (
          <button type="button" className="inlineButton" onClick={onToggleShow}>
            {showingOnly ? 'Show all transactions' : 'Show only these'}
          </button>
        )}
        <button
          type="button"
          className="inlineButton"
          onClick={onFind}
          disabled={busy || finding}
          title="Learns from the transactions you’ve categorised, on this computer"
        >
          {finding ? 'Looking…' : pending > 0 ? 'Look again' : 'Suggest categories'}
        </button>
      </div>
    </div>
  );
}
