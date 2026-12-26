// src/features/investments/hooks/useInvestments.js
// Loads the Investments page: investment accounts, totals over time, average monthly contributions and the
// planning settings (expected return, interest on savings, investing/saving categories).
import { useCallback, useEffect, useState } from 'react';
import { incomeApi, investmentsApi } from '../../../api/client';

// Matches the default period in Deposits & Withdrawals, so the first figures shown agree.
export const CONTRIBUTION_MONTHS = 12;

const EMPTY_SUMMARY = {
  accounts: [],
  groups: [],
  investment_categories: [],
  savings_categories: [],
  categories_suggested: false,
  contributions: { months: CONTRIBUTION_MONTHS, monthly_investing: 0, monthly_saving: 0, by_month: [] },
  history: [],
};

export default function useInvestments() {
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadSummary = useCallback(
    () => investmentsApi.summary({ months: CONTRIBUTION_MONTHS }).then(data => setSummary(data ?? EMPTY_SUMMARY)),
    [],
  );

  const fetchAll = useCallback(async ({ keepError = false } = {}) => {
    try {
      const [, saved] = await Promise.all([loadSummary(), incomeApi.get()]);
      setSettings(saved ?? {});
      if (!keepError) setError(null);
    } catch (err) {
      console.error('Failed to load investments', err);
      setError('Couldn’t load your investments and savings.');
    } finally {
      setLoading(false);
    }
  }, [loadSummary]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchAll(); }, [fetchAll]);

  const failed = useCallback((err, message = 'Couldn’t save that change. Check the value and try again.') => {
    console.error('Failed to save investments', err);
    setError(err?.response?.data?.detail && typeof err.response.data.detail === 'string'
      ? err.response.data.detail
      : message);
    fetchAll({ keepError: true });
    return false;
  }, [fetchAll]);

  /** Run an API change, then reload the summary. Returns true when it worked. */
  const change = useCallback(async (call, message) => {
    try {
      await call();
      await loadSummary();
      setError(null);
      return true;
    } catch (err) {
      return failed(err, message);
    }
  }, [failed, loadSummary]);

  const createAccount = useCallback(
    (data) => change(() => investmentsApi.createAccount(data), 'Couldn’t add that account. Try again.'), [change]);
  const updateAccount = useCallback(
    (id, changes) => change(() => investmentsApi.updateAccount(id, changes), 'Couldn’t save that account. Try again.'), [change]);
  const removeAccount = useCallback(
    (id) => change(() => investmentsApi.removeAccount(id), 'Couldn’t delete that account. Try again.'), [change]);
  const createGroup = useCallback(
    (data) => change(() => investmentsApi.createGroup(data), 'Couldn’t make that group. Try again.'), [change]);
  const updateGroup = useCallback(
    (id, changes) => change(() => investmentsApi.updateGroup(id, changes), 'Couldn’t save that group. Try again.'), [change]);
  const removeGroup = useCallback(
    (id) => change(() => investmentsApi.removeGroup(id), 'Couldn’t delete that group. Try again.'), [change]);
  /** Save balances on `day` (YYYY-MM-DD): [{ account_id, balance }], null to clear one. */
  const saveBalances = useCallback(
    (day, balances) => change(() => investmentsApi.saveBalances(day, balances), 'Couldn’t save these balances. Try again.'), [change]);
  const removeBalances = useCallback(
    (day) => change(() => investmentsApi.removeBalances(day), 'Couldn’t remove those balances. Try again.'), [change]);

  /** Save planning settings. Shows the change at once; reloads the summary if categories changed. */
  const saveSettings = useCallback(async (changes) => {
    setSettings(prev => ({ ...prev, ...changes }));
    try {
      setSettings(await incomeApi.updateSettings(changes));
      if ('investment_category_ids' in changes || 'savings_category_ids' in changes) await loadSummary();
      setError(null);
      return true;
    } catch (err) {
      return failed(err);
    }
  }, [failed, loadSummary]);

  return {
    summary, settings, loading, error, saveSettings,
    createAccount, updateAccount, removeAccount, saveBalances, removeBalances,
    createGroup, updateGroup, removeGroup,
  };
}
