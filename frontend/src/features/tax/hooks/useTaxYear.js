// One tax year's figures. Every change is saved, then the year is loaded again, since the
// estimate depends on all of it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { incomeApi, taxApi } from '../../../api/client';

export default function useTaxYear() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const latest = useRef(0); // only the newest request counts, so a slow one can't replace it

  const load = useCallback(async (startYear) => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const year = await taxApi.year(startYear);
      if (request !== latest.current) return;
      setData(year);
      setError(null);
    } catch {
      if (request === latest.current) setError('Couldn’t load your tax figures. Try again.');
    }
    if (request === latest.current) setLoading(false);
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const startYear = data?.start_year;
  /** Runs a change made outside a dialog, then reloads. Problems show on the page. */
  const change = async (action) => {
    try {
      await action();
    } catch {
      setError('Couldn’t save that change. Try again.');
      return;
    }
    await load(startYear);
  };

  return {
    data, loading, error,
    chooseYear: load,
    // Throws when refused, so the dialog can show why.
    saveEntry: async (payload, id) => {
      await (id ? taxApi.updateEntry(id, payload) : taxApi.addEntry(startYear, payload));
      await load(startYear);
    },
    removeEntry: (id) => change(() => taxApi.removeEntry(id)),
    setInterestTaxFree: (accountId, taxFree) => change(() => taxApi.setInterestTaxFree(accountId, taxFree)),
    setInterestCategories: (ids) => change(() => incomeApi.updateSettings({ interest_category_ids: ids })),
  };
}
