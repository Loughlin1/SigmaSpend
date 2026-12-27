// src/features/pay/hooks/usePayslips.js
// Loads the saved payslips with their totals. Every change reloads the list, since one
// payslip's bank match depends on the others. Saving throws so the dialog can say why.
import { useCallback, useEffect, useState } from 'react';
import { payslipApi } from '../../../api/client';

const EMPTY = { payslips: [], tax_years: [], total: null };

export default function usePayslips() {
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setData(await payslipApi.list());
      setError(null);
    } catch (err) {
      console.error('Failed to load payslips', err?.message);
      setError('Couldn’t load your payslips.');
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const save = useCallback(async (payload, id) => {
    await (id ? payslipApi.update(id, payload) : payslipApi.create(payload));
    await load();
  }, [load]);

  const chooseTransaction = useCallback(async (id, transactionId) => {
    await payslipApi.chooseTransaction(id, transactionId);
    await load();
  }, [load]);

  const remove = useCallback(async (id) => {
    try {
      await payslipApi.remove(id);
      await load();
    } catch (err) {
      console.error('Failed to remove a payslip', err?.message);
      setError('Couldn’t remove that payslip. Try again.');
    }
  }, [load]);

  return { ...data, loading, error, save, chooseTransaction, remove };
}
