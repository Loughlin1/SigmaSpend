// src/features/dashboard/hooks/useDashboard.js
// Loads everything the Overview dashboard shows for the 12 months ending at `windowEnd`
// (plus the month before, for comparisons). Each request can fail on its own without
// blanking the rest of the dashboard.
import { useEffect, useState } from 'react';
import { expenseApi, budgetApi } from '../../../api/client';
import { monthBounds, shiftMonth } from '../utils/dashboard';

export const RECENT_LIMIT = 5;

const valueOf = (result, fallback) => (result.status === 'fulfilled' ? result.value : fallback);

export default function useDashboard(windowEnd, refreshKey = 0) {
  const requestKey = `${windowEnd}|${refreshKey}`;
  const [state, setState] = useState({ key: null, data: null });

  useEffect(() => {
    let cancelled = false;
    const params = {
      group_by: 'month',
      start_date: monthBounds(shiftMonth(windowEnd, -12)).start_date,
      end_date: monthBounds(windowEnd).end_date,
    };

    Promise.allSettled([
      expenseApi.getSummary(params),
      expenseApi.getAll({ skip: 0, limit: 1, category: 'Uncategorized' }),
      expenseApi.getAll({ skip: 0, limit: RECENT_LIMIT, sort_date: 'desc' }),
      budgetApi.getAll(),
    ]).then(([summary, uncategorised, recent, budgets]) => {
      if (cancelled) return;
      setState({
        key: requestKey,
        data: {
          summaryRows: valueOf(summary, []) || [],
          summaryError: summary.status === 'rejected',
          uncategorisedCount: uncategorised.status === 'fulfilled' ? (uncategorised.value?.total_count ?? 0) : null,
          recent: valueOf(recent, { items: [] })?.items || [],
          recentError: recent.status === 'rejected',
          budgets: valueOf(budgets, []) || [],
        },
      });
    });

    return () => { cancelled = true; };
  }, [windowEnd, requestKey]);

  // Until the first response arrives there's no data; afterwards the previous data stays
  // on screen (dimmed by the page) while a new window loads.
  return {
    loading: state.key !== requestKey,
    data: state.data,
  };
}
