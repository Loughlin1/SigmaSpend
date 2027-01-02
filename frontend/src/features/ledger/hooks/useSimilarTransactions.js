// src/features/ledger/hooks/useSimilarTransactions.js
//
// For the transaction panel: the newest transactions that match the same search term,
// and how much went through them over the last 12 months. Uses the ordinary list
// endpoint, so the numbers match what "See all" shows on the Transactions page.
import { useEffect, useState } from 'react';
import { expenseApi } from '../../../api/client';
import { parseLedgerDate, toIsoDate } from '../utils/ledgerFormat';

const RECENT_LIMIT = 5;

export function lastTwelveMonths(today = new Date()) {
  const start = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate() + 1);
  return { start_date: toIsoDate(start), end_date: toIsoDate(today) };
}

// `todayIso` (YYYY-MM-DD) is a string so it can sit in the effect's dependencies.
export default function useSimilarTransactions(term, excludeId, todayIso = toIsoDate(new Date())) {
  const [result, setResult] = useState(null); // { key, recent, totalCount, yearTotals, yearCount, error }
  const key = `${term}|${excludeId}`;

  useEffect(() => {
    if (!term) return undefined;
    let cancelled = false;
    const window = lastTwelveMonths(parseLedgerDate(todayIso));
    Promise.all([
      // One extra row, in case the open transaction is among the newest.
      expenseApi.getAll({ q: term, limit: RECENT_LIMIT + 1, skip: 0, page: 1, sort_date: 'desc' }),
      expenseApi.getAll({ q: term, limit: 1, skip: 0, page: 1, ...window }),
    ])
      .then(([recent, year]) => {
        if (cancelled) return;
        setResult({
          key,
          recent: (recent.items || []).filter(e => e.id !== excludeId).slice(0, RECENT_LIMIT),
          totalCount: recent.total_count ?? 0,
          yearTotals: { income: year.total_income ?? 0, expenses: year.total_expenses ?? 0 },
          yearCount: year.total_count ?? 0,
          yearTransfers: year.transfers_left_out ?? 0,
          error: false,
        });
      })
      .catch(() => { if (!cancelled) setResult({ key, error: true }); });
    return () => { cancelled = true; };
  }, [term, excludeId, key, todayIso]);

  if (!term) return { status: 'none' };
  if (result?.key !== key) return { status: 'loading' };
  if (result.error) return { status: 'error' };
  return { status: 'ready', ...result };
}
