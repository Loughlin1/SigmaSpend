// src/app/navigation.js
import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { buildLedgerSearch } from '../features/ledger/hooks/useExpenseFilters';

export const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: '📊', end: true },
  { to: '/transactions', label: 'Transactions', icon: '🧾' },
  { to: '/budget', label: 'Budget', icon: '🎯' },
  { to: '/holidays', label: 'Holidays', icon: '✈️' },
  { to: '/purchase-check', label: 'Purchase check', icon: '🛒' },
  { to: '/pay', label: 'Pay', icon: '💷' },
  { to: '/tax', label: 'Tax', icon: '🏛️' },
  { to: '/investments', label: 'Investments', icon: '📈' },
  { to: '/property', label: 'Property', icon: '🏠' },
  { to: '/settings', label: 'Settings', icon: '⚙️' },
];

/** URL of the Transactions page with the given ledger filters applied. */
export function transactionsUrl(filters = {}) {
  return `/transactions${buildLedgerSearch(filters)}`;
}

/**
 * Returns a function that opens the Transactions page with the given ledger filters
 * applied (used by chart / budget / holiday "drill downs"). It is an ordinary
 * navigation, so Back returns to where you drilled down from.
 */
export function useOpenTransactions() {
  const navigate = useNavigate();
  return useCallback((filters) => {
    navigate(transactionsUrl(filters));
  }, [navigate]);
}

/** Sets the browser tab title for a page. */
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · SigmaSpend` : 'SigmaSpend';
  }, [title]);
}
