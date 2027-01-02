// src/features/ledger/utils/ledgerFormat.js
// Display formatting for the transactions table.

// The API sends dates as "DD/MM/YYYY"; ISO "YYYY-MM-DD" is accepted too.
export function parseLedgerDate(value) {
  const s = String(value ?? '').trim();
  let m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  return null;
}

const pad = (n) => String(n).padStart(2, '0');

// "YYYY-MM-DD" from local date parts (toISOString would shift to UTC and can change the day).
export const toIsoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** A "YYYY-MM-DD" date moved by a number of days. */
export function addDays(iso, days) {
  const date = parseLedgerDate(iso);
  return toIsoDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

// One short line for the table ("Tue 29 Sept"; the year only when it isn't this year),
// plus the full date for a tooltip.
export function formatLedgerDate(value, today = new Date()) {
  const date = parseLedgerDate(value);
  if (!date) return { short: String(value ?? ''), full: String(value ?? '') };
  const sameYear = date.getFullYear() === today.getFullYear();
  return {
    short: date.toLocaleDateString('en-GB', {
      weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }),
    }).replace(/,/g, ''),
    full: date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  };
}

const GBP = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });

// "£1,234.50"; negatives get a true minus sign; `signed` adds "+" to positives.
export function formatMoney(value, { signed = false } = {}) {
  const n = Number(value) || 0;
  const body = GBP.format(Math.abs(n));
  if (n < 0) return `−${body}`;
  return signed && n > 0 ? `+${body}` : body;
}

// The body for changing just some fields of a saved transaction. The update endpoint needs
// the basics every time, and leaves anything else it isn't sent (notes, splits…) as it is.
export function changePayload(expense, fields) {
  const date = parseLedgerDate(expense.date);
  return {
    account_id: expense.account_id,
    date: date ? toIsoDate(date) : expense.date,
    amount: expense.amount,
    is_income: expense.is_income,
    description: expense.description,
    ...fields,
  };
}
