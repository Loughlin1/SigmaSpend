// src/features/ledger/hooks/useNearbyTransactions.js
//
// For the transaction panel: everything dated within a few days of a transaction, newest
// first, in every account and whatever the page is filtered to. Includes the transaction
// itself, so it can be shown in its place among the others.
import { useEffect, useState } from 'react';
import { expenseApi } from '../../../api/client';
import { addDays, parseLedgerDate, toIsoDate } from '../utils/ledgerFormat';

const LIMIT = 500; // the most the API gives at once

export default function useNearbyTransactions(date, days) {
  const [result, setResult] = useState(null); // { key, date, items, error }
  const day = parseLedgerDate(date);
  const iso = day ? toIsoDate(day) : '';
  const key = `${iso}|${days}`;

  useEffect(() => {
    if (!iso) return undefined;
    let cancelled = false;
    expenseApi.getAll({
      start_date: addDays(iso, -days), end_date: addDays(iso, days), sort_date: 'desc', limit: LIMIT, skip: 0,
    })
      .then(res => { if (!cancelled) setResult({ key, date: iso, items: res?.items ?? [] }); })
      .catch(() => { if (!cancelled) setResult({ key, date: iso, items: [], error: true }); });
    return () => { cancelled = true; };
  }, [iso, days, key]);

  const loading = !!iso && result?.key !== key;
  // While more days load, keep showing the ones already here.
  const items = result?.date === iso ? result.items : [];
  return { loading, items, error: !loading && !!result?.error };
}
