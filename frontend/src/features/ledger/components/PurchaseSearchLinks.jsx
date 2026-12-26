// src/features/ledger/components/PurchaseSearchLinks.jsx
//
// Ways to work out what a transaction was for: that day's calendar, and a search of
// Gmail, iCloud Mail or WhatsApp.
// Gmail takes the search in its URL. iCloud Mail and WhatsApp have no search URL, so
// those links copy the search words and open the app, ready to paste into its search box.
import { useState } from 'react';
import {
  getGmailReceiptSearchUrl, getGoogleCalendarDayUrl, ICLOUD_MAIL_URL, WHATSAPP_WEB_URL,
} from '../../../utils/calendarUtils';
import { formatLedgerDate } from '../utils/ledgerFormat';
import { similarSearchTerm } from '../utils/ruleKeyword';

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No permission, or no clipboard at all (the page isn't on https or localhost).
    return false;
  }
}

export default function PurchaseSearchLinks({ expense }) {
  const [hint, setHint] = useState(null); // { app, copied }
  const term = similarSearchTerm(expense.description) || (expense.description ?? '').trim();

  // The link itself opens the app; this only copies the words on the way out.
  const copyFor = (app) => async () => {
    if (!term) return;
    const copied = await copyText(term);
    setHint({ app, copied });
  };

  return (
    <div className="tx-links">
      <a href={getGoogleCalendarDayUrl(expense.date)} target="_blank" rel="noopener noreferrer">
        <span aria-hidden="true">📅</span> See that day in Google Calendar
      </a>
      <a href={getGmailReceiptSearchUrl(expense.date, expense.description)} target="_blank" rel="noopener noreferrer">
        <span aria-hidden="true">✉️</span> Search Gmail for a receipt
      </a>
      <a href={ICLOUD_MAIL_URL} target="_blank" rel="noopener noreferrer" onClick={copyFor('iCloud Mail')}>
        <span aria-hidden="true">☁️</span> Search iCloud Mail {term && <span className="tx-links__note">copies “{term}”</span>}
      </a>
      <a href={WHATSAPP_WEB_URL} target="_blank" rel="noopener noreferrer" onClick={copyFor('WhatsApp')}>
        <span aria-hidden="true">💬</span> Search WhatsApp {term && <span className="tx-links__note">copies “{term}”</span>}
      </a>
      <p className="tx-links__hint" role="status">
        {hint && (
          <>
            {hint.copied ? `Copied “${term}”. Paste it into` : `Couldn’t copy. Type “${term}” into`} {hint.app}’s
            search box and look around {formatLedgerDate(expense.date).short}.
          </>
        )}
      </p>
    </div>
  );
}
