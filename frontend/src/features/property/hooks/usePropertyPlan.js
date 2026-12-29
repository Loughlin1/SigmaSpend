// src/features/property/hooks/usePropertyPlan.js
// Loads what the Property page works from: the saved choices, account balances and the last 12
// months of deposits (Investments page), and average spending. Pay comes from usePaySettings.
import { useCallback, useEffect, useRef, useState } from 'react';
import { expenseApi, investmentsApi, propertyApi } from '../../../api/client';
import { monthBounds, monthlyTotals, shiftMonth, toMonthKey } from '../../dashboard/utils/dashboard';
import { periodRange } from '../../investments/investmentMath';
import { RENT, averageHousing, averageSpending } from '../propertyMath';

const MONTHS = 12;
const LOAD_ERROR = 'Couldn’t load everything this page uses, so some figures may be missing. Reload to try again.';
const SAVE_ERROR = 'Couldn’t save that change. Try again.';

/** Balances, and the deposits of the 12 months the Investments page averages over. */
async function loadSavings() {
  const summary = await investmentsApi.summary({ months: MONTHS });
  const end = summary?.contributions?.end_month;
  const deposits = end ? await investmentsApi.transactions(periodRange(MONTHS, end)) : null;
  return { accounts: summary?.accounts ?? [], deposits: deposits?.transactions ?? [] };
}

export default function usePropertyPlan(today) {
  const month = toMonthKey(today ?? new Date());
  const [plan, setPlan] = useState({});
  const [accounts, setAccounts] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [spending, setSpending] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false); // true for a moment after a save
  const saves = useRef(Promise.resolve()); // one save at a time, so they land in order

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      propertyApi.get(),
      loadSavings(),
      // The last 12 whole months: this one isn't over.
      expenseApi.getSummary({
        group_by: 'month',
        start_date: monthBounds(shiftMonth(month, -MONTHS)).start_date,
        end_date: monthBounds(shiftMonth(month, -1)).end_date,
      }),
    ]).then(([saved, investments, summary]) => {
      if (cancelled) return;
      if (saved.status === 'fulfilled') setPlan(saved.value ?? {});
      if (investments.status === 'fulfilled') {
        setAccounts(investments.value.accounts.filter(a => !a.is_closed && a.balance > 0));
        setDeposits(investments.value.deposits);
      }
      if (summary.status === 'fulfilled') {
        const rows = summary.value ?? [];
        const average = averageSpending(monthlyTotals(rows));
        setSpending(average && {
          ...average,
          housing: averageHousing(rows, average.months),
          rent: averageHousing(rows, average.months, RENT),
        });
      }
      if ([saved, investments, summary].some(r => r.status === 'rejected')) setError(LOAD_ERROR);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [month]);

  const queue = useCallback((call, quiet) => {
    saves.current = saves.current.then(call).then(
      () => { setError(null); if (!quiet) setSaved(true); },
      async (err) => {
        console.error('Failed to save the property plan', err);
        setSaved(false);
        setError(SAVE_ERROR);
        // Show what's really saved.
        try { setPlan(await propertyApi.get() ?? {}); } catch { /* the error is already on show */ }
      },
    );
    return saves.current;
  }, []);

  /** Save choices, shown at once. null puts one back to its starting value. `quiet` skips the
   * saved message, for changes that aren't figures. */
  const save = useCallback((changes, { quiet = false } = {}) => {
    setPlan(prev => ({ ...prev, ...changes }));
    return queue(() => propertyApi.update(changes), quiet);
  }, [queue]);

  const dismissSaved = useCallback(() => setSaved(false), []);

  return { plan, accounts, deposits, spending, loading, error, save, saved, dismissSaved };
}
