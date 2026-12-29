// src/features/ledger/hooks/useChecks.js
//
// Transactions worth checking: how many are waiting, and checking again. What was found about
// each transaction comes with it from the API, as `flags`.
import { useCallback, useEffect, useState } from 'react';
import { checksApi } from '../../../api/client';

export default function useChecks() {
  const [summary, setSummary] = useState(null); // { flagged }, or null until loaded
  const [checking, setChecking] = useState(false);

  // Checks are an extra: if they can't load, the ledger simply shows none.
  const reload = useCallback(() => checksApi.summary()
    .then(setSummary)
    .catch(err => console.error('Failed loading checks', err)), []);

  useEffect(() => { reload(); }, [reload]);

  const run = useCallback(async () => {
    setChecking(true);
    try {
      const result = await checksApi.run();
      setSummary(result);
      return result;
    } finally {
      setChecking(false);
    }
  }, []);

  return { summary, checking, reload, run };
}
