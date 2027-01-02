// src/features/ledger/utils/ledgerFilters.js
// Helpers shared by the ledger filter bar and the ledger section.

// Filters that narrow the result set (sort order is not a filter: it lives on the Date column).
export const FILTER_DEFAULTS = {
  is_income: '',
  account_id: '',
  category: '',
  holiday_id: '',
  start_date: '',
  end_date: '',
  min_amount: '',
  max_amount: '',
  import_batch: '',
  suggested: '',
  flagged: '',
  unmatched_transfers: '',
};

export function isFilterActive(filters, key) {
  const current = filters[key];
  return current !== undefined && current !== null && current !== '' && String(current) !== String(FILTER_DEFAULTS[key]);
}

export function countActiveFilters(filters) {
  // A date range or amount range counts once, however many of its ends are set.
  const ranged = new Set(['start_date', 'end_date', 'min_amount', 'max_amount']);
  let count = Object.keys(FILTER_DEFAULTS).filter(k => !ranged.has(k) && isFilterActive(filters, k)).length;
  if (isFilterActive(filters, 'start_date') || isFilterActive(filters, 'end_date')) count += 1;
  if (isFilterActive(filters, 'min_amount') || isFilterActive(filters, 'max_amount')) count += 1;
  return count;
}

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The first and last day of a calendar year, as YYYY-MM-DD strings. */
export const getYearRange = (year) => ({ start: `${year}-01-01`, end: `${year}-12-31` });

/** The year ('2024') when a date range is exactly one calendar year, otherwise ''. */
export function getWholeYear(start, end) {
  const year = String(start || '').slice(0, 4);
  if (!/^\d{4}$/.test(year)) return '';
  const range = getYearRange(year);
  return start === range.start && end === range.end ? year : '';
}

/** Quick date ranges, as local-time YYYY-MM-DD strings. */
export function getDatePresets(today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  return [
    { key: 'this_month', label: 'This month', start: isoDate(new Date(y, m, 1)), end: isoDate(new Date(y, m + 1, 0)) },
    { key: 'last_month', label: 'Last month', start: isoDate(new Date(y, m - 1, 1)), end: isoDate(new Date(y, m, 0)) },
    { key: 'last_3_months', label: 'Last 3 months', start: isoDate(new Date(y, m - 2, 1)), end: isoDate(new Date(y, m + 1, 0)) },
    { key: 'ytd', label: 'This year', start: isoDate(new Date(y, 0, 1)), end: isoDate(new Date(y, 11, 31)) },
    { key: 'last_year', label: 'Last year', start: isoDate(new Date(y - 1, 0, 1)), end: isoDate(new Date(y - 1, 11, 31)) },
  ];
}
