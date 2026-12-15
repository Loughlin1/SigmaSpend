// src/features/pay/hooks/usePayReceived.js
// Loads money in per month, per source, for the categories chosen as pay.
import { useEffect, useMemo, useState } from 'react';
import { expenseApi } from '../../../api/client';
import { monthBounds } from '../../dashboard/utils/dashboard';
import { payCategoryMatches, payReceivedBySource, paySources } from '../payUtils';

export default function usePayReceived(categories, categoryIds, months) {
  const { matches, names } = useMemo(
    () => payCategoryMatches(categories, categoryIds ?? []),
    [categories, categoryIds],
  );
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const first = months[0];
  const last = months[months.length - 1];

  useEffect(() => {
    if (!first || !last || matches.length === 0) return undefined;
    let current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    expenseApi.getSummary({
      group_by: 'month', start_date: monthBounds(first).start_date, end_date: monthBounds(last).end_date,
    })
      .then(data => { if (current) { setRows(data || []); setError(null); } })
      .catch(err => {
        console.error('Failed to load pay received', err);
        if (current) setError('Couldn’t load the pay you received.');
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [first, last, matches.length]);

  const sources = useMemo(() => paySources(matches, rows), [matches, rows]);
  const bySource = useMemo(() => payReceivedBySource(rows, sources), [rows, sources]);
  return { bySource, sources, names, hasChoice: matches.length > 0, loading, error };
}
