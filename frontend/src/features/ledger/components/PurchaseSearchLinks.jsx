// src/features/ledger/components/PurchaseSearchLinks.jsx
//
// Ways to work out what a transaction was for: that day's calendar, a web search
// for the bank's description, and searches of Gmail for a receipt or the exact amount.
import {
  getGmailAmountSearchUrl, getGmailReceiptSearchUrl, getGoogleCalendarDayUrl, getWebSearchUrl,
} from '../../../utils/calendarUtils';
import { formatMoney } from '../utils/ledgerFormat';

export default function PurchaseSearchLinks({ expense }) {
  const description = (expense.description ?? '').trim();
  const amount = Math.abs(Number(expense.amount)) || 0;

  return (
    <div className="tx-links">
      <a href={getGoogleCalendarDayUrl(expense.date)} target="_blank" rel="noopener noreferrer">
        <span aria-hidden="true">📅</span> See that day in Google Calendar
      </a>
      {description && (
        <a href={getWebSearchUrl(description)} target="_blank" rel="noopener noreferrer">
          <span aria-hidden="true">🔎</span> Search the web for this description
        </a>
      )}
      <a href={getGmailReceiptSearchUrl(expense.date, expense.description)} target="_blank" rel="noopener noreferrer">
        <span aria-hidden="true">✉️</span> Search Gmail for a receipt
      </a>
      {amount > 0 && (
        <a href={getGmailAmountSearchUrl(expense.date, amount)} target="_blank" rel="noopener noreferrer">
          <span aria-hidden="true">💷</span> Search Gmail for {formatMoney(amount)}
        </a>
      )}
    </div>
  );
}
