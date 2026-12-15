// src/features/pay/hooks/usePaySettings.js
// Loads and saves the pay history (shared with the Budget page) and the planning
// settings (expected return, date of birth, retirement age). Used by the Pay and
// Purchase check pages.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { incomeApi, payApi } from '../../../api/client';
import { payForMonth } from '../../../utils/pay';
import { toMonthKey } from '../../dashboard/utils/dashboard';

export const PLANNING_FIELDS = ['annual_return_pct', 'birth_date', 'retirement_age', 'pay_category_ids'];
export const PAY_FIELDS = ['monthly_net_income', 'monthly_gross_income', 'monthly_hours'];

const pick = (data, fields) => Object.fromEntries(fields.map(k => [k, data?.[k] ?? null]));

export default function usePaySettings(today) {
  const currentMonth = toMonthKey(today ?? new Date());
  const [planning, setPlanning] = useState(() => pick({}, PLANNING_FIELDS));
  const [payPeriods, setPayPeriods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // After a failed save the reload keeps the save error on show.
  const fetchAll = useCallback(async ({ keepError = false } = {}) => {
    try {
      const [settings, periods] = await Promise.all([incomeApi.get(), payApi.list()]);
      setPlanning(pick(settings, PLANNING_FIELDS));
      setPayPeriods(periods);
      if (!keepError) setError(null);
    } catch (err) {
      console.error('Failed to load pay settings', err);
      setError('Couldn’t load your saved settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchAll(); }, [fetchAll]);

  const pay = useMemo(() => payForMonth(payPeriods, currentMonth), [payPeriods, currentMonth]);
  /** Today's pay and the planning settings, as one set of numbers for the calculator. */
  const settings = useMemo(() => ({ ...pick(pay, PAY_FIELDS), ...planning }), [pay, planning]);

  const failed = useCallback((err) => {
    console.error('Failed to save pay settings', err);
    setError('Couldn’t save that change. Check the value and try again.');
    fetchAll({ keepError: true });
    return false;
  }, [fetchAll]);

  /** Save planning settings. Shows the change at once; puts the saved values back if it fails. */
  const saveSettings = useCallback(async (changes) => {
    setPlanning(prev => ({ ...prev, ...changes }));
    try {
      setPlanning(pick(await incomeApi.updateSettings(changes), PLANNING_FIELDS));
      setError(null);
      return true;
    } catch (err) {
      return failed(err);
    }
  }, [failed]);

  /** Save pay fields as a change from `month` (default: this month) on. Earlier months keep their pay. */
  const savePay = useCallback(async (changes, month = currentMonth) => {
    try {
      const saved = await payApi.setFrom(month, changes);
      setPayPeriods(prev => [...prev.filter(p => p.month !== saved.month), saved]
        .sort((a, b) => a.month.localeCompare(b.month)));
      setError(null);
      return true;
    } catch (err) {
      return failed(err);
    }
  }, [currentMonth, failed]);

  /** Remove the pay change that starts in `month`. */
  const removePay = useCallback(async (month) => {
    try {
      await payApi.remove(month);
      setPayPeriods(prev => prev.filter(p => p.month !== month));
      setError(null);
      return true;
    } catch (err) {
      return failed(err);
    }
  }, [failed]);

  return { settings, pay, payPeriods, currentMonth, loading, error, saveSettings, savePay, removePay };
}
