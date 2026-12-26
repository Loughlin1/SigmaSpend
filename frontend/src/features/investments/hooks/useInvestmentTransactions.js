// src/features/investments/hooks/useInvestmentTransactions.js
// Loads the transactions in the investing and saving categories for a date range. Reloads
// when the range changes or the chosen categories change (`categoryKey`). `range` is the
// range the loaded transactions are for ({} for all time; null before the first load).
import { useEffect, useState } from 'react';
import { investmentsApi } from '../../../api/client';

const EMPTY = { transactions: [], deposits: 0, withdrawals: 0, count: 0, range: null };

export default function useInvestmentTransactions({ start_date: start, end_date: end } = {}, categoryKey = '') {
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    const params = {};
    if (start) params.start_date = start;
    if (end) params.end_date = end;
    investmentsApi.transactions(params)
      .then(res => { if (current) { setData({ ...(res ?? EMPTY), range: params }); setError(null); } })
      .catch(err => {
        console.error('Failed to load deposits and withdrawals', err);
        if (current) setError('Couldn’t load your deposits and withdrawals.');
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [start, end, categoryKey]);

  return { ...data, loading, error };
}
